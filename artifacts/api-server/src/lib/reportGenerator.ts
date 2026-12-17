import PDFDocument from "pdfkit";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
} from "docx";
import PptxGenJS from "pptxgenjs";

export interface ReportPayload {
  title: string;
  language: "en" | "ar";
  format: "pdf" | "docx" | "pptx";
  style: "executive" | "analytical" | "boardroom";
  workspaceName: string;
  includedSections: string[];
  executiveSummary: string;
  findings: string[];
  metrics: Array<{ label: string; value: string }>;
  tables: Array<{ title: string; columns: string[]; rows: Record<string, unknown>[] }>;
  methodology: string;
  limitations: string;
  sources: string[];
  customNotes?: string;
}

export async function generatePdfBuffer(payload: ReportPayload): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const accent = payload.style === "boardroom" ? "#0F4C5C" : payload.style === "analytical" ? "#1E3A5F" : "#115E59";

    // Header band
    doc.rect(0, 0, doc.page.width, 90).fill(accent);
    doc
      .fillColor("#FFFFFF")
      .fontSize(11)
      .text("BAYYINAH | DATA & DOCUMENT INTELLIGENCE REPORT", 50, 22);
    doc.fontSize(20).text(payload.title, 50, 42, { width: 495 });

    doc.moveDown(2.5);
    doc.fillColor("#334155").fontSize(10);
    doc.text(
      `Workspace: ${payload.workspaceName}   |   Style: ${payload.style.toUpperCase()}   |   Generated: ${new Date().toISOString().slice(0, 10)}`,
      50,
      108,
    );
    doc.moveTo(50, 126).lineTo(545, 126).strokeColor("#CBD5E1").stroke();
    doc.y = 140;

    const addHeading = (text: string) => {
      if (doc.y > 700) doc.addPage();
      doc.moveDown(0.7);
      doc.fillColor(accent).fontSize(14).text(text, 50);
      doc.moveDown(0.3);
      doc.fillColor("#1E293B").fontSize(10.5);
    };

    if (payload.includedSections.includes("executive_summary")) {
      addHeading("Executive Summary");
      doc.text(payload.executiveSummary, { align: "left", lineGap: 3 });
    }

    if (payload.metrics.length > 0) {
      addHeading("Key Computed Metrics");
      for (const m of payload.metrics.slice(0, 10)) {
        doc.text(`• ${m.label}: ${m.value}`, { indent: 10, lineGap: 2 });
      }
    }

    if (
      (payload.includedSections.includes("findings") ||
        payload.includedSections.includes("key_findings") ||
        payload.includedSections.includes("analyses")) &&
      payload.findings.length > 0
    ) {
      addHeading("Analytical Findings");
      payload.findings.slice(0, 15).forEach((f, idx) => {
        if (doc.y > 740) doc.addPage();
        doc.text(`${idx + 1}. ${f}`, { indent: 8, lineGap: 3 });
      });
    }

    if (
      (payload.includedSections.includes("tables") ||
        payload.includedSections.includes("data_overview") ||
        payload.includedSections.includes("charts") ||
        payload.includedSections.includes("analyses")) &&
      payload.tables.length > 0
    ) {
      for (const tbl of payload.tables.slice(0, 3)) {
        addHeading(`Data Table — ${tbl.title}`);
        const cols = tbl.columns.slice(0, 5);
        doc.fontSize(9.5).fillColor("#0F172A").text(cols.join("  |  "));
        doc.moveTo(50, doc.y + 2).lineTo(545, doc.y + 2).strokeColor("#94A3B8").stroke();
        doc.moveDown(0.3);
        doc.fillColor("#334155");
        for (const r of tbl.rows.slice(0, 12)) {
          if (doc.y > 750) doc.addPage();
          const line = cols.map((c) => String(r[c] ?? "-").slice(0, 22)).join("  |  ");
          doc.text(line, { lineGap: 2 });
        }
      }
    }

    if (payload.includedSections.includes("methodology")) {
      addHeading("Methodology");
      doc.text(payload.methodology, { lineGap: 3 });
    }

    if (payload.includedSections.includes("limitations")) {
      addHeading("Limitations & Assumptions");
      doc.text(payload.limitations, { lineGap: 3 });
    }

    if (
      (payload.includedSections.includes("sources") ||
        payload.includedSections.includes("data_overview")) &&
      payload.sources.length > 0
    ) {
      addHeading("Data Sources");
      payload.sources.forEach((s) => {
        doc.text(`• ${s}`, { indent: 10, lineGap: 2 });
      });
    }

    if (payload.customNotes) {
      addHeading("Analyst Notes");
      doc.text(payload.customNotes, { lineGap: 3 });
    }

    doc.end();
  });
}

