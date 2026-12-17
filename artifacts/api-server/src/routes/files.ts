import { Router, type IRouter } from "express";
import { desc, eq } from "drizzle-orm";
import {
  db,
  uploadedFilesTable,
  datasetsTable,
  documentChunksTable,
  analysesTable,
  savedChartsTable,
} from "@workspace/db";
import {
  UploadWorkspaceFileBody,
  ReprocessFileBody,
  ExploreDatasetBody,
  RunAdvancedAnalysisBody,
  CreateSavedChartBody,
} from "@workspace/api-zod";
import {
  requireAuth,
  requireWorkspaceRole,
  logWorkspaceActivity,
  type AuthenticatedRequest,
} from "../lib/auth";
import {
  detectFileType,
  getDefaultMimeType,
  parseUploadedFile,
  MAX_FILE_SIZE_BYTES,
} from "../lib/fileParser";
import {
  computeDatasetProfile,
  exploreDatasetRows,
  runAdvancedDatasetAnalysis,
  type DatasetProfile,
} from "../lib/analyticsEngine";
import { formatUploadedFile, formatAnalysis } from "./workspaces";

const router: IRouter = Router();

function parseIntId(raw: string | string[] | undefined): number | null {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (!val) return null;
  const n = parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

router.get("/workspaces/:workspaceId/files", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "viewer", res);
  if (!role) return;

  const files = await db
    .select()
    .from(uploadedFilesTable)
    .where(eq(uploadedFilesTable.workspaceId, wsId))
    .orderBy(desc(uploadedFilesTable.createdAt));

  res.json(files.map(formatUploadedFile));
});

router.post("/workspaces/:workspaceId/files/upload", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "member", res);
  if (!role) return;

  const parsed = UploadWorkspaceFileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid file upload payload" });
    return;
  }

  const originalName = parsed.data.originalName.trim();
  const fileType = detectFileType(originalName);
  if (!fileType) {
    res.status(400).json({
      error: "Unsupported file format. Supported types: CSV, XLSX, XLS, PDF, DOCX.",
    });
    return;
  }

  const base64Clean = parsed.data.contentBase64.includes(",")
    ? parsed.data.contentBase64.split(",").pop() || ""
    : parsed.data.contentBase64;

  let buffer: Buffer;
  try {
    buffer = Buffer.from(base64Clean, "base64");
  } catch {
    res.status(400).json({ error: "Invalid file encoding" });
    return;
  }

  if (buffer.length === 0) {
    res.status(400).json({ error: "Uploaded file is empty" });
    return;
  }
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    res.status(400).json({ error: "File exceeds the 15 MB maximum upload limit" });
    return;
  }

  let parsedFile;
  try {
    parsedFile = await parseUploadedFile(buffer, fileType);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not parse uploaded file";
    res.status(400).json({ error: msg });
    return;
  }

  const mimeType = parsed.data.mimeType || getDefaultMimeType(fileType);

  const [fileRow] = await db
    .insert(uploadedFilesTable)
    .values({
      workspaceId: wsId,
      projectId: parsed.data.projectId ?? null,
      uploadedByUserId: req.user!.id,
      originalName,
      fileType,
      kind: parsedFile.kind,
      mimeType,
      sizeBytes: buffer.length,
      rawContentBase64: base64Clean,
      status: "ready",
      rowCount: parsedFile.kind === "dataset" ? parsedFile.rows.length : null,
      columnCount: parsedFile.kind === "dataset" ? parsedFile.columns.length : null,
      pageCount: parsedFile.kind === "document" ? parsedFile.pageCount : null,
      wordCount: parsedFile.kind === "document" ? parsedFile.wordCount : null,
      activeSheet: parsedFile.kind === "dataset" ? parsedFile.activeSheet : null,
      sheetNames: parsedFile.kind === "dataset" ? parsedFile.sheetNames : [],
      isDemo: false,
    })
    .returning();

  if (parsedFile.kind === "dataset") {
    const profile = computeDatasetProfile(fileRow.id, fileRow.originalName, parsedFile.columns, parsedFile.rows);
    await db.insert(datasetsTable).values({
      fileId: fileRow.id,
      columns: parsedFile.columns,
      rows: parsedFile.rows,
      profile: profile as unknown as Record<string, unknown>,
    });
  } else if (parsedFile.chunks.length > 0) {
    await db.insert(documentChunksTable).values(
      parsedFile.chunks.map((c) => ({
        fileId: fileRow.id,
        chunkIndex: c.chunkIndex,
        pageNumber: c.pageNumber,
        heading: c.heading,
        content: c.content,
      })),
    );
  }

  await logWorkspaceActivity({
    workspaceId: wsId,
    actorUserId: req.user!.id,
    actorName: req.user!.fullName,
    action: "upload_file",
    resourceType: "file",
    resourceId: fileRow.id,
    summary: `Uploaded and processed "${fileRow.originalName}" (${fileType.toUpperCase()}).`,
  });

  res.status(201).json(formatUploadedFile(fileRow));
});

