import { Router, type IRouter } from "express";
import { and, desc, eq, inArray, ilike, or } from "drizzle-orm";
import {
  db,
  usersTable,
  workspacesTable,
  workspaceMembersTable,
  projectsTable,
  uploadedFilesTable,
  datasetsTable,
  documentChunksTable,
  analysesTable,
  savedChartsTable,
  reportsTable,
  activityLogsTable,
} from "@workspace/db";
import {
  CreateWorkspaceBody,
  UpdateWorkspaceBody,
  InviteWorkspaceMemberBody,
  UpdateWorkspaceMemberRoleBody,
  CreateProjectBody,
  UpdateProjectBody,
} from "@workspace/api-zod";
import {
  requireAuth,
  requireWorkspaceRole,
  logWorkspaceActivity,
  type AuthenticatedRequest,
  type WorkspaceRole,
} from "../lib/auth";
import { getAiProviderStatus } from "../lib/aiProvider";
import { parseUploadedFile } from "../lib/fileParser";
import { computeDatasetProfile, runAdvancedDatasetAnalysis } from "../lib/analyticsEngine";
import {
  DEMO_SALES_CSV,
  DEMO_FINANCIALS_CSV,
  DEMO_CUSTOMERS_CSV,
  buildDemoStrategyDocxBuffer,
} from "../lib/demoData";

const router: IRouter = Router();

