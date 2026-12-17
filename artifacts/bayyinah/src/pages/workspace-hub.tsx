import { useRef, useState, type DragEvent } from "react";
import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { UploadCloud, FileSpreadsheet, FileText, Trash2, Plus, Pencil, UserPlus, Loader2, FolderOpen, ArrowLeft } from "lucide-react";
import {
  useGetWorkspace, getGetWorkspaceQueryKey, useListProjects, getListProjectsQueryKey, useCreateProject, useUpdateProject, useDeleteProject,
  useListWorkspaceFiles, getListWorkspaceFilesQueryKey, useUploadWorkspaceFile, useDeleteFile,
  useInviteWorkspaceMember, useUpdateWorkspaceMemberRole, useRemoveWorkspaceMember,
  useListWorkspaceActivity, getListWorkspaceActivityQueryKey, getGetDashboardSummaryQueryKey, type Project,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader, Panel, EmptyState, ErrorState, BlockSkeleton, ConfirmDelete } from "@/components/common";
import { useActiveWorkspace } from "@/components/app-shell";
import { useToast } from "@/hooks/use-toast";
import { usePrefs, errMsg, fmtDate, fmtBytes, readFileBase64 } from "@/lib/prefs";
import { cn } from "@/lib/utils";

const ACCEPT = [".csv", ".xlsx", ".xls", ".pdf", ".docx"];

