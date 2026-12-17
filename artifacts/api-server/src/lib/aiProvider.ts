import OpenAI from "openai";
import {
  computeDatasetProfile,
  exploreDatasetRows,
  runAdvancedDatasetAnalysis,
  type DatasetProfile,
} from "./analyticsEngine";

export interface AiProviderStatus {
  configured: boolean;
  providerName: string;
  model: string;
}

const DEFAULT_MODEL = "gpt-6.1-sol";

export function getAiProviderStatus(): AiProviderStatus {
  const replitBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const replitKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  if (replitBase && replitKey) {
    return {
      configured: true,
      providerName: "OpenAI (Replit AI Integrations)",
      model: DEFAULT_MODEL,
    };
  }
  if (process.env.OPENAI_API_KEY) {
    return {
      configured: true,
      providerName: "OpenAI",
      model: process.env.OPENAI_MODEL || DEFAULT_MODEL,
    };
  }
  return {
    configured: false,
    providerName: "Deterministic Analytics Engine (No LLM configured)",
    model: "local-computational",
  };
}

function getOpenAIClient(): { client: OpenAI; model: string } | null {
  const replitBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const replitKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  if (replitBase && replitKey) {
    return {
      client: new OpenAI({ apiKey: replitKey, baseURL: replitBase }),
      model: DEFAULT_MODEL,
    };
  }
  if (process.env.OPENAI_API_KEY) {
    return {
      client: new OpenAI({ apiKey: process.env.OPENAI_API_KEY }),
      model: process.env.OPENAI_MODEL || DEFAULT_MODEL,
    };
  }
  return null;
}

export interface CitationItem {
  fileId: number;
  fileName: string;
  pageNumber: number | null;
  section: string | null;
  excerpt: string;
}

