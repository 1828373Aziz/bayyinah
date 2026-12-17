import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Sparkles, Upload, MessagesSquare, FileOutput, BarChart3, FileSpreadsheet, FileText, Cpu, Loader2, Download } from "lucide-react";
import { useGetDashboardSummary, getGetDashboardSummaryQueryKey, useLoadDemoWorkspace, getListWorkspacesQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Panel, Stat, EmptyState, ErrorState, BlockSkeleton } from "@/components/common";
import { useActiveWorkspace } from "@/components/app-shell";
import { useToast } from "@/hooks/use-toast";
import { usePrefs, errMsg, fmtDate, fmtBytes } from "@/lib/prefs";

export default function Dashboard() {
  const { tx, lang } = usePrefs();
  const { user, setWorkspaceId } = useActiveWorkspace();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const q = useGetDashboardSummary({ query: { queryKey: getGetDashboardSummaryQueryKey() } });
  const demo = useLoadDemoWorkspace();

  const loadDemo = () => demo.mutate(undefined, {
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
      qc.invalidateQueries({ queryKey: getListWorkspacesQueryKey() });
      setWorkspaceId(r.workspace.id);
      toast({ title: tx("Demo workspace ready", "مساحة العرض جاهزة"), description: r.message });
      navigate(`/app/workspaces/${r.workspace.id}`);
    },
    onError: (e) => toast({ title: tx("Could not load demo", "تعذّر تحميل العرض"), description: errMsg(e, ""), variant: "destructive" }),
  });

  const first = user.fullName.split(" ")[0];
  const d = q.data;
  const quick = [
    { icon: Upload, l: tx("Upload a file", "ارفع ملفاً"), h: "/app/workspaces" },
    { icon: MessagesSquare, l: tx("Ask the analyst", "اسأل المحلل"), h: "/app/analyst" },
    { icon: BarChart3, l: tx("Build a chart", "أنشئ رسماً"), h: "/app/charts" },
    { icon: FileOutput, l: tx("Generate a report", "أنشئ تقريراً"), h: "/app/reports" },
  ];

  return (
    <div>
      <PageHeader eyebrow={fmtDate(new Date().toISOString(), lang)} title={tx(`Good to see you, ${first}.`, `أهلاً بك، ${first}.`)}
        desc={tx("Your evidence, organized. Pick up where you left off.", "أدلتك مرتبة. تابع من حيث توقفت.")}
        actions={<Button onClick={loadDemo} disabled={demo.isPending} variant="outline" data-testid="button-load-demo">{demo.isPending ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <Sparkles className="h-4 w-4 me-2 text-saffron" />}{tx("Load Synthetic Demo Workspace", "تحميل مساحة عرض تجريبية")}</Button>} />

      {q.isError ? <ErrorState message={errMsg(q.error, tx("Could not load dashboard.", "تعذّر تحميل لوحة القيادة."))} onRetry={() => q.refetch()} /> : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_1.3fr] gap-4 rise">
            {q.isLoading || !d ? Array.from({ length: 5 }).map((_, i) => <BlockSkeleton key={i} rows={1} />) : (
              <>
                <Stat label={tx("Workspaces", "المساحات")} value={d.totalWorkspaces} />
                <Stat label={tx("Files", "الملفات")} value={d.totalFiles} />
                <Stat label={tx("Analyses", "التحليلات")} value={d.totalAnalyses} />
                <Stat label={tx("Reports", "التقارير")} value={d.totalReports} />
                <div className="col-span-2 lg:col-span-1 rounded-xl bg-primary text-primary-foreground p-5" data-testid="status-ai-provider">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-wider opacity-80"><Cpu className="h-3.5 w-3.5" />{tx("AI provider", "مزوّد الذكاء الاصطناعي")}</div>
                  <div className="mt-3 flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${d.aiProviderStatus.configured ? "bg-emerald-300" : "bg-saffron"}`} />
                    <span className="font-medium">{d.aiProviderStatus.configured ? d.aiProviderStatus.providerName : tx("Deterministic mode", "الوضع الحتمي")}</span>
                  </div>
                  <div className="text-xs opacity-70 mt-1 font-mono">{d.aiProviderStatus.configured ? d.aiProviderStatus.model : tx("Statistics only, no narration", "إحصاءات فقط دون سرد")}</div>
                </div>
              </>
            )}
          </div>

          <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3">
            {quick.map((a) => (
              <Link key={a.h} href={a.h} className="group flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 hover:border-saffron transition-colors" data-testid={`link-quick-${a.h.split("/").pop()}`}>
                <span className="h-9 w-9 rounded-lg bg-accent text-accent-foreground flex items-center justify-center group-hover:scale-105 transition-transform"><a.icon className="h-4 w-4" /></span>
                <span className="text-sm font-medium">{a.l}</span>
              </Link>
            ))}
          </div>

          {d && d.totalWorkspaces === 0 && d.totalFiles === 0 ? (
            <div className="mt-8"><EmptyState title={tx("Nothing here yet", "لا شيء هنا بعد")} desc={tx("Load the synthetic demo workspace to explore every feature with realistic data, or create your own workspace.", "حمّل مساحة العرض التجريبية لاستكشاف كل المزايا ببيانات واقعية، أو أنشئ مساحتك.")}
              action={<><Button onClick={loadDemo} disabled={demo.isPending} data-testid="button-empty-demo">{tx("Load demo", "تحميل العرض")}</Button><Button variant="outline" onClick={() => navigate("/app/workspaces")}>{tx("Create workspace", "إنشاء مساحة")}</Button></>} /></div>
          ) : (
            <div className="mt-8 grid lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                <Panel title={tx("Recent files", "الملفات الأخيرة")} action={<Link href="/app/workspaces" className="text-xs text-muted-foreground hover:text-foreground">{tx("All", "الكل")}</Link>}>
                  {q.isLoading ? <BlockSkeleton /> : !d?.recentFiles.length ? <p className="text-sm text-muted-foreground">{tx("No files yet.", "لا ملفات بعد.")}</p> : (
                    <ul className="divide-y -my-2">
                      {d.recentFiles.map((f) => (
                        <li key={f.id}><Link href={`/app/files/${f.id}`} className="flex items-center gap-3 py-2.5 hover:text-saffron transition-colors" data-testid={`link-file-${f.id}`}>
                          {f.kind === "dataset" ? <FileSpreadsheet className="h-4 w-4 text-primary dark:text-saffron" /> : <FileText className="h-4 w-4 text-primary dark:text-saffron" />}
                          <span className="flex-1 truncate text-sm">{f.originalName}</span>
                          <span className="text-xs text-muted-foreground font-mono">{fmtBytes(f.sizeBytes)}</span>
                          <Badge variant="outline" className="text-[10px]">{f.fileType.toUpperCase()}</Badge>
                        </Link></li>
                      ))}
                    </ul>
                  )}
                </Panel>
                <div className="grid md:grid-cols-2 gap-6">
                  <Panel title={tx("Recent analyses", "التحليلات الأخيرة")}>
                    {!d?.recentAnalyses.length ? <p className="text-sm text-muted-foreground">{tx("No analyses yet.", "لا تحليلات بعد.")}</p> : (
                      <ul className="space-y-3">{d.recentAnalyses.map((a) => (
                        <li key={a.id}><Link href={a.fileId ? `/app/files/${a.fileId}` : "/app"} className="block group">
                          <div className="text-sm font-medium group-hover:text-saffron truncate">{a.title}</div>
                          <div className="text-xs text-muted-foreground">{a.analysisType} · {fmtDate(a.createdAt, lang)}</div>
                        </Link></li>))}</ul>
                    )}
                  </Panel>
                  <Panel title={tx("Recent reports", "التقارير الأخيرة")}>
                    {!d?.recentReports.length ? <p className="text-sm text-muted-foreground">{tx("No reports yet.", "لا تقارير بعد.")}</p> : (
                      <ul className="space-y-3">{d.recentReports.map((r) => (
                        <li key={r.id} className="flex items-center gap-2">
                          <div className="flex-1 min-w-0"><div className="text-sm font-medium truncate">{r.title}</div><div className="text-xs text-muted-foreground">{r.format.toUpperCase()} · {fmtDate(r.createdAt, lang)}</div></div>
                          <a href={r.downloadUrl} className="p-1.5 rounded-md hover:bg-accent" data-testid={`link-download-report-${r.id}`}><Download className="h-4 w-4" /></a>
                        </li>))}</ul>
                    )}
                  </Panel>
                </div>
              </div>
              <div className="space-y-6">
                <Panel title={tx("Workspaces", "المساحات")}>
                  {!d?.recentWorkspaces.length ? <p className="text-sm text-muted-foreground">—</p> : (
                    <ul className="space-y-2">{d.recentWorkspaces.map((w) => (
                      <li key={w.id}><Link href={`/app/workspaces/${w.id}`} className="flex items-center justify-between rounded-lg px-3 py-2 hover:bg-accent transition-colors">
                        <span className="text-sm truncate">{w.name}</span>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{w.type === "team" ? tx("Team", "فريق") : tx("Personal", "شخصية")}</span>
                      </Link></li>))}</ul>
                  )}
                </Panel>
                <Panel title={tx("Activity", "النشاط")}>
                  {!d?.recentActivity.length ? <p className="text-sm text-muted-foreground">{tx("No activity yet.", "لا نشاط بعد.")}</p> : (
                    <ol className="relative border-s ms-1.5 space-y-4">{d.recentActivity.map((a) => (
                      <li key={a.id} className="ps-4 relative">
                        <span className="absolute -start-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-saffron ring-4 ring-card" />
                        <p className="text-sm">{a.summary}</p>
                        <p className="text-xs text-muted-foreground">{a.actorName} · {fmtDate(a.createdAt, lang, true)}</p>
                      </li>))}</ol>
                  )}
                </Panel>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
