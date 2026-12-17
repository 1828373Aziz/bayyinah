import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Send, Trash2, Loader2, Calculator, AlertCircle, BookOpen, GitCompare, Database, FileText, Layers } from "lucide-react";
import {
  useListConversations, getListConversationsQueryKey, useCreateConversation, useGetConversation, getGetConversationQueryKey,
  useDeleteConversation, useSendConversationMessage, useCompareDocuments, useListWorkspaceFiles, getListWorkspaceFilesQueryKey,
  type ConversationMessage, type ConversationDetail, type DocumentCompareResult,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader, Panel, DataTable, EmptyState, BlockSkeleton, ConfirmDelete, ErrorState } from "@/components/common";
import { SpecChart } from "@/components/chart-view";
import { NeedWorkspace } from "@/components/app-shell";
import { StarMark } from "@/components/brand";
import { useToast } from "@/hooks/use-toast";
import { usePrefs, errMsg, fmtDate } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export default function AnalystPage() {
  const { tx } = usePrefs();
  return (
    <div>
      <PageHeader eyebrow={tx("AI Analyst", "المحلل الذكي")} title={tx("Ask. Get the answer and its proof.", "اسأل، واحصل على الإجابة ودليلها.")} />
      <NeedWorkspace>{(wsId) => (
        <Tabs defaultValue="chat">
          <TabsList className="mb-6"><TabsTrigger value="chat" data-testid="tab-chat">{tx("Conversations", "المحادثات")}</TabsTrigger><TabsTrigger value="compare" data-testid="tab-compare">{tx("Compare documents", "مقارنة المستندات")}</TabsTrigger></TabsList>
          <TabsContent value="chat"><Chat wsId={wsId} /></TabsContent>
          <TabsContent value="compare"><Compare wsId={wsId} /></TabsContent>
        </Tabs>
      )}</NeedWorkspace>
    </div>
  );
}

