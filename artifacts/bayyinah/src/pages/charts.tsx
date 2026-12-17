import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Play, Save, Trash2, Loader2, FileDown, FileCode2, BarChart3, LineChart, PieChart, AreaChart, ScatterChart, BarChartHorizontal } from "lucide-react";
import {
  useListWorkspaceFiles, getListWorkspaceFilesQueryKey, useGetFileDetail, getGetFileDetailQueryKey, useExploreDataset,
  useListWorkspaceCharts, getListWorkspaceChartsQueryKey, useCreateSavedChart, useDeleteSavedChart,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, Panel, EmptyState, BlockSkeleton, ConfirmDelete, ErrorState } from "@/components/common";
import { ChartView, type ChartKind } from "@/components/chart-view";
import { NeedWorkspace } from "@/components/app-shell";
import { useToast } from "@/hooks/use-toast";
import { usePrefs, errMsg, downloadBlob, toCsv, fmtDate } from "@/lib/prefs";
import { cn } from "@/lib/utils";

type Agg = "sum" | "avg" | "count" | "min" | "max" | "raw";

export default function ChartsPage() {
  const { tx } = usePrefs();
  return (
    <div>
      <PageHeader eyebrow={tx("Visual Analytics", "التحليل المرئي")} title={tx("Chart Builder", "منشئ الرسوم")} desc={tx("Every bar is drawn from real rows. Export or save to the workspace.", "كل عمود مرسوم من صفوف حقيقية. صدّر أو احفظ في المساحة.")} />
      <NeedWorkspace>{(ws) => <Builder wsId={ws} />}</NeedWorkspace>
    </div>
  );
}

function exportSvg(el: HTMLElement | null, name: string) {
  const svg = el?.querySelector("svg.recharts-surface");
  if (!svg) return;
  const clone = svg.cloneNode(true) as SVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  downloadBlob(new XMLSerializer().serializeToString(clone), `${name}.svg`, "image/svg+xml");
}

