import { Router, type IRouter } from "express";
import { desc, eq, inArray } from "drizzle-orm";
import {
  db,
  workspacesTable,
  uploadedFilesTable,
  datasetsTable,
  documentChunksTable,
  analysesTable,
  savedChartsTable,
  conversationsTable,
  conversationMessagesTable,
  reportsTable,
} from "@workspace/db";
import {
  CreateConversationBody,
  SendConversationMessageBody,
  SummarizeDocumentBody,
  CompareDocumentsBody,
  CreateReportBody,
} from "@workspace/api-zod";
import {
  requireAuth,
  requireWorkspaceRole,
  logWorkspaceActivity,
  type AuthenticatedRequest,
} from "../lib/auth";
import {
  answerDatasetQuestion,
  answerDocumentQuestion,
  generateStructuredDocumentSummary,
  extractDocumentEntitiesAndDates,
} from "../lib/aiProvider";
import { generateReportFile } from "../lib/reportGenerator";
import type { DatasetProfile } from "../lib/analyticsEngine";
import { formatReport } from "./workspaces";

const router: IRouter = Router();

function parseIntId(raw: string | string[] | undefined): number | null {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (!val) return null;
  const n = parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

router.get("/workspaces/:workspaceId/conversations", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "viewer", res);
  if (!role) return;

  const convs = await db
    .select()
    .from(conversationsTable)
    .where(eq(conversationsTable.workspaceId, wsId))
    .orderBy(desc(conversationsTable.updatedAt));

  if (convs.length === 0) {
    res.json([]);
    return;
  }

  const msgs = await db
    .select({ conversationId: conversationMessagesTable.conversationId })
    .from(conversationMessagesTable)
    .where(inArray(conversationMessagesTable.conversationId, convs.map((c) => c.id)));

  const msgCounts = new Map<number, number>();
  for (const m of msgs) {
    msgCounts.set(m.conversationId, (msgCounts.get(m.conversationId) ?? 0) + 1);
  }

  res.json(
    convs.map((c) => ({
      id: c.id,
      workspaceId: c.workspaceId,
      title: c.title,
      mode: c.mode as "data" | "document" | "workspace",
      fileIds: c.fileIds ?? [],
      messageCount: msgCounts.get(c.id) ?? 0,
      updatedAt: c.updatedAt.toISOString(),
    })),
  );
});

router.post("/workspaces/:workspaceId/conversations", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "member", res);
  if (!role) return;

  const parsed = CreateConversationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid conversation input" });
    return;
  }

  const [conv] = await db
    .insert(conversationsTable)
    .values({
      workspaceId: wsId,
      createdByUserId: req.user!.id,
      title: parsed.data.title.trim(),
      mode: parsed.data.mode,
      fileIds: parsed.data.fileIds ?? [],
    })
    .returning();

  res.status(201).json({
    conversation: {
      id: conv.id,
      workspaceId: conv.workspaceId,
      title: conv.title,
      mode: conv.mode as "data" | "document" | "workspace",
      fileIds: conv.fileIds ?? [],
      messageCount: 0,
      updatedAt: conv.updatedAt.toISOString(),
    },
    messages: [],
  });
});

router.get("/conversations/:conversationId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const convId = parseIntId(req.params.conversationId);
  if (!convId) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }

  const [conv] = await db
    .select()
    .from(conversationsTable)
    .where(eq(conversationsTable.id, convId))
    .limit(1);

  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, conv.workspaceId, "viewer", res);
  if (!role) return;

  const msgs = await db
    .select()
    .from(conversationMessagesTable)
    .where(eq(conversationMessagesTable.conversationId, convId))
    .orderBy(conversationMessagesTable.createdAt);

  res.json({
    conversation: {
      id: conv.id,
      workspaceId: conv.workspaceId,
      title: conv.title,
      mode: conv.mode as "data" | "document" | "workspace",
      fileIds: conv.fileIds ?? [],
      messageCount: msgs.length,
      updatedAt: conv.updatedAt.toISOString(),
    },
    messages: msgs.map((m) => ({
      id: m.id,
      conversationId: m.conversationId,
      role: m.role as "user" | "assistant",
      content: m.content,
      calculationBasis: m.calculationBasis ?? null,
      uncertaintyNote: m.uncertaintyNote ?? null,
      isAiEnhanced: m.isAiEnhanced,
      citations: m.citations ?? [],
      computedTable: m.computedTable ?? [],
      chartSpec: m.chartSpec ?? null,
      createdAt: m.createdAt.toISOString(),
    })),
  });
});