function parseIntId(raw: string | string[] | undefined): number | null {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (!val) return null;
  const n = parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function formatUploadedFile(f: typeof uploadedFilesTable.$inferSelect) {
  return {
    id: f.id,
    workspaceId: f.workspaceId,
    projectId: f.projectId ?? null,
    originalName: f.originalName,
    fileType: f.fileType as "csv" | "xlsx" | "xls" | "pdf" | "docx",
    kind: f.kind as "dataset" | "document",
    sizeBytes: f.sizeBytes,
    status: f.status as "processing" | "ready" | "failed",
    errorMessage: f.errorMessage ?? null,
    rowCount: f.rowCount ?? null,
    columnCount: f.columnCount ?? null,
    pageCount: f.pageCount ?? null,
    activeSheet: f.activeSheet ?? null,
    sheetNames: f.sheetNames ?? [],
    isDemo: f.isDemo,
    createdAt: f.createdAt.toISOString(),
  };
}

export function formatAnalysis(a: typeof analysesTable.$inferSelect) {
  return {
    id: a.id,
    workspaceId: a.workspaceId,
    fileId: a.fileId ?? null,
    fileName: a.fileName ?? null,
    title: a.title,
    analysisType: a.analysisType,
    status: a.status as "completed" | "insufficient_data" | "failed",
    summary: a.summary,
    findings: a.findings ?? [],
    metrics: a.metrics ?? [],
    resultRows: a.resultRows ?? [],
    chartSpec: a.chartSpec ?? null,
    methodology: a.methodology,
    limitations: a.limitations,
    createdAt: a.createdAt.toISOString(),
  };
}

export function formatReport(r: typeof reportsTable.$inferSelect) {
  return {
    id: r.id,
    workspaceId: r.workspaceId,
    title: r.title,
    language: r.language as "en" | "ar",
    format: r.format as "pdf" | "docx" | "pptx",
    style: r.style as "executive" | "analytical" | "boardroom",
    includedSections: r.includedSections ?? [],
    status: r.status as "ready" | "failed",
    downloadUrl: `/api/reports/${r.id}/download`,
    executiveSummary: r.executiveSummary ?? null,
    fileSizeBytes: r.fileSizeBytes ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

async function getUserWorkspacesWithStats(userId: number) {
  const memberships = await db
    .select({
      workspace: workspacesTable,
      role: workspaceMembersTable.role,
    })
    .from(workspaceMembersTable)
    .innerJoin(workspacesTable, eq(workspaceMembersTable.workspaceId, workspacesTable.id))
    .where(eq(workspaceMembersTable.userId, userId))
    .orderBy(desc(workspacesTable.createdAt));

  if (memberships.length === 0) return [];
  const wsIds = memberships.map((m) => m.workspace.id);

  const [allMembers, allFiles, allAnalyses, allReports] = await Promise.all([
    db.select({ workspaceId: workspaceMembersTable.workspaceId }).from(workspaceMembersTable).where(inArray(workspaceMembersTable.workspaceId, wsIds)),
    db.select({ workspaceId: uploadedFilesTable.workspaceId }).from(uploadedFilesTable).where(inArray(uploadedFilesTable.workspaceId, wsIds)),
    db.select({ workspaceId: analysesTable.workspaceId }).from(analysesTable).where(inArray(analysesTable.workspaceId, wsIds)),
    db.select({ workspaceId: reportsTable.workspaceId }).from(reportsTable).where(inArray(reportsTable.workspaceId, wsIds)),
  ]);

  const countBy = (list: Array<{ workspaceId: number }>) => {
    const map = new Map<number, number>();
    for (const item of list) map.set(item.workspaceId, (map.get(item.workspaceId) ?? 0) + 1);
    return map;
  };

  const memberCounts = countBy(allMembers);
  const fileCounts = countBy(allFiles);
  const analysisCounts = countBy(allAnalyses);
  const reportCounts = countBy(allReports);

  return memberships.map(({ workspace, role }) => ({
    id: workspace.id,
    name: workspace.name,
    description: workspace.description ?? null,
    type: (workspace.type === "team" ? "team" : "personal") as "personal" | "team",
    isDemo: workspace.isDemo,
    myRole: role as WorkspaceRole,
    memberCount: memberCounts.get(workspace.id) ?? 1,
    fileCount: fileCounts.get(workspace.id) ?? 0,
    analysisCount: analysisCounts.get(workspace.id) ?? 0,
    reportCount: reportCounts.get(workspace.id) ?? 0,
    createdAt: workspace.createdAt.toISOString(),
  }));
}

router.get("/dashboard/summary", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const user = req.user!;
  const workspaces = await getUserWorkspacesWithStats(user.id);
  const wsIds = workspaces.map((w) => w.id);

  if (wsIds.length === 0) {
    res.json({
      totalWorkspaces: 0,
      totalFiles: 0,
      totalAnalyses: 0,
      totalReports: 0,
      recentWorkspaces: [],
      recentFiles: [],
      recentAnalyses: [],
      recentReports: [],
      recentActivity: [],
      aiProviderStatus: getAiProviderStatus(),
    });
    return;
  }

  const [recentFiles, recentAnalyses, recentReports, recentActivity] = await Promise.all([
    db.select().from(uploadedFilesTable).where(inArray(uploadedFilesTable.workspaceId, wsIds)).orderBy(desc(uploadedFilesTable.createdAt)).limit(6),
    db.select().from(analysesTable).where(inArray(analysesTable.workspaceId, wsIds)).orderBy(desc(analysesTable.createdAt)).limit(6),
    db.select().from(reportsTable).where(inArray(reportsTable.workspaceId, wsIds)).orderBy(desc(reportsTable.createdAt)).limit(6),
    db.select().from(activityLogsTable).where(inArray(activityLogsTable.workspaceId, wsIds)).orderBy(desc(activityLogsTable.createdAt)).limit(10),
  ]);

  res.json({
    totalWorkspaces: workspaces.length,
    totalFiles: workspaces.reduce((a, w) => a + w.fileCount, 0),
    totalAnalyses: workspaces.reduce((a, w) => a + w.analysisCount, 0),
    totalReports: workspaces.reduce((a, w) => a + w.reportCount, 0),
    recentWorkspaces: workspaces.slice(0, 6),
    recentFiles: recentFiles.map(formatUploadedFile),
    recentAnalyses: recentAnalyses.map(formatAnalysis),
    recentReports: recentReports.map(formatReport),
    recentActivity: recentActivity.map((a) => ({
      id: a.id,
      workspaceId: a.workspaceId,
      actorName: a.actorName,
      action: a.action,
      resourceType: a.resourceType,
      resourceId: a.resourceId ?? null,
      summary: a.summary,
      createdAt: a.createdAt.toISOString(),
    })),
    aiProviderStatus: getAiProviderStatus(),
  });
});

router.get("/search", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const q = String(req.query.q ?? "").trim();
  const workspaces = await getUserWorkspacesWithStats(req.user!.id);
  const wsIds = workspaces.map((w) => w.id);

  if (!q || wsIds.length === 0) {
    res.json({ query: q, workspaces: [], files: [], analyses: [], reports: [] });
    return;
  }

  const pattern = `%${q}%`;
  const matchedWorkspaces = workspaces.filter(
    (w) => w.name.toLowerCase().includes(q.toLowerCase()) || (w.description ?? "").toLowerCase().includes(q.toLowerCase()),
  );

  const [files, analyses, reports] = await Promise.all([
    db
      .select()
      .from(uploadedFilesTable)
      .where(and(inArray(uploadedFilesTable.workspaceId, wsIds), ilike(uploadedFilesTable.originalName, pattern)))
      .limit(15),
    db
      .select()
      .from(analysesTable)
      .where(
        and(
          inArray(analysesTable.workspaceId, wsIds),
          or(ilike(analysesTable.title, pattern), ilike(analysesTable.summary, pattern)),
        ),
      )
      .limit(15),
    db
      .select()
      .from(reportsTable)
      .where(and(inArray(reportsTable.workspaceId, wsIds), ilike(reportsTable.title, pattern)))
      .limit(15),
  ]);

  res.json({
    query: q,
    workspaces: matchedWorkspaces,
    files: files.map(formatUploadedFile),
    analyses: analyses.map(formatAnalysis),
    reports: reports.map(formatReport),
  });
});

router.post("/demo/load", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const user = req.user!;
  const existingWorkspaces = await getUserWorkspacesWithStats(user.id);
  const existingDemo = existingWorkspaces.find((w) => w.isDemo);
  if (existingDemo) {
    res.status(201).json({
      workspace: existingDemo,
      filesCreated: existingDemo.fileCount,
      analysesCreated: existingDemo.analysisCount,
      message: "Synthetic Demonstration Workspace is already loaded and ready.",
    });
    return;
  }

  const [ws] = await db
    .insert(workspacesTable)
    .values({
      name: "BAYYINAH Demo Workspace (Synthetic Data)",
      description: "Pre-loaded synthetic commercial datasets and sample governance document for instant exploration.",
      type: "team",
      isDemo: true,
      createdByUserId: user.id,
    })
    .returning();

  await db.insert(workspaceMembersTable).values({
    workspaceId: ws.id,
    userId: user.id,
    role: "owner",
  });

  const [projCommercial] = await db
    .insert(projectsTable)
    .values({
      workspaceId: ws.id,
      name: "Commercial & Financial Demo",
      description: "Synthetic sales, quarterly budgets, and customer metrics",
      createdByUserId: user.id,
    })
    .returning();

  const [projDocs] = await db
    .insert(projectsTable)
    .values({
      workspaceId: ws.id,
      name: "Governance Documents Demo",
      description: "Synthetic policy document for Document Intelligence",
      createdByUserId: user.id,
    })
    .returning();

  const demoCsvFiles = [
    { name: "DEMO_Sales_Performance_2025.csv", content: DEMO_SALES_CSV },
    { name: "DEMO_Quarterly_Financials_2024.csv", content: DEMO_FINANCIALS_CSV },
    { name: "DEMO_Customer_Retention_Metrics.csv", content: DEMO_CUSTOMERS_CSV },
  ];

  let filesCreated = 0;
  let analysesCreated = 0;

  for (const item of demoCsvFiles) {
    const buf = Buffer.from(item.content, "utf-8");
    const parsed = await parseUploadedFile(buf, "csv");
    if (parsed.kind === "dataset") {
      const [fileRow] = await db
        .insert(uploadedFilesTable)
        .values({
          workspaceId: ws.id,
          projectId: projCommercial.id,
          uploadedByUserId: user.id,
          originalName: item.name,
          fileType: "csv",
          kind: "dataset",
          mimeType: "text/csv",
          sizeBytes: buf.length,
          rawContentBase64: buf.toString("base64"),
          status: "ready",
          rowCount: parsed.rows.length,
          columnCount: parsed.columns.length,
          activeSheet: parsed.activeSheet,
          sheetNames: parsed.sheetNames,
          isDemo: true,
        })
        .returning();

      const profile = computeDatasetProfile(fileRow.id, fileRow.originalName, parsed.columns, parsed.rows);
      await db.insert(datasetsTable).values({
        fileId: fileRow.id,
        columns: parsed.columns,
        rows: parsed.rows,
        profile: profile as unknown as Record<string, unknown>,
      });
      filesCreated++;

      if (item.name.includes("Sales")) {
        const summaryRes = runAdvancedDatasetAnalysis(parsed.columns, parsed.rows, profile, {
          analysisType: "summary",
          targetColumn: "Revenue_SAR",
          groupColumn: "Region",
          title: "Demo: Regional Revenue Statistical Summary",
        });
        await db.insert(analysesTable).values({
          workspaceId: ws.id,
          fileId: fileRow.id,
          fileName: fileRow.originalName,
          createdByUserId: user.id,
          ...summaryRes,
        });
        analysesCreated++;

        const anomalyRes = runAdvancedDatasetAnalysis(parsed.columns, parsed.rows, profile, {
          analysisType: "anomaly",
          targetColumn: "Revenue_SAR",
          title: "Demo: Revenue Anomaly Detection (IQR & Z-Score)",
        });
        await db.insert(analysesTable).values({
          workspaceId: ws.id,
          fileId: fileRow.id,
          fileName: fileRow.originalName,
          createdByUserId: user.id,
          ...anomalyRes,
        });
        analysesCreated++;
      }
    }
  }

  // Create synthetic DOCX policy document
  const docxBuf = await buildDemoStrategyDocxBuffer();
  const parsedDoc = await parseUploadedFile(docxBuf, "docx");
  if (parsedDoc.kind === "document") {
    const [docFile] = await db
      .insert(uploadedFilesTable)
      .values({
        workspaceId: ws.id,
        projectId: projDocs.id,
        uploadedByUserId: user.id,
        originalName: "DEMO_Enterprise_Data_AI_Governance_Charter.docx",
        fileType: "docx",
        kind: "document",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        sizeBytes: docxBuf.length,
        rawContentBase64: docxBuf.toString("base64"),
        status: "ready",
        pageCount: parsedDoc.pageCount,
        wordCount: parsedDoc.wordCount,
        isDemo: true,
      })
      .returning();

    if (parsedDoc.chunks.length > 0) {
      await db.insert(documentChunksTable).values(
        parsedDoc.chunks.map((c) => ({
          fileId: docFile.id,
          chunkIndex: c.chunkIndex,
          pageNumber: c.pageNumber,
          heading: c.heading,
          content: c.content,
        })),
      );
    }
    filesCreated++;
  }

  await logWorkspaceActivity({
    workspaceId: ws.id,
    actorUserId: user.id,
    actorName: user.fullName,
    action: "load_demo",
    resourceType: "workspace",
    resourceId: ws.id,
    summary: `Loaded synthetic demonstration workspace with ${filesCreated} files and ${analysesCreated} verified analyses.`,
  });

  const updatedList = await getUserWorkspacesWithStats(user.id);
  const demoWs = updatedList.find((w) => w.id === ws.id)!;

  res.status(201).json({
    workspace: demoWs,
    filesCreated,
    analysesCreated,
    message: "Synthetic Demonstration Workspace created with real computed analyses.",
  });
});

