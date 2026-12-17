import { useMemo, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Download, RefreshCw, ArrowLeft, Play, Trash2, Loader2, MessagesSquare, Sparkles, AlertTriangle, FileText } from "lucide-react";
import {
  useGetFileDetail, getGetFileDetailQueryKey, useReprocessFile, useGetDatasetProfile, getGetDatasetProfileQueryKey,
  useExploreDataset, useRunAdvancedAnalysis, useListWorkspaceAnalyses, getListWorkspaceAnalysesQueryKey,
  useGetAnalysis, getGetAnalysisQueryKey, useDeleteAnalysis, useSummarizeDocument, useCreateConversation, getListConversationsQueryKey,
  type DataExploreInput, type AnalysisRunInput, type DatasetProfile, type DocumentSummaryResult,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader, Panel, DataTable, ErrorState, BlockSkeleton, EmptyState, ConfirmDelete } from "@/components/common";
import { SpecChart } from "@/components/chart-view";
import { useToast } from "@/hooks/use-toast";
import { usePrefs, errMsg, fmtDate, fmtBytes, fmtCell } from "@/lib/prefs";
import { cn } from "@/lib/utils";

const NONE = "__none";

export default function FileStudio() {
  const params = useParams<{ fileId: string }>();
  const fileId = Number(params.fileId);
  const { tx, isAr } = usePrefs();
  const qc = useQueryClient();
  const { toast } = useToast();
  const q = useGetFileDetail(fileId, { query: { enabled: !!fileId, queryKey: getGetFileDetailQueryKey(fileId) } });
  const reprocess = useReprocessFile();

  if (q.isLoading) return <BlockSkeleton rows={6} />;
  if (q.isError || !q.data) return <ErrorState message={errMsg(q.error, tx("File not found.", "الملف غير موجود."))} onRetry={() => q.refetch()} />;
  const { file } = q.data;
  const isDataset = file.kind === "dataset";

  const switchSheet = (sheetName: string) => reprocess.mutate({ fileId, data: { sheetName } }, {
    onSuccess: () => { qc.invalidateQueries({ queryKey: getGetFileDetailQueryKey(fileId) }); qc.invalidateQueries({ queryKey: getGetDatasetProfileQueryKey(fileId) }); toast({ title: tx("Sheet loaded", "تم تحميل الورقة"), description: sheetName }); },
    onError: (e) => toast({ title: tx("Reprocess failed", "فشلت إعادة المعالجة"), description: errMsg(e, ""), variant: "destructive" }),
  });

  return (
    <div>
      <Link href={`/app/workspaces/${file.workspaceId}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4" data-testid="link-back-workspace"><ArrowLeft className={cn("h-4 w-4", isAr && "-scale-x-100")} />{tx("Workspace", "المساحة")}</Link>
      <PageHeader eyebrow={`${file.fileType.toUpperCase()} · ${isDataset ? tx("Dataset", "بيانات") : tx("Document", "مستند")} · ${fmtBytes(file.sizeBytes)}`} title={file.originalName}
        desc={isDataset ? `${file.rowCount ?? "—"} ${tx("rows", "صف")} × ${file.columnCount ?? "—"} ${tx("columns", "عمود")}` : `${file.pageCount ?? "—"} ${tx("pages", "صفحة")} · ${q.data.wordCount ?? "—"} ${tx("words", "كلمة")}`}
        actions={<>
          {isDataset && (file.sheetNames?.length ?? 0) > 1 && (
            <Select value={file.activeSheet ?? undefined} onValueChange={switchSheet}>
              <SelectTrigger className="w-44" data-testid="select-sheet">{reprocess.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <SelectValue placeholder={tx("Sheet", "الورقة")} />}</SelectTrigger>
              <SelectContent>{file.sheetNames!.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          )}
          {isDataset && <Button variant="outline" onClick={() => switchSheet(file.activeSheet ?? "")} disabled={reprocess.isPending} data-testid="button-reprocess"><RefreshCw className="h-4 w-4 me-1.5" />{tx("Reprocess", "إعادة المعالجة")}</Button>}
          {q.data.downloadUrl && <a href={q.data.downloadUrl} className="inline-flex items-center rounded-md border px-4 py-2 text-sm hover:bg-card" data-testid="link-download-file"><Download className="h-4 w-4 me-1.5" />{tx("Download", "تنزيل")}</a>}
        </>} />
      {file.status === "failed" && <div className="mb-6"><ErrorState message={file.errorMessage ?? tx("Processing failed.", "فشلت المعالجة.")} /></div>}
      {isDataset ? <DatasetStudio fileId={fileId} workspaceId={file.workspaceId} columns={q.data.columns} preview={q.data.previewRows} /> : <DocumentStudio fileId={fileId} workspaceId={file.workspaceId} chunks={q.data.documentChunks} name={file.originalName} />}
    </div>
  );
}

function DatasetStudio({ fileId, workspaceId, columns, preview }: { fileId: number; workspaceId: number; columns: string[]; preview: Record<string, unknown>[] }) {
  const { tx } = usePrefs();
  const profile = useGetDatasetProfile(fileId, { query: { enabled: !!fileId, queryKey: getGetDatasetProfileQueryKey(fileId) } });
  return (
    <Tabs defaultValue="preview">
      <TabsList className="mb-6 flex-wrap h-auto">
        <TabsTrigger value="preview" data-testid="tab-preview">{tx("Preview", "معاينة")}</TabsTrigger>
        <TabsTrigger value="profile" data-testid="tab-profile">{tx("Profile & Quality", "الملف والجودة")}</TabsTrigger>
        <TabsTrigger value="explore" data-testid="tab-explore">{tx("Explorer", "المستكشف")}</TabsTrigger>
        <TabsTrigger value="analytics" data-testid="tab-analytics">{tx("Advanced Analytics", "تحليلات متقدمة")}</TabsTrigger>
      </TabsList>
      <TabsContent value="preview"><DataTable columns={columns} rows={preview} testId="table-preview" /></TabsContent>
      <TabsContent value="profile">
        {profile.isLoading ? <BlockSkeleton rows={5} /> : profile.isError || !profile.data ? <ErrorState message={errMsg(profile.error, tx("Profile unavailable.", "الملف التعريفي غير متاح."))} onRetry={() => profile.refetch()} /> : <ProfileView p={profile.data} />}
      </TabsContent>
      <TabsContent value="explore"><Explorer fileId={fileId} columns={columns} /></TabsContent>
      <TabsContent value="analytics"><Analytics fileId={fileId} workspaceId={workspaceId} columns={columns} numeric={profile.data?.columns.filter((c) => c.inferredType === "number").map((c) => c.name) ?? columns} dates={profile.data?.columns.filter((c) => c.inferredType === "date").map((c) => c.name) ?? []} /></TabsContent>
    </Tabs>
  );
}

function ProfileView({ p }: { p: DatasetProfile }) {
  const { tx } = usePrefs();
  const score = Math.round(p.qualityScore);
  const numCols = p.columns.filter((c) => c.inferredType === "number").map((c) => c.name);
  const corrMap = useMemo(() => { const m = new Map<string, number>(); p.correlations.forEach((c) => { m.set(`${c.columnA}|${c.columnB}`, c.coefficient); m.set(`${c.columnB}|${c.columnA}`, c.coefficient); }); return m; }, [p.correlations]);
  const matrixCols = numCols.slice(0, 8);
  const sev = { high: "bg-destructive/10 text-destructive border-destructive/30", medium: "bg-saffron/10 text-saffron border-saffron/30", low: "bg-muted text-muted-foreground" };
  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-[260px_1fr] gap-6">
        <div className="rounded-xl bg-primary text-primary-foreground p-6 flex flex-col items-center justify-center" data-testid="text-quality-score">
          <div className="relative h-36 w-36">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90"><circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="8" /><circle cx="50" cy="50" r="42" fill="none" stroke="hsl(var(--saffron))" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(score / 100) * 264} 264`} /></svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="font-display text-5xl">{score}</span><span className="text-[10px] uppercase tracking-widest opacity-70">{tx("Quality", "الجودة")}</span></div>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[[tx("Rows", "الصفوف"), p.rowCount], [tx("Columns", "الأعمدة"), p.columnCount], [tx("Duplicate rows", "صفوف مكررة"), p.duplicateRows], [tx("Missing cells", "خلايا مفقودة"), p.missingCells], [tx("Completeness", "الاكتمال"), `${p.completenessScore.toFixed(1)}%`], [tx("Issues", "المشكلات"), p.qualityIssues.length], [tx("Correlations", "الارتباطات"), p.correlations.length], [tx("Outliers", "القيم الشاذة"), p.columns.reduce((s, c) => s + (c.outliersCount ?? 0), 0)]].map(([l, v]) => (
            <div key={String(l)} className="rounded-xl border bg-card p-4"><div className="text-xs text-muted-foreground">{l}</div><div className="font-display text-2xl mt-1 tabular-nums">{typeof v === "number" ? v.toLocaleString("en-US") : v}</div></div>
          ))}
        </div>
      </div>
      <Panel title={tx("Quality issues", "مشكلات الجودة")}>
        {!p.qualityIssues.length ? <p className="text-sm text-muted-foreground">{tx("No issues detected.", "لم تُكتشف مشكلات.")}</p> : (
          <ul className="space-y-2">{p.qualityIssues.map((i, k) => (
            <li key={k} className="flex items-start gap-3 text-sm"><Badge variant="outline" className={cn("text-[10px] uppercase", sev[i.severity])}>{i.severity}</Badge><div className="flex-1"><span className="font-medium">{i.category}</span>{i.column && <span className="font-mono text-xs text-muted-foreground"> [{i.column}]</span>} — {i.message}{i.affectedRows ? <span className="text-muted-foreground"> ({i.affectedRows} {tx("rows", "صف")})</span> : null}</div></li>
          ))}</ul>
        )}
      </Panel>
      <Panel title={tx("Column statistics", "إحصاءات الأعمدة")}>
        <div className="overflow-auto -m-5">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-xs"><tr>{[tx("Column", "العمود"), tx("Type", "النوع"), tx("Missing", "مفقود"), tx("Unique", "فريد"), "Min", "Mean", "Median", "Max", "Std", tx("Outliers", "شاذة"), tx("Mode / range", "المنوال / المدى")].map((h) => <th key={h} className="px-3 py-2 text-start font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>{p.columns.map((c) => (
              <tr key={c.name} className="border-t">
                <td className="px-3 py-2 font-medium whitespace-nowrap">{c.name}</td>
                <td className="px-3 py-2"><Badge variant="secondary" className="text-[10px]">{c.inferredType}</Badge></td>
                <td className="px-3 py-2 font-mono text-xs">{c.missingCount} <span className="text-muted-foreground">({c.missingPercent.toFixed(1)}%)</span></td>
                <td className="px-3 py-2 font-mono text-xs">{c.uniqueCount}</td>
                {[c.min, c.mean, c.median, c.max, c.stdDev].map((v, i) => <td key={i} className="px-3 py-2 font-mono text-xs">{fmtCell(v)}</td>)}
                <td className="px-3 py-2 font-mono text-xs">{c.outliersCount ?? 0}</td>
                <td className="px-3 py-2 text-xs text-muted-foreground whitespace-nowrap">{c.inferredType === "date" ? `${c.minDate ?? ""} → ${c.maxDate ?? ""}` : c.mode ?? "—"}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Panel>
      {matrixCols.length >= 2 && (
        <Panel title={tx("Correlation matrix", "مصفوفة الارتباط")}>
          <div className="overflow-auto" dir="ltr">
            <table className="text-xs">
              <thead><tr><th />{matrixCols.map((c) => <th key={c} className="px-1 py-1 font-medium max-w-20 truncate">{c}</th>)}</tr></thead>
              <tbody>{matrixCols.map((a) => (
                <tr key={a}><th className="pe-2 text-end font-medium whitespace-nowrap">{a}</th>
                  {matrixCols.map((b) => {
                    const v = a === b ? 1 : corrMap.get(`${a}|${b}`);
                    const bg = v == null ? "transparent" : v >= 0 ? `hsla(186, 55%, 35%, ${Math.abs(v) * 0.85})` : `hsla(14, 60%, 50%, ${Math.abs(v) * 0.85})`;
                    return <td key={b} className="h-12 w-16 text-center font-mono border border-background" style={{ background: bg, color: v != null && Math.abs(v) > 0.5 ? "#fff" : undefined }}>{v == null ? "—" : v.toFixed(2)}</td>;
                  })}
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}

function ColSelect({ value, onChange, columns, label, allowNone, testId }: { value: string; onChange: (v: string) => void; columns: string[]; label: string; allowNone?: boolean; testId: string }) {
  const { tx } = usePrefs();
  return (
    <div className="space-y-1.5"><Label className="text-xs">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger data-testid={testId}><SelectValue /></SelectTrigger>
        <SelectContent>{allowNone && <SelectItem value={NONE}>{tx("None", "لا شيء")}</SelectItem>}{columns.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
}

function Explorer({ fileId, columns }: { fileId: number; columns: string[] }) {
  const { tx } = usePrefs();
  const explore = useExploreDataset();
  const [s, setS] = useState({ groupBy: NONE, metricColumn: NONE, aggregation: "sum", filterColumn: NONE, filterOperator: "eq", filterValue: "", sortBy: NONE, sortDir: "desc", limit: "50" });
  const run = () => {
    const n = (v: string) => (v === NONE ? null : v);
    const data: DataExploreInput = {
      groupBy: n(s.groupBy), metricColumn: n(s.metricColumn), aggregation: s.aggregation as DataExploreInput["aggregation"],
      filterColumn: n(s.filterColumn), filterOperator: s.filterOperator as DataExploreInput["filterOperator"], filterValue: s.filterValue || null,
      sortBy: n(s.sortBy), sortDir: s.sortDir as DataExploreInput["sortDir"], limit: Number(s.limit) || 50,
    };
    explore.mutate({ fileId, data });
  };
  const r = explore.data;
  return (
    <div className="grid lg:grid-cols-[300px_1fr] gap-6">
      <Panel title={tx("Query", "الاستعلام")}>
        <div className="space-y-3">
          <ColSelect label={tx("Group by", "التجميع حسب")} value={s.groupBy} onChange={(v) => setS({ ...s, groupBy: v })} columns={columns} allowNone testId="select-groupby" />
          <ColSelect label={tx("Metric column", "عمود القياس")} value={s.metricColumn} onChange={(v) => setS({ ...s, metricColumn: v })} columns={columns} allowNone testId="select-metric" />
          <div className="space-y-1.5"><Label className="text-xs">{tx("Aggregation", "الدالة")}</Label>
            <Select value={s.aggregation} onValueChange={(v) => setS({ ...s, aggregation: v })}><SelectTrigger data-testid="select-aggregation"><SelectValue /></SelectTrigger>
              <SelectContent>{["sum", "avg", "count", "min", "max", "median"].map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent></Select></div>
          <ColSelect label={tx("Filter column", "عمود التصفية")} value={s.filterColumn} onChange={(v) => setS({ ...s, filterColumn: v })} columns={columns} allowNone testId="select-filter-col" />
          {s.filterColumn !== NONE && (
            <div className="grid grid-cols-[90px_1fr] gap-2">
              <Select value={s.filterOperator} onValueChange={(v) => setS({ ...s, filterOperator: v })}><SelectTrigger data-testid="select-filter-op"><SelectValue /></SelectTrigger>
                <SelectContent>{["eq", "neq", "contains", "gt", "gte", "lt", "lte"].map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent></Select>
              <Input value={s.filterValue} onChange={(e) => setS({ ...s, filterValue: e.target.value })} placeholder={tx("value", "القيمة")} data-testid="input-filter-value" />
            </div>
          )}
          <div className="grid grid-cols-[1fr_90px] gap-2 items-end">
            <ColSelect label={tx("Sort by", "الترتيب حسب")} value={s.sortBy} onChange={(v) => setS({ ...s, sortBy: v })} columns={[...columns, "value"]} allowNone testId="select-sort" />
            <Select value={s.sortDir} onValueChange={(v) => setS({ ...s, sortDir: v })}><SelectTrigger data-testid="select-sort-dir"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="desc">desc</SelectItem><SelectItem value="asc">asc</SelectItem></SelectContent></Select>
          </div>
          <div className="space-y-1.5"><Label className="text-xs">{tx("Limit", "الحد")}</Label><Input type="number" value={s.limit} onChange={(e) => setS({ ...s, limit: e.target.value })} data-testid="input-limit" /></div>
          <Button className="w-full" onClick={run} disabled={explore.isPending} data-testid="button-run-explore">{explore.isPending ? <Loader2 className="h-4 w-4 me-1.5 animate-spin" /> : <Play className="h-4 w-4 me-1.5" />}{tx("Run", "تشغيل")}</Button>
        </div>
      </Panel>
      <div className="space-y-4 min-w-0">
        {explore.isError && <ErrorState message={errMsg(explore.error, tx("Query failed.", "فشل الاستعلام."))} onRetry={run} />}
        {!r && !explore.isPending && <EmptyState title={tx("Build a query", "أنشئ استعلاماً")} desc={tx("Results are computed from every row of the dataset, not a sample.", "تُحسب النتائج من كل صفوف البيانات، لا من عينة.")} />}
        {explore.isPending && <BlockSkeleton rows={5} />}
        {r && !explore.isPending && (
          <>
            <div className="rounded-lg bg-accent text-accent-foreground px-4 py-2.5 text-sm font-mono" data-testid="text-computation-note">{r.computationNote} · {r.totalMatched} {tx("matched", "مطابق")}</div>
            {r.columns.length >= 2 && r.rows.length > 1 && <Panel><SpecChart spec={{ type: "bar", data: r.rows.slice(0, 30), xKey: r.columns[0], yKey: r.columns[r.columns.length - 1] }} /></Panel>}
            <DataTable columns={r.columns} rows={r.rows} testId="table-explore" />
          </>
        )}
      </div>
    </div>
  );
}

const ANALYSIS_TYPES = ["summary", "correlation", "anomaly", "trend", "forecast", "regression", "clustering"] as const;

function Analytics({ fileId, workspaceId, columns, numeric, dates }: { fileId: number; workspaceId: number; columns: string[]; numeric: string[]; dates: string[] }) {
  const { tx, lang } = usePrefs();
  const qc = useQueryClient();
  const { toast } = useToast();
  const run = useRunAdvancedAnalysis();
  const del = useDeleteAnalysis();
  const list = useListWorkspaceAnalyses(workspaceId, { query: { enabled: !!workspaceId, queryKey: getListWorkspaceAnalysesQueryKey(workspaceId) } });
  const [openId, setOpenId] = useState<number | null>(null);
  const [type, setType] = useState<(typeof ANALYSIS_TYPES)[number]>("summary");
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState(NONE);
  const [group, setGroup] = useState(NONE);
  const [dateCol, setDateCol] = useState(NONE);
  const [features, setFeatures] = useState<string[]>([]);
  const labels: Record<string, string> = { summary: tx("Summary", "ملخص"), correlation: tx("Correlation", "ارتباط"), anomaly: tx("Anomaly", "شذوذ"), trend: tx("Trend", "اتجاه"), forecast: tx("Forecast", "تنبؤ"), regression: tx("Regression", "انحدار"), clustering: tx("Clustering", "تجميع") };

  const submit = () => {
    const n = (v: string) => (v === NONE ? null : v);
    const data: AnalysisRunInput = { analysisType: type, title: title || undefined, targetColumn: n(target), groupColumn: n(group), dateColumn: n(dateCol), featureColumns: features.length ? features : undefined, language: lang };
    run.mutate({ fileId, data }, {
      onSuccess: (a) => { qc.invalidateQueries({ queryKey: getListWorkspaceAnalysesQueryKey(workspaceId) }); setOpenId(a.id); qc.setQueryData(getGetAnalysisQueryKey(a.id), a); },
      onError: (e) => toast({ title: tx("Analysis failed", "فشل التحليل"), description: errMsg(e, ""), variant: "destructive" }),
    });
  };
  const mine = (list.data ?? []).filter((a) => a.fileId === fileId);

  return (
    <div className="grid lg:grid-cols-[320px_1fr] gap-6">
      <Panel title={tx("Run analysis", "تشغيل تحليل")}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1.5">
            {ANALYSIS_TYPES.map((t) => <button key={t} onClick={() => setType(t)} data-testid={`button-analysis-${t}`} className={cn("rounded-md border px-2 py-1.5 text-xs transition-colors", type === t ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted")}>{labels[t]}</button>)}
          </div>
          <div className="space-y-1.5"><Label className="text-xs">{tx("Title (optional)", "العنوان (اختياري)")}</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} data-testid="input-analysis-title" /></div>
          <ColSelect label={tx("Target column", "العمود الهدف")} value={target} onChange={setTarget} columns={numeric} allowNone testId="select-target" />
          <ColSelect label={tx("Group column", "عمود المجموعة")} value={group} onChange={setGroup} columns={columns} allowNone testId="select-group" />
          <ColSelect label={tx("Date column", "عمود التاريخ")} value={dateCol} onChange={setDateCol} columns={dates.length ? dates : columns} allowNone testId="select-date" />
          {(type === "regression" || type === "clustering" || type === "correlation") && (
            <div className="space-y-1.5"><Label className="text-xs">{tx("Feature columns", "أعمدة الخصائص")}</Label>
              <div className="max-h-36 overflow-auto rounded-md border p-2 space-y-1.5">{numeric.map((c) => (
                <label key={c} className="flex items-center gap-2 text-sm"><Checkbox checked={features.includes(c)} onCheckedChange={(v) => setFeatures((f) => v ? [...f, c] : f.filter((x) => x !== c))} data-testid={`checkbox-feature-${c}`} />{c}</label>
              ))}</div></div>
          )}
          <Button className="w-full" onClick={submit} disabled={run.isPending} data-testid="button-run-analysis">{run.isPending ? <Loader2 className="h-4 w-4 me-1.5 animate-spin" /> : <Sparkles className="h-4 w-4 me-1.5" />}{tx("Run", "تشغيل")} {labels[type]}</Button>
        </div>
      </Panel>
      <div className="space-y-3">
        <h3 className="font-semibold">{tx("Saved analyses for this file", "التحليلات المحفوظة لهذا الملف")}</h3>
        {list.isLoading ? <BlockSkeleton /> : !mine.length ? <EmptyState title={tx("No analyses yet", "لا تحليلات بعد")} desc={tx("Run one on the left. Results are saved to the workspace.", "شغّل تحليلاً من القائمة. تُحفظ النتائج في المساحة.")} /> : mine.map((a) => (
          <div key={a.id} className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 hover:border-saffron/60 transition-colors" data-testid={`row-analysis-${a.id}`}>
            <button className="flex-1 text-start min-w-0" onClick={() => setOpenId(a.id)} data-testid={`button-open-analysis-${a.id}`}>
              <div className="font-medium truncate">{a.title}</div>
              <div className="text-xs text-muted-foreground">{labels[a.analysisType] ?? a.analysisType} · {fmtDate(a.createdAt, lang, true)}</div>
            </button>
            <Badge variant="outline" className={cn("text-[10px]", a.status !== "completed" && "text-saffron")}>{a.status}</Badge>
            <ConfirmDelete title={tx("Delete analysis?", "حذف التحليل؟")} onConfirm={() => del.mutate({ analysisId: a.id }, { onSuccess: () => qc.invalidateQueries({ queryKey: getListWorkspaceAnalysesQueryKey(workspaceId) }) })}>
              <Button size="icon" variant="ghost" className="h-8 w-8 hover:text-destructive" data-testid={`button-delete-analysis-${a.id}`}><Trash2 className="h-4 w-4" /></Button>
            </ConfirmDelete>
          </div>
        ))}
      </div>
      <AnalysisDialog id={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

function AnalysisDialog({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { tx } = usePrefs();
  const q = useGetAnalysis(id ?? 0, { query: { enabled: !!id, queryKey: getGetAnalysisQueryKey(id ?? 0) } });
  const a = q.data;
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-auto">
        <DialogHeader><DialogTitle className="font-display text-2xl">{a?.title ?? "…"}</DialogTitle></DialogHeader>
        {q.isLoading || !a ? <BlockSkeleton /> : (
          <div className="space-y-5">
            {a.status === "insufficient_data" && <div className="flex gap-2 rounded-lg bg-saffron/10 text-saffron p-3 text-sm"><AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />{tx("Insufficient data for a reliable result.", "البيانات غير كافية لنتيجة موثوقة.")}</div>}
            <p className="leading-relaxed">{a.summary}</p>
            {a.metrics.length > 0 && <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{a.metrics.map((m) => <div key={m.label} className="rounded-lg border p-3"><div className="text-xs text-muted-foreground">{m.label}</div><div className="font-display text-2xl">{m.value}<span className="text-sm text-muted-foreground ms-1">{m.unit}</span></div></div>)}</div>}
            {a.chartSpec && <div className="rounded-lg border p-3"><SpecChart spec={a.chartSpec} /></div>}
            {a.findings.length > 0 && <div><h4 className="text-sm font-semibold mb-2">{tx("Findings", "النتائج")}</h4><ul className="space-y-1.5 text-sm">{a.findings.map((f, i) => <li key={i} className="flex gap-2"><span className="text-saffron font-mono">{i + 1}.</span>{f}</li>)}</ul></div>}
            {a.resultRows && a.resultRows.length > 0 && <DataTable columns={[]} rows={a.resultRows} max={50} testId="table-analysis-result" />}
            <div className="grid md:grid-cols-2 gap-4 text-sm">
              <div className="rounded-lg bg-muted p-3"><div className="text-xs font-semibold uppercase tracking-wider mb-1">{tx("Methodology", "المنهجية")}</div>{a.methodology}</div>
              <div className="rounded-lg bg-muted p-3"><div className="text-xs font-semibold uppercase tracking-wider mb-1">{tx("Limitations", "القيود")}</div>{a.limitations}</div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DocumentStudio({ fileId, workspaceId, chunks, name }: { fileId: number; workspaceId: number; chunks: { chunkIndex: number; pageNumber: number; heading?: string | null; text: string }[]; name: string }) {
  const { tx, lang } = usePrefs();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const summarize = useSummarizeDocument();
  const createConv = useCreateConversation();
  const [summary, setSummary] = useState<DocumentSummaryResult | null>(null);
  const openAnalyst = () => createConv.mutate({ workspaceId, data: { title: name, mode: "document", fileIds: [fileId] } }, {
    onSuccess: (c) => { qc.invalidateQueries({ queryKey: getListConversationsQueryKey(workspaceId) }); navigate(`/app/analyst?c=${c.conversation.id}`); },
    onError: (e) => toast({ title: tx("Could not open analyst", "تعذّر فتح المحلل"), description: errMsg(e, ""), variant: "destructive" }),
  });
  return (
    <div className="grid lg:grid-cols-[1fr_400px] gap-6">
      <Panel title={`${tx("Extracted pages", "الصفحات المستخرجة")} · ${chunks.length}`}>
        {!chunks.length ? <p className="text-sm text-muted-foreground">{tx("No text could be extracted.", "تعذّر استخراج نص.")}</p> : (
          <div className="space-y-4 max-h-[70vh] overflow-auto -me-2 pe-2">
            {chunks.map((c) => (
              <article key={c.chunkIndex} className="grid grid-cols-[48px_1fr] gap-3" data-testid={`chunk-${c.chunkIndex}`}>
                <div className="text-center"><div className="text-[10px] uppercase text-muted-foreground">{tx("p.", "ص")}</div><div className="font-display text-2xl text-saffron">{c.pageNumber}</div></div>
                <div className="border-s ps-4 pb-2">{c.heading && <h4 className="font-semibold text-sm mb-1">{c.heading}</h4>}<p className="text-sm leading-relaxed text-muted-foreground whitespace-pre-line">{c.text}</p></div>
              </article>
            ))}
          </div>
        )}
      </Panel>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => summarize.mutate({ fileId, data: { language: lang } }, { onSuccess: setSummary, onError: (e) => toast({ title: tx("Summary failed", "فشل التلخيص"), description: errMsg(e, ""), variant: "destructive" }) })} disabled={summarize.isPending} data-testid="button-summarize">
            {summarize.isPending ? <Loader2 className="h-4 w-4 me-1.5 animate-spin" /> : <FileText className="h-4 w-4 me-1.5" />}{tx("Summarize", "لخّص")}
          </Button>
          <Button variant="outline" onClick={openAnalyst} disabled={createConv.isPending} data-testid="button-open-analyst"><MessagesSquare className="h-4 w-4 me-1.5" />{tx("Ask analyst", "اسأل المحلل")}</Button>
        </div>
        {summarize.isPending && <BlockSkeleton rows={4} />}
        {summary && !summarize.isPending && (
          <div className="space-y-4 rise">
            <Panel title={tx("Executive summary", "الملخص التنفيذي")} action={summary.isAiEnhanced ? <Badge variant="outline" className="text-[10px]">AI</Badge> : undefined}><p className="text-sm leading-relaxed">{summary.executiveSummary}</p></Panel>
            {summary.keySections.length > 0 && <Panel title={tx("Key sections", "الأقسام الرئيسية")}><ul className="space-y-3">{summary.keySections.map((s, i) => <li key={i} className="text-sm"><div className="font-medium">{s.heading}{s.pageNumber != null && <span className="text-xs text-saffron ms-2">{tx("p.", "ص")} {s.pageNumber}</span>}</div><p className="text-muted-foreground">{s.summary}</p></li>)}</ul></Panel>}
            <Panel title={tx("Entities & dates", "الكيانات والتواريخ")}>
              <div className="flex flex-wrap gap-1.5">{summary.extractedEntities.map((e) => <Badge key={e} variant="secondary">{e}</Badge>)}</div>
              <div className="flex flex-wrap gap-1.5 mt-3">{summary.extractedDates.map((d) => <Badge key={d} variant="outline" className="font-mono">{d}</Badge>)}</div>
              {!summary.extractedEntities.length && !summary.extractedDates.length && <p className="text-sm text-muted-foreground">—</p>}
            </Panel>
            {summary.citations.length > 0 && <Panel title={tx("Citations", "الاستشهادات")}><ul className="space-y-2">{summary.citations.map((c, i) => <li key={i} className="text-xs border-s-2 border-saffron ps-3"><span className="font-medium">{tx("p.", "ص")} {c.pageNumber ?? "—"}</span> — {c.excerpt}</li>)}</ul></Panel>}
          </div>
        )}
        {!summary && !summarize.isPending && <EmptyState title={tx("Structured summary", "ملخص منظم")} desc={tx("Generate an executive summary, key sections, entities and dates with page references.", "أنشئ ملخصاً تنفيذياً وأقساماً رئيسية وكيانات وتواريخ مع أرقام الصفحات.")} />}
      </div>
    </div>
  );
}