router.delete("/conversations/:conversationId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const convId = parseIntId(req.params.conversationId);
  if (!convId) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }

  const [conv] = await db
    .select()
    .from(conversationsTable)
    .where(eq(conversationsTable.id, convId))
    .limit(1);

  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, conv.workspaceId, "member", res);
  if (!role) return;

  await db.delete(conversationsTable).where(eq(conversationsTable.id, convId));
  res.sendStatus(204);
});

router.post("/conversations/:conversationId/messages", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const convId = parseIntId(req.params.conversationId);
  if (!convId) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }

  const parsed = SendConversationMessageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Message content is required" });
    return;
  }

  const [conv] = await db
    .select()
    .from(conversationsTable)
    .where(eq(conversationsTable.id, convId))
    .limit(1);

  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, conv.workspaceId, "member", res);
  if (!role) return;

  const question = parsed.data.content.trim();
  const hasArabic = /[\u0600-\u06FF]/.test(question);
  const language: "en" | "ar" = parsed.data.language ?? (hasArabic ? "ar" : "en");

  // Save user message
  await db.insert(conversationMessagesTable).values({
    conversationId: convId,
    role: "user",
    content: question,
    isAiEnhanced: false,
    citations: [],
    computedTable: [],
  });

  // Resolve target files belonging strictly to this workspace
  const workspaceFiles = await db
    .select()
    .from(uploadedFilesTable)
    .where(eq(uploadedFilesTable.workspaceId, conv.workspaceId));

  const targetFiles =
    conv.fileIds && conv.fileIds.length > 0
      ? workspaceFiles.filter((f) => conv.fileIds.includes(f.id))
      : workspaceFiles;

  const datasetFile = targetFiles.find((f) => f.kind === "dataset");
  const documentFiles = targetFiles.filter((f) => f.kind === "document");

  let grounded;
  if ((conv.mode === "document" || (!datasetFile && documentFiles.length > 0)) && documentFiles.length > 0) {
    const docIds = documentFiles.map((d) => d.id);
    const fileMap = new Map(documentFiles.map((d) => [d.id, d.originalName]));
    const rawChunks = await db
      .select()
      .from(documentChunksTable)
      .where(inArray(documentChunksTable.fileId, docIds));

    grounded = await answerDocumentQuestion({
      question,
      language,
      chunks: rawChunks.map((c) => ({
        fileId: c.fileId,
        fileName: fileMap.get(c.fileId) ?? "Document",
        pageNumber: c.pageNumber,
        heading: c.heading,
        content: c.content,
      })),
    });
  } else if (datasetFile) {
    const [ds] = await db.select().from(datasetsTable).where(eq(datasetsTable.fileId, datasetFile.id)).limit(1);
    if (ds) {
      grounded = await answerDatasetQuestion({
        question,
        language,
        fileId: datasetFile.id,
        fileName: datasetFile.originalName,
        columns: ds.columns,
        rows: ds.rows,
        cachedProfile: ds.profile as unknown as DatasetProfile | null,
      });
    } else {
      grounded = {
        content:
          language === "ar"
            ? "لم يتم العثور على صفوف بيانات قابلة للتحليل في الملف المحدد."
            : "No tabular data rows were found for the selected dataset.",
        calculationBasis: null,
        uncertaintyNote: null,
        isAiEnhanced: false,
        citations: [],
        computedTable: [],
        chartSpec: null,
      };
    }
  } else {
    grounded = {
      content:
        language === "ar"
          ? "يرجى رفع ملف بيانات (CSV/Excel) أو مستند (PDF/DOCX) في مساحة العمل أولاً حتى يتمكن المحلل الذكي من حساب إجابات موثقة."
          : "Please upload a dataset (CSV/Excel) or document (PDF/DOCX) to this workspace first so BAYYINAH can compute grounded answers.",
      calculationBasis: null,
      uncertaintyNote: null,
      isAiEnhanced: false,
      citations: [],
      computedTable: [],
      chartSpec: null,
    };
  }

  const [assistantMsg] = await db
    .insert(conversationMessagesTable)
    .values({
      conversationId: convId,
      role: "assistant",
      content: grounded.content,
      calculationBasis: grounded.calculationBasis,
      uncertaintyNote: grounded.uncertaintyNote,
      isAiEnhanced: grounded.isAiEnhanced,
      citations: grounded.citations,
      computedTable: grounded.computedTable,
      chartSpec: grounded.chartSpec,
    })
    .returning();

  await db
    .update(conversationsTable)
    .set({ updatedAt: new Date() })
    .where(eq(conversationsTable.id, convId));

  res.status(201).json({
    id: assistantMsg.id,
    conversationId: assistantMsg.conversationId,
    role: "assistant",
    content: assistantMsg.content,
    calculationBasis: assistantMsg.calculationBasis ?? null,
    uncertaintyNote: assistantMsg.uncertaintyNote ?? null,
    isAiEnhanced: assistantMsg.isAiEnhanced,
    citations: assistantMsg.citations ?? [],
    computedTable: assistantMsg.computedTable ?? [],
    chartSpec: assistantMsg.chartSpec ?? null,
    createdAt: assistantMsg.createdAt.toISOString(),
  });
});

