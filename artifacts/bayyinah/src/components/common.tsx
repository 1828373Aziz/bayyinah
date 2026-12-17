import { type ReactNode } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { StarMark } from "@/components/brand";
import { usePrefs, fmtCell } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export function PageHeader({ eyebrow, title, desc, actions }: { eyebrow?: string; title: string; desc?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between mb-8 rise">
      <div>
        {eyebrow && <div className="text-[11px] uppercase tracking-[0.2em] text-saffron font-semibold mb-2">{eyebrow}</div>}
        <h1 className="font-display text-3xl md:text-4xl leading-tight" data-testid="text-page-title">{title}</h1>
        {desc && <p className="text-muted-foreground mt-2 max-w-2xl">{desc}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border bg-card", className)}>
      {title && (
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b">
          <h2 className="text-sm font-semibold tracking-wide">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function EmptyState({ title, desc, action, icon }: { title: string; desc?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-dashed bg-card/50 px-6 py-12 text-center" data-testid="state-empty">
      <div className="absolute inset-0 star-pattern opacity-60 pointer-events-none" />
      <div className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent text-accent-foreground mb-4">
        {icon ?? <StarMark className="h-7 w-7" />}
      </div>
      <h3 className="relative font-semibold">{title}</h3>
      {desc && <p className="relative mt-1 text-sm text-muted-foreground max-w-md mx-auto">{desc}</p>}
      {action && <div className="relative mt-5 flex justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { tx } = usePrefs();
  return (
    <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4" data-testid="state-error">
      <AlertTriangle className="h-5 w-5 text-destructive shrink-0" />
      <p className="text-sm flex-1">{message}</p>
      {onRetry && <Button variant="outline" size="sm" onClick={onRetry} data-testid="button-retry"><RotateCw className="h-4 w-4 me-1.5" />{tx("Retry", "إعادة المحاولة")}</Button>}
    </div>
  );
}

export function BlockSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return <div className={cn("space-y-3", className)}>{Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}</div>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="text-xs text-muted-foreground uppercase tracking-wider">{label}</div>
      <div className="mt-2 font-display text-4xl tabular-nums">{value}</div>
      {hint && <div className="text-xs text-muted-foreground mt-1">{hint}</div>}
    </div>
  );
}

export function DataTable({ columns, rows, max = 100, testId = "table-data" }: { columns: string[]; rows: Record<string, unknown>[]; max?: number; testId?: string }) {
  const { tx } = usePrefs();
  if (!rows.length) return <p className="text-sm text-muted-foreground py-6 text-center">{tx("No rows to display.", "لا توجد صفوف للعرض.")}</p>;
  const cols = columns.length ? columns : Object.keys(rows[0]);
  return (
    <div className="overflow-auto rounded-lg border max-h-[480px]" data-testid={testId}>
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-muted/95 backdrop-blur">
          <tr>{cols.map((c) => <th key={c} className="px-3 py-2 text-start font-medium text-xs whitespace-nowrap">{c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.slice(0, max).map((r, i) => (
            <tr key={i} className="border-t hover:bg-accent/40 transition-colors">
              {cols.map((c) => <td key={c} className={cn("px-3 py-1.5 whitespace-nowrap", typeof r[c] === "number" && "font-mono tabular-nums")}>{fmtCell(r[c])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ConfirmDelete({ onConfirm, title, children, testId }: { onConfirm: () => void; title: string; children: ReactNode; testId?: string }) {
  const { tx } = usePrefs();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{tx("This action cannot be undone.", "لا يمكن التراجع عن هذا الإجراء.")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{tx("Cancel", "إلغاء")}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid={testId ?? "button-confirm-delete"}>{tx("Delete", "حذف")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