router.get("/workspaces", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const list = await getUserWorkspacesWithStats(req.user!.id);
  res.json(list);
});

router.post("/workspaces", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const parsed = CreateWorkspaceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid workspace input" });
    return;
  }

  const [ws] = await db
    .insert(workspacesTable)
    .values({
      name: parsed.data.name.trim(),
      description: parsed.data.description?.trim() || null,
      type: parsed.data.type,
      isDemo: false,
      createdByUserId: req.user!.id,
    })
    .returning();

  await db.insert(workspaceMembersTable).values({
    workspaceId: ws.id,
    userId: req.user!.id,
    role: "owner",
  });

  await logWorkspaceActivity({
    workspaceId: ws.id,
    actorUserId: req.user!.id,
    actorName: req.user!.fullName,
    action: "create_workspace",
    resourceType: "workspace",
    resourceId: ws.id,
    summary: `Created ${ws.type} workspace "${ws.name}".`,
  });

  res.status(201).json({
    id: ws.id,
    name: ws.name,
    description: ws.description ?? null,
    type: ws.type as "personal" | "team",
    isDemo: ws.isDemo,
    myRole: "owner",
    memberCount: 1,
    fileCount: 0,
    analysisCount: 0,
    reportCount: 0,
    createdAt: ws.createdAt.toISOString(),
  });
});

