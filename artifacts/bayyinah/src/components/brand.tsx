import { Link } from "wouter";
import { cn } from "@/lib/utils";

export function StarMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("h-8 w-8", className)} aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="2.2">
        <rect x="9" y="9" width="22" height="22" />
        <rect x="9" y="9" width="22" height="22" transform="rotate(45 20 20)" />
      </g>
      <circle cx="20" cy="20" r="3.4" fill="hsl(var(--saffron))" />
    </svg>
  );
}

export function Logo({ href = "/", light = false }: { href?: string; light?: boolean }) {
  return (
    <Link href={href} data-testid="link-logo" className={cn("flex items-center gap-2.5 group", light ? "text-sidebar-foreground" : "text-primary dark:text-foreground")}>
      <StarMark className="transition-transform duration-700 group-hover:rotate-45" />
      <span className="flex items-baseline gap-2 leading-none">
        <span className="font-semibold tracking-[0.22em] text-[13px]">BAYYINAH</span>
        <span className="font-['Cairo'] text-lg font-bold">بَيّنة</span>
      </span>
    </Link>
  );
}
