export interface FrequencyBucket {
  label: string;
  count: number;
  percent: number;
}

export interface ColumnProfile {
  name: string;
  inferredType: "number" | "string" | "date" | "boolean";
  missingCount: number;
  missingPercent: number;
  uniqueCount: number;
  min: number | null;
  max: number | null;
  mean: number | null;
  median: number | null;
  mode: string | null;
  stdDev: number | null;
  p25: number | null;
  p75: number | null;
  outliersCount: number;
  minDate: string | null;
  maxDate: string | null;
  sampleValues: string[];
  topFrequencies: FrequencyBucket[];
}

export interface QualityIssue {
  severity: "high" | "medium" | "low";
  category: string;
  column: string | null;
  message: string;
  affectedRows: number;
}

export interface CorrelationPair {
  columnA: string;
  columnB: string;
  coefficient: number;
}

export interface DatasetProfile {
  fileId: number;
  fileName: string;
  rowCount: number;
  columnCount: number;
  duplicateRows: number;
  missingCells: number;
  completenessScore: number;
  qualityScore: number;
  columns: ColumnProfile[];
  qualityIssues: QualityIssue[];
  correlations: CorrelationPair[];
}

function round(val: number, digits = 2): number {
  const factor = Math.pow(10, digits);
  return Math.round(val * factor) / factor;
}