router.get("/workspaces/:workspaceId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "viewer", res);
  if (!role) return;

  const [wsRows, memberRows, projectRows, fileRows, analysisRows, chartRows, reportRows] = await Promise.all([
    db.select().from(workspacesTable).where(eq(workspacesTable.id, wsId)).limit(1),
    db
      .select({
        id: workspaceMembersTable.id,
        userId: workspaceMembersTable.userId,
        role: workspaceMembersTable.role,
        joinedAt: workspaceMembersTable.joinedAt,
        email: usersTable.email,
        fullName: usersTable.fullName,
      })
      .from(workspaceMembersTable)
      .innerJoin(usersTable, eq(workspaceMembersTable.userId, usersTable.id))
      .where(eq(workspaceMembersTable.workspaceId, wsId)),
    db.select().from(projectsTable).where(eq(projectsTable.workspaceId, wsId)).orderBy(desc(projectsTable.createdAt)),
    db.select().from(uploadedFilesTable).where(eq(uploadedFilesTable.workspaceId, wsId)).orderBy(desc(uploadedFilesTable.createdAt)),
    db.select().from(analysesTable).where(eq(analysesTable.workspaceId, wsId)).orderBy(desc(analysesTable.createdAt)),
    db.select().from(savedChartsTable).where(eq(savedChartsTable.workspaceId, wsId)).orderBy(desc(savedChartsTable.createdAt)),
    db.select().from(reportsTable).where(eq(reportsTable.workspaceId, wsId)).orderBy(desc(reportsTable.createdAt)),
  ]);

  if (wsRows.length === 0) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const ws = wsRows[0];

  const filesByProject = new Map<number, number>();
  for (const f of fileRows) {
    if (f.projectId) filesByProject.set(f.projectId, (filesByProject.get(f.projectId) ?? 0) + 1);
  }

  res.json({
    workspace: {
      id: ws.id,
      name: ws.name,
      description: ws.description ?? null,
      type: (ws.type === "team" ? "team" : "personal") as "personal" | "team",
      isDemo: ws.isDemo,
      myRole: role,
      memberCount: memberRows.length,
      fileCount: fileRows.length,
      analysisCount: analysisRows.length,
      reportCount: reportRows.length,
      createdAt: ws.createdAt.toISOString(),
    },
    members: memberRows.map((m) => ({
      id: m.id,
      userId: m.userId,
      email: m.email,
      fullName: m.fullName,
      role: m.role as WorkspaceRole,
      joinedAt: m.joinedAt.toISOString(),
    })),
    projects: projectRows.map((p) => ({
      id: p.id,
      workspaceId: p.workspaceId,
      name: p.name,
      description: p.description ?? null,
      fileCount: filesByProject.get(p.id) ?? 0,
      createdAt: p.createdAt.toISOString(),
    })),
    files: fileRows.map(formatUploadedFile),
    analyses: analysisRows.map(formatAnalysis),
    charts: chartRows.map((c) => ({
      id: c.id,
      workspaceId: c.workspaceId,
      fileId: c.fileId,
      title: c.title,
      chartType: c.chartType,
      xColumn: c.xColumn,
      yColumn: c.yColumn,
      aggregation: c.aggregation,
      filterColumn: c.filterColumn ?? null,
      filterValue: c.filterValue ?? null,
      data: c.data ?? [],
      createdAt: c.createdAt.toISOString(),
    })),
    reports: reportRows.map(formatReport),
  });
});

