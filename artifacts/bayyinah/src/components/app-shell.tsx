import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  LayoutGrid, FolderKanban, MessagesSquare, BarChart3, FileOutput, Settings, Search, LogOut, Menu, X, FileSpreadsheet, FileText, Sigma,
} from "lucide-react";
import {
  useGetCurrentUser, getGetCurrentUserQueryKey, useLogoutUser, useListWorkspaces, getListWorkspacesQueryKey,
  useGlobalSearch, getGlobalSearchQueryKey, useUpdateProfile, type UserProfile, type Workspace,
} from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Logo, StarMark } from "@/components/brand";
import { LangToggle, ThemeToggle } from "@/components/public-layout";
import { usePrefs, errStatus, type Lang, type ThemePref } from "@/lib/prefs";
import { cn } from "@/lib/utils";

type WsCtx = { workspaceId: number | null; setWorkspaceId: (id: number) => void; workspaces: Workspace[]; user: UserProfile; loadingWorkspaces: boolean };
const WorkspaceContext = createContext<WsCtx | null>(null);
export function useActiveWorkspace() {
  const c = useContext(WorkspaceContext);
  if (!c) throw new Error("no workspace ctx");
  return c;
}

const WS_KEY = "bayyinah-active-ws";

export function AppShell({ children }: { children: ReactNode }) {
  const { tx, setLang, setTheme } = usePrefs();
  const [loc, navigate] = useLocation();
  const qc = useQueryClient();
  const me = useGetCurrentUser({ query: { queryKey: getGetCurrentUserQueryKey(), retry: false } });
  const wsQ = useListWorkspaces({ query: { queryKey: getListWorkspacesQueryKey(), enabled: !!me.data } });
  const [wsId, setWsIdState] = useState<number | null>(() => Number(localStorage.getItem(WS_KEY)) || null);
  const [mobile, setMobile] = useState(false);
  const logout = useLogoutUser();
  const updateProfile = useUpdateProfile();
  const synced = useRef(false);

  useEffect(() => {
    if (me.isError && (errStatus(me.error) === 401 || errStatus(me.error) === 403)) navigate("/login");
  }, [me.isError, me.error, navigate]);

  useEffect(() => {
    if (me.data && !synced.current) {
      synced.current = true;
      if (!sessionStorage.getItem("bayyinah-synced")) {
        sessionStorage.setItem("bayyinah-synced", "1");
        setLang(me.data.preferredLanguage as Lang);
        setTheme(me.data.preferredTheme as ThemePref);
      }
    }
  }, [me.data, setLang, setTheme]);

  const workspaces = wsQ.data ?? [];
  useEffect(() => {
    if (workspaces.length && (!wsId || !workspaces.some((w) => w.id === wsId))) setWsIdState(workspaces[0].id);
  }, [workspaces, wsId]);

  const setWorkspaceId = (id: number) => { localStorage.setItem(WS_KEY, String(id)); setWsIdState(id); };
  const persist = (d: { preferredLanguage?: Lang; preferredTheme?: ThemePref }) => updateProfile.mutate({ data: d }, { onSuccess: (u) => qc.setQueryData(getGetCurrentUserQueryKey(), u) });

  const doLogout = () => logout.mutate(undefined, {
    onSettled: () => { qc.clear(); sessionStorage.removeItem("bayyinah-synced"); navigate("/login"); },
  });

  if (me.isLoading || (me.isError && errStatus(me.error) === 401)) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center">
        <StarMark className="h-12 w-12 text-primary spin-slow" />
      </div>
    );
  }
  if (me.isError || !me.data) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-4 p-6 text-center">
        <StarMark className="h-12 w-12 text-primary" />
        <p className="text-muted-foreground">{tx("We could not reach your session.", "تعذّر الوصول إلى جلستك.")}</p>
        <button className="underline" onClick={() => me.refetch()} data-testid="button-retry-session">{tx("Retry", "إعادة المحاولة")}</button>
      </div>
    );
  }

  const nav = [
    { href: "/app", label: tx("Dashboard", "لوحة القيادة"), icon: LayoutGrid },
    { href: "/app/workspaces", label: tx("Workspaces", "مساحات العمل"), icon: FolderKanban },
    { href: "/app/analyst", label: tx("AI Analyst", "المحلل الذكي"), icon: MessagesSquare },
    { href: "/app/charts", label: tx("Charts", "الرسوم البيانية"), icon: BarChart3 },
    { href: "/app/reports", label: tx("Reports", "التقارير"), icon: FileOutput },
    { href: "/app/settings", label: tx("Settings", "الإعدادات"), icon: Settings },
  ];
  const isActive = (h: string) => (h === "/app" ? loc === "/app" : loc.startsWith(h));
  const initials = me.data.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  const sidebar = (
    <aside className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="h-16 flex items-center px-5 border-b border-sidebar-border"><Logo href="/app" light /></div>
      <nav className="flex-1 p-3 space-y-0.5">
        {nav.map((n) => (
          <Link key={n.href} href={n.href} onClick={() => setMobile(false)} data-testid={`link-app-${n.href.split("/").pop()}`}
            className={cn("relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
              isActive(n.href) ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : "opacity-70 hover:opacity-100 hover:bg-sidebar-accent/50")}>
            {isActive(n.href) && <span className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-sidebar-primary" />}
            <n.icon className="h-4 w-4" />{n.label}
          </Link>
        ))}
      </nav>
      <div className="p-4 border-t border-sidebar-border">
        <div className="relative overflow-hidden rounded-lg bg-sidebar-accent p-4">
          <div className="absolute -end-6 -top-6 opacity-20"><StarMark className="h-20 w-20 spin-slow" /></div>
          <p className="text-xs opacity-80 leading-relaxed">{tx("Every number is computed, not guessed.", "كل رقم محسوب، لا مُخمَّن.")}</p>
        </div>
      </div>
    </aside>
  );

  return (
    <WorkspaceContext.Provider value={{ workspaceId: wsId, setWorkspaceId, workspaces, user: me.data, loadingWorkspaces: wsQ.isLoading }}>
      <div className="min-h-[100dvh] flex">
        <div className="hidden lg:block w-64 shrink-0 sticky top-0 h-[100dvh]">{sidebar}</div>
        {mobile && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-black/40" onClick={() => setMobile(false)} />
            <div className="absolute inset-y-0 start-0 w-64">{sidebar}</div>
          </div>
        )}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="sticky top-0 z-30 h-16 border-b bg-background/85 backdrop-blur-md flex items-center gap-3 px-4 md:px-6">
            <button className="lg:hidden p-1.5" onClick={() => setMobile(true)} data-testid="button-open-sidebar" aria-label="menu"><Menu className="h-5 w-5" /></button>
            <div className="hidden md:block w-56">
              {wsQ.isLoading ? <Skeleton className="h-9 w-full" /> : workspaces.length ? (
                <Select value={wsId ? String(wsId) : undefined} onValueChange={(v) => setWorkspaceId(Number(v))}>
                  <SelectTrigger className="h-9" data-testid="select-workspace"><SelectValue placeholder={tx("Workspace", "مساحة العمل")} /></SelectTrigger>
                  <SelectContent>{workspaces.map((w) => <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>)}</SelectContent>
                </Select>
              ) : <span className="text-xs text-muted-foreground">{tx("No workspace yet", "لا توجد مساحة بعد")}</span>}
            </div>
            <GlobalSearch />
            <div className="ms-auto flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-2">
                <LangToggle onChange={(l) => persist({ preferredLanguage: l })} />
                <ThemeToggle onChange={(t) => persist({ preferredTheme: t })} />
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="h-9 w-9 rounded-full bg-primary text-primary-foreground text-xs font-semibold" data-testid="button-user-menu">{initials}</button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <div className="font-medium" data-testid="text-user-name">{me.data.fullName}</div>
                    <div className="text-xs text-muted-foreground font-normal truncate">{me.data.email}</div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigate("/app/settings")} data-testid="menu-settings"><Settings className="h-4 w-4 me-2" />{tx("Settings", "الإعدادات")}</DropdownMenuItem>
                  <DropdownMenuItem onClick={doLogout} data-testid="menu-logout"><LogOut className="h-4 w-4 me-2" />{tx("Sign out", "تسجيل الخروج")}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          <main className="flex-1 px-4 md:px-8 py-8 max-w-[1400px] w-full mx-auto">{children}</main>
        </div>
      </div>
    </WorkspaceContext.Provider>
  );
}