router.post("/files/:fileId/document-summary", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const fileId = parseIntId(req.params.fileId);
  if (!fileId) {
    res.status(400).json({ error: "Invalid file ID" });
    return;
  }

  const parsed = SummarizeDocumentBody.safeParse(req.body ?? {});
  const language: "en" | "ar" = parsed.success && parsed.data.language === "ar" ? "ar" : "en";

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

  if (fileRow.kind !== "document") {
    res.status(400).json({ error: "Document summarization is only available for PDF and DOCX files" });
    return;
  }

  const chunks = await db
    .select()
    .from(documentChunksTable)
    .where(eq(documentChunksTable.fileId, fileId))
    .orderBy(documentChunksTable.chunkIndex);

  const summary = await generateStructuredDocumentSummary({
    fileId: fileRow.id,
    fileName: fileRow.originalName,
    pageCount: fileRow.pageCount ?? 1,
    wordCount: fileRow.wordCount ?? 0,
    language,
    chunks: chunks.map((c) => ({
      pageNumber: c.pageNumber,
      heading: c.heading,
      content: c.content,
    })),
  });

  res.json(summary);
});

router.post("/documents/compare", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const parsed = CompareDocumentsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please select at least 2 documents to compare" });
    return;
  }

  const files = await db
    .select()
    .from(uploadedFilesTable)
    .where(inArray(uploadedFilesTable.id, parsed.data.fileIds));

  if (files.length < 2) {
    res.status(404).json({ error: "Could not find all selected documents" });
    return;
  }

  // Enforce workspace authorization on EVERY requested document
  for (const f of files) {
    const role = await requireWorkspaceRole(req.user!.id, f.workspaceId, "viewer", res);
    if (!role) return;
  }

  const chunks = await db
    .select()
    .from(documentChunksTable)
    .where(inArray(documentChunksTable.fileId, files.map((f) => f.id)));

  const perDoc = files.map((f) => {
    const docChunks = chunks.filter((c) => c.fileId === f.id);
    const { entities, dates } = extractDocumentEntitiesAndDates(docChunks);
    const terms = new Set(
      docChunks
        .map((c) => c.content.toLowerCase())
        .join(" ")
        .split(/\W+/)
        .filter((w) => w.length > 4),
    );
    return { file: f, docChunks, entities, dates, terms };
  });

  const sharedTerms = [...perDoc[0].terms].filter((t) => perDoc.slice(1).every((d) => d.terms.has(t)));
  const sharedEntities = perDoc[0].entities.filter((e) =>
    perDoc.slice(1).some((d) => d.entities.includes(e)),
  );

  const similarities: string[] = [
    `Shared domain vocabulary overlap: ${sharedTerms.length} recurring terms (${sharedTerms.slice(0, 8).join(", ") || "general terms"}).`,
    ...(sharedEntities.length > 0
      ? [`Common referenced entities/figures: ${sharedEntities.slice(0, 6).join(", ")}.`]
      : ["No identical named entities/figures repeated across all selected documents."]),
  ];

  const differences = perDoc.map(
    (d) =>
      `"${d.file.originalName}": ${d.file.pageCount ?? 1} page(s), ${d.file.wordCount ?? 0} words, ${d.entities.length} extracted entities, dates: ${d.dates.slice(0, 4).join(", ") || "none detected"}.`,
  );

  const citations = perDoc.flatMap((d) =>
    d.docChunks.slice(0, 2).map((c) => ({
      fileId: d.file.id,
      fileName: d.file.originalName,
      pageNumber: c.pageNumber,
      section: c.heading,
      excerpt: c.content.slice(0, 200) + (c.content.length > 200 ? "..." : ""),
    })),
  );

  res.json({
    summary: `Compared ${files.length} documents (${files.map((f) => f.originalName).join(" vs ")}). Identified ${sharedTerms.length} overlapping key terms and structural differences in scope and dates.`,
    similarities,
    differences,
    citations,
  });
});