function Chat({ wsId }: { wsId: number }) {
  const { tx, lang } = usePrefs();
  const qc = useQueryClient();
  const { toast } = useToast();
  const convs = useListConversations(wsId, { query: { queryKey: getListConversationsQueryKey(wsId) } });
  const files = useListWorkspaceFiles(wsId, { query: { queryKey: getListWorkspaceFilesQueryKey(wsId) } });
  const [activeId, setActiveId] = useState<number | null>(() => Number(new URLSearchParams(window.location.search).get("c")) || null);
  const conv = useGetConversation(activeId ?? 0, { query: { enabled: !!activeId, queryKey: getGetConversationQueryKey(activeId ?? 0) } });
  const create = useCreateConversation();
  const del = useDeleteConversation();
  const send = useSendConversationMessage();
  const [open, setOpen] = useState(false);
  const [nf, setNf] = useState({ title: "", mode: "workspace" as "data" | "document" | "workspace", fileIds: [] as number[] });
  const [text, setText] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [conv.data?.messages.length, pending]);

  const createConv = () => create.mutate({ workspaceId: wsId, data: { title: nf.title || tx("New conversation", "محادثة جديدة"), mode: nf.mode, fileIds: nf.fileIds } }, {
    onSuccess: (c) => { qc.invalidateQueries({ queryKey: getListConversationsQueryKey(wsId) }); setActiveId(c.conversation.id); setOpen(false); setNf({ title: "", mode: "workspace", fileIds: [] }); },
    onError: (e) => toast({ title: tx("Could not create", "تعذّر الإنشاء"), description: errMsg(e, ""), variant: "destructive" }),
  });

  const ask = (content: string) => {
    if (!activeId || !content.trim()) return;
    setPending(content); setText("");
    send.mutate({ conversationId: activeId, data: { content, language: /[\u0600-\u06FF]/.test(content) ? "ar" : lang } }, {
      onSuccess: () => { qc.invalidateQueries({ queryKey: getGetConversationQueryKey(activeId) }); qc.invalidateQueries({ queryKey: getListConversationsQueryKey(wsId) }); },
      onError: (e) => { setText(content); toast({ title: tx("Message failed", "فشل الإرسال"), description: errMsg(e, ""), variant: "destructive" }); },
      onSettled: () => setPending(null),
    });
  };

  const prompts = [
    "What are the top 5 categories by total value?", "Summarize the key risks mentioned in the documents.",
    "ما هو متوسط القيمة حسب المنطقة؟", "هل توجد قيم شاذة في البيانات؟ وضّح أساس الحساب.",
  ];
  const modeIcon = { data: Database, document: FileText, workspace: Layers };

  return (
    <div className="grid lg:grid-cols-[280px_1fr] gap-6 min-h-[70vh]">
      <div className="space-y-3">
        <Button className="w-full" onClick={() => setOpen(true)} data-testid="button-new-conversation"><Plus className="h-4 w-4 me-1.5" />{tx("New conversation", "محادثة جديدة")}</Button>
        {convs.isLoading ? <BlockSkeleton /> : !convs.data?.length ? <p className="text-sm text-muted-foreground p-3">{tx("No conversations yet.", "لا محادثات بعد.")}</p> : (
          <ul className="space-y-1">
            {convs.data.map((c) => { const I = modeIcon[c.mode]; return (
              <li key={c.id} className={cn("group flex items-center gap-2 rounded-lg px-3 py-2.5 cursor-pointer transition-colors", activeId === c.id ? "bg-primary text-primary-foreground" : "hover:bg-card")} onClick={() => setActiveId(c.id)} data-testid={`item-conversation-${c.id}`}>
                <I className="h-4 w-4 shrink-0 opacity-70" />
                <div className="flex-1 min-w-0"><div className="text-sm truncate">{c.title}</div><div className="text-[11px] opacity-60">{c.messageCount} · {fmtDate(c.updatedAt, lang, true)}</div></div>
                <ConfirmDelete title={tx("Delete conversation?", "حذف المحادثة؟")} onConfirm={() => del.mutate({ conversationId: c.id }, { onSuccess: () => { if (activeId === c.id) setActiveId(null); qc.invalidateQueries({ queryKey: getListConversationsQueryKey(wsId) }); } })}>
                  <button onClick={(e) => e.stopPropagation()} className="opacity-0 group-hover:opacity-70 hover:!opacity-100" data-testid={`button-delete-conversation-${c.id}`}><Trash2 className="h-3.5 w-3.5" /></button>
                </ConfirmDelete>
              </li>); })}
          </ul>
        )}
      </div>

      <div className="rounded-2xl border bg-card flex flex-col min-h-[70vh] overflow-hidden">
        {!activeId ? (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
            <StarMark className="h-14 w-14 text-primary dark:text-saffron spin-slow" />
            <h3 className="font-display text-3xl mt-6">{tx("Start a conversation", "ابدأ محادثة")}</h3>
            <p className="text-muted-foreground mt-2 max-w-md">{tx("Choose data, documents, or the whole workspace as context. Ask in Arabic or English.", "اختر البيانات أو المستندات أو المساحة كاملة كسياق. اسأل بالعربية أو الإنجليزية.")}</p>
            <Button className="mt-6" onClick={() => setOpen(true)} data-testid="button-start-conversation">{tx("New conversation", "محادثة جديدة")}</Button>
          </div>
        ) : conv.isError ? <div className="p-6"><ErrorState message={errMsg(conv.error, "")} onRetry={() => conv.refetch()} /></div> : (
          <>
            <div className="border-b px-5 py-3 flex items-center gap-3">
              <h3 className="font-semibold truncate flex-1" data-testid="text-conversation-title">{conv.data?.conversation.title ?? "…"}</h3>
              {conv.data && <Badge variant="outline">{conv.data.conversation.mode}</Badge>}
            </div>
            <div className="flex-1 overflow-auto p-5 space-y-6">
              {conv.isLoading ? <BlockSkeleton rows={4} /> : <Messages detail={conv.data} />}
              {conv.data && !conv.data.messages.length && !pending && (
                <div className="grid sm:grid-cols-2 gap-2">
                  {prompts.map((p) => <button key={p} onClick={() => ask(p)} dir="auto" className="rounded-xl border px-4 py-3 text-sm text-start hover:border-saffron hover:bg-accent/40 transition-colors" data-testid="button-suggested-prompt">{p}</button>)}
                </div>
              )}
              {pending && (
                <>
                  <div className="ms-auto max-w-[80%] w-fit rounded-2xl rounded-ee-sm bg-primary text-primary-foreground px-4 py-2.5 text-sm" dir="auto">{pending}</div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin text-saffron" />{tx("Computing and verifying...", "جارٍ الحساب والتحقق...")}</div>
                </>
              )}
              <div ref={endRef} />
            </div>
            <form className="border-t p-3 flex gap-2 items-end" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
              <Textarea value={text} onChange={(e) => setText(e.target.value)} dir="auto" rows={1} className="min-h-11 max-h-40 resize-none"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(text); } }}
                placeholder={tx("Ask a question about your data or documents...", "اطرح سؤالاً عن بياناتك أو مستنداتك...")} data-testid="input-message" />
              <Button type="submit" size="icon" className="h-11 w-11 shrink-0" disabled={!text.trim() || send.isPending} data-testid="button-send"><Send className="h-4 w-4 rtl:-scale-x-100" /></Button>
            </form>
          </>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{tx("New conversation", "محادثة جديدة")}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5"><Label>{tx("Title", "العنوان")}</Label><Input value={nf.title} onChange={(e) => setNf({ ...nf, title: e.target.value })} data-testid="input-conversation-title" /></div>
            <div className="grid grid-cols-3 gap-2">
              {(["workspace", "data", "document"] as const).map((m) => { const I = modeIcon[m]; return (
                <button key={m} type="button" onClick={() => setNf({ ...nf, mode: m, fileIds: [] })} className={cn("rounded-lg border p-3 text-start", nf.mode === m ? "border-primary bg-accent" : "hover:bg-muted")} data-testid={`button-mode-${m}`}>
                  <I className="h-4 w-4 mb-1.5" /><div className="text-sm">{m === "workspace" ? tx("Workspace", "المساحة") : m === "data" ? tx("Data", "البيانات") : tx("Documents", "المستندات")}</div>
                </button>); })}
            </div>
            {nf.mode !== "workspace" && (
              <div className="max-h-48 overflow-auto rounded-md border p-2 space-y-1.5">
                {(files.data ?? []).filter((f) => f.kind === (nf.mode === "data" ? "dataset" : "document")).map((f) => (
                  <label key={f.id} className="flex items-center gap-2 text-sm"><Checkbox checked={nf.fileIds.includes(f.id)} onCheckedChange={(v) => setNf({ ...nf, fileIds: v ? [...nf.fileIds, f.id] : nf.fileIds.filter((x) => x !== f.id) })} data-testid={`checkbox-file-${f.id}`} /><span className="truncate">{f.originalName}</span></label>
                ))}
                {!(files.data ?? []).some((f) => f.kind === (nf.mode === "data" ? "dataset" : "document")) && <p className="text-xs text-muted-foreground p-2">{tx("No matching files in this workspace.", "لا ملفات مطابقة في هذه المساحة.")}</p>}
              </div>
            )}
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>{tx("Cancel", "إلغاء")}</Button><Button onClick={createConv} disabled={create.isPending} data-testid="button-create-conversation">{tx("Start", "ابدأ")}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Messages({ detail }: { detail?: ConversationDetail }) {
  if (!detail) return null;
  return <>{detail.messages.map((m) => <MessageBubble key={m.id} m={m} />)}</>;
}

