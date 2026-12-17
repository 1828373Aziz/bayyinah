import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, CheckCircle2, Mail, Send } from "lucide-react";
import {
  useLoginUser, useRegisterUser, useRequestPasswordReset, useConfirmPasswordReset, useSubmitContactForm, getGetCurrentUserQueryKey,
} from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Logo, StarMark } from "@/components/brand";
import { LangToggle, ThemeToggle, PublicLayout, MarketingHero } from "@/components/public-layout";
import { usePrefs, errMsg, type Lang } from "@/lib/prefs";
import { cn } from "@/lib/utils";

function AuthFrame({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  const { tx } = usePrefs();
  return (
    <div className="min-h-[100dvh] grid lg:grid-cols-[1fr_1.1fr]">
      <div className="hidden lg:flex relative flex-col justify-between bg-sidebar text-sidebar-foreground p-12 overflow-hidden">
        <img src={`${import.meta.env.BASE_URL}hero-lattice.jpg`} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />
        <div className="absolute inset-0 bg-gradient-to-t from-sidebar via-sidebar/70 to-transparent" />
        <div className="relative"><Logo light /></div>
        <div className="relative">
          <StarMark className="h-14 w-14 text-sidebar-primary mb-6" />
          <p className="font-display text-4xl leading-tight max-w-md">{tx("From data to understanding. From information to decisions.", "من البيانات إلى الفهم. ومن المعلومات إلى القرار.")}</p>
        </div>
      </div>
      <div className="flex flex-col">
        <div className="flex items-center justify-between p-5">
          <div className="lg:hidden"><Logo /></div>
          <div className="ms-auto flex items-center gap-2"><LangToggle /><ThemeToggle /></div>
        </div>
        <div className="flex-1 flex items-center justify-center px-5 pb-16">
          <div className="w-full max-w-sm rise">
            <h1 className="font-display text-4xl">{title}</h1>
            <p className="text-muted-foreground mt-2 mb-8">{sub}</p>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return <div className="space-y-1.5"><div className="flex justify-between"><Label>{label}</Label>{hint}</div>{children}</div>;
}

function FormError({ msg }: { msg?: string | null }) {
  if (!msg) return null;
  return <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" data-testid="text-form-error">{msg}</div>;
}

export function LoginPage() {
  const { tx } = usePrefs();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const login = useLoginUser();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    login.mutate({ data: { email, password } }, {
      onSuccess: (r) => { qc.setQueryData(getGetCurrentUserQueryKey(), r.user); sessionStorage.removeItem("bayyinah-synced"); navigate("/app"); },
    });
  };
  return (
    <AuthFrame title={tx("Welcome back", "مرحباً بعودتك")} sub={tx("Sign in to your workspaces.", "سجّل الدخول إلى مساحاتك.")}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={tx("Email", "البريد الإلكتروني")}><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="input-email" dir="ltr" /></Field>
        <Field label={tx("Password", "كلمة المرور")} hint={<Link href="/reset-password" className="text-xs text-muted-foreground hover:text-saffron" data-testid="link-forgot">{tx("Forgot?", "نسيتها؟")}</Link>}>
          <Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} data-testid="input-password" dir="ltr" />
        </Field>
        <FormError msg={login.isError ? errMsg(login.error, tx("Invalid email or password.", "البريد أو كلمة المرور غير صحيحة.")) : null} />
        <Button type="submit" className="w-full h-11" disabled={login.isPending} data-testid="button-login">
          {login.isPending && <Loader2 className="h-4 w-4 me-2 animate-spin" />}{tx("Sign in", "تسجيل الدخول")}
        </Button>
      </form>
      <p className="mt-8 text-sm text-muted-foreground">{tx("New to BAYYINAH?", "جديد على بيّنة؟")} <Link href="/register" className="text-foreground font-medium underline underline-offset-4" data-testid="link-to-register">{tx("Create an account", "أنشئ حساباً")}</Link></p>
    </AuthFrame>
  );
}