router.patch("/workspaces/:workspaceId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "admin", res);
  if (!role) return;

  const parsed = UpdateWorkspaceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid update input" });
    return;
  }

  const updates: Partial<typeof workspacesTable.$inferInsert> = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name.trim();
  if (parsed.data.description !== undefined) updates.description = parsed.data.description;

  const [updated] = await db
    .update(workspacesTable)
    .set(updates)
    .where(eq(workspacesTable.id, wsId))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }

  const list = await getUserWorkspacesWithStats(req.user!.id);
  const found = list.find((w) => w.id === wsId);
  res.json(found);
});

router.delete("/workspaces/:workspaceId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "owner", res);
  if (!role) return;

  await db.delete(workspacesTable).where(eq(workspacesTable.id, wsId));
  res.sendStatus(204);
});

router.post("/workspaces/:workspaceId/members", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "admin", res);
  if (!role) return;

  const parsed = InviteWorkspaceMemberBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid invite input" });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const [targetUser] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (!targetUser) {
    res.status(404).json({
      error: "No registered BAYYINAH account found for that email. Ask the user to register first.",
    });
    return;
  }

  const existing = await db
    .select()
    .from(workspaceMembersTable)
    .where(and(eq(workspaceMembersTable.workspaceId, wsId), eq(workspaceMembersTable.userId, targetUser.id)))
    .limit(1);

  if (existing.length > 0) {
    res.status(409).json({ error: "User is already a member of this workspace" });
    return;
  }

  const [member] = await db
    .insert(workspaceMembersTable)
    .values({
      workspaceId: wsId,
      userId: targetUser.id,
      role: parsed.data.role,
    })
    .returning();

  await logWorkspaceActivity({
    workspaceId: wsId,
    actorUserId: req.user!.id,
    actorName: req.user!.fullName,
    action: "invite_member",
    resourceType: "member",
    resourceId: member.id,
    summary: `Added ${targetUser.fullName} (${targetUser.email}) as ${member.role}.`,
  });

  res.status(201).json({
    id: member.id,
    userId: targetUser.id,
    email: targetUser.email,
    fullName: targetUser.fullName,
    role: member.role as WorkspaceRole,
    joinedAt: member.joinedAt.toISOString(),
  });
});