function Builder({ wsId }: { wsId: number }) {
  const { tx, lang } = usePrefs();
  const qc = useQueryClient();
  const { toast } = useToast();
  const files = useListWorkspaceFiles(wsId, { query: { queryKey: getListWorkspaceFilesQueryKey(wsId) } });
  const datasets = (files.data ?? []).filter((f) => f.kind === "dataset" && f.status === "ready");
  const [fileId, setFileId] = useState<number | null>(null);
  useEffect(() => { if (!fileId && datasets.length) setFileId(datasets[0].id); }, [datasets, fileId]);
  const detail = useGetFileDetail(fileId ?? 0, { query: { enabled: !!fileId, queryKey: getGetFileDetailQueryKey(fileId ?? 0) } });
  const charts = useListWorkspaceCharts(wsId, { query: { queryKey: getListWorkspaceChartsQueryKey(wsId) } });
  const explore = useExploreDataset();
  const save = useCreateSavedChart();
  const del = useDeleteSavedChart();
  const [type, setType] = useState<ChartKind>("bar");
  const [x, setX] = useState("");
  const [y, setY] = useState("");
  const [agg, setAgg] = useState<Agg>("sum");
  const [title, setTitle] = useState("");
  const [data, setData] = useState<Record<string, unknown>[]>([]);
  const [keys, setKeys] = useState<{ x: string; y: string }>({ x: "", y: "" });
  const ref = useRef<HTMLDivElement>(null);
  const cols = detail.data?.columns ?? [];

  useEffect(() => { if (cols.length) { setX(cols[0]); setY(cols[Math.min(1, cols.length - 1)]); } }, [detail.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const build = () => {
    if (!fileId || !x) return;
    const raw = agg === "raw" || type === "scatter";
    const hist = type === "histogram";
    explore.mutate({ fileId, data: raw ? { limit: 500 } : hist ? { groupBy: y || x, aggregation: "count", sortBy: y || x, sortDir: "asc", limit: 60 } : { groupBy: x, metricColumn: y, aggregation: agg, limit: 60 } }, {
      onSuccess: (r) => {
        if (raw) { setData(r.rows.map((row) => ({ [x]: Number(row[x]) || row[x], [y]: Number(row[y]) }))); setKeys({ x, y }); }
        else { const xk = r.columns[0]; const yk = r.columns[r.columns.length - 1]; setData(r.rows.map((row) => ({ ...row, [yk]: Number(row[yk]) }))); setKeys({ x: xk, y: yk }); }
      },
      onError: (e) => toast({ title: tx("Could not build chart", "تعذّر إنشاء الرسم"), description: errMsg(e, ""), variant: "destructive" }),
    });
  };

  const doSave = () => {
    if (!fileId) return;
    save.mutate({ workspaceId: wsId, data: { fileId, title: title || `${y} ${tx("by", "حسب")} ${x}`, chartType: type, xColumn: x, yColumn: y, aggregation: type === "scatter" ? "raw" : agg } }, {
      onSuccess: () => { qc.invalidateQueries({ queryKey: getListWorkspaceChartsQueryKey(wsId) }); toast({ title: tx("Chart saved", "تم حفظ الرسم") }); },
      onError: (e) => toast({ title: tx("Save failed", "فشل الحفظ"), description: errMsg(e, ""), variant: "destructive" }),
    });
  };

  const types: { k: ChartKind; i: typeof BarChart3; l: string }[] = [
    { k: "bar", i: BarChart3, l: tx("Bar", "أعمدة") }, { k: "line", i: LineChart, l: tx("Line", "خطي") }, { k: "area", i: AreaChart, l: tx("Area", "مساحي") },
    { k: "pie", i: PieChart, l: tx("Pie", "دائري") }, { k: "scatter", i: ScatterChart, l: tx("Scatter", "تشتت") }, { k: "histogram", i: BarChartHorizontal, l: tx("Histogram", "توزيع") },
  ];

  if (files.isLoading) return <BlockSkeleton rows={4} />;
  if (!datasets.length) return <EmptyState title={tx("No datasets in this workspace", "لا بيانات في هذه المساحة")} desc={tx("Upload a CSV or Excel file to start charting.", "ارفع ملف CSV أو Excel لبدء الرسم.")} />;

  return (
    <div className="space-y-10">
      <div className="grid lg:grid-cols-[300px_1fr] gap-6">
        <Panel title={tx("Configure", "الإعداد")}>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label className="text-xs">{tx("Dataset", "البيانات")}</Label>
              <Select value={fileId ? String(fileId) : undefined} onValueChange={(v) => { setFileId(Number(v)); setData([]); }}>
                <SelectTrigger data-testid="select-dataset"><SelectValue /></SelectTrigger>
                <SelectContent>{datasets.map((f) => <SelectItem key={f.id} value={String(f.id)}>{f.originalName}</SelectItem>)}</SelectContent>
              </Select></div>
            <div className="grid grid-cols-3 gap-1.5">
              {types.map((t) => <button key={t.k} onClick={() => setType(t.k)} className={cn("rounded-md border p-2 flex flex-col items-center gap-1 text-[11px] transition-colors", type === t.k ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted")} data-testid={`button-chart-${t.k}`}><t.i className="h-4 w-4" />{t.l}</button>)}
            </div>
            {detail.isLoading ? <BlockSkeleton rows={2} /> : (
              <>
                <div className="space-y-1.5"><Label className="text-xs">{type === "histogram" ? tx("Value column", "عمود القيم") : tx("X axis", "المحور الأفقي")}</Label>
                  <Select value={x} onValueChange={setX}><SelectTrigger data-testid="select-x"><SelectValue /></SelectTrigger><SelectContent>{cols.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
                {type !== "histogram" && <div className="space-y-1.5"><Label className="text-xs">{tx("Y axis", "المحور الرأسي")}</Label>
                  <Select value={y} onValueChange={setY}><SelectTrigger data-testid="select-y"><SelectValue /></SelectTrigger><SelectContent>{cols.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>}
                {type !== "scatter" && type !== "histogram" && <div className="space-y-1.5"><Label className="text-xs">{tx("Aggregation", "الدالة")}</Label>
                  <Select value={agg} onValueChange={(v) => setAgg(v as Agg)}><SelectTrigger data-testid="select-agg"><SelectValue /></SelectTrigger><SelectContent>{["sum", "avg", "count", "min", "max", "raw"].map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent></Select></div>}
              </>
            )}
            <Button className="w-full" onClick={() => { if (type === "histogram") setY(x); build(); }} disabled={explore.isPending || !x} data-testid="button-build-chart">{explore.isPending ? <Loader2 className="h-4 w-4 me-1.5 animate-spin" /> : <Play className="h-4 w-4 me-1.5" />}{tx("Build chart", "أنشئ الرسم")}</Button>
          </div>
        </Panel>
        <div className="rounded-xl border bg-card p-5 min-w-0">
          {explore.isError && <ErrorState message={errMsg(explore.error, "")} onRetry={build} />}
          {!data.length ? <EmptyState title={tx("Your chart appears here", "سيظهر رسمك هنا")} desc={tx("Pick columns and build.", "اختر الأعمدة وأنشئ.")} /> : (
            <>
              <div ref={ref}><ChartView type={type} data={data} xKey={keys.x} yKeys={[keys.y]} height={380} /></div>
              <div className="mt-5 pt-4 border-t flex flex-wrap gap-2 items-center">
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tx("Chart title", "عنوان الرسم")} className="max-w-xs h-9" data-testid="input-chart-title" />
                <Button size="sm" onClick={doSave} disabled={save.isPending} data-testid="button-save-chart"><Save className="h-4 w-4 me-1.5" />{tx("Save to workspace", "احفظ في المساحة")}</Button>
                <div className="ms-auto flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => exportSvg(ref.current, title || "chart")} data-testid="button-export-svg"><FileCode2 className="h-4 w-4 me-1.5" />SVG</Button>
                  <Button size="sm" variant="outline" onClick={() => downloadBlob(toCsv(data), `${title || "chart"}.csv`, "text/csv")} data-testid="button-export-csv"><FileDown className="h-4 w-4 me-1.5" />CSV</Button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <div>
        <h2 className="font-display text-2xl mb-4">{tx("Saved charts", "الرسوم المحفوظة")}</h2>
        {charts.isLoading ? <BlockSkeleton /> : !charts.data?.length ? <p className="text-sm text-muted-foreground">{tx("No saved charts yet.", "لا رسوم محفوظة بعد.")}</p> : (
          <div className="grid md:grid-cols-2 gap-4">
            {charts.data.map((c) => <SavedChartCard key={c.id} c={c} lang={lang} onDelete={() => del.mutate({ chartId: c.id }, { onSuccess: () => qc.invalidateQueries({ queryKey: getListWorkspaceChartsQueryKey(wsId) }) })} />)}
          </div>
        )}
      </div>
    </div>
  );
}

function SavedChartCard({ c, onDelete, lang }: { c: { id: number; title: string; chartType: ChartKind; xColumn: string; yColumn: string; aggregation: string; data: Record<string, unknown>[]; createdAt: string }; onDelete: () => void; lang: "en" | "ar" }) {
  const { tx } = usePrefs();
  const ref = useRef<HTMLDivElement>(null);
  const keys = c.data[0] ? Object.keys(c.data[0]) : [];
  const xKey = keys.includes(c.xColumn) ? c.xColumn : keys[0] ?? c.xColumn;
  const yKey = keys.find((k) => k !== xKey && typeof c.data[0]?.[k] === "number") ?? (keys.includes(c.yColumn) ? c.yColumn : keys[1] ?? c.yColumn);
  return (
    <div className="rounded-xl border bg-card p-4" data-testid={`card-chart-${c.id}`}>
      <div className="flex items-start gap-2 mb-3">
        <div className="flex-1 min-w-0"><h3 className="font-semibold truncate">{c.title}</h3><p className="text-xs text-muted-foreground font-mono">{c.chartType} · {c.aggregation}({c.yColumn}) / {c.xColumn} · {fmtDate(c.createdAt, lang)}</p></div>
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => exportSvg(ref.current, c.title)} title="SVG" data-testid={`button-svg-${c.id}`}><FileCode2 className="h-4 w-4" /></Button>
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => downloadBlob(toCsv(c.data), `${c.title}.csv`, "text/csv")} title="CSV" data-testid={`button-csv-${c.id}`}><FileDown className="h-4 w-4" /></Button>
        <ConfirmDelete title={tx("Delete chart?", "حذف الرسم؟")} onConfirm={onDelete}><Button size="icon" variant="ghost" className="h-8 w-8 hover:text-destructive" data-testid={`button-delete-chart-${c.id}`}><Trash2 className="h-4 w-4" /></Button></ConfirmDelete>
      </div>
      <div ref={ref}>{c.data.length ? <ChartView type={c.chartType} data={c.data} xKey={xKey} yKeys={[yKey]} height={220} /> : <p className="text-sm text-muted-foreground">—</p>}</div>
    </div>
  );
}