export interface GroundedAnswer {
  content: string;
  calculationBasis: string | null;
  uncertaintyNote: string | null;
  isAiEnhanced: boolean;
  citations: CitationItem[];
  computedTable: Record<string, unknown>[];
  chartSpec: Record<string, unknown> | null;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

export function retrieveRelevantChunks(
  question: string,
  chunks: Array<{
    fileId: number;
    fileName: string;
    pageNumber: number;
    heading: string | null;
    content: string;
  }>,
  topK = 5,
): Array<{
  fileId: number;
  fileName: string;
  pageNumber: number;
  heading: string | null;
  content: string;
  score: number;
}> {
  const qTokens = new Set(tokenize(question));
  const scored = chunks.map((chunk) => {
    const cTokens = tokenize(`${chunk.heading ?? ""} ${chunk.content}`);
    let matches = 0;
    for (const tok of cTokens) {
      if (qTokens.has(tok)) matches++;
    }
    const score = qTokens.size > 0 ? matches / Math.sqrt(cTokens.length + 10) : 0;
    return { ...chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const nonZero = scored.filter((s) => s.score > 0);
  if (nonZero.length > 0) return nonZero.slice(0, topK);
  return scored.slice(0, Math.min(3, scored.length));
}

export function extractDocumentEntitiesAndDates(chunks: Array<{ content: string }>): {
  entities: string[];
  dates: string[];
} {
  const fullText = chunks.map((c) => c.content).join("\n");
  const dateMatches = new Set<string>();
  const dateRegex =
    /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4}|Q[1-4]\s*20\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+20\d{2}|20\d{2})\b/gi;
  for (const m of fullText.matchAll(dateRegex)) {
    dateMatches.add(m[0]);
  }

  const entityMatches = new Set<string>();
  const capRegex = /\b(?:[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,}){1,3})\b/g;
  const stopPhrases = new Set(["The Company", "This Document", "Section One", "Executive Summary"]);
  for (const m of fullText.matchAll(capRegex)) {
    if (!stopPhrases.has(m[0])) entityMatches.add(m[0]);
  }

  // Also detect SAR / USD / % figures as key entities
  const metricRegex = /\b(?:SAR|USD|\$)\s?[\d,]+(?:\.\d+)?(?:\s?[MBK])?|\b\d+(?:\.\d+)?%/g;
  for (const m of fullText.matchAll(metricRegex)) {
    entityMatches.add(m[0]);
  }

  return {
    entities: [...entityMatches].slice(0, 15),
    dates: [...dateMatches].slice(0, 12),
  };
}

export async function answerDatasetQuestion(params: {
  question: string;
  language: "en" | "ar";
  fileId: number;
  fileName: string;
  columns: string[];
  rows: Record<string, unknown>[];
  cachedProfile?: DatasetProfile | null;
}): Promise<GroundedAnswer> {
  const { question, language, fileId, fileName, columns, rows } = params;
  const profile = params.cachedProfile ?? computeDatasetProfile(fileId, fileName, columns, rows);
  const qLower = question.toLowerCase();

  const numericCols = profile.columns.filter((c) => c.inferredType === "number");
  const catCols = profile.columns.filter((c) => c.inferredType === "string");
  const dateCols = profile.columns.filter((c) => c.inferredType === "date");

  // Pick mentioned columns if any
  const mentionedNumeric =
    numericCols.find((c) => qLower.includes(c.name.toLowerCase()))?.name ?? numericCols[0]?.name ?? null;
  const mentionedCat =
    catCols.find((c) => qLower.includes(c.name.toLowerCase()))?.name ?? catCols[0]?.name ?? null;
  const mentionedDate =
    dateCols.find((c) => qLower.includes(c.name.toLowerCase()))?.name ?? dateCols[0]?.name ?? null;

  let computedTable: Record<string, unknown>[] = [];
  let chartSpec: Record<string, unknown> | null = null;
  let calculationBasis = "";
  let deterministicSummary = "";

  const asksAnomaly = /anomal|outlier|unusual|شاذ|غير طبيعي|غريب/.test(qLower);
  const asksTrend = /trend|month|time|growth|over time|اتجاه|شهري|زمني|نمو/.test(qLower);
  const asksCorrelation = /correlat|relationship|impact|ارتباط|علاقة/.test(qLower);
  const asksAverage = /average|avg|mean|متوسط/.test(qLower);
  const asksTopCategory = /highest|top|compare|category|department|region|أعلى|مقارنة|قارن|فئة|قسم|منطقة/.test(qLower);

  if (asksAnomaly && mentionedNumeric) {
    const res = runAdvancedDatasetAnalysis(columns, rows, profile, {
      analysisType: "anomaly",
      targetColumn: mentionedNumeric,
      language,
    });
    computedTable = res.resultRows.slice(0, 12);
    chartSpec = res.chartSpec;
    calculationBasis = `Tukey 1.5x IQR & Z-score scan on '${mentionedNumeric}' across ${profile.rowCount} rows.`;
    deterministicSummary = `${res.summary}\n\n${res.findings.map((f) => `- ${f}`).join("\n")}`;
  } else if (asksTrend && mentionedDate && mentionedNumeric) {
    const res = runAdvancedDatasetAnalysis(columns, rows, profile, {
      analysisType: "trend",
      targetColumn: mentionedNumeric,
      dateColumn: mentionedDate,
      language,
    });
    computedTable = res.resultRows.slice(0, 15);
    chartSpec = res.chartSpec;
    calculationBasis = `Chronological aggregation of '${mentionedNumeric}' by '${mentionedDate}' with OLS trend slope.`;
    deterministicSummary = `${res.summary}\n\n${res.findings.map((f) => `- ${f}`).join("\n")}`;
  } else if (asksCorrelation && numericCols.length >= 2) {
    const res = runAdvancedDatasetAnalysis(columns, rows, profile, {
      analysisType: "correlation",
      language,
    });
    computedTable = res.resultRows.slice(0, 10);
    chartSpec = res.chartSpec;
    calculationBasis = `Pairwise Pearson correlation across ${numericCols.length} numeric columns.`;
    deterministicSummary = `${res.summary}\n\n${res.findings.map((f) => `- ${f}`).join("\n")}`;
  } else if ((asksTopCategory || asksAverage) && mentionedCat && mentionedNumeric) {
    const agg = asksAverage ? "avg" : "sum";
    const exp = exploreDatasetRows(columns, rows, {
      groupBy: mentionedCat,
      metricColumn: mentionedNumeric,
      aggregation: agg,
      sortDir: "desc",
      limit: 12,
    });
    computedTable = exp.rows;
    const yKey = `${agg}_${mentionedNumeric}`;
    chartSpec = {
      chartType: "bar",
      title: `${agg.toUpperCase()} of ${mentionedNumeric} by ${mentionedCat}`,
      xKey: mentionedCat,
      yKey,
      data: exp.rows,
    };
    calculationBasis = exp.computationNote;
    const topRow = exp.rows[0];
    deterministicSummary =
      language === "ar"
        ? `بناءً على الحساب الفعلي لـ ${profile.rowCount} سجل في "${fileName}"، تتصدر فئة "${topRow?.[mentionedCat]}" بقيمة ${topRow?.[yKey]} (${agg.toUpperCase()} لعمود ${mentionedNumeric}).`
        : `Based on actual computation across ${profile.rowCount} rows in "${fileName}", "${topRow?.[mentionedCat]}" ranks highest with ${yKey} = ${topRow?.[yKey]}.`;
  } else {
    const res = runAdvancedDatasetAnalysis(columns, rows, profile, {
      analysisType: "summary",
      targetColumn: mentionedNumeric,
      groupColumn: mentionedCat,
      language,
    });
    computedTable = res.resultRows.slice(0, 12);
    chartSpec = res.chartSpec;
    calculationBasis = `Full descriptive statistical profile across ${profile.rowCount} rows and ${profile.columnCount} columns.`;
    deterministicSummary = `${res.summary}\n\n${res.findings.map((f) => `- ${f}`).join("\n")}`;
  }

  const citations: CitationItem[] = [
    {
      fileId,
      fileName,
      pageNumber: null,
      section: `Dataset (${profile.rowCount} rows × ${profile.columnCount} cols)`,
      excerpt: calculationBasis,
    },
  ];

  const uncertaintyNote =
    profile.missingCells > 0
      ? language === "ar"
        ? `ملاحظة: يحتوي الجدول على ${profile.missingCells} خلية مفقودة (${100 - profile.completenessScore}%). تم استبعاد القيم الفارغة من الحسابات الرقمية.`
        : `Note: Dataset contains ${profile.missingCells} missing cell(s) (completeness ${profile.completenessScore}%). Empty values were excluded from numeric aggregations.`
      : null;

  const llm = getOpenAIClient();
  if (!llm) {
    return {
      content: deterministicSummary,
      calculationBasis,
      uncertaintyNote,
      isAiEnhanced: false,
      citations,
      computedTable,
      chartSpec,
    };
  }

  try {
    const systemPrompt =
      language === "ar"
        ? `أنت "بَيّنة" (BAYYINAH)، محلل بيانات ذكي دقيق وموثوق. أجب باللغة العربية الفصحى المهنية.
قواعد صارمة:
1. استخدم الأرقام المحسوبة فعلياً المزودة لك فقط. يُمنع اختلاق أي رقم أو استنتاج غير مدعوم.
2. ميّز بوضوح بين الحقائق الرقمية المستخرجة والتفسير التحليلي.
3. إذا كانت البيانات لا تكفي للإجابة الكاملة، اذكر ذلك بوضوح.`
        : `You are BAYYINAH, a precise, trustworthy AI Data Analyst. Answer in clear, professional English.
Strict rules:
1. Use ONLY the verified computed figures provided below. Never fabricate numbers or unsupported conclusions.
2. Clearly distinguish computed facts from analytical interpretation.
3. State limitations honestly if the dataset does not directly answer part of the question.`;

    const contextPayload = JSON.stringify(
      {
        fileName,
        rowCount: profile.rowCount,
        columnCount: profile.columnCount,
        qualityScore: profile.qualityScore,
        calculationBasis,
        topComputedRows: computedTable.slice(0, 10),
        columnSummaries: profile.columns.slice(0, 10).map((c) => ({
          name: c.name,
          type: c.inferredType,
          mean: c.mean,
          median: c.median,
          min: c.min,
          max: c.max,
          missing: c.missingCount,
        })),
      },
      null,
      2,
    );

    const completion = await llm.client.chat.completions.create({
      model: llm.model,
      max_completion_tokens: 1200,
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `User Question: ${question}\n\nVerified Analytical Computation:\n${contextPayload}`,
        },
      ],
    });

