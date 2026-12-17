import { Link } from "wouter";
import { StarMark } from "@/components/brand";
import { usePrefs } from "@/lib/prefs";

export default function NotFound() {
  const { tx } = usePrefs();
  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center text-center p-6 relative overflow-hidden">
      <div className="absolute inset-0 star-pattern opacity-60" />
      <StarMark className="relative h-16 w-16 text-primary dark:text-saffron spin-slow" />
      <div className="relative font-display text-8xl mt-6">404</div>
      <p className="relative text-muted-foreground mt-2">{tx("There is no evidence of this page.", "لا توجد بيّنة على وجود هذه الصفحة.")}</p>
      <Link href="/" className="relative mt-8 rounded-full bg-primary text-primary-foreground px-6 py-2.5" data-testid="link-home">{tx("Return home", "العودة للرئيسية")}</Link>
    </div>
  );
}
