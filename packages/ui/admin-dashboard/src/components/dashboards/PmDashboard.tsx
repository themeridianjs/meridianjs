import { Fragment, useState } from "react"
import { Link } from "react-router-dom"
import { format } from "date-fns"
import { AlertTriangle, Building2, CalendarClock, CalendarRange, ChevronDown, ChevronRight, FolderKanban } from "lucide-react"
import { usePmDashboard, type PmClient, type PmProject } from "@/api/hooks/useDashboards"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { Badge, Card, Empty, IssueLine, Meter, TH, hrs, money, negTone, pctText } from "./parts"

const TYPE_LABEL: Record<string, string> = { retainer: "Retainer", fixed: "Fixed fee", tm: "Time & material", project: "Project" }

/** Revenue / profit / margin for one period kind of a client's projects (never mixed). */
function ClientMoney({ label, m }: { label: string; m: PmClient["money"] }) {
  if (!m) return null
  return (
    <>
      <div><dt className="text-muted-foreground">Revenue · {label}</dt><dd className="tabular-nums font-medium">{money(m.revenue)}</dd></div>
      <div><dt className="text-muted-foreground">Profit · {label}</dt><dd className={cn("tabular-nums font-medium", negTone(m.profit))}>{money(m.profit)}</dd></div>
      <div><dt className="text-muted-foreground">Margin · {label}</dt><dd className={cn("tabular-nums font-medium", negTone(m.margin_pct))}>{pctText(m.margin_pct)}</dd></div>
    </>
  )
}

function ExhaustionBadge({ near, exhausted }: { near: boolean; exhausted: boolean }) {
  if (exhausted) return <Badge tone="red">Exhausted</Badge>
  if (near) return <Badge tone="amber">Near limit</Badge>
  return null
}

