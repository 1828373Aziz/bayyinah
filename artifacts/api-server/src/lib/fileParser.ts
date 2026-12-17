import * as XLSX from "xlsx";
import mammoth from "mammoth";

export type SupportedFileType = "csv" | "xlsx" | "xls" | "pdf" | "docx";

export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export interface ParsedDataset {
  kind: "dataset";
  columns: string[];
  rows: Record<string, unknown>[];
  sheetNames: string[];
  activeSheet: string;
}

export interface ParsedDocumentChunk {
  chunkIndex: number;
  pageNumber: number;
  heading: string | null;
  content: string;
}

export interface ParsedDocument {
  kind: "document";
  chunks: ParsedDocumentChunk[];
  pageCount: number;
  wordCount: number;
}

export type ParsedFileResult = ParsedDataset | ParsedDocument;

export function detectFileType(originalName: string): SupportedFileType | null {
  const ext = originalName.toLowerCase().split(".").pop()?.trim() ?? "";
  if (ext === "csv" || ext === "xlsx" || ext === "xls" || ext === "pdf" || ext === "docx") {
    return ext;
  }
  return null;
}

export function getDefaultMimeType(fileType: SupportedFileType): string {
  switch (fileType) {
    case "csv":
      return "text/csv";
    case "xlsx":
      return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    case "xls":
      return "application/vnd.ms-excel";
    case "pdf":
      return "application/pdf";
    case "docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
}

function deduplicateColumns(rawHeaders: string[]): string[] {
  const counts = new Map<string, number>();
  return rawHeaders.map((raw, idx) => {
    const base = String(raw ?? "").trim() || `Column_${idx + 1}`;
    const prev = counts.get(base) ?? 0;
    counts.set(base, prev + 1);
    return prev === 0 ? base : `${base}_${prev + 1}`;
  });
}

function parseSpreadsheetBuffer(
  buffer: Buffer,
  fileType: "csv" | "xlsx" | "xls",
  requestedSheet?: string,
): ParsedDataset {
  if (buffer.length === 0) {
    throw new Error("The uploaded file is empty.");
  }

  let workbook: XLSX.WorkBook;
  try {
    if (fileType === "csv") {
      const text = buffer.toString("utf-8").replace(/^\uFEFF/, "");
      if (!text.trim()) {
        throw new Error("The CSV file contains no data.");
      }
      workbook = XLSX.read(text, { type: "string", raw: false });
    } else {
      workbook = XLSX.read(buffer, { type: "buffer", cellDates: false });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid spreadsheet structure";
    throw new Error(`Could not parse ${fileType.toUpperCase()} file: ${msg}`);
  }

  const sheetNames = workbook.SheetNames ?? [];
  if (sheetNames.length === 0) {
    throw new Error("The workbook contains no worksheets.");
  }

  const activeSheet =
    requestedSheet && sheetNames.includes(requestedSheet) ? requestedSheet : sheetNames[0];
  const sheet = workbook.Sheets[activeSheet];
  if (!sheet) {
    throw new Error(`Worksheet '${activeSheet}' could not be read.`);
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    blankrows: false,
  });

  if (matrix.length === 0) {
    throw new Error(`Worksheet '${activeSheet}' is empty.`);
  }

  const headerRow = (matrix[0] ?? []).map((cell) => (cell == null ? "" : String(cell)));
  const columns = deduplicateColumns(headerRow);

  const rows: Record<string, unknown>[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const rawRow = matrix[i] ?? [];
    const obj: Record<string, unknown> = {};
    let hasValue = false;
    for (let c = 0; c < columns.length; c++) {
      let val = rawRow[c] ?? null;
      if (typeof val === "string") {
        const trimmed = val.trim();
        if (trimmed === "") {
          val = null;
        } else {
          // Parse clean numeric values
          const numericCandidate = trimmed.replace(/,/g, "");
          if (/^-?\d+(\.\d+)?$/.test(numericCandidate) && !/^0\d+$/.test(numericCandidate)) {
            const num = Number(numericCandidate);
            val = Number.isFinite(num) ? num : trimmed;
          } else {
            val = trimmed;
          }
        }
      }
      if (val !== null) hasValue = true;
      obj[columns[c]] = val;
    }
    if (hasValue) rows.push(obj);
  }

  if (rows.length === 0) {
    throw new Error(`Worksheet '${activeSheet}' has headers but no data rows.`);
  }

  return {
    kind: "dataset",
    columns,
    rows,
    sheetNames,
    activeSheet,
  };
}

function splitTextIntoChunks(pages: Array<{ pageNumber: number; text: string }>): {
  chunks: ParsedDocumentChunk[];
  wordCount: number;
} {
  const chunks: ParsedDocumentChunk[] = [];
  let totalWords = 0;
  let chunkIndex = 0;

  for (const page of pages) {
    const cleaned = page.text.replace(/\r\n/g, "\n").trim();
    if (!cleaned) continue;

    const paragraphs = cleaned
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    let currentHeading: string | null = null;
    let bufferText = "";

    const flush = () => {
      const content = bufferText.trim();
      if (!content) return;
      totalWords += content.split(/\s+/).filter(Boolean).length;
      chunks.push({
        chunkIndex: chunkIndex++,
        pageNumber: page.pageNumber,
        heading: currentHeading,
        content,
      });
      bufferText = "";
    };

    for (const para of paragraphs) {
      const lines = para.split("\n");
      const firstLine = lines[0]?.trim() ?? "";
      const looksLikeHeading =
        firstLine.length > 0 &&
        firstLine.length <= 90 &&
        lines.length === 1 &&
        !firstLine.endsWith(".") &&
        (/^(#|\d+\.|section|chapter|الفصل|البند|المقدمة|الخلاصة|ملخص)/i.test(firstLine) ||
          firstLine === firstLine.toUpperCase());

      if (looksLikeHeading) {
        flush();
        currentHeading = firstLine.replace(/^#+\s*/, "");
        continue;
      }

      if ((bufferText + "\n\n" + para).length > 1100 && bufferText.length > 0) {
        flush();
      }
      bufferText = bufferText ? `${bufferText}\n\n${para}` : para;
    }
    flush();
  }

  return { chunks, wordCount: totalWords };
}

async function parsePdfBuffer(buffer: Buffer): Promise<ParsedDocument> {
  if (buffer.length === 0) {
    throw new Error("The uploaded PDF file is empty.");
  }

  // Fallback for synthetic/plain text PDFs or standard PDFs via pdf-parse
  let pages: Array<{ pageNumber: number; text: string }> = [];
  try {
    const pdfParseMod = await import("pdf-parse");
    // pdf-parse v2 exports PDFParse class; v1 exports default function
    const modAny = pdfParseMod as unknown as Record<string, unknown>;
    if (typeof modAny.PDFParse === "function") {
      const PDFParseClass = modAny.PDFParse as new (opts: { data: Uint8Array }) => {
        getText: () => Promise<{ text: string; pages?: Array<{ num: number; text: string }> }>;
        destroy?: () => Promise<void>;
      };
      const parser = new PDFParseClass({ data: new Uint8Array(buffer) });
      const result = await parser.getText();
      if (parser.destroy) await parser.destroy();
      if (Array.isArray(result.pages) && result.pages.length > 0) {
        pages = result.pages.map((p, idx) => ({
          pageNumber: p.num || idx + 1,
          text: p.text || "",
        }));
      } else if (result.text) {
        const splitPages = result.text.split("\f");
        pages = splitPages.map((t, idx) => ({ pageNumber: idx + 1, text: t }));
      }
    } else if (typeof modAny.default === "function") {
      const fn = modAny.default as (buf: Buffer) => Promise<{ text: string; numpages?: number }>;
      const result = await fn(buffer);
      const splitPages = (result.text || "").split("\f");
      pages = splitPages.map((t, idx) => ({ pageNumber: idx + 1, text: t }));
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Corrupted or unsupported PDF";
    throw new Error(`Could not extract text from PDF: ${msg}`);
  }

  const { chunks, wordCount } = splitTextIntoChunks(pages);
  if (chunks.length === 0) {
    throw new Error("No readable text could be extracted from this PDF document.");
  }

  return {
    kind: "document",
    chunks,
    pageCount: Math.max(pages.length, 1),
    wordCount,
  };
}

async function parseDocxBuffer(buffer: Buffer): Promise<ParsedDocument> {
  if (buffer.length === 0) {
    throw new Error("The uploaded DOCX file is empty.");
  }

  let extractedText = "";
  try {
    const result = await mammoth.extractRawText({ buffer });
    extractedText = result.value ?? "";
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Corrupted DOCX";
    throw new Error(`Could not parse DOCX document: ${msg}`);
  }

  if (!extractedText.trim()) {
    throw new Error("The DOCX document contains no readable text.");
  }

  // Approximate pagination (~400 words per page) when DOCX has no explicit page breaks
  const rawParagraphs = extractedText
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const pages: Array<{ pageNumber: number; text: string }> = [];
  let pageWords = 0;
  let pageText = "";
  let currentPage = 1;

  for (const para of rawParagraphs) {
    const w = para.split(/\s+/).filter(Boolean).length;
    if (pageWords + w > 380 && pageText.length > 0) {
      pages.push({ pageNumber: currentPage++, text: pageText });
      pageText = para;
      pageWords = w;
    } else {
      pageText = pageText ? `${pageText}\n\n${para}` : para;
      pageWords += w;
    }
  }
  if (pageText) {
    pages.push({ pageNumber: currentPage, text: pageText });
  }

  const { chunks, wordCount } = splitTextIntoChunks(pages);
  return {
    kind: "document",
    chunks,
    pageCount: Math.max(pages.length, 1),
    wordCount,
  };
}

export async function parseUploadedFile(
  buffer: Buffer,
  fileType: SupportedFileType,
  requestedSheet?: string,
): Promise<ParsedFileResult> {
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new Error("File exceeds the 15 MB maximum upload limit.");
  }

  if (fileType === "csv" || fileType === "xlsx" || fileType === "xls") {
    return parseSpreadsheetBuffer(buffer, fileType, requestedSheet);
  }
  if (fileType === "pdf") {
    return parsePdfBuffer(buffer);
  }
  if (fileType === "docx") {
    return parseDocxBuffer(buffer);
  }

  throw new Error(`Unsupported file type: ${fileType}`);
}