function toNumber(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const cleaned = val.trim().replace(/[$,%]/g, "").replace(/,/g, "");
    if (!cleaned) return null;
    const n = Number(cleaned);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function isDateLike(val: unknown): number | null {
  if (typeof val !== "string") return null;
  const s = val.trim();
  if (s.length < 6 || s.length > 30) return null;
  if (!/^\d{4}[-/]\d{1,2}([-/]\d{1,2})?/.test(s) && !/^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/.test(s)) {
    return null;
  }
  const ts = Date.parse(s);
  return Number.isNaN(ts) ? null : ts;
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function pearsonCorrelation(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return null;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX === 0 || denY === 0) return null;
  return num / Math.sqrt(denX * denY);
}

export function computeDatasetProfile(
  fileId: number,
  fileName: string,
  columns: string[],
  rows: Record<string, unknown>[],
): DatasetProfile {
  const rowCount = rows.length;
  const columnCount = columns.length;

  // Duplicate row detection
  const seenRows = new Set<string>();
  let duplicateRows = 0;
  for (const row of rows) {
    const sig = JSON.stringify(columns.map((c) => row[c] ?? null));
    if (seenRows.has(sig)) duplicateRows++;
    else seenRows.add(sig);
  }

  let totalMissingCells = 0;
  const qualityIssues: QualityIssue[] = [];
  const columnProfiles: ColumnProfile[] = [];
  const numericColumnNames: string[] = [];

  if (duplicateRows > 0) {
    qualityIssues.push({
      severity: duplicateRows / Math.max(rowCount, 1) > 0.05 ? "high" : "medium",
      category: "duplicates",
      column: null,
      message: `Detected ${duplicateRows} exact duplicate row(s) across ${rowCount} records.`,
      affectedRows: duplicateRows,
    });
  }

  for (const col of columns) {
    const nonNullValues: unknown[] = [];
    let missingCount = 0;
    const freqMap = new Map<string, number>();

    for (const row of rows) {
      const val = row[col];
      if (val === null || val === undefined || (typeof val === "string" && val.trim() === "")) {
        missingCount++;
      } else {
        nonNullValues.push(val);
        const key = String(val);
        freqMap.set(key, (freqMap.get(key) ?? 0) + 1);
      }
    }

    totalMissingCells += missingCount;
    const missingPercent = rowCount > 0 ? round((missingCount / rowCount) * 100, 1) : 0;

    // Infer type
    let numCount = 0;
    let dateCount = 0;
    let boolCount = 0;
    const numericVals: number[] = [];
    const dateVals: Array<{ ts: number; raw: string }> = [];

    for (const val of nonNullValues) {
      if (typeof val === "boolean" || val === "true" || val === "false") {
        boolCount++;
      }
      const n = toNumber(val);
      if (n !== null) {
        numCount++;
        numericVals.push(n);
      } else {
        const d = isDateLike(val);
        if (d !== null) {
          dateCount++;
          dateVals.push({ ts: d, raw: String(val) });
        }
      }
    }

    const totalNonNull = nonNullValues.length;
    let inferredType: "number" | "string" | "date" | "boolean" = "string";
    if (totalNonNull > 0) {
      if (boolCount / totalNonNull >= 0.9) inferredType = "boolean";
      else if (numCount / totalNonNull >= 0.8) inferredType = "number";
      else if (dateCount / totalNonNull >= 0.8) inferredType = "date";
    }

    if (inferredType === "number") numericColumnNames.push(col);

    // Mixed type warning
    if (inferredType === "number" && numCount < totalNonNull) {
      const invalidCount = totalNonNull - numCount;
      qualityIssues.push({
        severity: "medium",
        category: "type_mismatch",
        column: col,
        message: `Column '${col}' is predominantly numeric but contains ${invalidCount} non-numeric value(s).`,
        affectedRows: invalidCount,
      });
    }

    if (missingCount > 0) {
      qualityIssues.push({
        severity: missingPercent >= 15 ? "high" : missingPercent >= 5 ? "medium" : "low",
        category: "missing_values",
        column: col,
        message: `Column '${col}' has ${missingCount} missing value(s) (${missingPercent}%).`,
        affectedRows: missingCount,
      });
    }

    // Mode & top frequencies
    const sortedFreqs = [...freqMap.entries()].sort((a, b) => b[1] - a[1]);
    const mode = sortedFreqs.length > 0 ? sortedFreqs[0][0] : null;
    const topFrequencies: FrequencyBucket[] = sortedFreqs.slice(0, 6).map(([label, count]) => ({
      label,
      count,
      percent: totalNonNull > 0 ? round((count / totalNonNull) * 100, 1) : 0,
    }));

    // Numeric statistics
    let min: number | null = null;
    let max: number | null = null;
    let mean: number | null = null;
    let median: number | null = null;
    let stdDev: number | null = null;
    let p25: number | null = null;
    let p75: number | null = null;
    let outliersCount = 0;

    if (inferredType === "number" && numericVals.length > 0) {
      const sorted = [...numericVals].sort((a, b) => a - b);
      min = round(sorted[0], 4);
      max = round(sorted[sorted.length - 1], 4);
      const sum = sorted.reduce((acc, v) => acc + v, 0);
      const rawMean = sum / sorted.length;
      mean = round(rawMean, 2);
      median = round(quantile(sorted, 0.5), 2);
      p25 = round(quantile(sorted, 0.25), 2);
      p75 = round(quantile(sorted, 0.75), 2);
      const variance =
        sorted.reduce((acc, v) => acc + Math.pow(v - rawMean, 2), 0) /
        Math.max(sorted.length - 1, 1);
      stdDev = round(Math.sqrt(variance), 2);

      const iqr = (p75 ?? 0) - (p25 ?? 0);
      if (iqr > 0) {
        const lower = (p25 ?? 0) - 1.5 * iqr;
        const upper = (p75 ?? 0) + 1.5 * iqr;
        outliersCount = sorted.filter((v) => v < lower || v > upper).length;
        if (outliersCount > 0) {
          qualityIssues.push({
            severity: outliersCount / sorted.length > 0.08 ? "high" : "low",
            category: "outliers",
            column: col,
            message: `Column '${col}' contains ${outliersCount} statistical outlier(s) outside 1.5x IQR [${round(lower, 2)}, ${round(upper, 2)}].`,
            affectedRows: outliersCount,
          });
        }
      }
    }

    let minDate: string | null = null;
    let maxDate: string | null = null;
    if (inferredType === "date" && dateVals.length > 0) {
      dateVals.sort((a, b) => a.ts - b.ts);
      minDate = dateVals[0].raw;
      maxDate = dateVals[dateVals.length - 1].raw;
    }

    columnProfiles.push({
      name: col,
      inferredType,
      missingCount,
      missingPercent,
      uniqueCount: freqMap.size,
      min,
      max,
      mean,
      median,
      mode,
      stdDev,
      p25,
      p75,
      outliersCount,
      minDate,
      maxDate,
      sampleValues: nonNullValues.slice(0, 5).map((v) => String(v)),
      topFrequencies,
    });
  }

  // Pairwise Pearson correlations for numeric columns (up to 10 numeric cols)
  const correlations: CorrelationPair[] = [];
  const corrCols = numericColumnNames.slice(0, 10);
  for (let i = 0; i < corrCols.length; i++) {
    for (let j = i + 1; j < corrCols.length; j++) {
      const colA = corrCols[i];
      const colB = corrCols[j];
      const xs: number[] = [];
      const ys: number[] = [];
      for (const row of rows) {
        const a = toNumber(row[colA]);
        const b = toNumber(row[colB]);
        if (a !== null && b !== null) {
          xs.push(a);
          ys.push(b);
        }
      }
      const r = pearsonCorrelation(xs, ys);
      if (r !== null && Number.isFinite(r)) {
        correlations.push({ columnA: colA, columnB: colB, coefficient: round(r, 3) });
      }
    }
  }
  correlations.sort((a, b) => Math.abs(b.coefficient) - Math.abs(a.coefficient));

  const totalCells = Math.max(rowCount * columnCount, 1);
  const completenessScore = round(((totalCells - totalMissingCells) / totalCells) * 100, 1);
  const dupPenalty = Math.min(15, (duplicateRows / Math.max(rowCount, 1)) * 100);
  const issuePenalty = Math.min(
    20,
    qualityIssues.filter((i) => i.severity === "high").length * 5 +
      qualityIssues.filter((i) => i.severity === "medium").length * 2,
  );
  const qualityScore = round(Math.max(0, Math.min(100, completenessScore - dupPenalty - issuePenalty)), 1);

  return {
    fileId,
    fileName,
    rowCount,
    columnCount,
    duplicateRows,
    missingCells: totalMissingCells,
    completenessScore,
    qualityScore,
    columns: columnProfiles,
    qualityIssues,
    correlations,
  };
}

export interface ExploreParams {
  groupBy?: string | null;
  metricColumn?: string | null;
  aggregation?: "sum" | "avg" | "count" | "min" | "max" | "median";
  filterColumn?: string | null;
  filterOperator?: "eq" | "neq" | "contains" | "gt" | "gte" | "lt" | "lte";
  filterValue?: string | null;
  sortBy?: string | null;
  sortDir?: "asc" | "desc";
  limit?: number;
}

export function exploreDatasetRows(
  columns: string[],
  rows: Record<string, unknown>[],
  params: ExploreParams,
): {
  columns: string[];
  rows: Record<string, unknown>[];
  totalMatched: number;
  computationNote: string;
} {
  let filtered = rows;

  if (params.filterColumn && params.filterValue !== undefined && params.filterValue !== null && params.filterValue !== "") {
    const col = params.filterColumn;
    const op = params.filterOperator ?? "eq";
    const targetStr = String(params.filterValue).toLowerCase();
    const targetNum = toNumber(params.filterValue);

    filtered = rows.filter((row) => {
      const val = row[col];
      if (val === null || val === undefined) return false;
      const valStr = String(val).toLowerCase();
      const valNum = toNumber(val);
      switch (op) {
        case "eq":
          return targetNum !== null && valNum !== null ? valNum === targetNum : valStr === targetStr;
        case "neq":
          return targetNum !== null && valNum !== null ? valNum !== targetNum : valStr !== targetStr;
        case "contains":
          return valStr.includes(targetStr);
        case "gt":
          return targetNum !== null && valNum !== null ? valNum > targetNum : valStr > targetStr;
        case "gte":
          return targetNum !== null && valNum !== null ? valNum >= targetNum : valStr >= targetStr;
        case "lt":
          return targetNum !== null && valNum !== null ? valNum < targetNum : valStr < targetStr;
        case "lte":
          return targetNum !== null && valNum !== null ? valNum <= targetNum : valStr <= targetStr;
        default:
          return true;
      }
    });
  }

  const totalMatched = filtered.length;
  const limit = Math.min(Math.max(params.limit ?? 100, 1), 500);

  if (params.groupBy && columns.includes(params.groupBy)) {
    const groupCol = params.groupBy;
    const agg = params.aggregation ?? "sum";
    const metricCol = params.metricColumn && columns.includes(params.metricColumn) ? params.metricColumn : null;
    const groups = new Map<string, number[]>();
    const groupCounts = new Map<string, number>();

    for (const row of filtered) {
      const key = row[groupCol] == null ? "(Missing)" : String(row[groupCol]);
      groupCounts.set(key, (groupCounts.get(key) ?? 0) + 1);
      if (metricCol) {
        const n = toNumber(row[metricCol]);
        if (n !== null) {
          const arr = groups.get(key) ?? [];
          arr.push(n);
          groups.set(key, arr);
        }
      }
    }

    const metricLabel = metricCol ? `${agg}_${metricCol}` : "count";
    let aggregated: Record<string, unknown>[] = [...groupCounts.entries()].map(([key, count]) => {
      const vals = groups.get(key) ?? [];
      let value = count;
      if (metricCol && agg !== "count") {
        if (vals.length === 0) {
          value = 0;
        } else if (agg === "sum") {
          value = round(vals.reduce((a, b) => a + b, 0), 2);
        } else if (agg === "avg") {
          value = round(vals.reduce((a, b) => a + b, 0) / vals.length, 2);
        } else if (agg === "min") {
          value = round(Math.min(...vals), 2);
        } else if (agg === "max") {
          value = round(Math.max(...vals), 2);
        } else if (agg === "median") {
          const sorted = [...vals].sort((a, b) => a - b);
          value = round(quantile(sorted, 0.5), 2);
        }
      }
      return {
        [groupCol]: key,
        [metricLabel]: value,
        record_count: count,
      };
    });

    const sortCol = params.sortBy && aggregated[0] && params.sortBy in aggregated[0] ? params.sortBy : metricLabel;
    const dir = params.sortDir === "asc" ? 1 : -1;
    aggregated.sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
      return String(av ?? "").localeCompare(String(bv ?? "")) * dir;
    });

    aggregated = aggregated.slice(0, limit);
    return {
      columns: [groupCol, metricLabel, "record_count"],
      rows: aggregated,
      totalMatched,
      computationNote: `Computed ${agg.toUpperCase()}(${metricCol ?? "records"}) grouped by '${groupCol}' across ${totalMatched} matched row(s).`,
    };
  }

  // Un-grouped exploration (filter + sort + slice)
  const outRows = [...filtered];
  if (params.sortBy && columns.includes(params.sortBy)) {
    const sortCol = params.sortBy;
    const dir = params.sortDir === "asc" ? 1 : -1;
    outRows.sort((a, b) => {
      const an = toNumber(a[sortCol]);
      const bn = toNumber(b[sortCol]);
      if (an !== null && bn !== null) return (an - bn) * dir;
      return String(a[sortCol] ?? "").localeCompare(String(b[sortCol] ?? "")) * dir;
    });
  }

  return {
    columns,
    rows: outRows.slice(0, limit),
    totalMatched,
    computationNote: `Returned ${Math.min(outRows.length, limit)} of ${totalMatched} matched row(s).`,
  };
}