function ClientCard({ c }: { c: PmClient }) {
  const pct = c.hours_allocated ? Math.round((c.hours_used / c.hours_allocated) * 100) : null
  return (
    <div className={cn("bg-white dark:bg-card border rounded-xl p-4 min-w-0 space-y-3", c.near_exhaustion ? "border-amber-300 dark:border-amber-800" : "border-border")}>
      <div className="flex items-start gap-2 min-w-0">
        <div className="min-w-0 flex-1">
          {c.workspace_slug
            ? <Link to={`/${c.workspace_slug}/projects`} className="font-semibold truncate block hover:underline">{c.name}</Link>
            : <p className="font-semibold truncate">{c.name}</p>}
          <p className="text-xs text-muted-foreground">
            {[c.engagement && TYPE_LABEL[c.engagement], `${c.projects} project${c.projects === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        {c.near_exhaustion && <Badge tone="amber">Near limit</Badge>}
      </div>
      <div className="space-y-1">
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">Hours vs allocated</span>
          <span className="tabular-nums">{c.hours_allocated != null ? `${hrs(c.hours_used)} / ${hrs(c.hours_allocated)} (${pctText(pct)})` : "No allocation"}</span>
        </div>
        <Meter pct={pct} />
      </div>
      <dl className="grid grid-cols-3 gap-2 text-xs">
        <div><dt className="text-muted-foreground">This month</dt><dd className="tabular-nums font-medium">{hrs(c.hours_month)}</dd></div>
        <div><dt className="text-muted-foreground">Total</dt><dd className="tabular-nums font-medium">{hrs(c.hours_total)}</dd></div>
        <div><dt className="text-muted-foreground">Open / overdue</dt><dd className="tabular-nums font-medium">{c.open} / <span className={c.overdue ? "text-red-600 dark:text-red-400" : ""}>{c.overdue}</span></dd></div>
        <ClientMoney label="This month" m={c.money} />
        <ClientMoney label="Lifetime" m={c.money_lifetime} />
      </dl>
    </div>
  )
}

function ProjectTable({ projects, showMoney }: { projects: PmProject[]; showMoney: boolean }) {
  const [open, setOpen] = useState<Set<string>>(new Set())
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const cols = showMoney ? 9 : 5
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/20 border-b border-border">
          <tr>
            <th className={cn(TH, "text-left")}>Project</th>
            <th className={cn(TH, "text-left min-w-[180px]")}>Hours (period)</th>
            <th className={cn(TH, "text-right")}>This month</th>
            <th className={cn(TH, "text-right")}>Open</th>
            <th className={cn(TH, "text-right")}>Overdue</th>
            {showMoney && (
              <>
                <th className={cn(TH, "text-right")}>Revenue</th>
                <th className={cn(TH, "text-right")}>Cost</th>
                <th className={cn(TH, "text-right")}>Profit</th>
                <th className={cn(TH, "text-right")}>Margin</th>
              </>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {projects.map((p) => {
            const expanded = open.has(p.id)
            const tint = p.exhausted ? "bg-red-50/60 dark:bg-red-950/20" : p.near_exhaustion ? "bg-amber-50/60 dark:bg-amber-950/20" : ""
            return (
              <Fragment key={p.id}>
                <tr className={cn("hover:bg-muted/30 transition-colors", tint)}>
                  <td className="px-4 py-3 min-w-[220px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        onClick={() => toggle(p.id)}
                        aria-expanded={expanded}
                        aria-label={`${expanded ? "Hide" : "Show"} hours by member for ${p.name}`}
                        className="text-muted-foreground hover:text-foreground disabled:opacity-30"
                        disabled={!p.members.length}
                      >
                        {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </button>
                      <span className="font-mono text-xs text-muted-foreground">{p.identifier}</span>
                      {p.workspace_slug
                        ? <Link to={`/${p.workspace_slug}/projects/${p.identifier}/finance`} className="font-medium truncate hover:underline">{p.name}</Link>
                        : <span className="font-medium truncate">{p.name}</span>}
                      <ExhaustionBadge near={p.near_exhaustion} exhausted={p.exhausted} />
                      {showMoney && p.money && p.money_period === "lifetime" && (
                        <span title="Fixed and T&M money covers the whole contract so far, not just this month"><Badge tone="muted">Lifetime</Badge></span>
                      )}
                    </div>
                    {p.project_type && <p className="text-xs text-muted-foreground pl-6">{TYPE_LABEL[p.project_type]}</p>}
                  </td>
                  <td className="px-4 py-3">
                    {p.hours.allocated != null ? (
                      <div className="space-y-1">
                        <div className="text-xs tabular-nums">{hrs(p.hours.used)} / {hrs(p.hours.allocated)} <span className="text-muted-foreground">({pctText(p.hours.pct)})</span></div>
                        <Meter pct={p.hours.pct} />
                      </div>
                    ) : <span className="text-xs text-muted-foreground">{hrs(p.hours.used)} · no allocation</span>}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{hrs(p.hours_month)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{p.open}</td>
                  <td className={cn("px-4 py-3 text-right tabular-nums", p.overdue && "text-red-600 dark:text-red-400 font-medium")}>{p.overdue}</td>
                  {showMoney && (
                    p.money ? (
                      <>
                        <td className="px-4 py-3 text-right tabular-nums">{money(p.money.revenue)}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{money(p.money.actual_cost)}</td>
                        <td className={cn("px-4 py-3 text-right tabular-nums font-medium", negTone(p.money.profit))}>{money(p.money.profit)}</td>
                        <td className={cn("px-4 py-3 text-right tabular-nums", negTone(p.money.margin_pct))}>{pctText(p.money.margin_pct)}</td>
                      </>
                    ) : <td colSpan={4} className="px-4 py-3 text-right text-xs text-muted-foreground">—</td>
                  )}
                </tr>
                {expanded && (
                  <tr className="bg-muted/10">
                    <td colSpan={cols} className="px-4 py-2 pl-12">
                      <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
                        {p.members.map((m) => (
                          <li key={m.user_id} className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate">{m.name}</span>
                            <span className="tabular-nums text-muted-foreground">
                              {hrs(m.hours)}{m.limit ? ` / ${hrs(m.limit)}` : ""}
                              {m.pct != null && m.pct >= 80 && <span className={m.pct >= 100 ? "text-red-600 dark:text-red-400" : "text-amber-700 dark:text-amber-400"}> ({pctText(m.pct)})</span>}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** Phase 8: the PM dashboard — clients and projects the caller manages (all for Management). */
export function PmDashboard() {
  const [month, setMonth] = useState(format(new Date(), "yyyy-MM"))
  const { data, isError, error, refetch } = usePmDashboard(month)

  if (isError) {
    return (
      <div className="bg-white dark:bg-card border border-border rounded-xl flex flex-col items-center py-12 gap-2">
        <p className="text-sm">{(error as Error)?.message ?? "Couldn't load the dashboard"}</p>
        <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
      </div>
    )
  }
  if (!data) {
    return (
      <div className="space-y-2">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-40 rounded-xl" />)}</div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )
  }
  if (!data.can_view) return <Empty>You don't manage any projects yet.</Empty>

  const flagged = data.projects.filter((p) => p.near_exhaustion).length
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 px-1">
        <CalendarRange className="h-4 w-4 text-muted-foreground" />
        <Input type="month" aria-label="Month" className="h-8 w-40" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        <span className="text-xs text-muted-foreground">Retainers use this month; fixed and T&amp;M projects use their whole life.</span>
      </div>

      <Card icon={Building2} title="Clients" count={data.clients.length}>
        {data.clients.length
          ? <div className="grid gap-2 p-2 sm:grid-cols-2 xl:grid-cols-3">{data.clients.map((c) => <ClientCard key={c.workspace_id} c={c} />)}</div>
          : <Empty>No active projects.</Empty>}
      </Card>

      <Card icon={FolderKanban} title="Projects" count={data.projects.length}
        right={flagged ? <Badge tone="amber">{flagged} near limit</Badge> : undefined}>
        {data.projects.length ? <ProjectTable projects={data.projects} showMoney={data.shows_money} /> : <Empty>No active projects.</Empty>}
      </Card>

      <div className="grid gap-2 lg:grid-cols-2">
        <Card icon={AlertTriangle} title="Alerts" count={data.alerts.length}>
          {data.alerts.length ? (
            <ul className="divide-y divide-border">
              {data.alerts.map((a, i) => (
                <li key={i} className="flex items-center gap-2 px-4 py-2 text-sm min-w-0">
                  <Badge tone={a.level >= 100 ? "red" : "amber"}>{a.level >= 100 ? "100%" : `${a.level}%`}</Badge>
                  <span className="truncate flex-1">{a.label}</span>
                  {a.workspace_slug && a.project_identifier
                    ? <Link to={`/${a.workspace_slug}/projects/${a.project_identifier}/finance`} className="text-xs text-muted-foreground hover:underline shrink-0">{a.project_name}</Link>
                    : <span className="text-xs text-muted-foreground shrink-0">{a.project_name}</span>}
                </li>
              ))}
            </ul>
          ) : <Empty>No hours or budget alerts this period.</Empty>}
        </Card>
        <Card icon={CalendarClock} title="Overdue work" count={data.overdue_total}>
          {data.overdue_issues.length ? (
            <div className="divide-y divide-border">
              {data.overdue_issues.map((i) => (
                <IssueLine key={i.id} slug={i.workspace_slug} projectKey={i.project_identifier} id={i.id} identifier={i.identifier}
                  title={i.title} priority={i.priority} due={i.due_date} today={data.today} />
              ))}
            </div>
          ) : <Empty>Nothing overdue.</Empty>}
        </Card>
      </div>
    </div>
  )
}
