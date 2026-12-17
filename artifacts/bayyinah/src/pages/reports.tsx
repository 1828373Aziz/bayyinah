import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FileOutput, Download, Trash2, Loader2, Eye } from "lucide-react";
import {
  useListWorkspaceReports, getListWorkspaceReportsQueryKey, useCreateReport, useGetReport, getGetReportQueryKey, useDeleteReport,
  useListWorkspaceFiles, getListWorkspaceFilesQueryKey, useListWorkspaceAnalyses, getListWorkspaceAnalysesQueryKey,
  useListWorkspaceCharts, getListWorkspaceChartsQueryKey, getGetDashboardSummaryQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader, Panel, EmptyState, BlockSkeleton, ConfirmDelete } from "@/components/common";
import { NeedWorkspace } from "@/components/app-shell";
import { useToast } from "@/hooks/use-toast";
import { usePrefs, errMsg, fmtDate, fmtBytes } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export default function ReportsPage() {
  const { tx } = usePrefs();
  return (
    <div>
      <PageHeader eyebrow={tx("Report Generator", "منشئ التقارير")} title={tx("Write it up. In either language.", "اكتبه بأي من اللغتين.")} desc={tx("Choose what goes in. BAYYINAH assembles the evidence into PDF, Word or PowerPoint.", "اختر المحتوى، وتجمع بيّنة الأدلة في PDF أو Word أو PowerPoint.")} />
      <NeedWorkspace>{(ws) => <Generator wsId={ws} />}</NeedWorkspace>
    </div>
  );
}

