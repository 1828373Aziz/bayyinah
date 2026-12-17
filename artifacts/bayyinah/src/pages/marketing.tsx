import { Link } from "wouter";
import { Database, MessagesSquare, FileText, BarChart3, FileOutput, Users, ShieldCheck, KeyRound, Lock, ScrollText, Cpu, Landmark, Factory, Compass, FlaskConical, User, Check } from "lucide-react";
import { PublicLayout, MarketingHero } from "@/components/public-layout";
import { usePrefs } from "@/lib/prefs";

type Block = { icon: typeof Database; t: string; d: string; points: string[] };

function Blocks({ items }: { items: Block[] }) {
  return (
    <div className="mx-auto max-w-7xl px-5 py-20 space-y-4">
      {items.map((b, i) => (
        <div key={b.t} className="grid md:grid-cols-[80px_1fr_1.2fr] gap-6 md:gap-10 rounded-2xl border bg-card p-7 md:p-10 rise" style={{ animationDelay: `${i * 0.05}s` }}>
          <div className="flex md:flex-col items-center md:items-start gap-3">
            <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
            <b.icon className="h-6 w-6 text-saffron" />
          </div>
          <div>
            <h2 className="font-display text-3xl">{b.t}</h2>
            <p className="mt-3 text-muted-foreground leading-relaxed">{b.d}</p>
          </div>
          <ul className="space-y-2.5">
            {b.points.map((p) => <li key={p} className="flex gap-3 text-sm"><Check className="h-4 w-4 text-saffron shrink-0 mt-0.5" />{p}</li>)}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Cta() {
  const { tx } = usePrefs();
  return (
    <div className="mx-auto max-w-7xl px-5">
      <div className="rounded-2xl bg-primary text-primary-foreground p-10 flex flex-col md:flex-row gap-6 md:items-center justify-between">
        <h3 className="font-display text-3xl">{tx("Ready to see your data clearly?", "مستعد لرؤية بياناتك بوضوح؟")}</h3>
        <Link href="/register" className="rounded-full bg-saffron text-[hsl(188_50%_10%)] px-6 py-3 font-medium w-fit" data-testid="button-page-cta">{tx("Create free account", "أنشئ حساباً مجانياً")}</Link>
      </div>
    </div>
  );
}

export function FeaturesPage() {
  const { tx } = usePrefs();
  return (
    <PublicLayout>
      <MarketingHero eyebrow={tx("Features", "المزايا")} title={tx("Every instrument an analyst reaches for.", "كل أداة يحتاجها المحلل.")} desc={tx("Six capabilities, built on a single rule: numbers are computed from your data, then explained.", "ست قدرات مبنية على قاعدة واحدة: الأرقام تُحسب من بياناتك، ثم تُفسَّر.")} />
      <Blocks items={[
        { icon: Database, t: tx("Data Intelligence", "ذكاء البيانات"), d: tx("Automatic profiling for CSV and Excel, with sheet switching for multi-sheet workbooks.", "تحليل تلقائي لملفات CSV و Excel مع التبديل بين الأوراق."), points: [tx("Column types, missing values and unique counts", "أنواع الأعمدة والقيم المفقودة والفريدة"), tx("Quality score with categorized issues", "درجة جودة مع تصنيف المشكلات"), tx("Outlier detection and correlation matrix", "كشف القيم الشاذة ومصفوفة الارتباط"), tx("Summary, trend, forecast, regression, clustering", "ملخص واتجاه وتنبؤ وانحدار وتجميع")] },
        { icon: MessagesSquare, t: tx("AI Analyst", "المحلل الذكي"), d: tx("Conversational analysis in Arabic and English across data, documents or a whole workspace.", "تحليل حواري بالعربية والإنجليزية عبر البيانات أو المستندات أو المساحة كاملة."), points: [tx("Calculation basis on every answer", "أساس الحساب مع كل إجابة"), tx("Explicit uncertainty notes", "ملاحظات صريحة حول عدم اليقين"), tx("Computed tables and inline charts", "جداول محسوبة ورسوم مدمجة")] },
        { icon: FileText, t: tx("Document Intelligence", "ذكاء المستندات"), d: tx("Structured reading of PDF and DOCX, chunked by page.", "قراءة منظمة لملفات PDF و DOCX مقسمة حسب الصفحة."), points: [tx("Executive summary and key sections", "ملخص تنفيذي وأقسام رئيسية"), tx("Entity and date extraction", "استخراج الكيانات والتواريخ"), tx("Side-by-side document comparison", "مقارنة المستندات جنباً إلى جنب")] },
        { icon: BarChart3, t: tx("Visual Analytics", "التحليل المرئي"), d: tx("Bar, line, pie, area, scatter and histogram charts from real values.", "رسوم أعمدة وخطية ودائرية ومساحية وتشتت وتوزيع من قيم حقيقية."), points: [tx("Aggregations: sum, average, count, min, max", "تجميعات: مجموع، متوسط، عدد، أدنى، أعلى"), tx("Export SVG and CSV", "تصدير SVG و CSV"), tx("Save charts to the workspace", "حفظ الرسوم في المساحة")] },
        { icon: FileOutput, t: tx("Report Generation", "توليد التقارير"), d: tx("Generate downloadable reports with the sections you choose.", "أنشئ تقارير قابلة للتنزيل بالأقسام التي تختارها."), points: [tx("PDF, Word and PowerPoint", "PDF و Word و PowerPoint"), tx("Executive, analytical or boardroom style", "أسلوب تنفيذي أو تحليلي أو لمجلس الإدارة"), tx("Arabic or English output", "مخرجات بالعربية أو الإنجليزية")] },
        { icon: Users, t: tx("Collaborative Workspaces", "مساحات تعاونية"), d: tx("Personal and team workspaces with projects and members.", "مساحات شخصية وللفرق مع مشاريع وأعضاء."), points: [tx("Owner, admin, member and viewer roles", "أدوار المالك والمشرف والعضو والمشاهد"), tx("Projects to organize files", "مشاريع لتنظيم الملفات"), tx("Activity log for every change", "سجل نشاط لكل تغيير")] },
      ]} />
      <Cta />
    </PublicLayout>
  );
}

export function SolutionsPage() {
  const { tx } = usePrefs();
  return (
    <PublicLayout>
      <MarketingHero eyebrow={tx("Solutions", "الحلول")} title={tx("Different desks. The same need for proof.", "مكاتب مختلفة، والحاجة نفسها إلى الدليل.")} desc={tx("How finance, operations, strategy and research teams put BAYYINAH to work.", "كيف تستخدم فرق المالية والعمليات والاستراتيجية والبحث منصة بيّنة.")} />
      <Blocks items={[
        { icon: Landmark, t: tx("Finance", "المالية"), d: tx("Turn ledger and budget exports into variance and forecast narratives.", "حوّل كشوف الحسابات والميزانيات إلى سرديات انحراف وتنبؤ."), points: [tx("Trend and forecast analysis", "تحليل الاتجاه والتنبؤ"), tx("Anomaly detection on transactions", "كشف الشذوذ في المعاملات"), tx("Executive PDF for CFO review", "تقرير PDF تنفيذي للمدير المالي")] },
        { icon: Factory, t: tx("Operations", "العمليات"), d: tx("Watch throughput, inventory and service levels without building dashboards by hand.", "راقب الإنتاجية والمخزون ومستويات الخدمة دون بناء لوحات يدوياً."), points: [tx("Group-by exploration with filters", "استكشاف بالتجميع والتصفية"), tx("Outlier flags per column", "تنبيهات القيم الشاذة لكل عمود"), tx("Saved charts per workspace", "رسوم محفوظة لكل مساحة")] },
        { icon: Compass, t: tx("Executive Strategy", "الاستراتيجية التنفيذية"), d: tx("Combine data and strategy documents into one boardroom deck.", "ادمج البيانات ووثائق الاستراتيجية في عرض واحد لمجلس الإدارة."), points: [tx("Document comparison", "مقارنة المستندات"), tx("Boardroom-style PPTX", "عرض PPTX بأسلوب مجلس الإدارة"), tx("Bilingual output", "مخرجات ثنائية اللغة")] },
        { icon: FlaskConical, t: tx("Research", "البحث"), d: tx("Regression, clustering and correlation with stated methodology and limitations.", "انحدار وتجميع وارتباط مع منهجية وقيود معلنة."), points: [tx("Methodology on every analysis", "منهجية مع كل تحليل"), tx("Cited document summaries", "ملخصات مستندات موثّقة"), tx("Reproducible computation notes", "ملاحظات حساب قابلة للتكرار")] },
        { icon: User, t: tx("Personal Analysts", "المحللون الأفراد"), d: tx("A private workspace that answers questions about any spreadsheet you own.", "مساحة خاصة تجيب عن أسئلتك حول أي جدول تملكه."), points: [tx("Personal workspace", "مساحة شخصية"), tx("Ask in your language", "اسأل بلغتك"), tx("Download your report", "نزّل تقريرك")] },
      ]} />
      <Cta />
    </PublicLayout>
  );
}

export function AboutPage() {
  const { tx } = usePrefs();
  const principles = [
    [tx("Compute, then narrate", "احسب، ثم اروِ"), tx("Statistics are calculated deterministically from your rows. Language models explain results; they do not produce them.", "تُحسب الإحصاءات بشكل حتمي من صفوفك. النماذج اللغوية تشرح النتائج ولا تنتجها.")],
    [tx("Show the basis", "أظهر الأساس"), tx("Every answer includes how it was computed, and every document claim points to a page.", "كل إجابة تتضمن طريقة حسابها، وكل ادعاء من مستند يشير إلى صفحة.")],
    [tx("Admit uncertainty", "اعترف بعدم اليقين"), tx("When data is insufficient, BAYYINAH says so instead of guessing.", "عندما تكون البيانات غير كافية، تقول بيّنة ذلك بدلاً من التخمين.")],
    [tx("Arabic is not a translation", "العربية ليست ترجمة"), tx("Right-to-left layout, Arabic typography and Arabic reports are designed in from the start.", "التخطيط من اليمين لليسار والطباعة العربية والتقارير العربية جزء من التصميم منذ البداية.")],
  ];
  return (
    <PublicLayout>
      <MarketingHero eyebrow={tx("About", "عن بيّنة")} title={tx("Clarity is a form of respect.", "الوضوح شكل من أشكال الاحترام.")} desc={tx("BAYYINAH exists so that the people making decisions can see exactly why a number is what it is.", "وُجدت بيّنة ليرى صنّاع القرار بالضبط لماذا يكون الرقم كما هو.")} />
      <section className="mx-auto max-w-7xl px-5 py-20 grid lg:grid-cols-2 gap-16">
        <div>
          <h2 className="font-display text-4xl">{tx("Vision", "الرؤية")}</h2>
          <p className="mt-5 text-lg text-muted-foreground leading-relaxed">{tx("A world-class analytical workspace that treats Arabic and English as equals, built with the precision expected of modern Saudi technology and presentable in any boardroom.", "مساحة تحليلية عالمية المستوى تعامل العربية والإنجليزية بالتساوي، مبنية بدقة التقنية السعودية الحديثة وقابلة للعرض في أي مجلس إدارة.")}</p>
          <div className="mt-10 font-['Cairo'] text-8xl font-bold text-primary/15 dark:text-saffron/20 select-none">بَيّنة</div>
        </div>
        <div className="space-y-6">
          {principles.map(([t, d], i) => (
            <div key={t} className="border-t pt-5 grid grid-cols-[48px_1fr] gap-4">
              <span className="font-display text-3xl text-saffron">{i + 1}</span>
              <div><h3 className="font-semibold text-lg">{t}</h3><p className="text-muted-foreground mt-1">{d}</p></div>
            </div>
          ))}
        </div>
      </section>
      <Cta />
    </PublicLayout>
  );
}

export function SecurityPage() {
  const { tx } = usePrefs();
  return (
    <PublicLayout>
      <MarketingHero eyebrow={tx("Security & Privacy", "الأمان والخصوصية")} title={tx("Built so the right people see the right data.", "مبنية ليرى الأشخاص المناسبون البيانات المناسبة.")} desc={tx("An overview of how BAYYINAH protects accounts, workspaces and files.", "نظرة عامة على كيفية حماية بيّنة للحسابات والمساحات والملفات.")} />
      <Blocks items={[
        { icon: ShieldCheck, t: tx("Workspace isolation", "عزل المساحات"), d: tx("Files, analyses, charts and reports belong to exactly one workspace and are only served to its members.", "الملفات والتحليلات والرسوم والتقارير تنتمي لمساحة واحدة ولا تُقدَّم إلا لأعضائها."), points: [tx("Authorization on every request", "تحقق من الصلاحية في كل طلب"), tx("Authorized file downloads", "تنزيل ملفات مصرّح به")] },
        { icon: KeyRound, t: tx("Role-based access control", "التحكم بالوصول حسب الدور"), d: tx("Owner, admin, member and viewer roles define who can upload, edit, invite and delete.", "أدوار المالك والمشرف والعضو والمشاهد تحدد من يرفع ويعدّل ويدعو ويحذف."), points: [tx("Role changes by admins only", "تغيير الأدوار للمشرفين فقط"), tx("Viewers are read-only", "المشاهدون للقراءة فقط")] },
        { icon: Lock, t: tx("Password hashing", "تشفير كلمات المرور"), d: tx("Passwords are stored as salted hashes, never in plain text. Sessions use secure cookies.", "تُخزَّن كلمات المرور كقيم مشفّرة مملّحة، ولا تُحفظ كنص صريح. الجلسات تستخدم ملفات تعريف آمنة."), points: [tx("Minimum length enforcement", "فرض حد أدنى للطول"), tx("Token-based password reset", "استعادة كلمة المرور برمز")] },
        { icon: ScrollText, t: tx("Audit trails", "سجلات التدقيق"), d: tx("Uploads, analyses, membership changes and reports are recorded in a workspace activity log.", "تُسجَّل عمليات الرفع والتحليل وتغيير العضوية والتقارير في سجل نشاط المساحة."), points: [tx("Actor, action and timestamp", "المنفّذ والإجراء والوقت"), tx("Visible to workspace members", "مرئي لأعضاء المساحة")] },
        { icon: Cpu, t: tx("Configurable AI", "ذكاء اصطناعي قابل للتهيئة"), d: tx("AI narration is optional. Without a configured provider, BAYYINAH still computes every statistic deterministically.", "السرد بالذكاء الاصطناعي اختياري. دون مزوّد مهيّأ، تحسب بيّنة كل الإحصاءات بشكل حتمي."), points: [tx("Provider status shown in the dashboard", "حالة المزوّد ظاهرة في لوحة القيادة"), tx("Answers flagged when AI-enhanced", "الإجابات المعززة بالذكاء الاصطناعي موسومة")] },
      ]} />
      <Cta />
    </PublicLayout>
  );
}