router.get("/files/:fileId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const fileId = parseIntId(req.params.fileId);
  if (!fileId) {
    res.status(400).json({ error: "Invalid file ID" });
    return;
  }

  const [fileRow] = await db
    .select()
    .from(uploadedFilesTable)
    .where(eq(uploadedFilesTable.id, fileId))
    .limit(1);

  if (!fileRow) {
    res.status(404).json({ error: "File not found" });
    return;
  }

  const role = await requireWorkspaceRole(req.user!.id, fileRow.workspaceId, "viewer", res);
  if (!role) return;

  if (fileRow.kind === "dataset") {
    const [ds] = await db.select().from(datasetsTable).where(eq(datasetsTable.fileId, fileId)).limit(1);
    res.json({
      file: formatUploadedFile(fileRow),
      columns: ds?.columns ?? [],
      previewRows: (ds?.rows ?? []).slice(0, 100),
      documentChunks: [],
      wordCount: null,
      downloadUrl: `/api/files/${fileRow.id}/download`,
    });
    return;
  }

  const chunks = await db
    .select()
    .from(documentChunksTable)
    .where(eq(documentChunksTable.fileId, fileId))
    .orderBy(documentChunksTable.chunkIndex);

  res.json({
    file: formatUploadedFile(fileRow),
    columns: [],
    previewRows: [],
    documentChunks: chunks.map((c) => ({
      chunkIndex: c.chunkIndex,
      pageNumber: c.pageNumber,
      heading: c.heading ?? null,
      text: c.content,
    })),
    wordCount: fileRow.wordCount ?? null,
    downloadUrl: `/api/files/${fileRow.id}/download`,
  });
});

router.get("/files/:fileId/download", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const fileId = parseIntId(req.params.fileId);
  if (!fileId) {
    res.status(400).json({ error: "Invalid file ID" });
    return;
  }

  const [fileRow] = await db
    .select()
    .from(uploadedFilesTable)
    .where(eq(uploadedFilesTable.id, fileId))
    .limit(1);

  if (!fileRow) {
    res.status(404).json({ error: "File not found" });
    return;
  }

  const role = await requireWorkspaceRole(req.user!.id, fileRow.workspaceId, "viewer", res);
  if (!role) return;

  const buffer = Buffer.from(fileRow.rawContentBase64, "base64");
  const safeName = fileRow.originalName.replace(/["\r\n]/g, "_");
  res.setHeader("Content-Type", fileRow.mimeType);
  res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(buffer);
});

router.delete("/files/:fileId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const fileId = parseIntId(req.params.fileId);
  if (!fileId) {
    res.status(400).json({ error: "Invalid file ID" });
    return;
  }

  const [fileRow] = await db
    .select()
    .from(uploadedFilesTable)
    .where(eq(uploadedFilesTable.id, fileId))
    .limit(1);

  if (!fileRow) {
    res.status(404).json({ error: "File not found" });
    return;
  }

  const role = await requireWorkspaceRole(req.user!.id, fileRow.workspaceId, "member", res);
  if (!role) return;

  await db.delete(uploadedFilesTable).where(eq(uploadedFilesTable.id, fileId));
  await logWorkspaceActivity({
    workspaceId: fileRow.workspaceId,
    actorUserId: req.user!.id,
    actorName: req.user!.fullName,
    action: "delete_file",
    resourceType: "file",
    resourceId: fileId,
    summary: `Deleted file "${fileRow.originalName}".`,
  });

  res.sendStatus(204);
});