export async function generateDocxBuffer(payload: ReportPayload): Promise<Buffer> {
  const isRtl = payload.language === "ar";
  const align = isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT;
  const children: Array<Paragraph | Table> = [];

  children.push(
    new Paragraph({
      alignment: align,
      heading: HeadingLevel.TITLE,
      children: [new TextRun({ text: payload.title, bold: true, size: 36, color: "0F4C5C" })],
    }),
    new Paragraph({
      alignment: align,
      children: [
        new TextRun({
          text: `BAYYINAH | بَيّنة — ${payload.workspaceName} (${new Date().toISOString().slice(0, 10)})`,
          italics: true,
          color: "64748B",
          size: 20,
        }),
      ],
    }),
  );

  if (payload.includedSections.includes("executive_summary")) {
    children.push(
      new Paragraph({
        alignment: align,
        heading: HeadingLevel.HEADING_1,
        children: [new TextRun({ text: isRtl ? "الملخص التنفيذي" : "Executive Summary", bold: true })],
      }),
      new Paragraph({
        alignment: align,
        children: [new TextRun({ text: payload.executiveSummary })],
      }),
    );
  }

  if (payload.metrics.length > 0) {
    children.push(
      new Paragraph({
        alignment: align,
        heading: HeadingLevel.HEADING_1,
        children: [new TextRun({ text: isRtl ? "المؤشرات المحسوبة" : "Key Metrics", bold: true })],
      }),
    );
    for (const m of payload.metrics.slice(0, 10)) {
      children.push(
        new Paragraph({
          alignment: align,
          children: [
            new TextRun({ text: `${m.label}: `, bold: true }),
            new TextRun({ text: m.value }),
          ],
        }),
      );
    }
  }

  if (
    (payload.includedSections.includes("findings") ||
      payload.includedSections.includes("key_findings") ||
      payload.includedSections.includes("analyses")) &&
    payload.findings.length > 0
  ) {
    children.push(
      new Paragraph({
        alignment: align,
        heading: HeadingLevel.HEADING_1,
        children: [new TextRun({ text: isRtl ? "النتائج الرئيسية" : "Key Findings", bold: true })],
      }),
    );
    payload.findings.slice(0, 15).forEach((f, idx) => {
      children.push(
        new Paragraph({
          alignment: align,
          children: [new TextRun({ text: `${idx + 1}. ${f}` })],
        }),
      );
    });
  }

  if (
    (payload.includedSections.includes("tables") ||
      payload.includedSections.includes("data_overview") ||
      payload.includedSections.includes("charts") ||
      payload.includedSections.includes("analyses")) &&
    payload.tables.length > 0
  ) {
    for (const tbl of payload.tables.slice(0, 3)) {
      const cols = tbl.columns.slice(0, 5);
      if (cols.length === 0) continue;
      children.push(
        new Paragraph({
          alignment: align,
          heading: HeadingLevel.HEADING_2,
          children: [new TextRun({ text: tbl.title, bold: true })],
        }),
      );
      const tableRows = [
        new TableRow({
          children: cols.map(
            (c) =>
              new TableCell({
                children: [new Paragraph({ children: [new TextRun({ text: c, bold: true })] })],
              }),
          ),
        }),
        ...tbl.rows.slice(0, 12).map(
          (r) =>
            new TableRow({
              children: cols.map(
                (c) =>
                  new TableCell({
                    children: [new Paragraph({ children: [new TextRun({ text: String(r[c] ?? "-") })] })],
                  }),
              ),
            }),
        ),
      ];
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: tableRows,
        }),
      );
    }
  }

  if (payload.includedSections.includes("methodology")) {
    children.push(
      new Paragraph({
        alignment: align,
        heading: HeadingLevel.HEADING_1,
        children: [new TextRun({ text: isRtl ? "المنهجية" : "Methodology", bold: true })],
      }),
      new Paragraph({ alignment: align, children: [new TextRun({ text: payload.methodology })] }),
    );
  }

  if (payload.includedSections.includes("limitations")) {
    children.push(
      new Paragraph({
        alignment: align,
        heading: HeadingLevel.HEADING_1,
        children: [new TextRun({ text: isRtl ? "المحددات والافتراضات" : "Limitations", bold: true })],
      }),
      new Paragraph({ alignment: align, children: [new TextRun({ text: payload.limitations })] }),
    );
  }

  if (
    (payload.includedSections.includes("sources") ||
      payload.includedSections.includes("data_overview")) &&
    payload.sources.length > 0
  ) {
    children.push(
      new Paragraph({
        alignment: align,
        heading: HeadingLevel.HEADING_1,
        children: [new TextRun({ text: isRtl ? "مصادر البيانات" : "Data Sources", bold: true })],
      }),
    );
    for (const s of payload.sources) {
      children.push(new Paragraph({ alignment: align, children: [new TextRun({ text: `• ${s}` })] }));
    }
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });

  return Packer.toBuffer(doc);
}

