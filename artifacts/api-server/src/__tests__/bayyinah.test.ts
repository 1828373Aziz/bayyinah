import { afterAll, describe, it, expect } from "vitest";
import request from "supertest";
import app from "../app";
import { db, usersTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import {
  computeDatasetProfile,
  exploreDatasetRows,
  runAdvancedDatasetAnalysis,
} from "../lib/analyticsEngine";
import { parseUploadedFile } from "../lib/fileParser";
import { generateReportFile } from "../lib/reportGenerator";
import { buildDemoStrategyDocxBuffer, DEMO_SALES_CSV } from "../lib/demoData";

describe("BAYYINAH Data Intelligence Engine", () => {
  const sampleRows = [
    { Date: "2025-01-01", Region: "Riyadh", Revenue: 100, Cost: 40 },
    { Date: "2025-02-01", Region: "Riyadh", Revenue: 120, Cost: 45 },
    { Date: "2025-03-01", Region: "Jeddah", Revenue: 90, Cost: 35 },
    { Date: "2025-04-01", Region: "Jeddah", Revenue: 110, Cost: 42 },
    { Date: "2025-05-01", Region: "Riyadh", Revenue: 130, Cost: 50 },
    { Date: "2025-05-01", Region: "Riyadh", Revenue: 130, Cost: 50 }, // exact duplicate
    { Date: "2025-06-01", Region: "Dammam", Revenue: 950, Cost: 60 }, // statistical outlier
    { Date: "2025-07-01", Region: "Dammam", Revenue: null, Cost: 38 }, // missing value
  ];
  const columns = ["Date", "Region", "Revenue", "Cost"];

  it("computes accurate descriptive statistics, duplicates, missing values, and outliers", () => {
    const profile = computeDatasetProfile(1, "sales.csv", columns, sampleRows);
    expect(profile.rowCount).toBe(8);
    expect(profile.columnCount).toBe(4);
    expect(profile.duplicateRows).toBe(1);
    expect(profile.missingCells).toBe(1);

    const rev = profile.columns.find((c) => c.name === "Revenue")!;
    expect(rev.inferredType).toBe("number");
    expect(rev.missingCount).toBe(1);
    expect(rev.min).toBe(90);
    expect(rev.max).toBe(950);
    expect(rev.outliersCount).toBeGreaterThanOrEqual(1);
  });

  it("performs real grouping, filtering, and aggregation", () => {
    const res = exploreDatasetRows(columns, sampleRows, {
      groupBy: "Region",
      metricColumn: "Revenue",
      aggregation: "sum",
      sortDir: "desc",
    });
    expect(res.rows.length).toBe(3);
    const riyadh = res.rows.find((r) => r.Region === "Riyadh");
    expect(riyadh?.sum_Revenue).toBe(480);
  });

  it("refuses forecasting when dataset has fewer than 4 chronological periods", () => {
    const smallRows = [
      { Date: "2025-01-01", Revenue: 100 },
      { Date: "2025-02-01", Revenue: 120 },
    ];
    const smallProfile = computeDatasetProfile(2, "small.csv", ["Date", "Revenue"], smallRows);
    const res = runAdvancedDatasetAnalysis(["Date", "Revenue"], smallRows, smallProfile, {
      analysisType: "forecast",
      targetColumn: "Revenue",
      dateColumn: "Date",
    });
    expect(res.status).toBe("insufficient_data");
  });
});

describe("BAYYINAH File Parsers & Report Exporters", () => {
  it("parses CSV and DOCX files with page chunks", async () => {
    const csvParsed = await parseUploadedFile(Buffer.from(DEMO_SALES_CSV, "utf-8"), "csv");
    expect(csvParsed.kind).toBe("dataset");
    if (csvParsed.kind === "dataset") {
      expect(csvParsed.rows.length).toBe(18);
      expect(csvParsed.columns).toContain("Revenue_SAR");
    }

    const docxBuf = await buildDemoStrategyDocxBuffer();
    const docParsed = await parseUploadedFile(docxBuf, "docx");
    expect(docParsed.kind).toBe("document");
    if (docParsed.kind === "document") {
      expect(docParsed.chunks.length).toBeGreaterThan(0);
      expect(docParsed.chunks[0].pageNumber).toBe(1);
    }
  });

  it("generates valid non-empty PDF, DOCX, and PPTX binary exports", async () => {
    const basePayload = {
      title: "BAYYINAH Automated Verification Report",
      language: "en" as const,
      style: "executive" as const,
      workspaceName: "QA Workspace",
      includedSections: ["executive_summary", "key_findings", "data_overview", "methodology", "limitations", "sources"],
      executiveSummary: "Verified statistical summary from actual test dataset.",
      findings: ["Riyadh led regional revenue at 480.", "One statistical outlier detected."],
      metrics: [{ label: "Total Rows", value: "8" }],
      tables: [{ title: "Regional Breakdown", columns: ["Region", "Revenue"], rows: [{ Region: "Riyadh", Revenue: 480 }] }],
      methodology: "Exact summation and Tukey IQR outlier scan.",
      limitations: "Synthetic test dataset.",
      sources: ["sales.csv"],
    };

    const pdf = await generateReportFile({ ...basePayload, format: "pdf" });
    expect(pdf.buffer.subarray(0, 4).toString("ascii")).toBe("%PDF");
    expect(pdf.buffer.length).toBeGreaterThan(500);

    const docx = await generateReportFile({ ...basePayload, format: "docx" });
    expect(docx.buffer.subarray(0, 2).toString("ascii")).toBe("PK"); // ZIP/OOXML magic bytes
    expect(docx.buffer.length).toBeGreaterThan(1000);

    const pptx = await generateReportFile({ ...basePayload, format: "pptx" });
    expect(pptx.buffer.subarray(0, 2).toString("ascii")).toBe("PK"); // ZIP/OOXML magic bytes
    expect(pptx.buffer.length).toBeGreaterThan(2000);
  });
});

describe("BAYYINAH API Integration (Auth, Workspace Isolation, Files, Analytics, Reports)", () => {
  const uniqueSuffix = Date.now();
  const userA = {
    email: `qa_owner_${uniqueSuffix}@bayyinah.test`,
    password: "SecurePassword123!",
    fullName: "QA Owner",
  };
  const userB = {
    email: `qa_outsider_${uniqueSuffix}@bayyinah.test`,
    password: "SecurePassword123!",
    fullName: "QA Outsider",
  };

  afterAll(async () => {
    await db.delete(usersTable).where(inArray(usersTable.email, [userA.email, userB.email]));
  });

  it("enforces authentication, registration, workspace isolation, and end-to-end analytics + report export", async () => {
    // Protected route rejects unauthenticated access
    const unauthRes = await request(app).get("/api/auth/me");
    expect(unauthRes.status).toBe(401);

    // Register User A & User B
    const agentA = request.agent(app);
    const regA = await agentA.post("/api/auth/register").send(userA);
    expect(regA.status).toBe(201);
    expect(regA.body.user.email).toBe(userA.email);

    // Reject invalid login credentials
    const badLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: userA.email, password: "WrongPassword!" });
    expect(badLogin.status).toBe(401);

    const agentB = request.agent(app);
    const regB = await agentB.post("/api/auth/register").send(userB);
    expect(regB.status).toBe(201);

    // User A creates a Team Workspace
    const wsRes = await agentA
      .post("/api/workspaces")
      .send({ name: "Q4 Boardroom Team", type: "team", description: "Isolated test workspace" });
    expect(wsRes.status).toBe(201);
    const wsId = wsRes.body.id;

    // User B MUST be blocked from accessing User A's workspace (403)
    const forbiddenWs = await agentB.get(`/api/workspaces/${wsId}`);
    expect(forbiddenWs.status).toBe(403);

    // User A uploads a CSV dataset
    const uploadRes = await agentA.post(`/api/workspaces/${wsId}/files/upload`).send({
      originalName: "quarterly_sales.csv",
      contentBase64: Buffer.from(DEMO_SALES_CSV, "utf-8").toString("base64"),
    });
    expect(uploadRes.status).toBe(201);
    const fileId = uploadRes.body.id;

    // User B MUST be blocked from downloading or profiling User A's file (403)
    const forbiddenFile = await agentB.get(`/api/files/${fileId}/profile`);
    expect(forbiddenFile.status).toBe(403);

    // Reject invalid file extension
    const badFile = await agentA.post(`/api/workspaces/${wsId}/files/upload`).send({
      originalName: "script.exe",
      contentBase64: Buffer.from("MZ", "utf-8").toString("base64"),
    });
    expect(badFile.status).toBe(400);

    // User A profiles dataset & runs statistical summary
    const profileRes = await agentA.get(`/api/files/${fileId}/profile`);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.rowCount).toBe(18);

    const analysisRes = await agentA.post(`/api/files/${fileId}/analyze`).send({
      analysisType: "summary",
      targetColumn: "Revenue_SAR",
      groupColumn: "Region",
    });
    expect(analysisRes.status).toBe(201);
    expect(analysisRes.body.status).toBe("completed");

    // User A generates and downloads a real PDF report
    const reportRes = await agentA.post(`/api/workspaces/${wsId}/reports`).send({
      title: "Q4 Verified Sales Report",
      language: "en",
      format: "pdf",
      style: "executive",
      includedSections: ["executive_summary", "key_findings", "data_overview", "sources"],
      fileIds: [fileId],
      analysisIds: [analysisRes.body.id],
    });
    expect(reportRes.status).toBe(201);

    const downloadRes = await agentA.get(`/api/reports/${reportRes.body.id}/download`);
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers["content-type"]).toContain("application/pdf");
  });
});