    const aiText = completion.choices[0]?.message?.content?.trim();
    if (aiText) {
      return {
        content: aiText,
        calculationBasis,
        uncertaintyNote,
        isAiEnhanced: true,
        citations,
        computedTable,
        chartSpec,
      };
    }
  } catch {
    // Graceful fallback to deterministic analytical summary
  }

  return {
    content: deterministicSummary,
    calculationBasis,
    uncertaintyNote,
    isAiEnhanced: false,
    citations,
    computedTable,
    chartSpec,
  };
}

export async function answerDocumentQuestion(params: {
  question: string;
  language: "en" | "ar";
  chunks: Array<{
    fileId: number;
    fileName: string;
    pageNumber: number;
    heading: string | null;
    content: string;
  }>;
}): Promise<GroundedAnswer> {
  const { question, language, chunks } = params;
  const relevant = retrieveRelevantChunks(question, chunks, 5);

  const citations: CitationItem[] = relevant.map((r) => ({
    fileId: r.fileId,
    fileName: r.fileName,
    pageNumber: r.pageNumber,
    section: r.heading,
    excerpt: r.content.slice(0, 260) + (r.content.length > 260 ? "..." : ""),
  }));

  const hasMatch = relevant.some((r) => r.score > 0);
  const calculationBasis =
    language === "ar"
      ? `تم استرجاع ${relevant.length} فقرات مرجعية من المستندات المرفوعة مع أرقام الصفحات.`
      : `Retrieved ${relevant.length} source passage(s) with preserved page references from indexed documents.`;

  const uncertaintyNote = !hasMatch
    ? language === "ar"
      ? "لم يتم العثور على تطابق نصي مباشر مع عبارات السؤال في المستندات المحددة؛ يتم عرض أقرب المقاطع المتاحة."
      : "No direct keyword match was found in the selected documents; showing closest available passages. Verify whether the topic is covered."
    : null;

  const fallbackText =
    relevant.length === 0
      ? language === "ar"
        ? "لا توجد مقاطع نصية مفهرسة في المستندات المحددة للإجابة على هذا السؤال."
        : "No indexed text passages were found in the selected documents to answer this question."
      : (language === "ar"
          ? `المقاطع الأكثر صلة من المستندات:\n\n`
          : `Most relevant passages extracted from the source documents:\n\n`) +
        relevant
          .map(
            (r, idx) =>
              `${idx + 1}. [${r.fileName} — Page ${r.pageNumber}${r.heading ? `, ${r.heading}` : ""}]:\n${r.content.slice(0, 420)}`,
          )
          .join("\n\n");

  const llm = getOpenAIClient();
  if (!llm || relevant.length === 0) {
    return {
      content: fallbackText,
      calculationBasis,
      uncertaintyNote,
      isAiEnhanced: false,
      citations,
      computedTable: [],
      chartSpec: null,
    };
  }

  try {
    const systemPrompt =
      language === "ar"
        ? `أنت "بَيّنة" (BAYYINAH)، نظام ذكاء مستندات موثوق. أجب باللغة العربية بالاعتماد حصرياً على المقاطع المرجعية المزودة.
قواعد صارمة:
1. اذكر رقم الصفحة واسم المستند عند الاستشهاد.
2. ميّز بوضوح بين "الحقائق المستخرجة من النص" و"التفسير/التلخيص".
3. إذا لم ترد المعلومة في المقاطع، صرّح بوضوح أن المعلومة غير موجودة في المستند. لا تختلق أي اقتباس أو رقم صفحة.`
        : `You are BAYYINAH, a source-grounded Document Intelligence assistant. Answer in clear professional English using ONLY the provided source passages.
Strict rules:
1. Cite the exact document name and page number for factual claims.
2. Clearly distinguish Extracted Facts from AI Interpretation.
3. If the answer cannot be found in the passages, state that clearly. Never fabricate quotations or page numbers.`;

    const passagesText = relevant
      .map(
        (r, i) =>
          `[Source ${i + 1}: ${r.fileName} | Page ${r.pageNumber}${r.heading ? ` | Section: ${r.heading}` : ""}]\n${r.content}`,
      )
      .join("\n\n---\n\n");

    const completion = await llm.client.chat.completions.create({
      model: llm.model,
      max_completion_tokens: 1200,
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `Question: ${question}\n\nSource Passages:\n${passagesText}`,
        },
      ],
    });

    const aiText = completion.choices[0]?.message?.content?.trim();
    if (aiText) {
      return {
        content: aiText,
        calculationBasis,
        uncertaintyNote,
        isAiEnhanced: true,
        citations,
        computedTable: [],
        chartSpec: null,
      };
    }
  } catch {
    // fallback
  }

  return {
    content: fallbackText,
    calculationBasis,
    uncertaintyNote,
    isAiEnhanced: false,
    citations,
    computedTable: [],
    chartSpec: null,
  };
}