export interface AdvancedAnalysisResult {
  title: string;
  analysisType: string;
  status: "completed" | "insufficient_data" | "failed";
  summary: string;
  findings: string[];
  metrics: Array<{ label: string; value: string; unit?: string | null }>;
  resultRows: Record<string, unknown>[];
  chartSpec: Record<string, unknown> | null;
  methodology: string;
  limitations: string;
}

export function runAdvancedDatasetAnalysis(
  columns: string[],
  rows: Record<string, unknown>[],
  profile: DatasetProfile,
  input: {
    title?: string;
    analysisType: "summary" | "correlation" | "anomaly" | "trend" | "forecast" | "regression" | "clustering";
    targetColumn?: string | null;
    groupColumn?: string | null;
    dateColumn?: string | null;
    featureColumns?: string[];
    language?: "en" | "ar";
  },
): AdvancedAnalysisResult {
  const numericCols = profile.columns.filter((c) => c.inferredType === "number");
  const dateCols = profile.columns.filter((c) => c.inferredType === "date");
  const catCols = profile.columns.filter((c) => c.inferredType === "string");
  const targetCol =
    input.targetColumn && columns.includes(input.targetColumn)
      ? input.targetColumn
      : numericCols[0]?.name ?? null;

  if (input.analysisType === "summary") {
    const metrics = [
      { label: "Total Records", value: String(profile.rowCount), unit: "rows" },
      { label: "Columns", value: String(profile.columnCount), unit: "fields" },
      { label: "Data Quality Score", value: `${profile.qualityScore}%`, unit: null },
      { label: "Completeness", value: `${profile.completenessScore}%`, unit: null },
    ];
    const findings: string[] = [
      `Dataset contains ${profile.rowCount} rows and ${profile.columnCount} columns (${numericCols.length} numeric, ${catCols.length} categorical, ${dateCols.length} date).`,
      `Overall data completeness is ${profile.completenessScore}% with ${profile.duplicateRows} duplicate row(s) and ${profile.missingCells} missing cell(s).`,
    ];
    for (const nc of numericCols.slice(0, 3)) {
      findings.push(
        `${nc.name}: mean ${nc.mean}, median ${nc.median}, range [${nc.min} to ${nc.max}], std dev ${nc.stdDev}.`,
      );
    }
    const groupCol = input.groupColumn && columns.includes(input.groupColumn) ? input.groupColumn : catCols[0]?.name;
    let chartSpec: Record<string, unknown> | null = null;
    let resultRows: Record<string, unknown>[] = profile.columns.map((c) => ({
      Column: c.name,
      Type: c.inferredType,
      Unique: c.uniqueCount,
      Missing: c.missingCount,
      Mean: c.mean ?? "-",
      Median: c.median ?? "-",
    }));
    if (groupCol && targetCol) {
      const exp = exploreDatasetRows(columns, rows, {
        groupBy: groupCol,
        metricColumn: targetCol,
        aggregation: "sum",
        sortDir: "desc",
        limit: 10,
      });
      chartSpec = {
        chartType: "bar",
        title: `${targetCol} by ${groupCol}`,
        xKey: groupCol,
        yKey: `sum_${targetCol}`,
        data: exp.rows,
      };
      resultRows = exp.rows;
    }
    return {
      title: input.title || `Executive Statistical Summary — ${profile.fileName}`,
      analysisType: "summary",
      status: "completed",
      summary: `Computed full descriptive statistics across ${profile.rowCount} rows and ${profile.columnCount} columns with a ${profile.qualityScore}% data quality score.`,
      findings,
      metrics,
      resultRows,
      chartSpec,
      methodology: "Descriptive profiling: arithmetic mean, linear-interpolated quantiles (P25/P50/P75), sample standard deviation, exact duplicate row hashing, and 1.5x IQR outlier bounds.",
      limitations: "Descriptive statistics summarize observed records only and do not establish causality.",
    };
  }

  if (input.analysisType === "correlation") {
    if (numericCols.length < 2) {
      return {
        title: input.title || "Correlation Analysis",
        analysisType: "correlation",
        status: "insufficient_data",
        summary: "Correlation analysis requires at least 2 numeric columns.",
        findings: ["This dataset does not have enough numeric columns to compute pairwise correlations."],
        metrics: [{ label: "Numeric Columns Found", value: String(numericCols.length), unit: null }],
        resultRows: [],
        chartSpec: null,
        methodology: "Pairwise Pearson product-moment correlation coefficient (r).",
        limitations: "Requires >= 2 numeric columns and >= 3 complete paired observations.",
      };
    }
    const top = profile.correlations[0];
    const findings = profile.correlations.slice(0, 6).map((c) => {
      const strength =
        Math.abs(c.coefficient) >= 0.7 ? "Strong" : Math.abs(c.coefficient) >= 0.4 ? "Moderate" : "Weak";
      const dir = c.coefficient >= 0 ? "positive" : "negative";
      return `${strength} ${dir} correlation between '${c.columnA}' and '${c.columnB}' (r = ${c.coefficient}).`;
    });
    return {
      title: input.title || `Correlation Matrix — ${profile.fileName}`,
      analysisType: "correlation",
      status: "completed",
      summary: top
        ? `Strongest linear relationship observed between ${top.columnA} and ${top.columnB} (r = ${top.coefficient}).`
        : "Computed pairwise Pearson correlations across numeric variables.",
      findings,
      metrics: [
        { label: "Pairs Analyzed", value: String(profile.correlations.length), unit: "pairs" },
        { label: "Strongest |r|", value: top ? String(Math.abs(top.coefficient)) : "0", unit: null },
      ],
      resultRows: profile.correlations.map((c) => ({
        Column_A: c.columnA,
        Column_B: c.columnB,
        Pearson_r: c.coefficient,
      })),
      chartSpec: {
        chartType: "bar",
        title: "Top Pairwise Correlations (Pearson r)",
        xKey: "pair",
        yKey: "coefficient",
        data: profile.correlations.slice(0, 10).map((c) => ({
          pair: `${c.columnA} vs ${c.columnB}`,
          coefficient: c.coefficient,
        })),
      },
      methodology: "Pairwise Pearson correlation coefficient calculated over complete numeric record pairs.",
      limitations: "Pearson correlation captures linear relationships only and is sensitive to extreme outliers. Correlation does not imply causation.",
    };
  }

  if (input.analysisType === "anomaly") {
    if (!targetCol) {
      return {
        title: input.title || "Anomaly Detection",
        analysisType: "anomaly",
        status: "insufficient_data",
        summary: "Anomaly detection requires a numeric target column.",
        findings: ["No numeric column available for outlier detection."],
        metrics: [],
        resultRows: [],
        chartSpec: null,
        methodology: "Tukey 1.5x IQR fencing and Z-score (|z| > 2.5) anomaly scoring.",
        limitations: "Requires at least 5 numeric observations.",
      };
    }
    const vals: Array<{ rowIndex: number; value: number; row: Record<string, unknown> }> = [];
    rows.forEach((row, idx) => {
      const n = toNumber(row[targetCol]);
      if (n !== null) vals.push({ rowIndex: idx + 1, value: n, row });
    });
    if (vals.length < 5) {
      return {
        title: input.title || `Anomaly Detection — ${targetCol}`,
        analysisType: "anomaly",
        status: "insufficient_data",
        summary: `Only ${vals.length} numeric values found in '${targetCol}'; at least 5 are required.`,
        findings: ["Insufficient numeric records to distinguish anomalies from normal variance."],
        metrics: [{ label: "Valid Numeric Rows", value: String(vals.length), unit: null }],
        resultRows: [],
        chartSpec: null,
        methodology: "Tukey 1.5x IQR and Z-score (|z| > 2.5).",
        limitations: "Small sample sizes yield unreliable quartile and variance estimates.",
      };
    }
    const sorted = vals.map((v) => v.value).sort((a, b) => a - b);
    const q1 = quantile(sorted, 0.25);
    const q3 = quantile(sorted, 0.75);
    const iqr = q3 - q1;
    const lower = q1 - 1.5 * iqr;
    const upper = q3 + 1.5 * iqr;
    const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
    const std = Math.sqrt(
      sorted.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / Math.max(sorted.length - 1, 1),
    );

    const anomalies = vals
      .map((item) => {
        const z = std > 0 ? (item.value - mean) / std : 0;
        const isOutlier = (iqr > 0 && (item.value < lower || item.value > upper)) || Math.abs(z) > 2.5;
        return { ...item, zScore: round(z, 2), isOutlier };
      })
      .filter((x) => x.isOutlier);

    const labelCol = catCols[0]?.name ?? dateCols[0]?.name ?? null;
    const resultRows = anomalies.slice(0, 30).map((a) => ({
      Row: a.rowIndex,
      ...(labelCol ? { [labelCol]: a.row[labelCol] } : {}),
      [targetCol]: a.value,
      Z_Score: a.zScore,
      Direction: a.value > mean ? "Above normal" : "Below normal",
    }));

    return {
      title: input.title || `Anomaly Detection — ${targetCol}`,
      analysisType: "anomaly",
      status: "completed",
      summary: `Scanned ${vals.length} numeric records in '${targetCol}' and identified ${anomalies.length} anomalous observation(s).`,
      findings: [
        `Normal IQR range for '${targetCol}': [${round(lower, 2)}, ${round(upper, 2)}] (Mean: ${round(mean, 2)}, Std Dev: ${round(std, 2)}).`,
        anomalies.length > 0
          ? `Found ${anomalies.length} outlier(s) representing ${round((anomalies.length / vals.length) * 100, 1)}% of valid rows.`
          : `No statistical anomalies detected outside 1.5x IQR or |z| > 2.5.`,
      ],
      metrics: [
        { label: "Records Scanned", value: String(vals.length), unit: null },
        { label: "Anomalies Flagged", value: String(anomalies.length), unit: null },
        { label: "Upper Fence", value: String(round(upper, 2)), unit: null },
        { label: "Lower Fence", value: String(round(lower, 2)), unit: null },
      ],
      resultRows,
      chartSpec: {
        chartType: "line",
        title: `${targetCol} Values Across Records`,
        xKey: "record",
        yKey: targetCol,
        data: vals.slice(0, 50).map((v) => ({
          record: labelCol ? String(v.row[labelCol] ?? `#${v.rowIndex}`) : `#${v.rowIndex}`,
          [targetCol]: v.value,
        })),
      },
      methodology: "Combined Tukey 1.5x Interquartile Range fencing and standardized Z-score threshold (|z| > 2.5).",
      limitations: "Statistical outliers may represent legitimate business peaks or data-entry errors; domain verification is recommended.",
    };
  }

  if (input.analysisType === "trend" || input.analysisType === "forecast") {
    const dateCol =
      input.dateColumn && columns.includes(input.dateColumn)
        ? input.dateColumn
        : dateCols[0]?.name ?? null;
    if (!dateCol || !targetCol) {
      return {
        title: input.title || (input.analysisType === "forecast" ? "Forecasting" : "Trend Analysis"),
        analysisType: input.analysisType,
        status: "insufficient_data",
        summary: "Time-based trend and forecasting require both a date column and a numeric target column.",
        findings: [
          `Detected date columns: ${dateCols.length}. Detected numeric columns: ${numericCols.length}.`,
        ],
        metrics: [],
        resultRows: [],
        chartSpec: null,
        methodology: "Chronological period aggregation with Ordinary Least Squares (OLS) linear trend slope.",
        limitations: "Cannot run time-series analysis without a valid date column and numeric metric.",
      };
    }

    // Group by YYYY-MM or raw date string
    const buckets = new Map<string, number>();
    for (const row of rows) {
      const rawDate = row[dateCol];
      const num = toNumber(row[targetCol]);
      if (!rawDate || num === null) continue;
      const str = String(rawDate).trim();
      const period = /^\d{4}-\d{2}/.test(str) ? str.slice(0, 7) : str;
      buckets.set(period, (buckets.get(period) ?? 0) + num);
    }

    const series = [...buckets.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([period, total], idx) => ({ idx, period, value: round(total, 2), type: "Observed" }));

    if (series.length < 4) {
      return {
        title: input.title || `${input.analysisType === "forecast" ? "Forecast" : "Trend"} — ${targetCol}`,
        analysisType: input.analysisType,
        status: "insufficient_data",
        summary: `Only ${series.length} distinct time period(s) found; at least 4 chronological periods are required for reliable ${input.analysisType}.`,
        findings: ["Insufficient time-series depth to model trend or forecast accurately."],
        metrics: [{ label: "Time Periods Found", value: String(series.length), unit: null }],
        resultRows: series,
        chartSpec: null,
        methodology: "Chronological OLS linear regression trend model.",
        limitations: "Minimum 4 distinct chronological periods required before extrapolating trends.",
      };
    }

    // OLS linear regression on index -> value
    const n = series.length;
    const sumX = series.reduce((a, p) => a + p.idx, 0);
    const sumY = series.reduce((a, p) => a + p.value, 0);
    const sumXY = series.reduce((a, p) => a + p.idx * p.value, 0);
    const sumXX = series.reduce((a, p) => a + p.idx * p.idx, 0);
    const denom = n * sumXX - sumX * sumX;
    const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
    const intercept = (sumY - slope * sumX) / n;

    const firstVal = series[0].value;
    const lastVal = series[n - 1].value;
    const growthPct = firstVal !== 0 ? round(((lastVal - firstVal) / Math.abs(firstVal)) * 100, 1) : 0;

    const outputSeries = series.map((p) => ({
      Period: p.period,
      [targetCol]: p.value,
      Type: "Observed",
    }));

    if (input.analysisType === "forecast") {
      for (let step = 1; step <= 3; step++) {
        const predicted = round(Math.max(0, intercept + slope * (n - 1 + step)), 2);
        outputSeries.push({
          Period: `Forecast +${step}`,
          [targetCol]: predicted,
          Type: "Forecast",
        });
      }
    }

    return {
      title: input.title || `${input.analysisType === "forecast" ? "3-Period Forecast" : "Trend Analysis"} — ${targetCol}`,
      analysisType: input.analysisType,
      status: "completed",
      summary: `${targetCol} moved from ${firstVal} (${series[0].period}) to ${lastVal} (${series[n - 1].period}), a ${growthPct >= 0 ? "+" : ""}${growthPct}% change with an average slope of ${round(slope, 2)} per period.`,
      findings: [
        `Observed ${n} chronological periods from ${series[0].period} to ${series[n - 1].period}.`,
        `Linear trend slope is ${slope >= 0 ? "+" : ""}${round(slope, 2)} per period (${slope >= 0 ? "upward" : "downward"} trajectory).`,
        ...(input.analysisType === "forecast"
          ? [
              `Next 3 projected periods: ${outputSeries
                .slice(-3)
                .map((r) => `${r.Period}: ${r[targetCol]}`)
                .join(", ")}.`,
            ]
          : []),
      ],
      metrics: [
        { label: "Periods Analyzed", value: String(n), unit: null },
        { label: "Net Change", value: `${growthPct >= 0 ? "+" : ""}${growthPct}%`, unit: null },
        { label: "Trend Slope", value: `${slope >= 0 ? "+" : ""}${round(slope, 2)}`, unit: "/period" },
      ],
      resultRows: outputSeries,
      chartSpec: {
        chartType: "line",
        title: `${targetCol} ${input.analysisType === "forecast" ? "Observed & Projected" : "Over Time"}`,
        xKey: "Period",
        yKey: targetCol,
        data: outputSeries,
      },
      methodology: "Period-level aggregation followed by Ordinary Least Squares (OLS) linear trend estimation.",
      limitations:
        input.analysisType === "forecast"
          ? "Linear extrapolation assumes continuation of historical trend and does not model seasonality, external shocks, or structural breaks."
          : "Aggregated period totals may mask intra-period volatility.",
    };
  }

  if (input.analysisType === "regression") {
    const xCol =
      input.featureColumns?.[0] && columns.includes(input.featureColumns[0])
        ? input.featureColumns[0]
        : numericCols.find((c) => c.name !== targetCol)?.name ?? null;
    if (!targetCol || !xCol) {
      return {
        title: input.title || "Linear Regression",
        analysisType: "regression",
        status: "insufficient_data",
        summary: "Regression requires at least 2 numeric columns (predictor X and target Y).",
        findings: ["Select both a numeric target and a numeric feature column."],
        metrics: [],
        resultRows: [],
        chartSpec: null,
        methodology: "Ordinary Least Squares (OLS) simple linear regression.",
        limitations: "Requires >= 5 paired numeric observations.",
      };
    }

    const pairs: Array<{ x: number; y: number }> = [];
    for (const row of rows) {
      const x = toNumber(row[xCol]);
      const y = toNumber(row[targetCol]);
      if (x !== null && y !== null) pairs.push({ x, y });
    }
    if (pairs.length < 5) {
      return {
        title: input.title || `Regression: ${targetCol} ~ ${xCol}`,
        analysisType: "regression",
        status: "insufficient_data",
        summary: `Only ${pairs.length} paired numeric records found; at least 5 are required.`,
        findings: ["Insufficient paired observations for regression."],
        metrics: [],
        resultRows: [],
        chartSpec: null,
        methodology: "OLS simple linear regression.",
        limitations: "Minimum 5 paired observations required.",
      };
    }

    const n = pairs.length;
    const meanX = pairs.reduce((a, p) => a + p.x, 0) / n;
    const meanY = pairs.reduce((a, p) => a + p.y, 0) / n;
    let num = 0;
    let den = 0;
    for (const p of pairs) {
      num += (p.x - meanX) * (p.y - meanY);
      den += Math.pow(p.x - meanX, 2);
    }
    const slope = den !== 0 ? num / den : 0;
    const intercept = meanY - slope * meanX;
    let ssRes = 0;
    let ssTot = 0;
    for (const p of pairs) {
      const pred = intercept + slope * p.x;
      ssRes += Math.pow(p.y - pred, 2);
      ssTot += Math.pow(p.y - meanY, 2);
    }
    const r2 = ssTot !== 0 ? round(1 - ssRes / ssTot, 4) : 0;
    const rmse = round(Math.sqrt(ssRes / n), 2);

    return {
      title: input.title || `OLS Regression: ${targetCol} vs ${xCol}`,
      analysisType: "regression",
      status: "completed",
      summary: `Fitted ${targetCol} = ${round(intercept, 2)} + ${round(slope, 4)} * ${xCol} across ${n} records (R² = ${r2}, RMSE = ${rmse}).`,
      findings: [
        `Each +1 unit increase in '${xCol}' is associated with a ${slope >= 0 ? "+" : ""}${round(slope, 4)} change in '${targetCol}'.`,
        `The model explains ${round(r2 * 100, 1)}% of the variance in '${targetCol}' (R² = ${r2}).`,
      ],
      metrics: [
        { label: "R-Squared (R²)", value: String(r2), unit: null },
        { label: "Slope", value: String(round(slope, 4)), unit: null },
        { label: "Intercept", value: String(round(intercept, 2)), unit: null },
        { label: "RMSE", value: String(rmse), unit: null },
      ],
      resultRows: pairs.slice(0, 30).map((p, idx) => ({
        Sample: idx + 1,
        [xCol]: p.x,
        Actual: p.y,
        Predicted: round(intercept + slope * p.x, 2),
      })),
      chartSpec: {
        chartType: "scatter",
        title: `${targetCol} vs ${xCol}`,
        xKey: xCol,
        yKey: targetCol,
        data: pairs.slice(0, 60).map((p) => ({ [xCol]: p.x, [targetCol]: p.y })),
      },
      methodology: "Ordinary Least Squares (OLS) simple linear regression with coefficient of determination (R²) and RMSE.",
      limitations: "Assumes a linear relationship and homoscedastic errors; does not control for confounding variables.",
    };
  }

  // Clustering (3-means on 2 numeric columns)
  const f1 = targetCol;
  const f2 =
    input.featureColumns?.find((c) => c !== f1 && columns.includes(c)) ??
    numericCols.find((c) => c.name !== f1)?.name ??
    null;
  if (!f1 || !f2) {
    return {
      title: input.title || "K-Means Clustering",
      analysisType: "clustering",
      status: "insufficient_data",
      summary: "Clustering requires at least 2 numeric columns.",
      findings: ["Insufficient numeric dimensions for clustering."],
      metrics: [],
      resultRows: [],
      chartSpec: null,
      methodology: "Standardized K-Means clustering (k=3).",
      limitations: "Requires at least 2 numeric columns and 6 complete observations.",
    };
  }
  const pts: Array<{ x: number; y: number }> = [];
  for (const row of rows) {
    const x = toNumber(row[f1]);
    const y = toNumber(row[f2]);
    if (x !== null && y !== null) pts.push({ x, y });
  }
  if (pts.length < 6) {
    return {
      title: input.title || `Clustering (${f1}, ${f2})`,
      analysisType: "clustering",
      status: "insufficient_data",
      summary: `Only ${pts.length} complete numeric points found; at least 6 are required for 3-cluster segmentation.`,
      findings: ["Dataset is too small for meaningful clustering."],
      metrics: [],
      resultRows: [],
      chartSpec: null,
      methodology: "Standardized K-Means (k=3).",
      limitations: "Requires >= 6 complete observations.",
    };
  }

  // Normalize & run deterministic k=3 k-means (15 iterations)
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const norm = pts.map((p) => ({
    nx: maxX > minX ? (p.x - minX) / (maxX - minX) : 0,
    ny: maxY > minY ? (p.y - minY) / (maxY - minY) : 0,
    x: p.x,
    y: p.y,
  }));

  const k = 3;
  let centroids = [
    { nx: norm[0].nx, ny: norm[0].ny },
    { nx: norm[Math.floor(norm.length / 2)].nx, ny: norm[Math.floor(norm.length / 2)].ny },
    { nx: norm[norm.length - 1].nx, ny: norm[norm.length - 1].ny },
  ];
  let assignments = new Array<number>(norm.length).fill(0);

  for (let iter = 0; iter < 15; iter++) {
    assignments = norm.map((p) => {
      let best = 0;
      let bestDist = Infinity;
      for (let c = 0; c < k; c++) {
        const d = Math.hypot(p.nx - centroids[c].nx, p.ny - centroids[c].ny);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      return best;
    });
    centroids = centroids.map((prev, c) => {
      const members = norm.filter((_, idx) => assignments[idx] === c);
      if (members.length === 0) return prev;
      return {
        nx: members.reduce((a, m) => a + m.nx, 0) / members.length,
        ny: members.reduce((a, m) => a + m.ny, 0) / members.length,
      };
    });
  }

  const clusterRows = [0, 1, 2].map((c) => {
    const members = norm.filter((_, idx) => assignments[idx] === c);
    const avgX = members.length ? round(members.reduce((a, m) => a + m.x, 0) / members.length, 2) : 0;
    const avgY = members.length ? round(members.reduce((a, m) => a + m.y, 0) / members.length, 2) : 0;
    return {
      Cluster: `Segment ${c + 1}`,
      Count: members.length,
      [`Avg_${f1}`]: avgX,
      [`Avg_${f2}`]: avgY,
    };
  });

  return {
    title: input.title || `K-Means Segmentation — ${f1} & ${f2}`,
    analysisType: "clustering",
    status: "completed",
    summary: `Segmented ${pts.length} records into 3 behavioral clusters using normalized '${f1}' and '${f2}'.`,
    findings: clusterRows.map(
      (cr) => `${cr.Cluster}: ${cr.Count} records (Avg ${f1}: ${cr[`Avg_${f1}`]}, Avg ${f2}: ${cr[`Avg_${f2}`]}).`,
    ),
    metrics: [
      { label: "Records Clustered", value: String(pts.length), unit: null },
      { label: "Clusters (k)", value: "3", unit: "segments" },
    ],
    resultRows: clusterRows,
    chartSpec: {
      chartType: "bar",
      title: `Cluster Sizes (${f1} & ${f2})`,
      xKey: "Cluster",
      yKey: "Count",
      data: clusterRows,
    },
    methodology: "Min-max normalized 2D K-Means clustering (k=3, 15 iterations) with Euclidean distance.",
    limitations: "K-Means assumes spherical clusters and fixed k=3; results depend on chosen feature pairs.",
  };
}