export function RegisterPage() {
  const { tx, lang, setLang } = usePrefs();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const reg = useRegisterUser();
  const [f, setF] = useState({ fullName: "", email: "", password: "", organization: "", preferredLanguage: lang as Lang });
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    reg.mutate({ data: { ...f, organization: f.organization || undefined } }, {
      onSuccess: (r) => { qc.setQueryData(getGetCurrentUserQueryKey(), r.user); setLang(f.preferredLanguage); navigate("/app"); },
    });
  };
  return (
    <AuthFrame title={tx("Create your account", "أنشئ حسابك")} sub={tx("A personal workspace is ready the moment you sign up.", "مساحتك الشخصية جاهزة لحظة التسجيل.")}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={tx("Full name", "الاسم الكامل")}><Input required value={f.fullName} onChange={(e) => set("fullName", e.target.value)} data-testid="input-fullname" /></Field>
        <Field label={tx("Email", "البريد الإلكتروني")}><Input type="email" required value={f.email} onChange={(e) => set("email", e.target.value)} data-testid="input-email" dir="ltr" /></Field>
        <Field label={tx("Password", "كلمة المرور")}><Input type="password" required minLength={8} value={f.password} onChange={(e) => set("password", e.target.value)} data-testid="input-password" dir="ltr" /></Field>
        <p className="text-xs text-muted-foreground -mt-2">{tx("At least 8 characters.", "8 أحرف على الأقل.")}</p>
        <Field label={tx("Organization (optional)", "الجهة (اختياري)")}><Input value={f.organization} onChange={(e) => set("organization", e.target.value)} data-testid="input-organization" /></Field>
        <Field label={tx("Preferred language", "اللغة المفضلة")}>
          <div className="grid grid-cols-2 gap-2">
            {(["en", "ar"] as const).map((l) => (
              <button type="button" key={l} onClick={() => set("preferredLanguage", l)} data-testid={`button-lang-${l}`}
                className={cn("h-10 rounded-lg border text-sm transition-colors", f.preferredLanguage === l ? "border-primary bg-primary text-primary-foreground" : "hover:bg-card")}>
                {l === "en" ? "English" : <span className="font-['Cairo']">العربية</span>}
              </button>
            ))}
          </div>
        </Field>
        <FormError msg={reg.isError ? errMsg(reg.error, tx("Could not create account.", "تعذّر إنشاء الحساب.")) : null} />
        <Button type="submit" className="w-full h-11" disabled={reg.isPending} data-testid="button-register">
          {reg.isPending && <Loader2 className="h-4 w-4 me-2 animate-spin" />}{tx("Create account", "إنشاء حساب")}
        </Button>
      </form>
      <p className="mt-8 text-sm text-muted-foreground">{tx("Already have an account?", "لديك حساب؟")} <Link href="/login" className="text-foreground font-medium underline underline-offset-4" data-testid="link-to-login">{tx("Sign in", "سجّل الدخول")}</Link></p>
    </AuthFrame>
  );
}

export function ResetPasswordPage() {
  const { tx } = usePrefs();
  const initialToken = new URLSearchParams(window.location.search).get("token") ?? "";
  const [step, setStep] = useState<"request" | "confirm" | "done">(initialToken ? "confirm" : "request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState(initialToken);
  const [pw, setPw] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const req = useRequestPasswordReset();
  const conf = useConfirmPasswordReset();
  return (
    <AuthFrame title={tx("Reset password", "استعادة كلمة المرور")} sub={step === "request" ? tx("We will issue a reset token for your account.", "سنصدر رمز استعادة لحسابك.") : tx("Enter your token and a new password.", "أدخل الرمز وكلمة مرور جديدة.")}>
      {step === "request" && (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); req.mutate({ data: { email } }, { onSuccess: (r) => { setNotice(r.message); if (r.devResetToken) setToken(r.devResetToken); setStep("confirm"); } }); }}>
          <Field label={tx("Email", "البريد الإلكتروني")}><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="input-reset-email" dir="ltr" /></Field>
          <FormError msg={req.isError ? errMsg(req.error, tx("Request failed.", "فشل الطلب.")) : null} />
          <Button className="w-full h-11" disabled={req.isPending} data-testid="button-request-reset"><Mail className="h-4 w-4 me-2" />{tx("Send reset token", "إرسال رمز الاستعادة")}</Button>
          <button type="button" className="text-sm text-muted-foreground underline" onClick={() => setStep("confirm")} data-testid="button-have-token">{tx("I already have a token", "لدي رمز بالفعل")}</button>
        </form>
      )}
      {step === "confirm" && (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); conf.mutate({ data: { token, newPassword: pw } }, { onSuccess: () => setStep("done") }); }}>
          {notice && <div className="rounded-lg bg-accent text-accent-foreground px-3 py-2 text-sm">{notice}</div>}
          <Field label={tx("Reset token", "رمز الاستعادة")}><Input required value={token} onChange={(e) => setToken(e.target.value)} className="font-mono" data-testid="input-reset-token" dir="ltr" /></Field>
          <Field label={tx("New password", "كلمة المرور الجديدة")}><Input type="password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} data-testid="input-new-password" dir="ltr" /></Field>
          <FormError msg={conf.isError ? errMsg(conf.error, tx("Invalid or expired token.", "الرمز غير صالح أو منتهي.")) : null} />
          <Button className="w-full h-11" disabled={conf.isPending} data-testid="button-confirm-reset">{tx("Set new password", "تعيين كلمة المرور")}</Button>
        </form>
      )}
      {step === "done" && (
        <div className="rounded-xl border bg-card p-6 text-center">
          <CheckCircle2 className="h-10 w-10 text-saffron mx-auto" />
          <p className="mt-3 font-medium">{tx("Your password has been updated.", "تم تحديث كلمة المرور.")}</p>
          <Link href="/login" className="inline-block mt-5 rounded-full bg-primary text-primary-foreground px-5 py-2 text-sm" data-testid="link-back-login">{tx("Sign in", "تسجيل الدخول")}</Link>
        </div>
      )}
      {step !== "done" && <p className="mt-8 text-sm"><Link href="/login" className="text-muted-foreground hover:text-foreground">{tx("Back to sign in", "العودة لتسجيل الدخول")}</Link></p>}
    </AuthFrame>
  );
}