export async function generateStructuredDocumentSummary(params: {
  fileId: number;
  fileName: string;
  pageCount: number;
  wordCount: number;
  language: "en" | "ar";
  chunks: Array<{ pageNumber: number; heading: string | null; content: string }>;
}) {
  const { fileId, fileName, pageCount, wordCount, language, chunks } = params;
  const { entities, dates } = extractDocumentEntitiesAndDates(chunks);

  const keySections = chunks.slice(0, 8).map((c, idx) => ({
    heading: c.heading || (language === "ar" ? `القسم ${idx + 1}` : `Section ${idx + 1}`),
    pageNumber: c.pageNumber,
    summary: c.content.slice(0, 260) + (c.content.length > 260 ? "..." : ""),
  }));

  const citations: CitationItem[] = chunks.slice(0, 5).map((c) => ({
    fileId,
    fileName,
    pageNumber: c.pageNumber,
    section: c.heading,
    excerpt: c.content.slice(0, 220) + (c.content.length > 220 ? "..." : ""),
  }));

  let executiveSummary =
    language === "ar"
      ? `تم تحليل المستند "${fileName}" (${pageCount} صفحات، ${wordCount} كلمة، ${chunks.length} مقاطع مفهرسة). يغطي المستند ${keySections.length} أقسام رئيسية وتم استخراج ${entities.length} كيانات رئيسية و${dates.length} تواريخ مرجعية.`
      : `Analyzed "${fileName}" (${pageCount} page(s), ${wordCount} words across ${chunks.length} indexed chunks). Identified ${keySections.length} key sections, ${entities.length} key entities/figures, and ${dates.length} date references.`;
  let isAiEnhanced = false;

  const llm = getOpenAIClient();
  if (llm && chunks.length > 0) {
    try {
      const sampleText = chunks
        .slice(0, 8)
        .map((c) => `[Page ${c.pageNumber}${c.heading ? ` - ${c.heading}` : ""}]\n${c.content}`)
        .join("\n\n");
      const completion = await llm.client.chat.completions.create({
        model: llm.model,
        max_completion_tokens: 700,
        messages: [
          {
            role: "system",
            content:
              language === "ar"
                ? "اكتب ملخصاً تنفيذياً دقيقاً وموجزاً (3-4 جمل) باللغة العربية الفصحى استناداً فقط إلى نص المستند المزود مع ذكر أهم الأرقام أو التواريخ الواردة."
                : "Write a concise, factual executive summary (3-4 sentences) in English grounded strictly in the provided document text, noting key figures or dates.",
          },
          { role: "user", content: sampleText },
        ],
      });
      const aiSum = completion.choices[0]?.message?.content?.trim();
      if (aiSum) {
        executiveSummary = aiSum;
        isAiEnhanced = true;
      }
    } catch {
      // use deterministic summary
    }
  }

  return {
    fileId,
    fileName,
    executiveSummary,
    keySections,
    extractedEntities: entities,
    extractedDates: dates,
    citations,
    pageCount,
    wordCount,
    isAiEnhanced,
  };
}