function MessageBubble({ m }: { m: ConversationMessage }) {
  const { tx } = usePrefs();
  if (m.role === "user") return <div className="ms-auto max-w-[80%] w-fit rounded-2xl rounded-ee-sm bg-primary text-primary-foreground px-4 py-2.5 text-sm whitespace-pre-wrap" dir="auto" data-testid={`message-user-${m.id}`}>{m.content}</div>;
  return (
    <div className="max-w-[92%] space-y-3 rise" data-testid={`message-assistant-${m.id}`}>
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><StarMark className="h-4 w-4 text-primary dark:text-saffron" />BAYYINAH{m.isAiEnhanced && <Badge variant="outline" className="text-[9px] h-4">AI</Badge>}</div>
      <div className="text-sm leading-relaxed whitespace-pre-wrap" dir="auto">{m.content}</div>
      {m.calculationBasis && <div className="flex gap-2 rounded-lg bg-accent text-accent-foreground px-3 py-2 text-xs"><Calculator className="h-3.5 w-3.5 shrink-0 mt-0.5" /><div><span className="font-semibold">{tx("Calculation basis", "أساس الحساب")}: </span><span className="font-mono">{m.calculationBasis}</span></div></div>}
      {m.chartSpec && <div className="rounded-lg border bg-background p-3"><SpecChart spec={m.chartSpec} height={240} /></div>}
      {m.computedTable && m.computedTable.length > 0 && <DataTable columns={[]} rows={m.computedTable} max={30} testId={`table-computed-${m.id}`} />}
      {m.uncertaintyNote && <div className="flex gap-2 text-xs text-muted-foreground italic"><AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-saffron" />{m.uncertaintyNote}</div>}
      {m.citations.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold flex items-center gap-1.5"><BookOpen className="h-3.5 w-3.5" />{tx("Sources", "المصادر")}</div>
          {m.citations.map((c, i) => (
            <div key={i} className="text-xs border-s-2 border-saffron ps-3 py-1">
              <span className="font-medium">{c.fileName}</span>{c.pageNumber != null && <span className="text-saffron"> · {tx("p.", "ص")} {c.pageNumber}</span>}{c.section && <span className="text-muted-foreground"> · {c.section}</span>}
              <p className="text-muted-foreground mt-0.5 line-clamp-3" dir="auto">{c.excerpt}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Compare({ wsId }: { wsId: number }) {
  const { tx, lang } = usePrefs();
  const { toast } = useToast();
  const files = useListWorkspaceFiles(wsId, { query: { queryKey: getListWorkspaceFilesQueryKey(wsId) } });
  const cmp = useCompareDocuments();
  const [sel, setSel] = useState<number[]>([]);
  const [res, setRes] = useState<DocumentCompareResult | null>(null);
  const docs = (files.data ?? []).filter((f) => f.kind === "document");
  return (
    <div className="grid lg:grid-cols-[320px_1fr] gap-6">
      <Panel title={tx("Select documents (2+)", "اختر مستندين أو أكثر")}>
        {files.isLoading ? <BlockSkeleton /> : !docs.length ? <p className="text-sm text-muted-foreground">{tx("Upload PDF or DOCX files to compare.", "ارفع ملفات PDF أو DOCX للمقارنة.")}</p> : (
          <div className="space-y-2">
            {docs.map((f) => <label key={f.id} className="flex items-center gap-2 text-sm rounded-md border px-3 py-2"><Checkbox checked={sel.includes(f.id)} onCheckedChange={(v) => setSel(v ? [...sel, f.id] : sel.filter((x) => x !== f.id))} data-testid={`checkbox-compare-${f.id}`} /><span className="truncate">{f.originalName}</span></label>)}
            <Button className="w-full mt-2" disabled={sel.length < 2 || cmp.isPending} onClick={() => cmp.mutate({ data: { fileIds: sel, language: lang } }, { onSuccess: setRes, onError: (e) => toast({ title: tx("Comparison failed", "فشلت المقارنة"), description: errMsg(e, ""), variant: "destructive" }) })} data-testid="button-compare">
              {cmp.isPending ? <Loader2 className="h-4 w-4 me-1.5 animate-spin" /> : <GitCompare className="h-4 w-4 me-1.5" />}{tx("Compare", "قارن")}
            </Button>
          </div>
        )}
      </Panel>
      <div>
        {cmp.isPending ? <BlockSkeleton rows={4} /> : !res ? <EmptyState icon={<GitCompare className="h-6 w-6" />} title={tx("Side-by-side reading", "قراءة متوازية")} desc={tx("Find where documents agree and where they diverge, with page citations.", "اكتشف أين تتفق المستندات وأين تختلف، مع أرقام الصفحات.")} /> : (
          <div className="space-y-4 rise">
            <Panel title={tx("Summary", "الملخص")}><p className="text-sm leading-relaxed">{res.summary}</p></Panel>
            <div className="grid md:grid-cols-2 gap-4">
              <Panel title={tx("Similarities", "أوجه التشابه")}><ul className="space-y-2 text-sm">{res.similarities.map((s, i) => <li key={i} className="flex gap-2"><span className="text-primary dark:text-saffron">=</span>{s}</li>)}</ul></Panel>
              <Panel title={tx("Differences", "أوجه الاختلاف")}><ul className="space-y-2 text-sm">{res.differences.map((s, i) => <li key={i} className="flex gap-2"><span className="text-destructive">≠</span>{s}</li>)}</ul></Panel>
            </div>
            {res.citations.length > 0 && <Panel title={tx("Citations", "الاستشهادات")}><ul className="space-y-2">{res.citations.map((c, i) => <li key={i} className="text-xs border-s-2 border-saffron ps-3"><span className="font-medium">{c.fileName}</span> · {tx("p.", "ص")} {c.pageNumber ?? "—"} — {c.excerpt}</li>)}</ul></Panel>}
          </div>
        )}
      </div>
    </div>
  );
}