export async function generatePptxBuffer(payload: ReportPayload): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = payload.title;
  pptx.author = "BAYYINAH | بَيّنة";

  const isRtl = payload.language === "ar";
  const primaryHex = payload.style === "boardroom" ? "0F3D3E" : "115E59";
  const accentHex = "C89B3C";

  // Slide 1: Cover
  const cover = pptx.addSlide();
  cover.background = { color: primaryHex };
  cover.addText("BAYYINAH  |  بَيّنة", {
    x: 0.8,
    y: 1.0,
    w: 11.5,
    h: 0.5,
    fontSize: 16,
    bold: true,
    color: accentHex,
    align: isRtl ? "right" : "left",
  });
  cover.addText(payload.title, {
    x: 0.8,
    y: 2.0,
    w: 11.5,
    h: 1.6,
    fontSize: 34,
    bold: true,
    color: "FFFFFF",
    align: isRtl ? "right" : "left",
  });
  cover.addText(`${payload.workspaceName}  •  ${new Date().toISOString().slice(0, 10)}`, {
    x: 0.8,
    y: 4.2,
    w: 11.5,
    h: 0.5,
    fontSize: 14,
    color: "D1FAE5",
    align: isRtl ? "right" : "left",
  });

  // Slide 2: Executive Summary & Key Metrics
  if (payload.includedSections.includes("executive_summary")) {
    const s2 = pptx.addSlide();
    s2.background = { color: "F8FAFC" };
    s2.addText(isRtl ? "الملخص التنفيذي" : "Executive Summary", {
      x: 0.7,
      y: 0.5,
      w: 11.8,
      h: 0.6,
      fontSize: 24,
      bold: true,
      color: primaryHex,
      align: isRtl ? "right" : "left",
    });
    s2.addText(payload.executiveSummary, {
      x: 0.7,
      y: 1.3,
      w: 11.8,
      h: 2.0,
      fontSize: 15,
      color: "1E293B",
      align: isRtl ? "right" : "left",
    });

    const topMetrics = payload.metrics.slice(0, 4);
    topMetrics.forEach((m, idx) => {
      const x = 0.7 + idx * 3.0;
      s2.addShape(pptx.ShapeType.roundRect, {
        x,
        y: 3.8,
        w: 2.75,
        h: 1.6,
        fill: { color: "FFFFFF" },
        line: { color: "CBD5E1", pt: 1 },
      });
      s2.addText(m.value, {
        x: x + 0.15,
        y: 4.05,
        w: 2.45,
        h: 0.6,
        fontSize: 22,
        bold: true,
        color: primaryHex,
      });
      s2.addText(m.label, {
        x: x + 0.15,
        y: 4.75,
        w: 2.45,
        h: 0.45,
        fontSize: 11,
        color: "64748B",
      });
    });
  }

  // Slide 3: Key Findings
  if (
    (payload.includedSections.includes("findings") ||
      payload.includedSections.includes("key_findings") ||
      payload.includedSections.includes("analyses")) &&
    payload.findings.length > 0
  ) {
    const s3 = pptx.addSlide();
    s3.background = { color: "FFFFFF" };
    s3.addText(isRtl ? "أهم النتائج التحليلية" : "Key Analytical Findings", {
      x: 0.7,
      y: 0.5,
      w: 11.8,
      h: 0.6,
      fontSize: 24,
      bold: true,
      color: primaryHex,
      align: isRtl ? "right" : "left",
    });
    const bulletText = payload.findings
      .slice(0, 7)
      .map((f, i) => `${i + 1}. ${f}`)
      .join("\n\n");
    s3.addText(bulletText, {
      x: 0.7,
      y: 1.3,
      w: 11.8,
      h: 5.5,
      fontSize: 14,
      color: "1E293B",
      align: isRtl ? "right" : "left",
      valign: "top",
    });
  }

  // Slide 4: Data Table Highlight
  if (
    (payload.includedSections.includes("tables") ||
      payload.includedSections.includes("data_overview") ||
      payload.includedSections.includes("charts") ||
      payload.includedSections.includes("analyses")) &&
    payload.tables.length > 0
  ) {
    const tbl = payload.tables[0];
    const cols = tbl.columns.slice(0, 5);
    if (cols.length > 0) {
      const s4 = pptx.addSlide();
      s4.background = { color: "FFFFFF" };
      s4.addText(tbl.title, {
        x: 0.7,
        y: 0.5,
        w: 11.8,
        h: 0.6,
        fontSize: 22,
        bold: true,
        color: primaryHex,
      });
      const tableData: PptxGenJS.TableRow[] = [
        cols.map((c) => ({
          text: c,
          options: { bold: true, fill: { color: primaryHex }, color: "FFFFFF", fontSize: 11 },
        })),
        ...tbl.rows.slice(0, 8).map((r) =>
          cols.map((c) => ({
            text: String(r[c] ?? "-").slice(0, 28),
            options: { fontSize: 10.5, color: "1E293B" },
          })),
        ),
      ];
      s4.addTable(tableData, {
        x: 0.7,
        y: 1.3,
        w: 11.8,
        border: { pt: 0.5, color: "CBD5E1" },
        autoPage: false,
      });
    }
  }

  // Slide 5: Methodology, Sources & Limitations
  const s5 = pptx.addSlide();
  s5.background = { color: "F8FAFC" };
  s5.addText(isRtl ? "المنهجية والمصادر والمحددات" : "Methodology, Sources & Limitations", {
    x: 0.7,
    y: 0.5,
    w: 11.8,
    h: 0.6,
    fontSize: 22,
    bold: true,
    color: primaryHex,
    align: isRtl ? "right" : "left",
  });
  s5.addText(
    `Methodology:\n${payload.methodology}\n\nLimitations:\n${payload.limitations}\n\nSources:\n${payload.sources.map((s) => `• ${s}`).join("\n")}`,
    {
      x: 0.7,
      y: 1.3,
      w: 11.8,
      h: 5.5,
      fontSize: 13,
      color: "334155",
      valign: "top",
    },
  );

  const arrBuf = (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
  return Buffer.from(arrBuf);
}

export async function generateReportFile(payload: ReportPayload): Promise<{
  buffer: Buffer;
  mimeType: string;
  extension: string;
}> {
  if (payload.format === "pdf") {
    const buffer = await generatePdfBuffer(payload);
    return { buffer, mimeType: "application/pdf", extension: "pdf" };
  }
  if (payload.format === "docx") {
    const buffer = await generateDocxBuffer(payload);
    return {
      buffer,
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      extension: "docx",
    };
  }
  const buffer = await generatePptxBuffer(payload);
  return {
    buffer,
    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    extension: "pptx",
  };
}
