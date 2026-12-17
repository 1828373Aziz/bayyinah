import { Router, type IRouter } from "express";
import { and, eq, gt, isNull } from "drizzle-orm";
import {
  db,
  usersTable,
  sessionsTable,
  passwordResetTokensTable,
  workspacesTable,
  workspaceMembersTable,
  contactMessagesTable,
} from "@workspace/db";
import {
  RegisterUserBody,
  LoginUserBody,
  RequestPasswordResetBody,
  ConfirmPasswordResetBody,
  UpdateProfileBody,
  ChangePasswordBody,
  SubmitContactFormBody,
} from "@workspace/api-zod";
import {
  hashPassword,
  verifyPassword,
  createSessionForUser,
  clearSessionCookie,
  formatUserProfile,
  generateRandomToken,
  hashToken,
  requireAuth,
  type AuthenticatedRequest,
} from "../lib/auth";

const router: IRouter = Router();

router.post("/auth/register", async (req, res): Promise<void> => {
  const parsed = RegisterUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid registration input" });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: "Please provide a valid email address" });
    return;
  }

  const existing = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  if (existing.length > 0) {
    res.status(409).json({ error: "An account with this email already exists" });
    return;
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const [user] = await db
    .insert(usersTable)
    .values({
      email,
      passwordHash,
      fullName: parsed.data.fullName.trim(),
      organization: parsed.data.organization?.trim() || null,
      preferredLanguage: parsed.data.preferredLanguage ?? "en",
      preferredTheme: "system",
      emailVerified: false,
    })
    .returning();

  // Automatically create user's Personal Workspace
  const [personalWs] = await db
    .insert(workspacesTable)
    .values({
      name: `${user.fullName}'s Workspace`,
      description: "Personal data & document intelligence workspace",
      type: "personal",
      isDemo: false,
      createdByUserId: user.id,
    })
    .returning();

  await db.insert(workspaceMembersTable).values({
    workspaceId: personalWs.id,
    userId: user.id,
    role: "owner",
  });

  await createSessionForUser(user.id, res);
  req.log.info({ userId: user.id }, "User registered");
  res.status(201).json({ user: formatUserProfile(user) });
});

router.post("/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const rows = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  if (rows.length === 0) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  const user = rows[0];
  const valid = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  await createSessionForUser(user.id, res);
  req.log.info({ userId: user.id }, "User logged in");
  res.json({ user: formatUserProfile(user) });
});

router.post("/auth/logout", async (req: AuthenticatedRequest, res): Promise<void> => {
  if (req.sessionTokenHash) {
    await db.delete(sessionsTable).where(eq(sessionsTable.tokenHash, req.sessionTokenHash));
  }
  clearSessionCookie(res);
  res.json({ message: "Signed out successfully" });
});

router.get("/auth/me", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  res.json(formatUserProfile(req.user!));
});

router.post("/auth/password-reset/request", async (req, res): Promise<void> => {
  const parsed = RequestPasswordResetBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Valid email is required" });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const rows = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);

  let devResetToken: string | null = null;
  if (rows.length > 0) {
    const rawToken = generateRandomToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await db.insert(passwordResetTokensTable).values({
      userId: rows[0].id,
      tokenHash,
      expiresAt,
    });
    if (process.env.NODE_ENV !== "production") {
      devResetToken = rawToken;
    }
  }

  res.json({
    message:
      "If an account exists for that email, a password reset token has been issued (valid for 1 hour).",
    devResetToken,
  });
});

router.post("/auth/password-reset/confirm", async (req, res): Promise<void> => {
  const parsed = ConfirmPasswordResetBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid reset confirmation" });
    return;
  }

  const tokenHash = hashToken(parsed.data.token.trim());
  const now = new Date();
  const rows = await db
    .select()
    .from(passwordResetTokensTable)
    .where(
      and(
        eq(passwordResetTokensTable.tokenHash, tokenHash),
        gt(passwordResetTokensTable.expiresAt, now),
        isNull(passwordResetTokensTable.usedAt),
      ),
    )
    .limit(1);

  if (rows.length === 0) {
    res.status(400).json({ error: "Invalid or expired password reset token" });
    return;
  }

  const record = rows[0];
  const passwordHash = await hashPassword(parsed.data.newPassword);
  await db.update(usersTable).set({ passwordHash }).where(eq(usersTable.id, record.userId));
  await db
    .update(passwordResetTokensTable)
    .set({ usedAt: now })
    .where(eq(passwordResetTokensTable.id, record.id));
  await db.delete(sessionsTable).where(eq(sessionsTable.userId, record.userId));

  res.json({ message: "Password has been reset successfully. Please sign in with your new password." });
});

router.patch("/account/profile", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const parsed = UpdateProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid profile update" });
    return;
  }

  const updates: Partial<typeof usersTable.$inferInsert> = {};
  if (parsed.data.fullName !== undefined) updates.fullName = parsed.data.fullName.trim();
  if (parsed.data.organization !== undefined) updates.organization = parsed.data.organization;
  if (parsed.data.jobTitle !== undefined) updates.jobTitle = parsed.data.jobTitle;
  if (parsed.data.preferredLanguage !== undefined) updates.preferredLanguage = parsed.data.preferredLanguage;
  if (parsed.data.preferredTheme !== undefined) updates.preferredTheme = parsed.data.preferredTheme;

  const [updated] = await db
    .update(usersTable)
    .set(updates)
    .where(eq(usersTable.id, req.user!.id))
    .returning();

  res.json(formatUserProfile(updated));
});

router.post("/account/change-password", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const parsed = ChangePasswordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid password change request" });
    return;
  }

  const valid = await verifyPassword(parsed.data.currentPassword, req.user!.passwordHash);
  if (!valid) {
    res.status(400).json({ error: "Current password is incorrect" });
    return;
  }

  const passwordHash = await hashPassword(parsed.data.newPassword);
  await db.update(usersTable).set({ passwordHash }).where(eq(usersTable.id, req.user!.id));
  res.json({ message: "Password updated successfully" });
});

router.post("/contact", async (req, res): Promise<void> => {
  const parsed = SubmitContactFormBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Please complete all required fields" });
    return;
  }

  await db.insert(contactMessagesTable).values({
    name: parsed.data.name.trim(),
    email: parsed.data.email.trim(),
    organization: parsed.data.organization?.trim() || null,
    subject: parsed.data.subject?.trim() || null,
    message: parsed.data.message.trim(),
  });

  res.status(201).json({ message: "Thank you. Your inquiry has been received by the BAYYINAH team." });
});

export default router;