router.patch("/workspaces/:workspaceId/members/:memberId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  const memberId = parseIntId(req.params.memberId);
  if (!wsId || !memberId) {
    res.status(400).json({ error: "Invalid workspace or member ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "admin", res);
  if (!role) return;

  const parsed = UpdateWorkspaceMemberRoleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Valid role is required" });
    return;
  }

  const [existing] = await db
    .select()
    .from(workspaceMembersTable)
    .where(and(eq(workspaceMembersTable.id, memberId), eq(workspaceMembersTable.workspaceId, wsId)))
    .limit(1);

  if (!existing) {
    res.status(404).json({ error: "Member not found" });
    return;
  }
  if (existing.role === "owner") {
    res.status(403).json({ error: "Workspace owner role cannot be modified" });
    return;
  }

  const [updated] = await db
    .update(workspaceMembersTable)
    .set({ role: parsed.data.role })
    .where(eq(workspaceMembersTable.id, memberId))
    .returning();

  const [u] = await db.select().from(usersTable).where(eq(usersTable.id, updated.userId)).limit(1);
  res.json({
    id: updated.id,
    userId: updated.userId,
    email: u?.email ?? "",
    fullName: u?.fullName ?? "",
    role: updated.role as WorkspaceRole,
    joinedAt: updated.joinedAt.toISOString(),
  });
});

router.delete("/workspaces/:workspaceId/members/:memberId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  const memberId = parseIntId(req.params.memberId);
  if (!wsId || !memberId) {
    res.status(400).json({ error: "Invalid workspace or member ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "admin", res);
  if (!role) return;

  const [existing] = await db
    .select()
    .from(workspaceMembersTable)
    .where(and(eq(workspaceMembersTable.id, memberId), eq(workspaceMembersTable.workspaceId, wsId)))
    .limit(1);

  if (!existing) {
    res.status(404).json({ error: "Member not found" });
    return;
  }
  if (existing.role === "owner") {
    res.status(403).json({ error: "Cannot remove the workspace owner" });
    return;
  }

  await db.delete(workspaceMembersTable).where(eq(workspaceMembersTable.id, memberId));
  res.sendStatus(204);
});

router.get("/workspaces/:workspaceId/projects", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "viewer", res);
  if (!role) return;

  const [projects, files] = await Promise.all([
    db.select().from(projectsTable).where(eq(projectsTable.workspaceId, wsId)).orderBy(desc(projectsTable.createdAt)),
    db.select({ projectId: uploadedFilesTable.projectId }).from(uploadedFilesTable).where(eq(uploadedFilesTable.workspaceId, wsId)),
  ]);

  const counts = new Map<number, number>();
  for (const f of files) {
    if (f.projectId) counts.set(f.projectId, (counts.get(f.projectId) ?? 0) + 1);
  }

  res.json(
    projects.map((p) => ({
      id: p.id,
      workspaceId: p.workspaceId,
      name: p.name,
      description: p.description ?? null,
      fileCount: counts.get(p.id) ?? 0,
      createdAt: p.createdAt.toISOString(),
    })),
  );
});

router.post("/workspaces/:workspaceId/projects", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "member", res);
  if (!role) return;

  const parsed = CreateProjectBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid project input" });
    return;
  }

  const [project] = await db
    .insert(projectsTable)
    .values({
      workspaceId: wsId,
      name: parsed.data.name.trim(),
      description: parsed.data.description?.trim() || null,
      createdByUserId: req.user!.id,
    })
    .returning();

  await logWorkspaceActivity({
    workspaceId: wsId,
    actorUserId: req.user!.id,
    actorName: req.user!.fullName,
    action: "create_project",
    resourceType: "project",
    resourceId: project.id,
    summary: `Created project "${project.name}".`,
  });

  res.status(201).json({
    id: project.id,
    workspaceId: project.workspaceId,
    name: project.name,
    description: project.description ?? null,
    fileCount: 0,
    createdAt: project.createdAt.toISOString(),
  });
});