router.get("/workspaces/:workspaceId/reports", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "viewer", res);
  if (!role) return;

  const list = await db
    .select()
    .from(reportsTable)
    .where(eq(reportsTable.workspaceId, wsId))
    .orderBy(desc(reportsTable.createdAt));

  res.json(list.map(formatReport));
});

router.post("/workspaces/:workspaceId/reports", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const wsId = parseIntId(req.params.workspaceId);
  if (!wsId) {
    res.status(400).json({ error: "Invalid workspace ID" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, wsId, "member", res);
  if (!role) return;

  const parsed = CreateReportBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid report configuration" });
    return;
  }

  const [ws] = await db.select().from(workspacesTable).where(eq(workspacesTable.id, wsId)).limit(1);
  if (!ws) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }

  const [wsFiles, wsAnalyses, wsCharts] = await Promise.all([
    db.select().from(uploadedFilesTable).where(eq(uploadedFilesTable.workspaceId, wsId)),
    db.select().from(analysesTable).where(eq(analysesTable.workspaceId, wsId)),
    db.select().from(savedChartsTable).where(eq(savedChartsTable.workspaceId, wsId)),
  ]);

  const selectedFiles = parsed.data.fileIds?.length
    ? wsFiles.filter((f) => parsed.data.fileIds!.includes(f.id))
    : wsFiles;
  const selectedAnalyses = parsed.data.analysisIds?.length
    ? wsAnalyses.filter((a) => parsed.data.analysisIds!.includes(a.id))
    : wsAnalyses.slice(0, 5);
  const selectedCharts = parsed.data.chartIds?.length
    ? wsCharts.filter((c) => parsed.data.chartIds!.includes(c.id))
    : wsCharts.slice(0, 3);

  const findings: string[] = [];
  const metrics: Array<{ label: string; value: string }> = [
    { label: "Source Files Included", value: String(selectedFiles.length) },
    { label: "Analyses Synthesized", value: String(selectedAnalyses.length) },
    { label: "Saved Charts Included", value: String(selectedCharts.length) },
  ];
  const tables: Array<{ title: string; columns: string[]; rows: Record<string, unknown>[] }> = [];

  for (const a of selectedAnalyses) {
    findings.push(...(a.findings ?? []));
    for (const m of (a.metrics ?? []).slice(0, 2)) {
      metrics.push({ label: `${a.title.slice(0, 26)} — ${m.label}`, value: m.value });
    }
    if (a.resultRows && a.resultRows.length > 0) {
      const cols = Object.keys(a.resultRows[0]);
      tables.push({ title: a.title, columns: cols, rows: a.resultRows });
    }
  }

  for (const ch of selectedCharts) {
    if (ch.data && ch.data.length > 0) {
      tables.push({
        title: `Chart Data: ${ch.title}`,
        columns: Object.keys(ch.data[0]),
        rows: ch.data,
      });
    }
  }

  if (findings.length === 0) {
    findings.push(
      `Workspace "${ws.name}" currently contains ${selectedFiles.length} source file(s). Run statistical analyses on datasets to enrich findings.`,
    );
  }

  const executiveSummary =
    selectedAnalyses.length > 0
      ? selectedAnalyses.map((a) => a.summary).join(" ")
      : `Analytical report for workspace "${ws.name}" covering ${selectedFiles.length} source file(s) and ${selectedCharts.length} visualization(s).`;

  const generated = await generateReportFile({
    title: parsed.data.title.trim(),
    language: parsed.data.language,
    format: parsed.data.format,
    style: parsed.data.style,
    workspaceName: ws.name,
    includedSections: parsed.data.includedSections,
    executiveSummary,
    findings,
    metrics,
    tables,
    methodology:
      selectedAnalyses.map((a) => `${a.title}: ${a.methodology}`).join(" | ") ||
      "Direct computational aggregation and dataset profiling via BAYYINAH Analytics Engine.",
    limitations:
      selectedAnalyses.map((a) => a.limitations).join(" ") ||
      "Report reflects uploaded workspace data at the time of generation.",
    sources: selectedFiles.map((f) => `${f.originalName} (${f.fileType.toUpperCase()}${f.isDemo ? " — Demonstration Data" : ""})`),
    customNotes: parsed.data.customNotes,
  });

  const [saved] = await db
    .insert(reportsTable)
    .values({
      workspaceId: wsId,
      createdByUserId: req.user!.id,
      title: parsed.data.title.trim(),
      language: parsed.data.language,
      format: parsed.data.format,
      style: parsed.data.style,
      includedSections: parsed.data.includedSections,
      status: "ready",
      executiveSummary,
      fileSizeBytes: generated.buffer.length,
      contentBase64: generated.buffer.toString("base64"),
    })
    .returning();

  await logWorkspaceActivity({
    workspaceId: wsId,
    actorUserId: req.user!.id,
    actorName: req.user!.fullName,
    action: "generate_report",
    resourceType: "report",
    resourceId: saved.id,
    summary: `Generated ${saved.format.toUpperCase()} report "${saved.title}" (${generated.buffer.length} bytes).`,
  });

  res.status(201).json(formatReport(saved));
});

