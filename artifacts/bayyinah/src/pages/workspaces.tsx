import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Users, User, Pencil, Trash2, FileSpreadsheet, Sigma, FileOutput } from "lucide-react";
import {
  useListWorkspaces, getListWorkspacesQueryKey, useCreateWorkspace, useUpdateWorkspace, useDeleteWorkspace, getGetDashboardSummaryQueryKey, type Workspace,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader, EmptyState, ErrorState, BlockSkeleton, ConfirmDelete } from "@/components/common";
import { useToast } from "@/hooks/use-toast";
import { usePrefs, errMsg, fmtDate } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export default function WorkspacesPage() {
  const { tx, lang } = usePrefs();
  const qc = useQueryClient();
  const { toast } = useToast();
  const q = useListWorkspaces({ query: { queryKey: getListWorkspacesQueryKey() } });
  const create = useCreateWorkspace();
  const update = useUpdateWorkspace();
  const del = useDeleteWorkspace();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Workspace | null>(null);
  const [form, setForm] = useState({ name: "", description: "", type: "personal" as "personal" | "team" });
  const [filter, setFilter] = useState<"all" | "personal" | "team">("all");

  const refresh = () => { qc.invalidateQueries({ queryKey: getListWorkspacesQueryKey() }); qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() }); };
  const openNew = () => { setEditing(null); setForm({ name: "", description: "", type: "personal" }); setOpen(true); };
  const openEdit = (w: Workspace) => { setEditing(w); setForm({ name: w.name, description: w.description ?? "", type: w.type }); setOpen(true); };
  const onErr = (e: unknown) => toast({ title: tx("Something went wrong", "حدث خطأ"), description: errMsg(e, ""), variant: "destructive" });

  const save = () => {
    if (!form.name.trim()) return;
    if (editing) update.mutate({ workspaceId: editing.id, data: { name: form.name, description: form.description || null } }, { onSuccess: () => { refresh(); setOpen(false); toast({ title: tx("Workspace updated", "تم تحديث المساحة") }); }, onError: onErr });
    else create.mutate({ data: { name: form.name, description: form.description || undefined, type: form.type } }, { onSuccess: () => { refresh(); setOpen(false); toast({ title: tx("Workspace created", "تم إنشاء المساحة") }); }, onError: onErr });
  };

  const list = (q.data ?? []).filter((w) => filter === "all" || w.type === filter);

  return (
    <div>
      <PageHeader eyebrow={tx("Directory", "الدليل")} title={tx("Workspaces", "مساحات العمل")} desc={tx("Each workspace is an isolated room for files, analyses and reports.", "كل مساحة غرفة معزولة للملفات والتحليلات والتقارير.")}
        actions={<Button onClick={openNew} data-testid="button-new-workspace"><Plus className="h-4 w-4 me-1.5" />{tx("New workspace", "مساحة جديدة")}</Button>} />
      <div className="flex gap-1 mb-6 rounded-full border p-1 w-fit bg-card">
        {(["all", "personal", "team"] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} data-testid={`button-filter-${f}`} className={cn("px-4 py-1.5 text-sm rounded-full", filter === f ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
            {f === "all" ? tx("All", "الكل") : f === "personal" ? tx("Personal", "شخصية") : tx("Team", "فريق")}
          </button>
        ))}
      </div>
      {q.isLoading ? <BlockSkeleton rows={4} /> : q.isError ? <ErrorState message={errMsg(q.error, tx("Could not load workspaces.", "تعذّر تحميل المساحات."))} onRetry={() => q.refetch()} /> : !list.length ? (
        <EmptyState title={tx("No workspaces here", "لا مساحات هنا")} desc={tx("Create a personal workspace for your own analysis or a team workspace to collaborate.", "أنشئ مساحة شخصية لتحليلاتك أو مساحة فريق للتعاون.")} action={<Button onClick={openNew}>{tx("Create workspace", "إنشاء مساحة")}</Button>} />
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {list.map((w, i) => (
            <div key={w.id} className="group relative rounded-xl border bg-card p-5 hover:shadow-md hover:border-saffron/60 transition-all rise" style={{ animationDelay: `${i * 0.04}s` }} data-testid={`card-workspace-${w.id}`}>
              <div className="flex items-start justify-between gap-3">
                <span className="h-10 w-10 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">{w.type === "team" ? <Users className="h-4 w-4" /> : <User className="h-4 w-4" />}</span>
                <div className="flex gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                  {(w.myRole === "owner" || w.myRole === "admin") && <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEdit(w)} data-testid={`button-edit-workspace-${w.id}`}><Pencil className="h-3.5 w-3.5" /></Button>}
                  {w.myRole === "owner" && (
                    <ConfirmDelete title={tx(`Delete "${w.name}"?`, `حذف "${w.name}"؟`)} onConfirm={() => del.mutate({ workspaceId: w.id }, { onSuccess: () => { refresh(); toast({ title: tx("Workspace deleted", "تم حذف المساحة") }); }, onError: onErr })}>
                      <Button size="icon" variant="ghost" className="h-8 w-8 hover:text-destructive" data-testid={`button-delete-workspace-${w.id}`}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </ConfirmDelete>
                  )}
                </div>
              </div>
              <Link href={`/app/workspaces/${w.id}`} className="block mt-4" data-testid={`link-workspace-${w.id}`}>
                <h3 className="font-semibold text-lg group-hover:text-saffron transition-colors">{w.name}</h3>
                <p className="text-sm text-muted-foreground line-clamp-2 mt-1 min-h-10">{w.description || tx("No description", "بدون وصف")}</p>
                <div className="flex gap-2 mt-3 flex-wrap">
                  <Badge variant="secondary">{w.type === "team" ? tx("Team", "فريق") : tx("Personal", "شخصية")}</Badge>
                  <Badge variant="outline">{w.myRole}</Badge>
                  {w.isDemo && <Badge className="bg-saffron/15 text-saffron border-saffron/30">{tx("Demo", "تجريبي")}</Badge>}
                </div>
                <div className="mt-4 pt-4 border-t grid grid-cols-4 gap-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><Users className="h-3 w-3" />{w.memberCount}</span>
                  <span className="flex items-center gap-1"><FileSpreadsheet className="h-3 w-3" />{w.fileCount}</span>
                  <span className="flex items-center gap-1"><Sigma className="h-3 w-3" />{w.analysisCount}</span>
                  <span className="flex items-center gap-1"><FileOutput className="h-3 w-3" />{w.reportCount}</span>
                </div>
                <div className="text-[11px] text-muted-foreground mt-2">{fmtDate(w.createdAt, lang)}</div>
              </Link>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing ? tx("Edit workspace", "تعديل المساحة") : tx("New workspace", "مساحة جديدة")}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5"><Label>{tx("Name", "الاسم")}</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="input-workspace-name" /></div>
            <div className="space-y-1.5"><Label>{tx("Description", "الوصف")}</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} data-testid="input-workspace-description" /></div>
            {!editing && (
              <div className="grid grid-cols-2 gap-2">
                {(["personal", "team"] as const).map((t) => (
                  <button key={t} type="button" onClick={() => setForm({ ...form, type: t })} data-testid={`button-type-${t}`} className={cn("rounded-lg border p-3 text-start transition-colors", form.type === t ? "border-primary bg-accent" : "hover:bg-muted")}>
                    {t === "team" ? <Users className="h-4 w-4 mb-2" /> : <User className="h-4 w-4 mb-2" />}
                    <div className="text-sm font-medium">{t === "team" ? tx("Team", "فريق") : tx("Personal", "شخصية")}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{tx("Cancel", "إلغاء")}</Button>
            <Button onClick={save} disabled={!form.name.trim() || create.isPending || update.isPending} data-testid="button-save-workspace">{tx("Save", "حفظ")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
