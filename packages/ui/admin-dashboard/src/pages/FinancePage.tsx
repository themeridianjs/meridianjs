import { lazy, Suspense, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { format } from "date-fns"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import { CalendarRange, Download, IndianRupee, Percent, Table2, TrendingUp, Wallet, type LucideIcon } from "lucide-react"
import { toast } from "sonner"
import { usePermission } from "@/stores/auth"
import { useProfitability, type ProfitLevel, type ProfitRow } from "@/api/hooks/useProfitability"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

const BudgetRequestsPage = lazy(() => import("@/pages/BudgetRequestsPage").then((m) => ({ default: m.BudgetRequestsPage })))

type Tab = ProfitLevel | "requests"
const TAB_LABEL: Record<Tab, string> = {
  project: "Projects", client: "Clients", department: "Departments", individual: "People", agency: "Agency", requests: "Budget requests",
}
const NAME_HEAD: Record<ProfitLevel, string> = { project: "Project", client: "Client", department: "Department", individual: "Person", agency: "Agency" }

const money = (n: number | null | undefined) => (n == null ? "—" : `${n < 0 ? "-" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`)
const hrs = (n: number) => `${n.toLocaleString("en-IN", { maximumFractionDigits: 1 })}h`
const pctText = (n: number | null) => (n == null ? "—" : `${Math.round(n)}%`)
const tone = (n: number | null) => (n == null ? "" : n < 0 ? "text-red-600 dark:text-red-400" : "")
const TH = "px-6 py-2 text-[11px] font-medium text-muted-foreground uppercase tracking-wide"

function Tile({ icon: Icon, label, value, className }: { icon: LucideIcon; label: string; value: string; className?: string }) {
  return (
    <div className="bg-white dark:bg-card border border-border rounded-xl px-3 md:px-5 py-3 md:py-4 min-w-0">
      <div className="flex items-center gap-1.5 mb-2">
        <Icon className="h-3.5 w-3.5 text-muted-foreground hidden md:block shrink-0" />
        <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium truncate">{label}</p>
      </div>
      <p className={cn("text-xl md:text-2xl font-bold tabular-nums", className)}>{value}</p>
    </div>
  )
}

function rowNote(r: ProfitRow): string | null {
  if (r.flag === "no_budget") return "No budget"
  if (r.flag === "no_dates") return "No dates"
  if (r.missing_revenue) return "Partial revenue"
  return null
}

/** Revenue vs cost, top 10 rows. Colours: validated categorical slots 1 (blue) and 2 (orange). */
function ProfitChart({ rows }: { rows: ProfitRow[] }) {
  const data = rows.slice(0, 10).map((r) => ({ name: r.label, Revenue: r.revenue, Cost: r.actual_cost }))
  return (
    <section className="bg-white dark:bg-card border border-border rounded-xl overflow-hidden [--fin-rev:#257de0] [--fin-cost:#f47230] dark:[--fin-rev:#338ced] dark:[--fin-cost:#e76624]">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border">
        <TrendingUp className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Revenue vs cost{rows.length > 10 ? " · top 10" : ""}</span>
        <div className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--fin-rev)]" />Revenue</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--fin-cost)]" />Cost</span>
        </div>
      </div>
      <div className="px-4 py-3 text-muted-foreground" style={{ height: Math.max(160, data.length * 44 + 40) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }} barGap={2} barCategoryGap="30%">
            <CartesianGrid horizontal={false} stroke="currentColor" className="text-border" strokeOpacity={0.6} />
            <XAxis type="number" tickFormatter={(v) => money(v)} tick={{ fontSize: 11, fill: "currentColor" }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="name" width={160} tick={{ fontSize: 11, fill: "currentColor" }} axisLine={false} tickLine={false}
              tickFormatter={(v: string) => (v.length > 24 ? `${v.slice(0, 23)}…` : v)} />
            <Tooltip cursor={{ fillOpacity: 0.06 }} formatter={(v) => money(Number(v))}
              contentStyle={{ fontSize: 12, borderRadius: 8, background: "hsl(var(--popover))", color: "hsl(var(--popover-foreground))", border: "1px solid hsl(var(--border))" }} />
            <Bar dataKey="Revenue" fill="var(--fin-rev)" radius={[0, 4, 4, 0]} maxBarSize={14} />
            <Bar dataKey="Cost" fill="var(--fin-cost)" radius={[0, 4, 4, 0]} maxBarSize={14} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

function ProfitTable({ level, rows, total }: { level: ProfitLevel; rows: ProfitRow[]; total: ProfitRow }) {
  const showExpenses = level === "project" || level === "client" || level === "agency"
  const cells = (r: ProfitRow) => (
    <>
      <td className="px-6 py-3 text-right tabular-nums">{hrs(r.hours)}</td>
      <td className="px-6 py-3 text-right tabular-nums">{money(r.revenue)}</td>
      <td className="px-6 py-3 text-right tabular-nums">{money(r.labour_cost)}</td>
      {showExpenses && <td className="px-6 py-3 text-right tabular-nums">{money(r.expenses)}</td>}
      <td className={cn("px-6 py-3 text-right tabular-nums font-medium", tone(r.profit))}>{money(r.profit)}</td>
      <td className={cn("px-6 py-3 text-right tabular-nums", tone(r.margin_pct))}>{pctText(r.margin_pct)}</td>
    </>
  )
  return (
    <section className="bg-white dark:bg-card border border-border rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border">
        <Table2 className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{TAB_LABEL[level]}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/20 border-b border-border">
            <tr>
              <th className={cn(TH, "text-left")}>{NAME_HEAD[level]}</th>
              <th className={cn(TH, "text-right")}>Hours</th>
              <th className={cn(TH, "text-right")}>Revenue</th>
              <th className={cn(TH, "text-right")}>{showExpenses ? "Labour cost" : "Cost"}</th>
              {showExpenses && <th className={cn(TH, "text-right")}>Expenses</th>}
              <th className={cn(TH, "text-right")}>Profit</th>
              <th className={cn(TH, "text-right")}>Margin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => {
              const note = rowNote(r)
              const sub = r.client_name ?? r.department ?? null
              return (
                <tr key={r.key ?? "none"} className="hover:bg-muted/30 transition-colors">
                  <td className="px-6 py-3 min-w-[200px]">
                    <div className="flex items-center gap-2">
                      {r.identifier && <span className="font-mono text-xs text-muted-foreground">{r.identifier}</span>}
                      <span className="font-medium truncate">{r.label}</span>
                      {note && <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 whitespace-nowrap">{note}</span>}
                    </div>
                    {sub && <p className="text-xs text-muted-foreground truncate">{sub}</p>}
                  </td>
                  {cells(r)}
                </tr>
              )
            })}
            {rows.length > 1 && (
              <tr className="bg-muted/20 font-semibold">
                <td className="px-6 py-3">Total</td>
                {cells(total)}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function LevelView({ level, query }: { level: ProfitLevel; query: ReturnType<typeof useProfitability> }) {
  const { isError, error, refetch } = query
  // Previous data is kept while a new month range loads, but never another level's rows
  const data = query.data?.level === level ? query.data : undefined
  if (!data && !isError) {
    return (
      <div className="space-y-2">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[84px] rounded-xl" />)}</div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )
  }
  if (isError || !data) {
    return (
      <div className="bg-white dark:bg-card border border-border rounded-xl flex flex-col items-center py-12 gap-2">
        <p className="text-sm">{(error as Error)?.message ?? "Couldn't load profitability"}</p>
        <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
      </div>
    )
  }
  const t = data.total
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Tile icon={IndianRupee} label="Revenue" value={money(t.revenue)} />
        <Tile icon={Wallet} label="Cost" value={money(t.actual_cost)} />
        <Tile icon={TrendingUp} label="Profit" value={money(t.profit)} className={tone(t.profit)} />
        <Tile icon={Percent} label="Margin" value={pctText(t.margin_pct)} className={tone(t.margin_pct)} />
      </div>
      {data.mixed_currency && (
        <p className="text-xs text-amber-700 dark:text-amber-400 px-1">Budgets use more than one currency; amounts are added without conversion.</p>
      )}
      {data.rows.length === 0 ? (
        <div className="bg-white dark:bg-card border border-border rounded-xl flex flex-col items-center py-12 gap-2 text-center">
          <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center"><TrendingUp className="h-5 w-5 text-muted-foreground" /></div>
          <p className="text-sm font-medium">Nothing in this period</p>
          <p className="text-xs text-muted-foreground">No time, expenses or revenue between these months.</p>
        </div>
      ) : (
        <>
          {level !== "agency" && <ProfitChart rows={data.rows} />}
          <ProfitTable level={level} rows={data.rows} total={t} />
        </>
      )}
    </div>
  )
}

/** Agency finance: profitability by level, and the budget-request queue. */
export function FinancePage() {
  const canAll = usePermission("finance:view_all")
  const canTotals = usePermission("finance:view_all", "finance:view_project_totals")
  const canSalary = usePermission("finance:view_salary")
  const canManage = usePermission("finance:manage")
  const tabs: Tab[] = [
    ...(canTotals ? (["project", "client"] as const) : []),
    ...(canSalary ? (["department", "individual"] as const) : []),
    ...(canAll ? (["agency"] as const) : []),
    ...(canManage ? (["requests"] as const) : []),
  ]
  const [params, setParams] = useSearchParams()
  const requested = params.get("tab") as Tab | null
  const tab: Tab | undefined = requested && tabs.includes(requested) ? requested : tabs[0]
  const thisMonth = format(new Date(), "yyyy-MM")
  const [from, setFrom] = useState(thisMonth)
  const [to, setTo] = useState(thisMonth)
  const level: ProfitLevel = tab && tab !== "requests" ? tab : "project"
  const query = useProfitability(level, from, to, !!tab && tab !== "requests")
  const exportData = query.data?.level === level ? query.data : undefined

  const exportExcel = async () => {
    if (!exportData) return
    try {
      const { exportProfitabilityToExcel } = await import("@/lib/exportProfitabilityToExcel")
      await exportProfitabilityToExcel(exportData)
    } catch {
      toast.error("Export failed")
    }
  }

  if (!tab) {
    return <div className="p-6 text-sm text-muted-foreground">You don't have access to finance reports.</div>
  }

  return (
    <div className="pb-24 md:pb-2">
      <div className="p-2 pb-0">
        <div className="bg-white dark:bg-card border border-border rounded-xl">
          <div className="flex flex-col md:flex-row md:items-center gap-2 border-b border-border px-2">
            <div className="flex overflow-x-auto scrollbar-none">
              {tabs.map((t) => (
                <button
                  key={t}
                  onClick={() => setParams({ tab: t }, { replace: true })}
                  className={cn(
                    "h-12 px-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0",
                    tab === t ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {TAB_LABEL[t]}
                </button>
              ))}
            </div>
          </div>
          {tab !== "requests" && (
            <div className="flex flex-wrap items-center gap-2 px-4 py-3">
              <CalendarRange className="h-4 w-4 text-muted-foreground" />
              <Input type="month" aria-label="From month" className="h-8 w-40" value={from} max={to}
                onChange={(e) => e.target.value && setFrom(e.target.value)} />
              <span className="text-sm text-muted-foreground">to</span>
              <Input type="month" aria-label="To month" className="h-8 w-40" value={to} min={from}
                onChange={(e) => e.target.value && setTo(e.target.value)} />
              <Button size="sm" variant="outline" className="ml-auto" onClick={exportExcel} disabled={!exportData}>
                <Download className="h-4 w-4" /> Export Excel
              </Button>
            </div>
          )}
        </div>
      </div>
      {tab === "requests" ? (
        <Suspense fallback={null}><BudgetRequestsPage /></Suspense>
      ) : (
        <div className="p-2"><LevelView level={level} query={query} /></div>
      )}
    </div>
  )
}