router.post("/files/:fileId/reprocess", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const fileId = parseIntId(req.params.fileId);
  if (!fileId) {
    res.status(400).json({ error: "Invalid file ID" });
    return;
  }
  const parsedBody = ReprocessFileBody.safeParse(req.body ?? {});
  const sheetName = parsedBody.success ? parsedBody.data.sheetName : undefined;

  const [fileRow] = await db
    .select()
    .from(uploadedFilesTable)
    .where(eq(uploadedFilesTable.id, fileId))
    .limit(1);

  if (!fileRow) {
    res.status(404).json({ error: "File not found" });
    return;
  }

  const role = await requireWorkspaceRole(req.user!.id, fileRow.workspaceId, "member", res);
  if (!role) return;

  const buffer = Buffer.from(fileRow.rawContentBase64, "base64");
  const reParsed = await parseUploadedFile(
    buffer,
    fileRow.fileType as "csv" | "xlsx" | "xls" | "pdf" | "docx",
    sheetName,
  );

  if (reParsed.kind === "dataset") {
    const profile = computeDatasetProfile(fileRow.id, fileRow.originalName, reParsed.columns, reParsed.rows);
    const [updatedFile] = await db
      .update(uploadedFilesTable)
      .set({
        rowCount: reParsed.rows.length,
        columnCount: reParsed.columns.length,
        activeSheet: reParsed.activeSheet,
        sheetNames: reParsed.sheetNames,
        status: "ready",
        errorMessage: null,
      })
      .where(eq(uploadedFilesTable.id, fileId))
      .returning();

    await db
      .update(datasetsTable)
      .set({
        columns: reParsed.columns,
        rows: reParsed.rows,
        profile: profile as unknown as Record<string, unknown>,
      })
      .where(eq(datasetsTable.fileId, fileId));

    res.json({
      file: formatUploadedFile(updatedFile),
      columns: reParsed.columns,
      previewRows: reParsed.rows.slice(0, 100),
      documentChunks: [],
      wordCount: null,
      downloadUrl: `/api/files/${updatedFile.id}/download`,
    });
    return;
  }

  res.status(400).json({ error: "Sheet reprocessing applies to spreadsheet datasets only" });
});