router.get("/reports/:reportId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const reportId = parseIntId(req.params.reportId);
  if (!reportId) {
    res.status(400).json({ error: "Invalid report ID" });
    return;
  }

  const [r] = await db.select().from(reportsTable).where(eq(reportsTable.id, reportId)).limit(1);
  if (!r) {
    res.status(404).json({ error: "Report not found" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, r.workspaceId, "viewer", res);
  if (!role) return;

  res.json(formatReport(r));
});

router.get("/reports/:reportId/download", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const reportId = parseIntId(req.params.reportId);
  if (!reportId) {
    res.status(400).json({ error: "Invalid report ID" });
    return;
  }

  const [r] = await db.select().from(reportsTable).where(eq(reportsTable.id, reportId)).limit(1);
  if (!r) {
    res.status(404).json({ error: "Report not found" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, r.workspaceId, "viewer", res);
  if (!role) return;

  const buffer = Buffer.from(r.contentBase64, "base64");
  const mimeMap: Record<string, string> = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  };
  const safeBase = r.title.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 60) || "bayyinah_report";
  res.setHeader("Content-Type", mimeMap[r.format] || "application/octet-stream");
  res.setHeader("Content-Disposition", `attachment; filename="${safeBase}.${r.format}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(buffer);
});

router.delete("/reports/:reportId", requireAuth, async (req: AuthenticatedRequest, res): Promise<void> => {
  const reportId = parseIntId(req.params.reportId);
  if (!reportId) {
    res.status(400).json({ error: "Invalid report ID" });
    return;
  }

  const [r] = await db.select().from(reportsTable).where(eq(reportsTable.id, reportId)).limit(1);
  if (!r) {
    res.status(404).json({ error: "Report not found" });
    return;
  }
  const role = await requireWorkspaceRole(req.user!.id, r.workspaceId, "member", res);
  if (!role) return;

  await db.delete(reportsTable).where(eq(reportsTable.id, reportId));
  res.sendStatus(204);
});

export default router;
