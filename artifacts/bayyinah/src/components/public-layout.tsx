import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Menu, X, Sun, Moon, Monitor, Languages } from "lucide-react";
import { useHealthCheck, getHealthCheckQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Logo, StarMark } from "@/components/brand";
import { usePrefs, type ThemePref } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export function LangToggle({ onChange }: { onChange?: (l: "en" | "ar") => void }) {
  const { lang, setLang } = usePrefs();
  const next = lang === "ar" ? "en" : "ar";
  return (
    <Button variant="ghost" size="sm" onClick={() => { setLang(next); onChange?.(next); }} data-testid="button-toggle-language" className="gap-1.5">
      <Languages className="h-4 w-4" />
      <span className={next === "ar" ? "font-['Cairo'] font-semibold" : "font-semibold text-xs tracking-wider"}>{next === "ar" ? "العربية" : "EN"}</span>
    </Button>
  );
}

export function ThemeToggle({ onChange }: { onChange?: (t: ThemePref) => void }) {
  const { theme, setTheme, tx } = usePrefs();
  const opts: { v: ThemePref; icon: typeof Sun; label: string }[] = [
    { v: "light", icon: Sun, label: tx("Light", "فاتح") },
    { v: "dark", icon: Moon, label: tx("Dark", "داكن") },
    { v: "system", icon: Monitor, label: tx("System", "النظام") },
  ];
  return (
    <div className="flex items-center rounded-full border p-0.5 bg-card/60" role="radiogroup">
      {opts.map((o) => (
        <button key={o.v} title={o.label} aria-label={o.label} onClick={() => { setTheme(o.v); onChange?.(o.v); }} data-testid={`button-theme-${o.v}`}
          className={cn("h-7 w-7 rounded-full flex items-center justify-center transition-colors", theme === o.v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
          <o.icon className="h-3.5 w-3.5" />
        </button>
      ))}
    </div>
  );
}

export function PublicLayout({ children }: { children: ReactNode }) {
  const { tx } = usePrefs();
  const [loc] = useLocation();
  const [open, setOpen] = useState(false);
  const health = useHealthCheck({ query: { queryKey: getHealthCheckQueryKey(), retry: false } });
  const nav = [
    { href: "/features", label: tx("Features", "المزايا") },
    { href: "/solutions", label: tx("Solutions", "الحلول") },
    { href: "/security", label: tx("Security", "الأمان") },
    { href: "/about", label: tx("About", "عن بيّنة") },
    { href: "/contact", label: tx("Contact", "تواصل") },
  ];
  return (
    <div className="min-h-[100dvh] flex flex-col">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-5 h-16 flex items-center justify-between gap-4">
          <Logo />
          <nav className="hidden lg:flex items-center gap-1">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} data-testid={`link-nav-${n.href.slice(1)}`}
                className={cn("px-3 py-2 text-sm rounded-md transition-colors", loc === n.href ? "text-foreground font-medium" : "text-muted-foreground hover:text-foreground")}>{n.label}</Link>
            ))}
          </nav>
          <div className="hidden lg:flex items-center gap-2">
            <LangToggle />
            <ThemeToggle />
            <Link href="/login" data-testid="link-signin" className="text-sm px-3 py-2 hover:text-saffron transition-colors">{tx("Sign in", "تسجيل الدخول")}</Link>
            <Link href="/register" data-testid="link-register" className="text-sm px-4 py-2 rounded-full bg-primary text-primary-foreground hover:opacity-90 transition-opacity">{tx("Start free", "ابدأ مجاناً")}</Link>
          </div>
          <button className="lg:hidden p-2" onClick={() => setOpen(!open)} data-testid="button-mobile-menu" aria-label="menu">{open ? <X /> : <Menu />}</button>
        </div>
        {open && (
          <div className="lg:hidden border-t px-5 py-4 space-y-1 bg-background">
            {nav.map((n) => <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="block py-2">{n.label}</Link>)}
            <div className="flex items-center gap-2 pt-3"><LangToggle /><ThemeToggle /></div>
            <div className="flex gap-2 pt-3">
              <Link href="/login" className="flex-1 text-center py-2 rounded-full border">{tx("Sign in", "تسجيل الدخول")}</Link>
              <Link href="/register" className="flex-1 text-center py-2 rounded-full bg-primary text-primary-foreground">{tx("Start free", "ابدأ مجاناً")}</Link>
            </div>
          </div>
        )}
      </header>
      <main className="flex-1">{children}</main>
      <footer className="bg-sidebar text-sidebar-foreground mt-24">
        <div className="mx-auto max-w-7xl px-5 py-16 grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Logo light />
            <p className="mt-5 text-sm opacity-70 max-w-xs leading-relaxed">{tx("From Data to Understanding. From Information to Decisions.", "من البيانات إلى الفهم. ومن المعلومات إلى القرار.")}</p>
            <div className="mt-6 inline-flex items-center gap-2 text-xs opacity-80" data-testid="status-health">
              <span className={cn("h-2 w-2 rounded-full", health.data?.status ? "bg-emerald-400" : health.isError ? "bg-red-400" : "bg-amber-300")} />
              {health.data?.status ? tx("All systems operational", "جميع الأنظمة تعمل") : health.isError ? tx("Service unreachable", "الخدمة غير متاحة") : tx("Checking status", "جارٍ التحقق")}
            </div>
          </div>
          {[
            { h: tx("Product", "المنتج"), l: [["/features", tx("Features", "المزايا")], ["/solutions", tx("Solutions", "الحلول")], ["/security", tx("Security", "الأمان")]] },
            { h: tx("Company", "الشركة"), l: [["/about", tx("About", "عن بيّنة")], ["/contact", tx("Contact", "تواصل")]] },
            { h: tx("Account", "الحساب"), l: [["/login", tx("Sign in", "تسجيل الدخول")], ["/register", tx("Create account", "إنشاء حساب")], ["/reset-password", tx("Reset password", "استعادة كلمة المرور")]] },
          ].map((c) => (
            <div key={c.h}>
              <div className="text-xs uppercase tracking-[0.2em] text-sidebar-primary mb-4">{c.h}</div>
              <ul className="space-y-2.5 text-sm">{c.l.map(([h, l]) => <li key={h}><Link href={h} className="opacity-75 hover:opacity-100">{l}</Link></li>)}</ul>
            </div>
          ))}
        </div>
        <div className="border-t border-sidebar-border">
          <div className="mx-auto max-w-7xl px-5 py-5 flex items-center justify-between text-xs opacity-60">
            <span>© {new Date().getFullYear()} BAYYINAH | بَيّنة</span>
            <StarMark className="h-5 w-5" />
          </div>
        </div>
      </footer>
    </div>
  );
}

export function MarketingHero({ eyebrow, title, desc }: { eyebrow: string; title: string; desc: string }) {
  return (
    <section className="relative overflow-hidden border-b">
      <div className="absolute inset-0 star-pattern opacity-70" />
      <div className="relative mx-auto max-w-7xl px-5 py-20 md:py-28">
        <div className="text-xs uppercase tracking-[0.25em] text-saffron font-semibold rise">{eyebrow}</div>
        <h1 className="font-display text-5xl md:text-7xl leading-[1.05] mt-4 max-w-4xl rise rise-1">{title}</h1>
        <p className="text-lg text-muted-foreground mt-6 max-w-2xl rise rise-2">{desc}</p>
      </div>
    </section>
  );
}