router.get("/files/:fileId/profile", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const fileId = parseIntId(req.params.fileId);
  if (!fileId) {
    res.status(400).json({ error: "Invalid file ID" });
    return;
  }

  const [fileRow] = await db
    .select()
    .from(uploadedFilesTable)
    .where(eq(uploadedFilesTable.id, fileId))
    .limit(1);

  if (!fileRow) {
    res.status(404).json({ error: "File not found" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, fileRow.workspaceId, "viewer", res);
  if (!role) return;

  if (fileRow.kind !== "dataset") {
    res.status(400).json({ error: "Dataset profiling is only available for CSV and Excel files" });
    return;
  }

  const [ds] = await db.select().from(datasetsTable).where(eq(datasetsTable.fileId, fileId)).limit(1);
  if (!ds) {
    res.status(404).json({ error: "Parsed dataset not found" });
    return;
  }

  const profile =
    (ds.profile as unknown as DatasetProfile | null) ??
    computeDatasetProfile(fileRow.id, fileRow.originalName, ds.columns, ds.rows);
  res.json(profile);
});

router.post("/files/:fileId/explore", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const fileId = parseIntId(req.params.fileId);
  if (!fileId) {
    res.status(400).json({ error: "Invalid file ID" });
    return;
  }

  const parsed = ExploreDatasetBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid exploration parameters" });
    return;
  }

  const [fileRow] = await db
    .select()
    .from(uploadedFilesTable)
    .where(eq(uploadedFilesTable.id, fileId))
    .limit(1);

  if (!fileRow) {
    res.status(404).json({ error: "File not found" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, fileRow.workspaceId, "viewer", res);
  if (!role) return;

  const [ds] = await db.select().from(datasetsTable).where(eq(datasetsTable.fileId, fileId)).limit(1);
  if (!ds) {
    res.status(400).json({ error: "Dataset not available for exploration" });
    return;
  }

  const result = exploreDatasetRows(ds.columns, ds.rows, parsed.data);
  res.json(result);
});

router.post("/files/:fileId/analyze", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const fileId = parseIntId(req.params.fileId);
  if (!fileId) {
    res.status(400).json({ error: "Invalid file ID" });
    return;
  }

  const parsed = RunAdvancedAnalysisBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid analysis input" });
    return;
  }

  const [fileRow] = await db
    .select()
    .from(uploadedFilesTable)
    .where(eq(uploadedFilesTable.id, fileId))
    .limit(1);

  if (!fileRow) {
    res.status(404).json({ error: "File not found" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, fileRow.workspaceId, "member", res);
  if (!role) return;

  const [ds] = await db.select().from(datasetsTable).where(eq(datasetsTable.fileId, fileId)).limit(1);
  if (!ds) {
    res.status(400).json({ error: "Dataset not available for statistical analysis" });
    return;
  }

  const profile =
    (ds.profile as unknown as DatasetProfile | null) ??
    computeDatasetProfile(fileRow.id, fileRow.originalName, ds.columns, ds.rows);

  const computed = runAdvancedDatasetAnalysis(ds.columns, ds.rows, profile, parsed.data);

  const [saved] = await db
    .insert(analysesTable)
    .values({
      workspaceId: fileRow.workspaceId,
      fileId: fileRow.id,
      fileName: fileRow.originalName,
      createdByUserId: req.user!.id,
      title: computed.title,
      analysisType: computed.analysisType,
      status: computed.status,
      summary: computed.summary,
      findings: computed.findings,
      metrics: computed.metrics,
      resultRows: computed.resultRows,
      chartSpec: computed.chartSpec,
      methodology: computed.methodology,
      limitations: computed.limitations,
    })
    .returning();

  await logWorkspaceActivity({
    workspaceId: fileRow.workspaceId,
    actorUserId: req.user!.id,
    actorName: req.user!.fullName,
    action: "run_analysis",
    resourceType: "analysis",
    resourceId: saved.id,
    summary: `Ran ${saved.analysisType} analysis "${saved.title}" on ${fileRow.originalName}.`,
  });

  res.status(201).json(formatAnalysis(saved));
});

router.get("/workspaces/:workspaceId/analyses", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "viewer", res);
  if (!role) return;

  const list = await db
    .select()
    .from(analysesTable)
    .where(eq(analysesTable.workspaceId, wsId))
    .orderBy(desc(analysesTable.createdAt));

  res.json(list.map(formatAnalysis));
});

