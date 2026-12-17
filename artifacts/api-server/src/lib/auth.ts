import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { and, eq, gt } from "drizzle-orm";
import {
  db,
  usersTable,
  sessionsTable,
  workspaceMembersTable,
  activityLogsTable,
  type User,
} from "@workspace/db";

export const SESSION_COOKIE_NAME = "bayyinah_session";
const SESSION_TTL_DAYS = 14;

export interface AuthenticatedRequest extends Request {
  user?: User;
  sessionTokenHash?: string;
}

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`${salt}:${derivedKey.toString("hex")}`);
    });
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const [salt, keyHex] = storedHash.split(":");
    if (!salt || !keyHex) return resolve(false);
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      const keyBuf = Buffer.from(keyHex, "hex");
      if (keyBuf.length !== derivedKey.length) return resolve(false);
      resolve(crypto.timingSafeEqual(keyBuf, derivedKey));
    });
  });
}

export function generateRandomToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createSessionForUser(userId: number, res: Response): Promise<string> {
  const token = generateRandomToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await db.insert(sessionsTable).values({
    userId,
    tokenHash,
    expiresAt,
  });

  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    expires: expiresAt,
    path: "/",
  });

  return token;
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export function formatUserProfile(user: User) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    organization: user.organization ?? null,
    jobTitle: user.jobTitle ?? null,
    preferredLanguage: (user.preferredLanguage === "ar" ? "ar" : "en") as "en" | "ar",
    preferredTheme: (["light", "dark", "system"].includes(user.preferredTheme)
      ? user.preferredTheme
      : "system") as "light" | "dark" | "system",
    emailVerified: user.emailVerified,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function attachOptionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : undefined;
    const rawToken = cookieToken || bearerToken;

    if (!rawToken) {
      next();
      return;
    }

    const tokenHash = hashToken(rawToken);
    const now = new Date();
    const rows = await db
      .select({
        user: usersTable,
      })
      .from(sessionsTable)
      .innerJoin(usersTable, eq(sessionsTable.userId, usersTable.id))
      .where(and(eq(sessionsTable.tokenHash, tokenHash), gt(sessionsTable.expiresAt, now)))
      .limit(1);

    if (rows.length > 0) {
      req.user = rows[0].user;
      req.sessionTokenHash = tokenHash;
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  next();
}

export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";

const ROLE_RANK: Record<WorkspaceRole, number> = {
  viewer: 1,
  member: 2,
  admin: 3,
  owner: 4,
};

export async function getWorkspaceMembership(
  userId: number,
  workspaceId: number,
): Promise<{ role: WorkspaceRole } | null> {
  const rows = await db
    .select({ role: workspaceMembersTable.role })
    .from(workspaceMembersTable)
    .where(
      and(
        eq(workspaceMembersTable.userId, userId),
        eq(workspaceMembersTable.workspaceId, workspaceId),
      ),
    )
    .limit(1);

  if (rows.length === 0) return null;
  const role = rows[0].role as WorkspaceRole;
  return { role };
}

export function hasRequiredRole(role: WorkspaceRole, minRole: WorkspaceRole): boolean {
  return (ROLE_RANK[role] ?? 0) >= (ROLE_RANK[minRole] ?? 99);
}

export async function requireWorkspaceRole(
  userId: number,
  workspaceId: number,
  minRole: WorkspaceRole,
  res: Response,
): Promise<WorkspaceRole | null> {
  const membership = await getWorkspaceMembership(userId, workspaceId);
  if (!membership) {
    res.status(403).json({ error: "You do not have access to this workspace" });
    return null;
  }
  if (!hasRequiredRole(membership.role, minRole)) {
    res.status(403).json({
      error: `Insufficient permissions. Requires at least '${minRole}' role.`,
    });
    return null;
  }
  return membership.role;
}

export async function logWorkspaceActivity(params: {
  workspaceId: number;
  actorUserId: number;
  actorName: string;
  action: string;
  resourceType: string;
  resourceId?: number | null;
  summary: string;
}): Promise<void> {
  await db.insert(activityLogsTable).values({
    workspaceId: params.workspaceId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId ?? null,
    summary: params.summary,
  });
}