function GlobalSearch() {
  const { tx } = usePrefs();
  const [, navigate] = useLocation();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const params = { q: debounced };
  const res = useGlobalSearch(params, { query: { queryKey: getGlobalSearchQueryKey(params), enabled: debounced.length >= 2 } });
  const go = (h: string) => { setOpen(false); setQ(""); navigate(h); };
  const d = res.data;
  const total = d ? d.workspaces.length + d.files.length + d.analyses.length + d.reports.length : 0;
  return (
    <div className="relative flex-1 max-w-md">
      <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <Input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 180)}
        placeholder={tx("Search workspaces, files, analyses...", "ابحث في المساحات والملفات والتحليلات...")} className="ps-9 h-9 bg-card" data-testid="input-global-search" />
      {open && debounced.length >= 2 && (
        <div className="absolute top-11 inset-x-0 z-50 rounded-xl border bg-popover shadow-lg p-2 max-h-96 overflow-auto">
          {res.isLoading ? <Skeleton className="h-10 w-full" /> : total === 0 ? (
            <p className="text-sm text-muted-foreground p-3">{tx("No matches for", "لا نتائج لـ")} "{debounced}"</p>
          ) : (
            <>
              {d!.workspaces.map((w) => <SearchRow key={`w${w.id}`} icon={<FolderKanban className="h-4 w-4" />} label={w.name} sub={tx("Workspace", "مساحة عمل")} onClick={() => go(`/app/workspaces/${w.id}`)} />)}
              {d!.files.map((f) => <SearchRow key={`f${f.id}`} icon={f.kind === "dataset" ? <FileSpreadsheet className="h-4 w-4" /> : <FileText className="h-4 w-4" />} label={f.originalName} sub={f.fileType.toUpperCase()} onClick={() => go(`/app/files/${f.id}`)} />)}
              {d!.analyses.map((a) => <SearchRow key={`a${a.id}`} icon={<Sigma className="h-4 w-4" />} label={a.title} sub={a.analysisType} onClick={() => a.fileId ? go(`/app/files/${a.fileId}`) : go("/app")} />)}
              {d!.reports.map((r) => <SearchRow key={`r${r.id}`} icon={<FileOutput className="h-4 w-4" />} label={r.title} sub={r.format.toUpperCase()} onClick={() => go("/app/reports")} />)}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function SearchRow({ icon, label, sub, onClick }: { icon: ReactNode; label: string; sub: string; onClick: () => void }) {
  return (
    <button onMouseDown={onClick} className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-start hover:bg-accent transition-colors" data-testid="search-result">
      <span className="text-saffron">{icon}</span>
      <span className="flex-1 truncate text-sm">{label}</span>
      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{sub}</span>
    </button>
  );
}

export function NeedWorkspace({ children }: { children: (wsId: number) => ReactNode }) {
  const { workspaceId, loadingWorkspaces } = useActiveWorkspace();
  const { tx } = usePrefs();
  if (loadingWorkspaces) return <Skeleton className="h-64 w-full rounded-xl" />;
  if (!workspaceId) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center">
        <StarMark className="h-10 w-10 mx-auto text-primary mb-4" />
        <h3 className="font-semibold">{tx("Select or create a workspace first", "اختر أو أنشئ مساحة عمل أولاً")}</h3>
        <Link href="/app/workspaces" className="inline-block mt-4 rounded-full bg-primary text-primary-foreground px-5 py-2 text-sm" data-testid="link-go-workspaces">{tx("Go to workspaces", "الذهاب إلى المساحات")}</Link>
      </div>
    );
  }
  return <>{children(workspaceId)}</>;
}

export { X as CloseIcon };