router.get("/analyses/:analysisId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const analysisId = parseIntId(req.params.analysisId);
  if (!analysisId) {
    res.status(400).json({ error: "Invalid analysis ID" });
    return;
  }

  const [item] = await db.select().from(analysesTable).where(eq(analysesTable.id, analysisId)).limit(1);
  if (!item) {
    res.status(404).json({ error: "Analysis not found" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, item.workspaceId, "viewer", res);
  if (!role) return;

  res.json(formatAnalysis(item));
});

router.delete("/analyses/:analysisId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const analysisId = parseIntId(req.params.analysisId);
  if (!analysisId) {
    res.status(400).json({ error: "Invalid analysis ID" });
    return;
  }

  const [item] = await db.select().from(analysesTable).where(eq(analysesTable.id, analysisId)).limit(1);
  if (!item) {
    res.status(404).json({ error: "Analysis not found" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, item.workspaceId, "member", res);
  if (!role) return;

  await db.delete(analysesTable).where(eq(analysesTable.id, analysisId));
  res.sendStatus(204);
});

router.get("/workspaces/:workspaceId/charts", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "viewer", res);
  if (!role) return;

  const charts = await db
    .select()
    .from(savedChartsTable)
    .where(eq(savedChartsTable.workspaceId, wsId))
    .orderBy(desc(savedChartsTable.createdAt));

  res.json(
    charts.map((c) => ({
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
  );
});

router.post("/workspaces/:workspaceId/charts", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "member", res);
  if (!role) return;

  const parsed = CreateSavedChartBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid chart configuration" });
    return;
  }

  const [fileRow] = await db
    .select()
    .from(uploadedFilesTable)
    .where(eq(uploadedFilesTable.id, parsed.data.fileId))
    .limit(1);

  if (!fileRow || fileRow.workspaceId !== wsId) {
    res.status(404).json({ error: "Source dataset not found in this workspace" });
    return;
  }

  const [ds] = await db.select().from(datasetsTable).where(eq(datasetsTable.fileId, fileRow.id)).limit(1);
  if (!ds) {
    res.status(400).json({ error: "Source dataset has no tabular rows" });
    return;
  }

  let chartData: Record<string, unknown>[] = [];
  if (parsed.data.aggregation === "raw" || parsed.data.chartType === "scatter") {
    const exp = exploreDatasetRows(ds.columns, ds.rows, {
      filterColumn: parsed.data.filterColumn,
      filterOperator: "eq",
      filterValue: parsed.data.filterValue,
      limit: 100,
    });
    chartData = exp.rows.map((r) => ({
      [parsed.data.xColumn]: r[parsed.data.xColumn],
      [parsed.data.yColumn]: r[parsed.data.yColumn],
    }));
  } else {
    const exp = exploreDatasetRows(ds.columns, ds.rows, {
      groupBy: parsed.data.xColumn,
      metricColumn: parsed.data.yColumn,
      aggregation: parsed.data.aggregation,
      filterColumn: parsed.data.filterColumn,
      filterOperator: "eq",
      filterValue: parsed.data.filterValue,
      limit: 30,
    });
    const aggKey = parsed.data.aggregation === "count" ? "record_count" : `${parsed.data.aggregation}_${parsed.data.yColumn}`;
    chartData = exp.rows.map((r) => ({
      [parsed.data.xColumn]: r[parsed.data.xColumn],
      [parsed.data.yColumn]: r[aggKey] ?? r.record_count ?? 0,
    }));
  }

  const [saved] = await db
    .insert(savedChartsTable)
    .values({
      workspaceId: wsId,
      fileId: fileRow.id,
      createdByUserId: req.user!.id,
      title: parsed.data.title.trim(),
      chartType: parsed.data.chartType,
      xColumn: parsed.data.xColumn,
      yColumn: parsed.data.yColumn,
      aggregation: parsed.data.aggregation,
      filterColumn: parsed.data.filterColumn ?? null,
      filterValue: parsed.data.filterValue ?? null,
      data: chartData,
    })
    .returning();

  await logWorkspaceActivity({
    workspaceId: wsId,
    actorUserId: req.user!.id,
    actorName: req.user!.fullName,
    action: "save_chart",
    resourceType: "chart",
    resourceId: saved.id,
    summary: `Saved ${saved.chartType} visualization "${saved.title}".`,
  });

  res.status(201).json({
    id: saved.id,
    workspaceId: saved.workspaceId,
    fileId: saved.fileId,
    title: saved.title,
    chartType: saved.chartType,
    xColumn: saved.xColumn,
    yColumn: saved.yColumn,
    aggregation: saved.aggregation,
    filterColumn: saved.filterColumn ?? null,
    filterValue: saved.filterValue ?? null,
    data: saved.data ?? [],
    createdAt: saved.createdAt.toISOString(),
  });
});

router.delete("/charts/:chartId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const chartId = parseIntId(req.params.chartId);
  if (!chartId) {
    res.status(400).json({ error: "Invalid chart ID" });
    return;
  }

  const [chart] = await db.select().from(savedChartsTable).where(eq(savedChartsTable.id, chartId)).limit(1);
  if (!chart) {
    res.status(404).json({ error: "Chart not found" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, chart.workspaceId, "member", res);
  if (!role) return;

  await db.delete(savedChartsTable).where(eq(savedChartsTable.id, chartId));
  res.sendStatus(204);
});

export default router;