function Pick<T extends string>({ value, onChange, options, testId }: { value: T; onChange: (v: T) => void; options: { v: T; l: string; s?: string }[]; testId: string }) {
  return (
    <div className={cn("grid gap-2", options.length === 2 ? "grid-cols-2" : "grid-cols-3")}>
      {options.map((o) => (
        <button key={o.v} type="button" onClick={() => onChange(o.v)} data-testid={`${testId}-${o.v}`} className={cn("rounded-lg border px-3 py-2.5 text-start transition-colors", value === o.v ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
          <div className="text-sm font-medium">{o.l}</div>{o.s && <div className="text-[11px] opacity-70">{o.s}</div>}
        </button>
      ))}
    </div>
  );
}

function CheckList({ items, sel, setSel, testId }: { items: { id: number; label: string }[]; sel: number[]; setSel: (v: number[]) => void; testId: string }) {
  const { tx } = usePrefs();
  if (!items.length) return <p className="text-xs text-muted-foreground">{tx("None available", "لا يوجد")}</p>;
  return (
    <div className="max-h-40 overflow-auto space-y-1.5 rounded-md border p-2">
      {items.map((i) => <label key={i.id} className="flex items-center gap-2 text-sm"><Checkbox checked={sel.includes(i.id)} onCheckedChange={(v) => setSel(v ? [...sel, i.id] : sel.filter((x) => x !== i.id))} data-testid={`${testId}-${i.id}`} /><span className="truncate">{i.label}</span></label>)}
    </div>
  );
}

function Generator({ wsId }: { wsId: number }) {
  const { tx, lang } = usePrefs();
  const qc = useQueryClient();
  const { toast } = useToast();
  const reports = useListWorkspaceReports(wsId, { query: { queryKey: getListWorkspaceReportsQueryKey(wsId) } });
  const files = useListWorkspaceFiles(wsId, { query: { queryKey: getListWorkspaceFilesQueryKey(wsId) } });
  const analyses = useListWorkspaceAnalyses(wsId, { query: { queryKey: getListWorkspaceAnalysesQueryKey(wsId) } });
  const charts = useListWorkspaceCharts(wsId, { query: { queryKey: getListWorkspaceChartsQueryKey(wsId) } });
  const create = useCreateReport();
  const del = useDeleteReport();
  const [viewId, setViewId] = useState<number | null>(null);

  const SECTIONS = [
    ["executive_summary", tx("Executive summary", "الملخص التنفيذي")], ["data_overview", tx("Data overview", "نظرة على البيانات")], ["data_quality", tx("Data quality", "جودة البيانات")],
    ["key_findings", tx("Key findings", "النتائج الرئيسية")], ["analyses", tx("Analyses", "التحليلات")], ["charts", tx("Charts", "الرسوم")],
    ["document_insights", tx("Document insights", "رؤى المستندات")], ["recommendations", tx("Recommendations", "التوصيات")], ["methodology", tx("Methodology", "المنهجية")],
    ["limitations", tx("Limitations", "القيود")], ["sources", tx("Sources", "المصادر")],
  ] as const;

  const [f, setF] = useState({
    title: "", language: lang as "en" | "ar", format: "pdf" as "pdf" | "docx" | "pptx", style: "executive" as "executive" | "analytical" | "boardroom",
    sections: ["executive_summary", "key_findings", "analyses", "charts", "recommendations"] as string[], fileIds: [] as number[], analysisIds: [] as number[], chartIds: [] as number[], notes: "",
  });

  const generate = () => create.mutate({ workspaceId: wsId, data: { title: f.title || tx("Analytical Report", "تقرير تحليلي"), language: f.language, format: f.format, style: f.style, includedSections: f.sections, fileIds: f.fileIds, analysisIds: f.analysisIds, chartIds: f.chartIds, customNotes: f.notes || undefined } }, {
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: getListWorkspaceReportsQueryKey(wsId) }); qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() }); toast({ title: tx("Report ready", "التقرير جاهز"), description: r.title }); setViewId(r.id); },
    onError: (e) => toast({ title: tx("Generation failed", "فشل الإنشاء"), description: errMsg(e, ""), variant: "destructive" }),
  });

  return (
    <div className="grid xl:grid-cols-[1fr_1fr] gap-8">
      <Panel title={tx("New report", "تقرير جديد")}>
        <div className="space-y-5">
          <div className="space-y-1.5"><Label>{tx("Title", "العنوان")}</Label><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={tx("Q3 Regional Performance", "أداء المناطق للربع الثالث")} data-testid="input-report-title" /></div>
          <div className="space-y-1.5"><Label>{tx("Language", "اللغة")}</Label><Pick value={f.language} onChange={(v) => setF({ ...f, language: v })} testId="button-report-lang" options={[{ v: "en", l: "English" }, { v: "ar", l: "العربية" }]} /></div>
          <div className="space-y-1.5"><Label>{tx("Format", "الصيغة")}</Label><Pick value={f.format} onChange={(v) => setF({ ...f, format: v })} testId="button-report-format" options={[{ v: "pdf", l: "PDF" }, { v: "docx", l: "Word", s: "DOCX" }, { v: "pptx", l: "PowerPoint", s: "PPTX" }]} /></div>
          <div className="space-y-1.5"><Label>{tx("Style", "الأسلوب")}</Label><Pick value={f.style} onChange={(v) => setF({ ...f, style: v })} testId="button-report-style" options={[{ v: "executive", l: tx("Executive", "تنفيذي") }, { v: "analytical", l: tx("Analytical", "تحليلي") }, { v: "boardroom", l: tx("Boardroom", "مجلس الإدارة") }]} /></div>
          <div className="space-y-2"><Label>{tx("Sections", "الأقسام")}</Label>
            <div className="flex flex-wrap gap-1.5">{SECTIONS.map(([k, l]) => { const on = f.sections.includes(k); return (
              <button key={k} type="button" onClick={() => setF({ ...f, sections: on ? f.sections.filter((s) => s !== k) : [...f.sections, k] })} className={cn("rounded-full border px-3 py-1 text-xs transition-colors", on ? "bg-saffron/15 border-saffron text-foreground" : "text-muted-foreground hover:bg-muted")} data-testid={`button-section-${k}`}>{l}</button>); })}</div></div>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="space-y-1.5"><Label className="text-xs">{tx("Files", "الملفات")}</Label><CheckList testId="checkbox-report-file" items={(files.data ?? []).map((x) => ({ id: x.id, label: x.originalName }))} sel={f.fileIds} setSel={(v) => setF({ ...f, fileIds: v })} /></div>
            <div className="space-y-1.5"><Label className="text-xs">{tx("Analyses", "التحليلات")}</Label><CheckList testId="checkbox-report-analysis" items={(analyses.data ?? []).map((x) => ({ id: x.id, label: x.title }))} sel={f.analysisIds} setSel={(v) => setF({ ...f, analysisIds: v })} /></div>
            <div className="space-y-1.5"><Label className="text-xs">{tx("Charts", "الرسوم")}</Label><CheckList testId="checkbox-report-chart" items={(charts.data ?? []).map((x) => ({ id: x.id, label: x.title }))} sel={f.chartIds} setSel={(v) => setF({ ...f, chartIds: v })} /></div>
          </div>
          <div className="space-y-1.5"><Label>{tx("Notes for the author (optional)", "ملاحظات (اختياري)")}</Label><Textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={3} data-testid="input-report-notes" /></div>
          <Button className="w-full h-11" onClick={generate} disabled={create.isPending || !f.sections.length} data-testid="button-generate-report">{create.isPending ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <FileOutput className="h-4 w-4 me-2" />}{create.isPending ? tx("Assembling report...", "جارٍ إعداد التقرير...") : tx("Generate report", "أنشئ التقرير")}</Button>
        </div>
      </Panel>

      <div>
        <h2 className="font-display text-2xl mb-4">{tx("Generated reports", "التقارير المنشأة")}</h2>
        {reports.isLoading ? <BlockSkeleton rows={4} /> : !reports.data?.length ? <EmptyState icon={<FileOutput className="h-6 w-6" />} title={tx("No reports yet", "لا تقارير بعد")} desc={tx("Your generated documents will be listed here for download.", "ستظهر مستنداتك المنشأة هنا للتنزيل.")} /> : (
          <div className="space-y-3">
            {reports.data.map((r) => (
              <div key={r.id} className="flex items-center gap-4 rounded-xl border bg-card p-4 hover:border-saffron/60 transition-colors" data-testid={`row-report-${r.id}`}>
                <div className="h-14 w-11 rounded-md bg-primary text-primary-foreground flex items-end justify-center pb-1.5 font-mono text-[10px] font-semibold relative shrink-0"><span className="absolute top-1.5 inset-x-2 h-0.5 bg-saffron rounded" />{r.format.toUpperCase()}</div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{r.title}</div>
                  <div className="text-xs text-muted-foreground">{r.style} · {r.language === "ar" ? "العربية" : "English"} · {fmtBytes(r.fileSizeBytes)} · {fmtDate(r.createdAt, lang)}</div>
                </div>
                {r.status === "failed" && <Badge variant="outline" className="text-destructive">{tx("failed", "فشل")}</Badge>}
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setViewId(r.id)} data-testid={`button-view-report-${r.id}`}><Eye className="h-4 w-4" /></Button>
                {r.status === "ready" && <a href={r.downloadUrl} className="h-8 w-8 rounded-md flex items-center justify-center hover:bg-accent" data-testid={`link-download-report-${r.id}`}><Download className="h-4 w-4" /></a>}
                <ConfirmDelete title={tx("Delete report?", "حذف التقرير؟")} onConfirm={() => del.mutate({ reportId: r.id }, { onSuccess: () => qc.invalidateQueries({ queryKey: getListWorkspaceReportsQueryKey(wsId) }) })}>
                  <Button size="icon" variant="ghost" className="h-8 w-8 hover:text-destructive" data-testid={`button-delete-report-${r.id}`}><Trash2 className="h-4 w-4" /></Button>
                </ConfirmDelete>
              </div>
            ))}
          </div>
        )}
      </div>
      <ReportDialog id={viewId} onClose={() => setViewId(null)} />
    </div>
  );
}