export default function WorkspaceHub() {
  const params = useParams<{ workspaceId: string }>();
  const id = Number(params.workspaceId);
  const { tx, lang, isAr } = usePrefs();
  const { user } = useActiveWorkspace();
  const qc = useQueryClient();
  const { toast } = useToast();
  const ws = useGetWorkspace(id, { query: { enabled: !!id, queryKey: getGetWorkspaceQueryKey(id) } });
  const projects = useListProjects(id, { query: { enabled: !!id, queryKey: getListProjectsQueryKey(id) } });
  const files = useListWorkspaceFiles(id, { query: { enabled: !!id, queryKey: getListWorkspaceFilesQueryKey(id) } });
  const activity = useListWorkspaceActivity(id, { query: { enabled: !!id, queryKey: getListWorkspaceActivityQueryKey(id) } });
  const upload = useUploadWorkspaceFile();
  const delFile = useDeleteFile();
  const createP = useCreateProject();
  const updateP = useUpdateProject();
  const deleteP = useDeleteProject();
  const invite = useInviteWorkspaceMember();
  const updRole = useUpdateWorkspaceMemberRole();
  const remove = useRemoveWorkspaceMember();

  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState<string[]>([]);
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [uploadProject, setUploadProject] = useState<string>("none");
  const inputRef = useRef<HTMLInputElement>(null);
  const [pOpen, setPOpen] = useState(false);
  const [pEdit, setPEdit] = useState<Project | null>(null);
  const [pForm, setPForm] = useState({ name: "", description: "" });
  const [inv, setInv] = useState({ email: "", role: "member" as "admin" | "member" | "viewer" });

  const onErr = (e: unknown) => toast({ title: tx("Something went wrong", "حدث خطأ"), description: errMsg(e, ""), variant: "destructive" });
  const refreshAll = () => {
    [getGetWorkspaceQueryKey(id), getListWorkspaceFilesQueryKey(id), getListProjectsQueryKey(id), getListWorkspaceActivityQueryKey(id), getGetDashboardSummaryQueryKey()]
      .forEach((k) => qc.invalidateQueries({ queryKey: k }));
  };

  const handleFiles = async (list: FileList | null) => {
    if (!list) return;
    for (const file of Array.from(list)) {
      const ext = "." + (file.name.split(".").pop() ?? "").toLowerCase();
      if (!ACCEPT.includes(ext)) { toast({ title: tx("Unsupported file", "ملف غير مدعوم"), description: file.name, variant: "destructive" }); continue; }
      setUploading((u) => [...u, file.name]);
      try {
        const contentBase64 = await readFileBase64(file);
        await upload.mutateAsync({ workspaceId: id, data: { originalName: file.name, mimeType: file.type || undefined, contentBase64, projectId: uploadProject === "none" ? null : Number(uploadProject) } });
        toast({ title: tx("Uploaded", "تم الرفع"), description: file.name });
      } catch (e) { onErr(e); } finally { setUploading((u) => u.filter((n) => n !== file.name)); refreshAll(); }
    }
  };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files); };

  const saveProject = () => {
    if (pEdit) updateP.mutate({ workspaceId: id, projectId: pEdit.id, data: { name: pForm.name, description: pForm.description || null } }, { onSuccess: () => { refreshAll(); setPOpen(false); }, onError: onErr });
    else createP.mutate({ workspaceId: id, data: { name: pForm.name, description: pForm.description || undefined } }, { onSuccess: () => { refreshAll(); setPOpen(false); }, onError: onErr });
  };

  if (ws.isLoading) return <BlockSkeleton rows={6} />;
  if (ws.isError || !ws.data) return <ErrorState message={errMsg(ws.error, tx("Workspace not found.", "المساحة غير موجودة."))} onRetry={() => ws.refetch()} />;
  const w = ws.data.workspace;
  const canManage = w.myRole === "owner" || w.myRole === "admin";
  const canEdit = w.myRole !== "viewer";
  const fileList = (files.data ?? []).filter((f) => projectFilter === "all" || String(f.projectId ?? "none") === projectFilter);
  const projectName = (pid?: number | null) => projects.data?.find((p) => p.id === pid)?.name;

  return (
    <div>
      <Link href="/app/workspaces" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4" data-testid="link-back-workspaces"><ArrowLeft className={cn("h-4 w-4", isAr && "-scale-x-100")} />{tx("Workspaces", "مساحات العمل")}</Link>
      <PageHeader eyebrow={`${w.type === "team" ? tx("Team workspace", "مساحة فريق") : tx("Personal workspace", "مساحة شخصية")} · ${w.myRole}`} title={w.name} desc={w.description ?? undefined}
        actions={<><Link href="/app/analyst" className="rounded-md border px-4 py-2 text-sm hover:bg-card" data-testid="link-ws-analyst">{tx("Ask analyst", "اسأل المحلل")}</Link><Link href="/app/reports" className="rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm" data-testid="link-ws-reports">{tx("Generate report", "إنشاء تقرير")}</Link></>} />

      <Tabs defaultValue="files">
        <TabsList className="mb-6">
          <TabsTrigger value="files" data-testid="tab-files">{tx("Files", "الملفات")} <span className="ms-1.5 text-xs opacity-60">{files.data?.length ?? 0}</span></TabsTrigger>
          <TabsTrigger value="projects" data-testid="tab-projects">{tx("Projects", "المشاريع")}</TabsTrigger>
          <TabsTrigger value="members" data-testid="tab-members">{tx("Members", "الأعضاء")}</TabsTrigger>
          <TabsTrigger value="activity" data-testid="tab-activity">{tx("Activity", "النشاط")}</TabsTrigger>
        </TabsList>

        <TabsContent value="files" className="space-y-6">
          {canEdit && (
            <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
              className={cn("relative overflow-hidden rounded-2xl border-2 border-dashed p-10 text-center transition-colors", drag ? "border-saffron bg-saffron/5" : "bg-card/50")} data-testid="dropzone-upload">
              <div className="absolute inset-0 star-pattern opacity-40 pointer-events-none" />
              <UploadCloud className={cn("relative h-10 w-10 mx-auto transition-transform", drag ? "text-saffron scale-110" : "text-muted-foreground")} />
              <p className="relative mt-3 font-medium">{tx("Drop files here or browse", "أفلت الملفات هنا أو تصفح")}</p>
              <p className="relative text-xs text-muted-foreground mt-1 font-mono">CSV · XLSX · XLS · PDF · DOCX</p>
              <div className="relative mt-5 flex flex-wrap items-center justify-center gap-2">
                <Select value={uploadProject} onValueChange={setUploadProject}>
                  <SelectTrigger className="w-48 h-9" data-testid="select-upload-project"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{tx("No project", "بدون مشروع")}</SelectItem>
                    {projects.data?.map((p) => <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button onClick={() => inputRef.current?.click()} data-testid="button-browse-files">{tx("Browse files", "تصفح الملفات")}</Button>
              </div>
              <input ref={inputRef} type="file" multiple accept={ACCEPT.join(",")} className="hidden" onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} data-testid="input-file-upload" />
              {uploading.length > 0 && <div className="relative mt-4 space-y-1">{uploading.map((n) => <div key={n} className="text-sm flex items-center justify-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin text-saffron" />{n}</div>)}</div>}
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">{tx("Files", "الملفات")}</h2>
            <Select value={projectFilter} onValueChange={setProjectFilter}>
              <SelectTrigger className="w-48 h-9" data-testid="select-project-filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{tx("All projects", "كل المشاريع")}</SelectItem>
                <SelectItem value="none">{tx("Unassigned", "غير مصنف")}</SelectItem>
                {projects.data?.map((p) => <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {files.isLoading ? <BlockSkeleton /> : files.isError ? <ErrorState message={errMsg(files.error, "")} onRetry={() => files.refetch()} /> : !fileList.length ? (
            <EmptyState icon={<FolderOpen className="h-6 w-6" />} title={tx("No files yet", "لا ملفات بعد")} desc={tx("Upload a spreadsheet or document to begin.", "ارفع جدولاً أو مستنداً للبدء.")} />
          ) : (
            <div className="rounded-xl border bg-card divide-y">
              {fileList.map((f) => (
                <div key={f.id} className="flex items-center gap-4 px-4 py-3 hover:bg-accent/30 transition-colors" data-testid={`row-file-${f.id}`}>
                  <span className="h-9 w-9 rounded-lg bg-accent text-accent-foreground flex items-center justify-center shrink-0">{f.kind === "dataset" ? <FileSpreadsheet className="h-4 w-4" /> : <FileText className="h-4 w-4" />}</span>
                  <Link href={`/app/files/${f.id}`} className="flex-1 min-w-0" data-testid={`link-file-${f.id}`}>
                    <div className="font-medium truncate hover:text-saffron">{f.originalName}</div>
                    <div className="text-xs text-muted-foreground">
                      {f.kind === "dataset" ? `${f.rowCount ?? "—"} ${tx("rows", "صف")} · ${f.columnCount ?? "—"} ${tx("cols", "عمود")}` : `${f.pageCount ?? "—"} ${tx("pages", "صفحة")}`} · {fmtBytes(f.sizeBytes)} · {fmtDate(f.createdAt, lang)}
                      {projectName(f.projectId) && <> · {projectName(f.projectId)}</>}
                    </div>
                  </Link>
                  <Badge variant="outline" className={cn("text-[10px]", f.status === "failed" && "text-destructive border-destructive/40", f.status === "processing" && "text-saffron")}>{f.status}</Badge>
                  {canEdit && (
                    <ConfirmDelete title={tx(`Delete ${f.originalName}?`, `حذف ${f.originalName}؟`)} onConfirm={() => delFile.mutate({ fileId: f.id }, { onSuccess: refreshAll, onError: onErr })}>
                      <Button size="icon" variant="ghost" className="h-8 w-8 hover:text-destructive" data-testid={`button-delete-file-${f.id}`}><Trash2 className="h-4 w-4" /></Button>
                    </ConfirmDelete>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="projects">
          <div className="flex justify-end mb-4">{canEdit && <Button onClick={() => { setPEdit(null); setPForm({ name: "", description: "" }); setPOpen(true); }} data-testid="button-new-project"><Plus className="h-4 w-4 me-1.5" />{tx("New project", "مشروع جديد")}</Button>}</div>
          {projects.isLoading ? <BlockSkeleton /> : !projects.data?.length ? <EmptyState title={tx("No projects", "لا مشاريع")} desc={tx("Projects group related files inside a workspace.", "تجمع المشاريع الملفات المترابطة داخل المساحة.")} /> : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {projects.data.map((p) => (
                <div key={p.id} className="rounded-xl border bg-card p-5" data-testid={`card-project-${p.id}`}>
                  <div className="flex justify-between gap-2">
                    <h3 className="font-semibold">{p.name}</h3>
                    {canEdit && <div className="flex gap-1">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setPEdit(p); setPForm({ name: p.name, description: p.description ?? "" }); setPOpen(true); }} data-testid={`button-edit-project-${p.id}`}><Pencil className="h-3.5 w-3.5" /></Button>
                      <ConfirmDelete title={tx(`Delete ${p.name}?`, `حذف ${p.name}؟`)} onConfirm={() => deleteP.mutate({ workspaceId: id, projectId: p.id }, { onSuccess: refreshAll, onError: onErr })}>
                        <Button size="icon" variant="ghost" className="h-7 w-7 hover:text-destructive" data-testid={`button-delete-project-${p.id}`}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </ConfirmDelete>
                    </div>}
                  </div>
                  <p className="text-sm text-muted-foreground mt-1">{p.description || "—"}</p>
                  <div className="text-xs text-muted-foreground mt-4">{p.fileCount} {tx("files", "ملفات")} · {fmtDate(p.createdAt, lang)}</div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="members" className="grid lg:grid-cols-[1fr_320px] gap-6">
          <Panel title={tx("Members", "الأعضاء")}>
            <ul className="divide-y -my-2">
              {ws.data.members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-3" data-testid={`row-member-${m.id}`}>
                  <span className="h-9 w-9 rounded-full bg-primary text-primary-foreground text-xs font-semibold flex items-center justify-center">{m.fullName.split(" ").map((s) => s[0]).slice(0, 2).join("")}</span>
                  <div className="flex-1 min-w-0"><div className="text-sm font-medium">{m.fullName}{m.userId === user.id && <span className="text-xs text-muted-foreground"> ({tx("you", "أنت")})</span>}</div><div className="text-xs text-muted-foreground truncate">{m.email}</div></div>
                  {canManage && m.role !== "owner" && m.userId !== user.id ? (
                    <>
                      <Select value={m.role} onValueChange={(v) => updRole.mutate({ workspaceId: id, memberId: m.id, data: { role: v as "admin" | "member" | "viewer" } }, { onSuccess: refreshAll, onError: onErr })}>
                        <SelectTrigger className="w-28 h-8" data-testid={`select-role-${m.id}`}><SelectValue /></SelectTrigger>
                        <SelectContent>{["admin", "member", "viewer"].map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                      </Select>
                      <ConfirmDelete title={tx(`Remove ${m.fullName}?`, `إزالة ${m.fullName}؟`)} onConfirm={() => remove.mutate({ workspaceId: id, memberId: m.id }, { onSuccess: refreshAll, onError: onErr })}>
                        <Button size="icon" variant="ghost" className="h-8 w-8 hover:text-destructive" data-testid={`button-remove-member-${m.id}`}><Trash2 className="h-4 w-4" /></Button>
                      </ConfirmDelete>
                    </>
                  ) : <Badge variant="outline">{m.role}</Badge>}
                </li>
              ))}
            </ul>
          </Panel>
          {canManage && w.type === "team" ? (
            <Panel title={tx("Invite member", "دعوة عضو")}>
              <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); invite.mutate({ workspaceId: id, data: inv }, { onSuccess: () => { refreshAll(); setInv({ ...inv, email: "" }); toast({ title: tx("Member added", "تمت إضافة العضو") }); }, onError: onErr }); }}>
                <Input type="email" required placeholder="name@company.sa" value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} dir="ltr" data-testid="input-invite-email" />
                <Select value={inv.role} onValueChange={(v) => setInv({ ...inv, role: v as typeof inv.role })}>
                  <SelectTrigger data-testid="select-invite-role"><SelectValue /></SelectTrigger>
                  <SelectContent>{["admin", "member", "viewer"].map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
                <Button className="w-full" disabled={invite.isPending} data-testid="button-invite"><UserPlus className="h-4 w-4 me-1.5" />{tx("Invite", "دعوة")}</Button>
                <p className="text-xs text-muted-foreground">{tx("The person must already have a BAYYINAH account.", "يجب أن يكون لدى الشخص حساب في بيّنة.")}</p>
              </form>
            </Panel>
          ) : (
            <Panel><p className="text-sm text-muted-foreground">{w.type === "personal" ? tx("Personal workspaces have a single owner. Create a team workspace to collaborate.", "المساحات الشخصية لها مالك واحد. أنشئ مساحة فريق للتعاون.") : tx("Only owners and admins can invite members.", "فقط المالكون والمشرفون يمكنهم الدعوة.")}</p></Panel>
          )}
        </TabsContent>

        <TabsContent value="activity">
          {activity.isLoading ? <BlockSkeleton /> : !activity.data?.length ? <EmptyState title={tx("No activity yet", "لا نشاط بعد")} /> : (
            <Panel>
              <ol className="relative border-s ms-2 space-y-5">
                {activity.data.map((a) => (
                  <li key={a.id} className="ps-5 relative">
                    <span className="absolute -start-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-saffron ring-4 ring-card" />
                    <p className="text-sm">{a.summary}</p>
                    <p className="text-xs text-muted-foreground mt-0.5"><span className="font-medium">{a.actorName}</span> · <span className="font-mono">{a.action}</span> · {fmtDate(a.createdAt, lang, true)}</p>
                  </li>
                ))}
              </ol>
            </Panel>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={pOpen} onOpenChange={setPOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{pEdit ? tx("Edit project", "تعديل المشروع") : tx("New project", "مشروع جديد")}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5"><Label>{tx("Name", "الاسم")}</Label><Input value={pForm.name} onChange={(e) => setPForm({ ...pForm, name: e.target.value })} data-testid="input-project-name" /></div>
            <div className="space-y-1.5"><Label>{tx("Description", "الوصف")}</Label><Textarea value={pForm.description} onChange={(e) => setPForm({ ...pForm, description: e.target.value })} data-testid="input-project-description" /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setPOpen(false)}>{tx("Cancel", "إلغاء")}</Button><Button onClick={saveProject} disabled={!pForm.name.trim()} data-testid="button-save-project">{tx("Save", "حفظ")}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
