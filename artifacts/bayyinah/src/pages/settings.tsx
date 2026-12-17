import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, LogOut, Sun, Moon, Monitor } from "lucide-react";
import { useGetCurrentUser, getGetCurrentUserQueryKey, useUpdateProfile, useChangePassword, useLogoutUser } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader, Panel, BlockSkeleton, ErrorState } from "@/components/common";
import { useToast } from "@/hooks/use-toast";
import { usePrefs, errMsg, fmtDate, type Lang, type ThemePref } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export default function SettingsPage() {
  const { tx, lang, setLang, theme, setTheme } = usePrefs();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const me = useGetCurrentUser({ query: { queryKey: getGetCurrentUserQueryKey() } });
  const update = useUpdateProfile();
  const change = useChangePassword();
  const logout = useLogoutUser();
  const [p, setP] = useState({ fullName: "", organization: "", jobTitle: "" });
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "", confirm: "" });

  useEffect(() => { if (me.data) setP({ fullName: me.data.fullName, organization: me.data.organization ?? "", jobTitle: me.data.jobTitle ?? "" }); }, [me.data?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveProfile = (extra?: { preferredLanguage?: Lang; preferredTheme?: ThemePref }) => update.mutate({ data: extra ?? { fullName: p.fullName, organization: p.organization || null, jobTitle: p.jobTitle || null } }, {
    onSuccess: (u) => { qc.setQueryData(getGetCurrentUserQueryKey(), u); if (!extra) toast({ title: tx("Profile saved", "تم حفظ الملف الشخصي") }); },
    onError: (e) => toast({ title: tx("Save failed", "فشل الحفظ"), description: errMsg(e, ""), variant: "destructive" }),
  });

  if (me.isLoading) return <BlockSkeleton rows={5} />;
  if (me.isError || !me.data) return <ErrorState message={errMsg(me.error, "")} onRetry={() => me.refetch()} />;

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow={tx("Account", "الحساب")} title={tx("Settings", "الإعدادات")} desc={`${me.data.email} · ${tx("member since", "عضو منذ")} ${fmtDate(me.data.createdAt, lang)}`} />
      <div className="space-y-6">
        <Panel title={tx("Profile", "الملف الشخصي")}>
          <form className="grid md:grid-cols-2 gap-4" onSubmit={(e) => { e.preventDefault(); saveProfile(); }}>
            <div className="space-y-1.5 md:col-span-2"><Label>{tx("Full name", "الاسم الكامل")}</Label><Input required value={p.fullName} onChange={(e) => setP({ ...p, fullName: e.target.value })} data-testid="input-settings-name" /></div>
            <div className="space-y-1.5"><Label>{tx("Organization", "الجهة")}</Label><Input value={p.organization} onChange={(e) => setP({ ...p, organization: e.target.value })} data-testid="input-settings-org" /></div>
            <div className="space-y-1.5"><Label>{tx("Job title", "المسمى الوظيفي")}</Label><Input value={p.jobTitle} onChange={(e) => setP({ ...p, jobTitle: e.target.value })} data-testid="input-settings-title" /></div>
            <div className="md:col-span-2"><Button disabled={update.isPending} data-testid="button-save-profile">{update.isPending && <Loader2 className="h-4 w-4 me-2 animate-spin" />}{tx("Save profile", "حفظ")}</Button></div>
          </form>
        </Panel>

        <Panel title={tx("Preferences", "التفضيلات")}>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-2"><Label>{tx("Language", "اللغة")}</Label>
              <div className="grid grid-cols-2 gap-2">{(["en", "ar"] as const).map((l) => (
                <button key={l} onClick={() => { setLang(l); saveProfile({ preferredLanguage: l }); }} className={cn("h-11 rounded-lg border", lang === l ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted")} data-testid={`button-pref-lang-${l}`}>{l === "en" ? "English" : <span className="font-['Cairo']">العربية</span>}</button>
              ))}</div></div>
            <div className="space-y-2"><Label>{tx("Theme", "المظهر")}</Label>
              <div className="grid grid-cols-3 gap-2">{([["light", Sun, tx("Light", "فاتح")], ["dark", Moon, tx("Dark", "داكن")], ["system", Monitor, tx("System", "النظام")]] as const).map(([v, I, l]) => (
                <button key={v} onClick={() => { setTheme(v); saveProfile({ preferredTheme: v }); }} className={cn("h-11 rounded-lg border flex items-center justify-center gap-1.5 text-sm", theme === v ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted")} data-testid={`button-pref-theme-${v}`}><I className="h-4 w-4" />{l}</button>
              ))}</div></div>
          </div>
        </Panel>

        <Panel title={tx("Change password", "تغيير كلمة المرور")}>
          <form className="grid md:grid-cols-3 gap-4 items-end" onSubmit={(e) => {
            e.preventDefault();
            if (pw.newPassword !== pw.confirm) { toast({ title: tx("Passwords do not match", "كلمتا المرور غير متطابقتين"), variant: "destructive" }); return; }
            change.mutate({ data: { currentPassword: pw.currentPassword, newPassword: pw.newPassword } }, {
              onSuccess: () => { setPw({ currentPassword: "", newPassword: "", confirm: "" }); toast({ title: tx("Password updated", "تم تحديث كلمة المرور") }); },
              onError: (er) => toast({ title: tx("Could not change password", "تعذّر التغيير"), description: errMsg(er, ""), variant: "destructive" }),
            });
          }}>
            <div className="space-y-1.5"><Label>{tx("Current", "الحالية")}</Label><Input type="password" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} data-testid="input-current-password" dir="ltr" /></div>
            <div className="space-y-1.5"><Label>{tx("New", "الجديدة")}</Label><Input type="password" required minLength={8} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} data-testid="input-new-password" dir="ltr" /></div>
            <div className="space-y-1.5"><Label>{tx("Confirm", "التأكيد")}</Label><Input type="password" required minLength={8} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} data-testid="input-confirm-password" dir="ltr" /></div>
            <div className="md:col-span-3"><Button disabled={change.isPending} data-testid="button-change-password">{tx("Update password", "تحديث كلمة المرور")}</Button></div>
          </form>
        </Panel>

        <Panel title={tx("Session", "الجلسة")}>
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">{tx("Sign out of BAYYINAH on this device.", "تسجيل الخروج من بيّنة على هذا الجهاز.")}</p>
            <Button variant="outline" onClick={() => logout.mutate(undefined, { onSettled: () => { qc.clear(); sessionStorage.removeItem("bayyinah-synced"); navigate("/login"); } })} data-testid="button-logout"><LogOut className="h-4 w-4 me-1.5" />{tx("Sign out", "تسجيل الخروج")}</Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