function ReportDialog({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { tx, lang } = usePrefs();
  const q = useGetReport(id ?? 0, { query: { enabled: !!id, queryKey: getGetReportQueryKey(id ?? 0) } });
  const r = q.data;
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle className="font-display text-2xl">{r?.title ?? "…"}</DialogTitle></DialogHeader>
        {q.isLoading || !r ? <BlockSkeleton rows={3} /> : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2"><Badge>{r.format.toUpperCase()}</Badge><Badge variant="secondary">{r.style}</Badge><Badge variant="outline">{r.language}</Badge><Badge variant="outline">{fmtDate(r.createdAt, lang, true)}</Badge></div>
            {r.executiveSummary && <p className="text-sm leading-relaxed rounded-lg bg-muted p-4" dir="auto">{r.executiveSummary}</p>}
            <div className="flex flex-wrap gap-1.5">{r.includedSections.map((s) => <span key={s} className="text-xs rounded-full border px-2.5 py-0.5">{s.replace(/_/g, " ")}</span>)}</div>
            {r.status === "ready" && <a href={r.downloadUrl} className="inline-flex w-full justify-center items-center rounded-md bg-primary text-primary-foreground h-11 font-medium" data-testid="link-dialog-download"><Download className="h-4 w-4 me-2" />{tx("Download", "تنزيل")} {r.format.toUpperCase()}</a>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
