import type { ReactNode } from "react"
import { Link } from "react-router-dom"
import type { LucideIcon } from "lucide-react"
import { ISSUE_PRIORITY_LABELS } from "@/lib/constants"
import { cn } from "@/lib/utils"

export const money = (n: number | null | undefined) => (n == null ? "—" : `${n < 0 ? "-" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`)
export const hrs = (n: number | null | undefined) => (n == null ? "—" : `${n.toLocaleString("en-IN", { maximumFractionDigits: 1 })}h`)
export const pctText = (n: number | null | undefined) => (n == null ? "—" : `${Math.round(n)}%`)
export const negTone = (n: number | null | undefined) => (n != null && n < 0 ? "text-red-600 dark:text-red-400" : "")
export const TH = "px-4 py-2 text-[11px] font-medium text-muted-foreground uppercase tracking-wide"

export function Tile({ icon: Icon, label, value, hint, className }: { icon: LucideIcon; label: string; value: string; hint?: string; className?: string }) {
  return (
    <div className="bg-white dark:bg-card border border-border rounded-xl px-3 md:px-5 py-3 md:py-4 min-w-0">
      <div className="flex items-center gap-1.5 mb-2">
        <Icon className="h-3.5 w-3.5 text-muted-foreground hidden md:block shrink-0" />
        <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium truncate">{label}</p>
      </div>
      <p className={cn("text-xl md:text-2xl font-bold tabular-nums", className)}>{value}</p>
      {hint && <p className="text-xs text-muted-foreground mt-0.5 truncate">{hint}</p>}
    </div>
  )
}

export function Card({ icon: Icon, title, count, right, children, className }: {
  icon: LucideIcon; title: string; count?: number; right?: ReactNode; children: ReactNode; className?: string
}) {
  return (
    <section className={cn("bg-white dark:bg-card border border-border rounded-xl overflow-hidden", className)}>
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
        <Icon className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{title}</span>
        {count != null && <span className="text-xs text-muted-foreground tabular-nums">· {count}</span>}
        {right && <div className="ml-auto">{right}</div>}
      </div>
      {children}
    </section>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-sm text-muted-foreground text-center">{children}</p>
}

/** Status badge: text always present, colour is only a second cue. */
export function Badge({ tone, children }: { tone: "amber" | "red" | "muted"; children: ReactNode }) {
  const cls = {
    amber: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
    red: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400",
    muted: "bg-muted text-muted-foreground",
  }[tone]
  return <span className={cn("text-[11px] font-medium px-1.5 py-0.5 rounded whitespace-nowrap", cls)}>{children}</span>
}

const dueLabel = (due: string, today: string) => {
  const days = Math.round((Date.parse(due) - Date.parse(today)) / 86400000)
  if (days < 0) return `${-days}d overdue`
  if (days === 0) return "Due today"
  if (days === 1) return "Due tomorrow"
  return `Due ${new Date(`${due}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
}

/** One issue line linking to the issue page. */
export function IssueLine({ slug, projectKey, id, identifier, title, priority, due, today, extra }: {
  slug: string | null; projectKey: string | null; id: string; identifier: string; title: string
  priority?: string; due: string | null; today: string; extra?: ReactNode
}) {
  const body = (
    <>
      <span className="font-mono text-xs text-muted-foreground shrink-0">{identifier}</span>
      <span className="truncate flex-1">{title}</span>
      {extra}
      {priority && priority !== "none" && (
        <span className="text-xs text-muted-foreground hidden md:inline shrink-0">{ISSUE_PRIORITY_LABELS[priority] ?? priority}</span>
      )}
      {due && (
        <span className={cn("text-xs tabular-nums shrink-0", due < today ? "text-red-600 dark:text-red-400 font-medium" : "text-muted-foreground")}>
          {dueLabel(due, today)}
        </span>
      )}
    </>
  )
  const cls = "flex items-center gap-2 px-4 py-2 text-sm hover:bg-muted/30 transition-colors min-w-0"
  return slug && projectKey
    ? <Link to={`/${slug}/projects/${projectKey}/issues/${id}`} className={cls}>{body}</Link>
    : <div className={cls}>{body}</div>
}

/** Horizontal meter for used ÷ allocated; ≥80% amber, ≥100% red, else neutral. Paired with a text value. */
export function Meter({ pct }: { pct: number | null }) {
  if (pct == null) return null
  const fill = pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-amber-500" : "bg-foreground/60"
  return (
    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden" role="presentation">
      <div className={cn("h-full rounded-full", fill)} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  )
}