export function ContactPage() {
  const { tx } = usePrefs();
  const submitForm = useSubmitContactForm();
  const [f, setF] = useState({ name: "", email: "", organization: "", subject: "", message: "" });
  const [sent, setSent] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));
  return (
    <PublicLayout>
      <MarketingHero eyebrow={tx("Contact", "تواصل")} title={tx("Tell us what you need to understand.", "أخبرنا بما تحتاج إلى فهمه.")} desc={tx("Questions about deployment, security or a specific dataset — we read every message.", "أسئلة عن النشر أو الأمان أو بيانات محددة — نقرأ كل رسالة.")} />
      <section className="mx-auto max-w-3xl px-5 py-16">
        {sent ? (
          <div className="rounded-2xl border bg-card p-10 text-center" data-testid="status-contact-sent">
            <CheckCircle2 className="h-12 w-12 text-saffron mx-auto" />
            <h2 className="font-display text-3xl mt-4">{tx("Message received.", "تم استلام رسالتك.")}</h2>
            <p className="text-muted-foreground mt-2">{tx("We will reply to", "سنرد على")} {f.email}</p>
            <Button variant="outline" className="mt-6" onClick={() => { setSent(false); setF({ name: "", email: "", organization: "", subject: "", message: "" }); }} data-testid="button-send-another">{tx("Send another", "إرسال رسالة أخرى")}</Button>
          </div>
        ) : (
          <form className="rounded-2xl border bg-card p-6 md:p-10 grid sm:grid-cols-2 gap-5" onSubmit={(e) => { e.preventDefault(); submitForm.mutate({ data: { ...f, organization: f.organization || undefined, subject: f.subject || undefined } }, { onSuccess: () => setSent(true) }); }}>
            <Field label={tx("Name", "الاسم")}><Input required value={f.name} onChange={(e) => set("name", e.target.value)} data-testid="input-contact-name" /></Field>
            <Field label={tx("Email", "البريد الإلكتروني")}><Input type="email" required value={f.email} onChange={(e) => set("email", e.target.value)} data-testid="input-contact-email" dir="ltr" /></Field>
            <Field label={tx("Organization", "الجهة")}><Input value={f.organization} onChange={(e) => set("organization", e.target.value)} data-testid="input-contact-org" /></Field>
            <Field label={tx("Subject", "الموضوع")}><Input value={f.subject} onChange={(e) => set("subject", e.target.value)} data-testid="input-contact-subject" /></Field>
            <div className="sm:col-span-2"><Field label={tx("Message", "الرسالة")}><Textarea required minLength={5} rows={6} value={f.message} onChange={(e) => set("message", e.target.value)} data-testid="input-contact-message" /></Field></div>
            <div className="sm:col-span-2"><FormError msg={submitForm.isError ? errMsg(submitForm.error, tx("Could not send.", "تعذّر الإرسال.")) : null} /></div>
            <div className="sm:col-span-2"><Button className="h-11 px-8" disabled={submitForm.isPending} data-testid="button-contact-submit">{submitForm.isPending ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <Send className="h-4 w-4 me-2" />}{tx("Send message", "إرسال")}</Button></div>
          </form>
        )}
      </section>
    </PublicLayout>
  );
}
