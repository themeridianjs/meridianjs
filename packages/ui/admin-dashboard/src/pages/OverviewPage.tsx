import { Link, useSearchParams } from "react-router-dom"
import {
  AlertTriangle, Ban, Building2, CalendarClock, CheckSquare, Clock, FolderKanban, Gauge, IndianRupee, Percent,
  TrendingUp, UserX, Wallet,
} from "lucide-react"
import { useAuth } from "@/stores/auth"
import { useOverview, type Overview, type TaskGroup } from "@/api/hooks/useDashboards"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { PmDashboard } from "@/components/dashboards/PmDashboard"
import { Badge, Card, Empty, IssueLine, Tile, hrs, money, negTone, pctText } from "@/components/dashboards/parts"
import { cn } from "@/lib/utils"

type Tab = "overview" | "projects"

const GROUPS: { key: TaskGroup; label: string; icon: typeof Clock; tone?: string }[] = [
  { key: "overdue", label: "Overdue", icon: AlertTriangle, tone: "text-red-600 dark:text-red-400" },
  { key: "due_soon", label: "Due soon", icon: CalendarClock },
  { key: "todo", label: "To do", icon: CheckSquare },
  { key: "blocked", label: "Blocked", icon: Ban },
]

function MyTasks({ data }: { data: Overview }) {
  const total = GROUPS.reduce((s, g) => s + data.tasks[g.key].count, 0)
  return (
    <Card icon={CheckSquare} title="My tasks" count={total}>
      {total === 0 ? <Empty>Nothing open is assigned to you.</Empty> : (
        <div className="divide-y divide-border">
          {GROUPS.filter((g) => data.tasks[g.key].count > 0).map((g) => {
            const grp = data.tasks[g.key]
            return (
              <div key={g.key}>
                <div className={cn("flex items-center gap-1.5 px-4 pt-3 pb-1 text-xs font-semibold", g.tone ?? "text-muted-foreground")}>
                  <g.icon className="h-3.5 w-3.5" /> {g.label} <span className="font-normal text-muted-foreground tabular-nums">· {grp.count}</span>
                </div>
                {grp.items.map((t) => (
                  <IssueLine key={t.id} slug={t.workspace_slug} projectKey={t.project?.identifier ?? null} id={t.id} identifier={t.identifier}
                    title={t.title} priority={t.priority} due={t.due_date} today={data.today}
                    extra={<span className="text-xs text-muted-foreground hidden lg:inline shrink-0">{t.status.name}</span>} />
                ))}
                {grp.count > grp.items.length && (
                  <p className="px-4 pb-2 text-xs text-muted-foreground">+{grp.count - grp.items.length} more in Tickets &amp; Tasks</p>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

function Alerts({ data }: { data: Overview }) {
  const a = data.alerts
  const overBudget = data.finance?.over_budget ?? []
  const count = a.at_risk_total + a.ending_projects.length + a.overloaded_total + overBudget.length
  return (
    <Card icon={AlertTriangle} title="Alerts" count={count}>
      {count === 0 ? <Empty>No deadlines at risk or people overloaded.</Empty> : (
        <div className="divide-y divide-border">
          {a.at_risk.length > 0 && (
            <div>
              <p className="px-4 pt-3 pb-1 text-xs font-semibold text-muted-foreground">Deadlines in the next 3 days · {a.at_risk_total}</p>
              {a.at_risk.map((i) => (
                <IssueLine key={i.id} slug={i.workspace_slug} projectKey={i.project_identifier} id={i.id} identifier={i.identifier}
                  title={i.title} due={i.due_date} today={data.today} />
              ))}
            </div>
          )}
          {a.ending_projects.length > 0 && (
            <div>
              <p className="px-4 pt-3 pb-1 text-xs font-semibold text-muted-foreground">Projects ending soon with open work</p>
              {a.ending_projects.map((p) => (
                <div key={p.project_id} className="flex items-center gap-2 px-4 py-2 text-sm min-w-0">
                  <span className="font-mono text-xs text-muted-foreground">{p.identifier}</span>
                  {p.workspace_slug ? <Link to={`/${p.workspace_slug}/projects/${p.identifier}/board`} className="truncate flex-1 hover:underline">{p.name}</Link> : <span className="truncate flex-1">{p.name}</span>}
                  <span className="text-xs text-muted-foreground tabular-nums">{p.open} open · ends {new Date(`${p.end_date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                </div>
              ))}
            </div>
          )}
          {a.overloaded.length > 0 && (
            <div>
              <p className="px-4 pt-3 pb-1 text-xs font-semibold text-muted-foreground">Overloaded people · {a.overloaded_total}</p>
              {a.overloaded.map((o) => (
                <div key={o.user_id} className="flex items-center gap-2 px-4 py-2 text-sm min-w-0">
                  <UserX className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <Link to={`/people/${o.user_id}`} className="truncate flex-1 hover:underline">{o.name}</Link>
                  <span className="text-xs text-muted-foreground tabular-nums hidden md:inline">{hrs(o.allocated)} / {hrs(o.capacity)} wk of {new Date(`${o.week}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                  <Badge tone="red">{pctText(o.load_pct)}</Badge>
                </div>
              ))}
            </div>
          )}
          {overBudget.length > 0 && (
            <div>
              <p className="px-4 pt-3 pb-1 text-xs font-semibold text-muted-foreground">Over budget</p>
              {overBudget.map((p) => (
                <div key={p.project_id} className="flex items-center gap-2 px-4 py-2 text-sm min-w-0">
                  <span className="font-mono text-xs text-muted-foreground">{p.identifier}</span>
                  {p.workspace_slug ? <Link to={`/${p.workspace_slug}/projects/${p.identifier}/finance`} className="truncate flex-1 hover:underline">{p.name}</Link> : <span className="truncate flex-1">{p.name}</span>}
                  <span className="text-xs text-muted-foreground tabular-nums hidden md:inline">{money(p.actual_cost)} of {money(p.budget)}</span>
                  <Badge tone="red">{pctText(p.budget_used_pct)}</Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

function OverviewTab({ query }: { query: ReturnType<typeof useOverview> }) {
  const { data, isError, error, refetch } = query
  if (isError) {
    return (
      <div className="bg-white dark:bg-card border border-border rounded-xl flex flex-col items-center py-12 gap-2">
        <p className="text-sm">{(error as Error)?.message ?? "Couldn't load the overview"}</p>
        <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
      </div>
    )
  }
  if (!data) {
    return (
      <div className="space-y-2">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[84px] rounded-xl" />)}</div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )
  }
  const s = data.snapshot
  const f = data.finance
  const hasUtil = s.utilisation_pct !== undefined
  return (
    <div className="space-y-2">
      <div className={cn("grid grid-cols-2 gap-2", hasUtil ? "md:grid-cols-4" : "md:grid-cols-3")}>
        <Tile icon={Building2} label="Active clients" value={s.active_clients.toLocaleString("en-IN")} />
        <Tile icon={FolderKanban} label="Active projects" value={s.active_projects.toLocaleString("en-IN")} />
        <Tile icon={AlertTriangle} label="Overdue tickets" value={s.overdue_tickets.toLocaleString("en-IN")}
          hint={`of ${s.open_tickets.toLocaleString("en-IN")} open`} className={s.overdue_tickets ? "text-red-600 dark:text-red-400" : ""} />
        {hasUtil && (
          <Tile icon={Gauge} label="Utilisation this week" value={pctText(s.utilisation_pct)}
            hint={s.capacity_hours ? `${hrs(s.logged_hours)} logged of ${hrs(s.capacity_hours)}` : "No working days yet"} />
        )}
      </div>
      {f && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <Tile icon={IndianRupee} label="Revenue this month" value={money(f.revenue)} />
          <Tile icon={Wallet} label="Cost this month" value={money(f.cost)} />
          <Tile icon={TrendingUp} label="Profit" value={money(f.profit)} className={negTone(f.profit)} />
          <Tile icon={Percent} label="Margin" value={pctText(f.margin_pct)} className={negTone(f.margin_pct)} />
        </div>
      )}
      <div className="grid gap-2 lg:grid-cols-2 items-start">
        <MyTasks data={data} />
        <Alerts data={data} />
      </div>
    </div>
  )
}

/** Landing page: my day and the agency at a glance (Phase 9), plus the PM dashboard tab (Phase 8). */
export function OverviewPage() {
  const { user } = useAuth()
  const query = useOverview()
  const canPm = !!query.data?.can_view_pm
  const tabs: Tab[] = canPm ? ["overview", "projects"] : ["overview"]
  const [params, setParams] = useSearchParams()
  const requested = params.get("tab") as Tab | null
  const tab: Tab = requested && tabs.includes(requested) ? requested : "overview"
  const hour = new Date().getHours()
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"

  return (
    <div className="pb-24 md:pb-2">
      <div className="p-2 pb-0">
        <div className="bg-white dark:bg-card border border-border rounded-xl">
          <div className="px-4 pt-4 pb-1">
            <h1 className="text-lg font-semibold">{greeting}{user?.first_name ? `, ${user.first_name}` : ""}</h1>
            <p className="text-sm text-muted-foreground">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
          </div>
          <div className="flex overflow-x-auto scrollbar-none px-2">
            {tabs.map((t) => (
              <button
                key={t}
                onClick={() => setParams({ tab: t }, { replace: true })}
                className={cn(
                  "h-12 px-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0",
                  tab === t ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {t === "overview" ? "Overview" : "My projects"}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="p-2">{tab === "projects" ? <PmDashboard /> : <OverviewTab query={query} />}</div>
    </div>
  )
}
