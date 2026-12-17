import { useState } from "react";
import { Link } from "wouter";
import { ArrowUpRight, Database, MessagesSquare, FileText, BarChart3, FileOutput, Users, ShieldCheck, KeyRound, ScrollText, Lock, Quote } from "lucide-react";
import { PublicLayout } from "@/components/public-layout";
import { ChartView } from "@/components/chart-view";
import { StarMark } from "@/components/brand";
import { usePrefs } from "@/lib/prefs";
import { cn } from "@/lib/utils";

const sample = [
  { region: "Riyadh", revenue: 412.6 }, { region: "Jeddah", revenue: 318.2 }, { region: "Dammam", revenue: 207.9 },
  { region: "Makkah", revenue: 164.4 }, { region: "Abha", revenue: 88.1 },
];

export default function Home() {
  const { tx, isAr } = usePrefs();
  const [tab, setTab] = useState<"data" | "ask" | "report">("data");
  const arrow = <ArrowUpRight className={cn("h-4 w-4", isAr && "-scale-x-100")} />;

  const features = [
    { icon: Database, t: tx("Data Intelligence", "ذكاء البيانات"), d: tx("Profile every column, score quality, surface outliers and correlations the moment a file lands.", "حلّل كل عمود، وقيّم الجودة، واكشف القيم الشاذة والارتباطات لحظة رفع الملف.") },
    { icon: MessagesSquare, t: tx("AI Analyst", "المحلل الذكي"), d: tx("Ask in Arabic or English. Answers arrive with the calculation that produced them.", "اسأل بالعربية أو الإنجليزية، وتصلك الإجابة مع طريقة حسابها.") },
    { icon: FileText, t: tx("Document Intelligence", "ذكاء المستندات"), d: tx("Summaries, entities and dates from PDF and Word, each tied to a page number.", "ملخصات وكيانات وتواريخ من ملفات PDF و Word، مرتبطة برقم الصفحة.") },
    { icon: BarChart3, t: tx("Visual Analytics", "التحليل المرئي"), d: tx("Six chart types drawn from real values, exportable as SVG or CSV.", "ستة أنواع من الرسوم من القيم الفعلية، قابلة للتصدير SVG أو CSV.") },
    { icon: FileOutput, t: tx("Report Generation", "توليد التقارير"), d: tx("Boardroom-ready PDF, DOCX and PPTX in either language.", "تقارير PDF و DOCX و PPTX جاهزة لمجالس الإدارة بأي من اللغتين.") },
    { icon: Users, t: tx("Team Workspaces", "مساحات الفرق"), d: tx("Isolated workspaces with owner, admin, member and viewer roles.", "مساحات معزولة بأدوار المالك والمشرف والعضو والمشاهد.") },
  ];

  return (
    <PublicLayout>
      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 star-pattern opacity-50" />
        <div className="relative mx-auto max-w-7xl px-5 pt-16 pb-20 md:pt-24 grid lg:grid-cols-[1.15fr_1fr] gap-14 items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border bg-card/70 px-3 py-1 text-xs rise">
              <span className="h-1.5 w-1.5 rounded-full bg-saffron" />{tx("Bilingual data & document intelligence", "ذكاء البيانات والمستندات بلغتين")}
            </div>
            <h1 className="mt-7 font-display text-[3.4rem] md:text-[5.5rem] leading-[0.98] tracking-tight rise rise-1">
              {tx("From data", "من البيانات")}<br />
              <span className="text-muted-foreground">{tx("to understanding.", "إلى الفهم.")}</span><br />
              {tx("From information", "ومن المعلومات")}<br />
              <span className="italic text-saffron">{tx("to decisions.", "إلى القرار.")}</span>
            </h1>
            <p className="mt-7 text-lg text-muted-foreground max-w-xl rise rise-2">
              {tx("Upload spreadsheets and documents. BAYYINAH computes verified statistics, answers questions with citations, and writes the report — in Arabic or English.",
                "ارفع جداولك ومستنداتك. تحسب بيّنة إحصاءات موثّقة، وتجيب عن أسئلتك مع الاستشهاد بالمصادر، وتكتب التقرير — بالعربية أو الإنجليزية.")}
            </p>
            <div className="mt-9 flex flex-wrap gap-3 rise rise-3">
              <Link href="/register" data-testid="button-hero-start" className="inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-6 py-3 font-medium hover:opacity-90 transition-opacity">{tx("Create your workspace", "أنشئ مساحتك")}{arrow}</Link>
              <Link href="/features" data-testid="button-hero-features" className="inline-flex items-center gap-2 rounded-full border px-6 py-3 font-medium hover:bg-card transition-colors">{tx("See how it works", "شاهد كيف تعمل")}</Link>
            </div>
          </div>
          <div className="relative rise rise-4">
            <div className="absolute -inset-4 rounded-[2rem] border border-saffron/30 rotate-2" />
            <img src={`${import.meta.env.BASE_URL}hero-lattice.jpg`} alt="" className="relative rounded-[1.6rem] aspect-[4/5] object-cover w-full shadow-xl" />
            <div className="absolute -bottom-6 start-6 end-6 md:start-auto md:end-[-1.5rem] md:w-64 rounded-xl border bg-card/95 backdrop-blur p-4 shadow-lg">
              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{tx("Calculation basis", "أساس الحساب")}</div>
              <div className="font-mono text-xs mt-2 leading-relaxed">SUM(revenue) GROUP BY region<br /><span className="text-saffron">n = 1,284 rows</span></div>
            </div>
          </div>
        </div>
      </section>

      {/* MEANING STRIP */}
      <section className="bg-primary text-primary-foreground">
        <div className="mx-auto max-w-7xl px-5 py-14 grid md:grid-cols-[auto_1fr] gap-8 items-center">
          <div className="font-['Cairo'] text-6xl md:text-7xl font-bold">بَيّنة</div>
          <p className="text-lg md:text-xl opacity-90 max-w-3xl leading-relaxed">
            {tx("In Arabic, a bayyinah is clear evidence — proof that makes the truth plain. Every answer here carries its proof: the formula, the rows, the page.",
              "البيّنة في العربية هي الدليل الواضح الذي يُظهر الحق. كل إجابة هنا تحمل بيّنتها: المعادلة، والصفوف، والصفحة.")}
          </p>
        </div>
      </section>

      {/* INTERACTIVE PREVIEW */}
      <section className="mx-auto max-w-7xl px-5 py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <div className="text-xs uppercase tracking-[0.25em] text-saffron font-semibold">{tx("Capability preview", "معاينة القدرات")}</div>
            <h2 className="font-display text-4xl md:text-5xl mt-3">{tx("One file. Three ways in.", "ملف واحد. ثلاثة مداخل.")}</h2>
          </div>
          <div className="flex rounded-full border p-1 bg-card">
            {([["data", tx("Explore", "استكشف")], ["ask", tx("Ask", "اسأل")], ["report", tx("Report", "تقرير")]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} data-testid={`button-preview-${k}`} className={cn("px-5 py-2 rounded-full text-sm transition-colors", tab === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{l}</button>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border bg-card overflow-hidden shadow-md">
          <div className="flex items-center gap-2 border-b px-4 py-3 text-xs text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-full bg-border" /><span className="h-2.5 w-2.5 rounded-full bg-border" /><span className="h-2.5 w-2.5 rounded-full bg-border" />
            <span className="ms-3 font-mono">regional_sales_2024.xlsx</span>
            <span className="ms-auto">{tx("Illustrative sample data", "بيانات توضيحية")}</span>
          </div>
          <div className="p-6 md:p-8 min-h-[340px]">
            {tab === "data" && (
              <div className="grid md:grid-cols-[1fr_260px] gap-8 rise">
                <ChartView type="bar" data={sample} xKey="region" yKeys={["revenue"]} height={280} />
                <div className="space-y-3 text-sm">
                  {[["groupBy", "region"], ["metric", "revenue"], ["aggregation", "sum"], ["sort", "desc"]].map(([k, v]) => (
                    <div key={k} className="flex justify-between border-b pb-2"><span className="text-muted-foreground">{k}</span><span className="font-mono">{v}</span></div>
                  ))}
                </div>
              </div>
            )}
            {tab === "ask" && (
              <div className="max-w-2xl space-y-4 rise">
                <div className="ms-auto w-fit rounded-2xl rounded-ee-sm bg-primary text-primary-foreground px-4 py-2.5 text-sm font-['IBM_Plex_Sans_Arabic']" dir="rtl">ما المنطقة الأعلى إيراداً، وبكم تتفوق على جدة؟</div>
                <div className="rounded-2xl rounded-es-sm border bg-background p-4 text-sm space-y-3">
                  <p>{tx("Riyadh leads with 412.6K SAR, 94.4K (29.7%) above Jeddah.", "تتصدر الرياض بإيراد 412.6 ألف ريال، متفوقة على جدة بـ 94.4 ألف (29.7%).")}</p>
                  <div className="rounded-lg bg-muted px-3 py-2 font-mono text-xs">{tx("Basis", "الأساس")}: SUM(revenue) WHERE region IN (Riyadh, Jeddah)</div>
                </div>
              </div>
            )}
            {tab === "report" && (
              <div className="grid sm:grid-cols-3 gap-4 rise">
                {[["PDF", tx("Executive", "تنفيذي")], ["DOCX", tx("Analytical", "تحليلي")], ["PPTX", tx("Boardroom", "مجلس الإدارة")]].map(([f, s], i) => (
                  <div key={f} className="relative rounded-xl border bg-background p-5 aspect-[3/4] flex flex-col overflow-hidden" style={{ transform: `rotate(${(i - 1) * 2}deg)` }}>
                    <div className="h-1.5 w-12 bg-saffron rounded-full" />
                    <div className="mt-4 space-y-2">{[90, 70, 80, 55].map((w, j) => <div key={j} className="h-2 rounded bg-muted" style={{ width: `${w}%` }} />)}</div>
                    <div className="mt-auto flex justify-between items-end"><span className="font-mono text-lg font-semibold">{f}</span><span className="text-xs text-muted-foreground">{s}</span></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* FEATURES asymmetric */}
      <section className="border-y bg-card/40">
        <div className="mx-auto max-w-7xl px-5 py-24 grid lg:grid-cols-[340px_1fr] gap-14">
          <div className="lg:sticky lg:top-24 h-fit">
            <div className="text-xs uppercase tracking-[0.25em] text-saffron font-semibold">{tx("Capabilities", "القدرات")}</div>
            <h2 className="font-display text-4xl mt-3">{tx("Six instruments, one discipline.", "ست أدوات، ومنهج واحد.")}</h2>
            <p className="text-muted-foreground mt-4">{tx("Compute first, then explain. The language model narrates; it never invents the numbers.", "احسب أولاً ثم فسّر. النموذج اللغوي يروي، ولا يخترع الأرقام.")}</p>
            <Link href="/features" className="inline-flex items-center gap-1.5 mt-6 text-sm font-medium text-primary dark:text-saffron" data-testid="link-all-features">{tx("Explore all features", "استكشف كل المزايا")}{arrow}</Link>
          </div>
          <div className="grid sm:grid-cols-2 gap-px bg-border rounded-2xl overflow-hidden border">
            {features.map((f, i) => (
              <div key={f.t} className="bg-background p-7 group hover:bg-card transition-colors">
                <div className="flex items-center justify-between">
                  <f.icon className="h-5 w-5 text-saffron" />
                  <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
                </div>
                <h3 className="mt-6 font-semibold text-lg">{f.t}</h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{f.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* USE CASES */}
      <section className="mx-auto max-w-7xl px-5 py-24">
        <h2 className="font-display text-4xl md:text-5xl max-w-3xl">{tx("Built for people who have to defend their numbers.", "صُممت لمن يُطلب منهم الدفاع عن أرقامهم.")}</h2>
        <div className="mt-12 grid md:grid-cols-5 gap-4">
          {[
            [tx("Finance", "المالية"), tx("Variance, forecast and margin analysis on ledger exports.", "تحليل الانحراف والتنبؤ والهوامش على كشوف الحسابات.")],
            [tx("Operations", "العمليات"), tx("Anomalies in throughput, inventory and SLA data.", "رصد الشذوذ في الإنتاجية والمخزون واتفاقيات الخدمة.")],
            [tx("Strategy", "الاستراتيجية"), tx("Boardroom decks from a quarter of evidence.", "عروض لمجلس الإدارة من أدلة ربع كامل.")],
            [tx("Research", "البحث"), tx("Regression, clustering and cited literature review.", "انحدار وتجميع ومراجعة أدبيات موثّقة.")],
            [tx("Individuals", "الأفراد"), tx("A personal analyst for any spreadsheet.", "محلل شخصي لأي جدول بيانات.")],
          ].map(([t, d], i) => (
            <Link key={t} href="/solutions" className={cn("rounded-xl border p-5 hover:border-saffron transition-colors bg-card", i % 2 === 1 && "md:mt-10")}>
              <div className="font-semibold">{t}</div>
              <p className="text-sm text-muted-foreground mt-2">{d}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="bg-sidebar text-sidebar-foreground relative overflow-hidden">
        <div className="absolute inset-0 star-pattern opacity-30" />
        <div className="relative mx-auto max-w-7xl px-5 py-24">
          <h2 className="font-display text-4xl md:text-5xl">{tx("How it works", "كيف تعمل")}</h2>
          <ol className="mt-14 grid md:grid-cols-4 gap-10">
            {[
              [tx("Upload", "ارفع"), tx("CSV, XLSX, XLS, PDF or DOCX into a workspace.", "ملفات CSV أو XLSX أو XLS أو PDF أو DOCX إلى مساحة عمل.")],
              [tx("Profile", "حلّل"), tx("Types, quality, outliers and correlations are computed.", "تُحسب الأنواع والجودة والقيم الشاذة والارتباطات.")],
              [tx("Ask", "اسأل"), tx("Natural-language questions, answered with their basis.", "أسئلة باللغة الطبيعية، تُجاب مع أساس حسابها.")],
              [tx("Deliver", "سلّم"), tx("Export charts and reports in PDF, DOCX or PPTX.", "صدّر الرسوم والتقارير بصيغ PDF أو DOCX أو PPTX.")],
            ].map(([t, d], i) => (
              <li key={t} className="border-t border-sidebar-primary/50 pt-5">
                <div className="font-display text-5xl text-sidebar-primary">{i + 1}</div>
                <div className="mt-3 font-semibold text-lg">{t}</div>
                <p className="mt-1 text-sm opacity-70">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* SECURITY */}
      <section className="mx-auto max-w-7xl px-5 py-24 grid lg:grid-cols-2 gap-14 items-center">
        <div>
          <div className="text-xs uppercase tracking-[0.25em] text-saffron font-semibold">{tx("Security posture", "الوضع الأمني")}</div>
          <h2 className="font-display text-4xl md:text-5xl mt-3">{tx("Your data stays in its room.", "بياناتك تبقى في مكانها.")}</h2>
          <p className="mt-4 text-muted-foreground">{tx("Workspace isolation, role-based access, hashed credentials, and an activity trail for every action.", "عزل المساحات، وصلاحيات قائمة على الأدوار، وكلمات مرور مشفّرة، وسجل نشاط لكل إجراء.")}</p>
          <Link href="/security" className="inline-flex items-center gap-1.5 mt-6 text-sm font-medium text-primary dark:text-saffron" data-testid="link-security">{tx("Read the security architecture", "اقرأ البنية الأمنية")}{arrow}</Link>
        </div>
        <div className="grid grid-cols-2 gap-4">
          {[[ShieldCheck, tx("Workspace isolation", "عزل المساحات")], [KeyRound, tx("Role-based access", "صلاحيات الأدوار")], [Lock, tx("Hashed passwords", "كلمات مرور مشفّرة")], [ScrollText, tx("Audit trail", "سجل التدقيق")]].map(([I, l], i) => {
            const Icon = I as typeof Lock;
            return <div key={i} className="rounded-xl border bg-card p-6"><Icon className="h-5 w-5 text-saffron" /><div className="mt-4 font-medium">{l as string}</div></div>;
          })}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-5">
        <div className="relative overflow-hidden rounded-3xl bg-primary text-primary-foreground p-10 md:p-16">
          <StarMark className="absolute -end-10 -bottom-10 h-64 w-64 opacity-10 spin-slow" />
          <Quote className="h-8 w-8 opacity-40" />
          <h2 className="font-display text-4xl md:text-6xl max-w-3xl mt-4">{tx("Bring one spreadsheet. Leave with a decision.", "أحضر جدولاً واحداً، واخرج بقرار.")}</h2>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/register" className="rounded-full bg-saffron text-[hsl(188_50%_10%)] px-6 py-3 font-medium" data-testid="button-cta-register">{tx("Create free account", "أنشئ حساباً مجانياً")}</Link>
            <Link href="/contact" className="rounded-full border border-current/30 px-6 py-3 font-medium" data-testid="button-cta-contact">{tx("Talk to us", "تحدث إلينا")}</Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