router.patch("/workspaces/:workspaceId/projects/:projectId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  const projectId = parseIntId(req.params.projectId);
  if (!wsId || !projectId) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "member", res);
  if (!role) return;

  const parsed = UpdateProjectBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid project update" });
    return;
  }

  const updates: Partial<typeof projectsTable.$inferInsert> = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name.trim();
  if (parsed.data.description !== undefined) updates.description = parsed.data.description;

  const [updated] = await db
    .update(projectsTable)
    .set(updates)
    .where(and(eq(projectsTable.id, projectId), eq(projectsTable.workspaceId, wsId)))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Project not found" });
    return;
  }

  res.json({
    id: updated.id,
    workspaceId: updated.workspaceId,
    name: updated.name,
    description: updated.description ?? null,
    fileCount: 0,
    createdAt: updated.createdAt.toISOString(),
  });
});

router.delete("/workspaces/:workspaceId/projects/:projectId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  const projectId = parseIntId(req.params.projectId);
  if (!wsId || !projectId) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "member", res);
  if (!role) return;

  await db
    .delete(projectsTable)
    .where(and(eq(projectsTable.id, projectId), eq(projectsTable.workspaceId, wsId)));
  res.sendStatus(204);
});

router.get("/workspaces/:workspaceId/activity", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "viewer", res);
  if (!role) return;

  const logs = await db
    .select()
    .from(activityLogsTable)
    .where(eq(activityLogsTable.workspaceId, wsId))
    .orderBy(desc(activityLogsTable.createdAt))
    .limit(50);

  res.json(
    logs.map((a) => ({
      id: a.id,
      workspaceId: a.workspaceId,
      actorName: a.actorName,
      action: a.action,
      resourceType: a.resourceType,
      resourceId: a.resourceId ?? null,
      summary: a.summary,
      createdAt: a.createdAt.toISOString(),
    })),
  );
});

export default router;
