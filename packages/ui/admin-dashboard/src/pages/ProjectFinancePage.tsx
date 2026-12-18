import { useMemo, useState, type FormEvent, type ReactNode } from "react"
import { Link, useParams } from "react-router-dom"
import { format } from "date-fns"
import {
  CalendarRange, ChevronLeft, ChevronRight, Clock, FileText, History, Hourglass, IndianRupee, Pencil, Percent,
  Plus, Receipt, Trash2, TrendingUp, Users, Wallet, type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"
import { useProjectByKey } from "@/api/hooks/useProjects"
import { useProjectAccess } from "@/api/hooks/useProjectAccess"
import { useUserMap } from "@/api/hooks/useUsers"
import {
  useProjectFinance, useProjectExpenses, useProjectChangeRequests, useSaveBudget, useAddExpense,
  useDeleteExpense, useSaveHoursLimits, useRequestBudgetChange,
  type Billing, type Budget, type ChangeRequest, type HoursSummary, type MoneySummary, type ProjectFinance,
} from "@/api/hooks/useProjectFinance"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { DatePicker } from "@/components/ui/date-picker"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Field } from "@/components/clients/fields"
import { cn } from "@/lib/utils"

const money = (n: number | null | undefined) => (n == null ? "—" : `₹${Math.round(n).toLocaleString("en-IN")}`)
const hrs = (n: number | null | undefined) => (n == null ? "—" : `${n.toLocaleString("en-IN", { maximumFractionDigits: 1 })}h`)
const pctText = (n: number | null | undefined) => (n == null ? "—" : `${Math.round(n)}%`)
const monthLabel = (m: string) => format(new Date(`${m}-01T00:00:00`), "MMM yyyy")
const shiftMonth = (m: string, n: number) => {
  const [y, mo] = m.split("-").map(Number)
  return format(new Date(y, mo - 1 + n, 1), "yyyy-MM")
}
const BILLING_LABEL: Record<Billing, string> = { retainer: "Monthly retainer", fixed: "Fixed price", tm: "Time & material" }
const wholeNumber = (s: string) => (s.trim() === "" ? null : Number.isInteger(Number(s)) && Number(s) >= 0 ? Number(s) : NaN)

/** Amber from 80%, red from 100%. */
function barTone(p: number | null) {
  if (p == null) return "bg-muted-foreground/30"
  return p >= 100 ? "bg-red-500" : p >= 80 ? "bg-amber-500" : "bg-emerald-500"
}

function Bar({ pct }: { pct: number | null }) {
  return (
    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
      <div className={cn("h-full rounded-full", barTone(pct))} style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
    </div>
  )
}

const TH = "px-6 py-2 text-[11px] font-medium text-muted-foreground uppercase tracking-wide"
const toneCls = (tone?: "good" | "bad") => cn(tone === "good" && "text-emerald-600 dark:text-emerald-400", tone === "bad" && "text-red-600 dark:text-red-400")

/** Section card, same header as the Reports / Access tabs. */
function Card({ icon: Icon, title, action, children }: { icon: LucideIcon; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="bg-white dark:bg-card border border-border rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border">
        <Icon className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{title}</span>
        {action && <div className="ml-auto -my-1.5 flex items-center gap-1">{action}</div>}
      </div>
      {children}
    </section>
  )
}

/** Summary tile, same as the Reports tab. */
function Tile({ icon: Icon, label, value, tone, children }: { icon: LucideIcon; label: string; value: string; tone?: "good" | "bad"; children?: ReactNode }) {
  return (
    <div className="bg-white dark:bg-card border border-border rounded-xl px-3 md:px-5 py-3 md:py-4 min-w-0">
      <div className="flex items-center gap-1.5 mb-2">
        <Icon className="h-3.5 w-3.5 text-muted-foreground hidden md:block shrink-0" />
        <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium truncate">{label}</p>
      </div>
      <p className={cn("text-xl md:text-2xl font-bold tabular-nums", toneCls(tone))}>{value}</p>
      {children}
    </div>
  )
}

function Row({ label, value, tone, strong }: { label: string; value: string; tone?: "good" | "bad"; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 px-6 py-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn("tabular-nums", strong && "font-semibold", toneCls(tone))}>{value}</span>
    </div>
  )
}

const Empty = ({ children }: { children: ReactNode }) => <p className="px-6 py-8 text-sm text-muted-foreground text-center">{children}</p>

/** Project Finance tab: hours for everyone on the project; money only when the server sends it. */
export function ProjectFinancePage() {
  const { projectKey } = useParams<{ projectKey: string }>()
  const { data: project } = useProjectByKey(projectKey ?? "")
  const [month, setMonth] = useState<string | undefined>()
  const { data, isLoading, isError, error, refetch } = useProjectFinance(project?.id, month)

  if (isLoading || !project) {
    return (
      <div className="p-2 pb-24 md:pb-2 space-y-2">
        <Skeleton className="h-12 w-full rounded-xl" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[84px] rounded-xl" />)}</div>
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    )
  }
  if (isError || !data) {
    return (
      <div className="p-2 pb-24 md:pb-2">
        <div className="bg-white dark:bg-card border border-border rounded-xl flex flex-col items-center justify-center py-16 text-center">
          <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center mb-3">
            <IndianRupee className="h-5 w-5 text-muted-foreground" />
          </div>
          <p className="text-sm font-medium mb-1">Couldn't load finance</p>
          <p className="text-sm text-muted-foreground mb-3">{(error as Error)?.message ?? "The server returned an error."}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>Retry</Button>
        </div>
      </div>
    )
  }

  const h = data.hours
  const m = data.money
  const isMonthly = h.period.key !== "total"
  return (
    <div className="p-2 pb-24 md:pb-2 space-y-2">
      {/* Period bar */}
      <div className="bg-white dark:bg-card border border-border rounded-xl px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
          <CalendarRange className="h-3.5 w-3.5 shrink-0" />
          <span className="font-medium shrink-0">Period</span>
          <span className="truncate">{isMonthly ? "· Retainer, counted per month" : "· Whole project"}</span>
        </div>
        {isMonthly && (
          <div className="flex items-center gap-1 shrink-0">
            <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Previous month" onClick={() => setMonth(shiftMonth(data.month, -1))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm font-medium w-20 text-center">{monthLabel(data.month)}</span>
            <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Next month" onClick={() => setMonth(shiftMonth(data.month, 1))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      {/* Hours summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Tile icon={Clock} label="Hours used" value={hrs(h.used)} />
        <Tile icon={Hourglass} label={h.carried ? `Allocated (+${hrs(h.carried)} carried)` : "Allocated"} value={hrs(h.allocated)} />
        <Tile icon={Hourglass} label="Remaining" value={hrs(h.remaining)} tone={h.remaining != null && h.remaining < 0 ? "bad" : undefined} />
        <Tile icon={Percent} label="Hours used %" value={pctText(h.pct)}>
          {h.allocated != null && <div className="mt-2"><Bar pct={h.pct} /></div>}
        </Tile>
      </div>

      {/* Money summary */}
      {m && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <Tile icon={IndianRupee} label="Revenue" value={money(m.revenue)} />
          <Tile icon={Wallet} label="Actual cost" value={money(m.actual_cost)} />
          <Tile icon={TrendingUp} label="Profit" value={money(m.profit)} tone={m.profit == null ? undefined : m.profit >= 0 ? "good" : "bad"} />
          <Tile icon={Percent} label="Margin" value={pctText(m.margin_pct)} tone={m.margin_pct == null ? undefined : m.margin_pct >= 0 ? "good" : "bad"} />
        </div>
      )}

      <HoursCard projectId={project.id} data={data} />
      {h.history.length > 0 && <HistoryCard history={h.history} />}

      {data.access.money && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 items-start">
          {m && <CostCard m={m} />}
          <BudgetCard projectId={project.id} budget={data.budget ?? null} money={m} access={data.access} />
        </div>
      )}
      {data.cost_lines && data.cost_lines.length > 0 && <CostLinesCard lines={data.cost_lines} />}
      {data.access.money && <RequestsCard projectId={project.id} />}
      {data.access.money && <ExpensesCard projectId={project.id} canManage={data.access.manage} />}
    </div>
  )
}

function HoursCard({ projectId, data }: { projectId: string; data: ProjectFinance }) {
  const h: HoursSummary = data.hours
  const { data: users } = useUserMap()
  const [editLimits, setEditLimits] = useState(false)
  const { workspace } = useParams<{ workspace: string }>()
  return (
    <Card
      icon={Users}
      title="Hours by team member"
      action={data.access.edit_limits && (
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditLimits(true)}>
          <Pencil className="h-3.5 w-3.5 mr-1" /> Member limits
        </Button>
      )}
    >
      {h.allocated == null && (
        <p className="px-6 py-2 text-xs text-muted-foreground border-b border-border bg-muted/20">
          No hours set for this project.{" "}
          {/* Type and hours live on the client's settings, not here */}
          <Link to={`/${workspace}/settings?tab=projects`} className="underline underline-offset-2 hover:text-foreground">
            Set type and hours
          </Link>
        </p>
      )}
      {h.members.length === 0 ? (
        <Empty>No time logged in this period.</Empty>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/20">
              <th className={cn(TH, "text-left")}>Member</th>
              <th className={cn(TH, "text-right")}>Used</th>
              <th className={cn(TH, "text-right")}>Limit</th>
              <th className={cn(TH, "text-left w-1/4 hidden md:table-cell")}>Of limit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {h.members.map((mem) => (
              <tr key={mem.user_id} className="hover:bg-muted/30 transition-colors">
                <td className="px-6 py-3 font-medium truncate max-w-[200px]">{users?.get(mem.user_id)?.name ?? "Unknown"}</td>
                <td className="px-6 py-3 text-right tabular-nums font-semibold">{hrs(mem.used)}</td>
                <td className="px-6 py-3 text-right tabular-nums text-xs text-muted-foreground">{mem.limit != null ? hrs(mem.limit) : "None"}</td>
                <td className="px-6 py-3 hidden md:table-cell">
                  {mem.limit != null ? (
                    <div className="flex items-center gap-2"><Bar pct={mem.pct} /><span className="text-xs tabular-nums text-muted-foreground w-10 text-right">{pctText(mem.pct)}</span></div>
                  ) : <span className="text-xs text-muted-foreground">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {editLimits && <LimitsDialog projectId={projectId} members={h.members} monthly={h.period.key !== "total"} onClose={() => setEditLimits(false)} />}
    </Card>
  )
}

function HistoryCard({ history }: { history: HoursSummary["history"] }) {
  return (
    <Card icon={History} title="Previous months">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/20">
            <th className={cn(TH, "text-left")}>Month</th>
            <th className={cn(TH, "text-right")}>Used</th>
            <th className={cn(TH, "text-right")}>Allocated</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {history.map((r) => (
            <tr key={r.month} className="hover:bg-muted/30 transition-colors">
              <td className="px-6 py-3 font-medium">{monthLabel(r.month)}</td>
              <td className="px-6 py-3 text-right tabular-nums font-semibold">{hrs(r.used)}</td>
              <td className="px-6 py-3 text-right tabular-nums text-xs text-muted-foreground">{hrs(r.allocated)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

function LimitsDialog({ projectId, members, monthly, onClose }: { projectId: string; members: HoursSummary["members"]; monthly: boolean; onClose: () => void }) {
  const { data: access } = useProjectAccess(projectId)
  const { data: users } = useUserMap()
  const save = useSaveHoursLimits(projectId)
  const ids = useMemo(
    () => [...new Set([...(access?.members ?? []).map((m) => m.user_id), ...members.map((m) => m.user_id)])],
    [access, members],
  )
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(members.filter((m) => m.limit != null).map((m) => [m.user_id, String(m.limit)])))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const limits: { user_id: string; hours: number }[] = []
    for (const [user_id, v] of Object.entries(values)) {
      const n = wholeNumber(v)
      if (n === null || n === 0) continue
      if (Number.isNaN(n)) return toast.error("Limits must be whole hours")
      limits.push({ user_id, hours: n })
    }
    save.mutate(limits, {
      onSuccess: () => { toast.success("Hours limits saved"); onClose() },
      onError: (err: any) => toast.error(err?.message ?? "Failed to save limits"),
    })
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Hours limit per member</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Hours each person may log {monthly ? "per month" : "on this project in total"}. Leave empty for no limit. The PM and PE get an alert at 80% and 100%.
          </p>
          <ul className="max-h-[50vh] overflow-y-auto divide-y divide-border border border-border rounded-md">
            {ids.map((id) => (
              <li key={id} className="flex items-center justify-between gap-3 px-3 py-1.5">
                <span className="text-sm truncate">{users?.get(id)?.name ?? "Unknown"}</span>
                <Input
                  type="number" min={1} step={1} aria-label={`Hours limit for ${users?.get(id)?.name ?? id}`}
                  className="h-8 w-24 text-right" placeholder="—"
                  value={values[id] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [id]: e.target.value }))}
                />
              </li>
            ))}
            {ids.length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">No members on this project yet.</li>}
          </ul>
          <DialogFooter>
            <Button type="button" size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" disabled={save.isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function CostCard({ m }: { m: MoneySummary }) {
  return (
    <Card icon={Wallet} title="Cost">
      <div className="divide-y divide-border">
        <Row label="Team time" value={money(m.labour_cost)} />
        <Row label="Expenses" value={money(m.expenses)} />
        <Row label="Actual cost" value={money(m.actual_cost)} strong />
        <Row label="Planned cost (allocations)" value={money(m.planned_cost)} />
      </div>
    </Card>
  )
}

function CostLinesCard({ lines }: { lines: NonNullable<ProjectFinance["cost_lines"]> }) {
  const { data: users } = useUserMap()
  return (
    <Card icon={Users} title="Cost by person">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/20">
            <th className={cn(TH, "text-left")}>Member</th>
            <th className={cn(TH, "text-right")}>Hours</th>
            <th className={cn(TH, "text-right")}>Cost</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {lines.map((l) => (
            <tr key={l.user_id} className="hover:bg-muted/30 transition-colors">
              <td className="px-6 py-3 font-medium">{users?.get(l.user_id)?.name ?? "Unknown"}</td>
              <td className="px-6 py-3 text-right tabular-nums text-xs text-muted-foreground">{hrs(l.hours)}</td>
              <td className="px-6 py-3 text-right tabular-nums font-semibold">{money(l.cost)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

function BudgetCard({ projectId, budget, money: m, access }: { projectId: string; budget: Budget | null; money?: MoneySummary; access: ProjectFinance["access"] }) {
  const { data: requests = [] } = useProjectChangeRequests(projectId, true)
  const [editing, setEditing] = useState(false)
  const [requesting, setRequesting] = useState(false)
  const pending = requests.some((r) => r.status === "pending")
  return (
    <Card
      icon={IndianRupee}
      title="Budget"
      action={
        <>
          {access.request_change && budget && !access.manage && (
            <Button size="sm" variant="outline" className="h-7 text-xs" disabled={pending} onClick={() => setRequesting(true)}>
              {pending ? "Request pending" : "Request change"}
            </Button>
          )}
          {access.manage && (
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditing(true)}>
              <Pencil className="h-3.5 w-3.5 mr-1" /> {budget ? "Edit" : "Set budget"}
            </Button>
          )}
        </>
      }
    >
      {budget ? (
        <div className="divide-y divide-border">
          <Row label="Billing" value={BILLING_LABEL[budget.billing]} />
          {budget.billing === "tm" && <Row label="Rate per hour" value={money(budget.billing_rate)} />}
          <Row label={budget.billing === "retainer" ? "Per month" : budget.billing === "tm" ? "Cap" : "Contract value"} value={money(budget.amount)} strong />
          <Row label="Alert at" value={`${budget.alert_threshold_pct}%`} />
          {m?.budget != null && (
            <div className="px-6 py-3 space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Used {pctText(m.budget_used_pct)}</span>
                <span className={cn("tabular-nums", toneCls(m.budget_remaining != null && m.budget_remaining < 0 ? "bad" : undefined))}>
                  {money(m.budget_remaining)} left
                </span>
              </div>
              <Bar pct={m.budget_used_pct} />
            </div>
          )}
        </div>
      ) : (
        <Empty>No budget set. {access.manage ? "Set one to track revenue and budget use." : "Management sets the budget."}</Empty>
      )}
      {editing && <BudgetDialog projectId={projectId} budget={budget} onClose={() => setEditing(false)} />}
      {requesting && budget && <RequestDialog projectId={projectId} current={budget.amount} onClose={() => setRequesting(false)} />}
    </Card>
  )
}

function RequestsCard({ projectId }: { projectId: string }) {
  const { data: requests = [] } = useProjectChangeRequests(projectId, true)
  const { data: users } = useUserMap()
  if (requests.length === 0) return null
  return (
    <Card icon={FileText} title="Budget change requests">
      <ul className="divide-y divide-border">
        {requests.map((r) => <RequestRow key={r.id} r={r} who={users?.get(r.requested_by)?.name ?? "Unknown"} />)}
      </ul>
    </Card>
  )
}

export function RequestStatus({ status }: { status: ChangeRequest["status"] }) {
  return (
    <span className={cn(
      "text-[11px] font-medium px-1.5 py-0.5 rounded",
      status === "pending" && "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
      status === "approved" && "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400",
      status === "rejected" && "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400",
    )}>{status}</span>
  )
}

function RequestRow({ r, who }: { r: ChangeRequest; who: string }) {
  return (
    <li className="px-6 py-3 text-sm space-y-0.5 hover:bg-muted/30 transition-colors">
      <div className="flex items-center justify-between gap-2">
        <span className="tabular-nums">{money(r.current_amount)} → <strong>{money(r.requested_amount)}</strong></span>
        <RequestStatus status={r.status} />
      </div>
      <p className="text-xs text-muted-foreground">{who} · {format(new Date(r.created_at), "MMM d, yyyy")} · {r.reason}</p>
      {r.decision_note && <p className="text-xs text-muted-foreground">Note: {r.decision_note}</p>}
    </li>
  )
}

function BudgetDialog({ projectId, budget, onClose }: { projectId: string; budget: Budget | null; onClose: () => void }) {
  const save = useSaveBudget(projectId)
  const [billing, setBilling] = useState<Billing>(budget?.billing ?? "retainer")
  const [amount, setAmount] = useState(budget?.amount?.toString() ?? "")
  const [rate, setRate] = useState(budget?.billing_rate?.toString() ?? "")
  const [threshold, setThreshold] = useState(String(budget?.alert_threshold_pct ?? 80))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const a = wholeNumber(amount), br = wholeNumber(rate), t = wholeNumber(threshold)
    if (Number.isNaN(a) || Number.isNaN(br)) return toast.error("Enter whole amounts in rupees")
    if (t == null || Number.isNaN(t) || t < 1 || t > 100) return toast.error("Alert level must be 1–100%")
    if (billing !== "tm" && a == null) return toast.error("Enter the amount")
    if (billing === "tm" && br == null) return toast.error("Enter the rate per hour")
    save.mutate(
      { billing, amount: a, billing_rate: billing === "tm" ? br : null, alert_threshold_pct: t },
      {
        onSuccess: () => { toast.success("Budget saved"); onClose() },
        onError: (err: any) => toast.error(err?.message ?? "Failed to save budget"),
      },
    )
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Project budget</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <Field label="Billing">
            <Select value={billing} onValueChange={(v) => setBilling(v as Billing)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(BILLING_LABEL) as Billing[]).map((b) => <SelectItem key={b} value={b}>{BILLING_LABEL[b]}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          {billing === "tm" && (
            <Field label="Rate per hour" hint="INR, revenue = logged hours × rate">
              <Input type="number" min={0} step={1} value={rate} onChange={(e) => setRate(e.target.value)} />
            </Field>
          )}
          <Field
            label={billing === "retainer" ? "Amount per month" : billing === "tm" ? "Cap" : "Contract value"}
            hint={billing === "tm" ? "INR, optional" : "INR"}
          >
            <Input type="number" min={0} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Alert when budget used reaches" hint="% of the budget">
            <Input type="number" min={1} max={100} step={1} value={threshold} onChange={(e) => setThreshold(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" disabled={save.isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function RequestDialog({ projectId, current, onClose }: { projectId: string; current: number | null; onClose: () => void }) {
  const request = useRequestBudgetChange(projectId)
  const [amount, setAmount] = useState("")
  const [reason, setReason] = useState("")
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const a = wholeNumber(amount)
    if (a == null || Number.isNaN(a)) return toast.error("Enter a whole amount in rupees")
    if (!reason.trim()) return toast.error("Give a reason")
    request.mutate({ requested_amount: a, reason: reason.trim() }, {
      onSuccess: () => { toast.success("Request sent to Management"); onClose() },
      onError: (err: any) => toast.error(err?.message ?? "Failed to send request"),
    })
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Request a budget change</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <p className="text-xs text-muted-foreground">Current budget: {money(current)}. Management approves or rejects the request.</p>
          <Field label="New amount" hint="INR">
            <Input type="number" min={0} step={1} autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Reason">
            <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" size="sm" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" disabled={request.isPending}>Send request</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ExpensesCard({ projectId, canManage }: { projectId: string; canManage: boolean }) {
  const { data: expenses = [], isLoading } = useProjectExpenses(projectId, true)
  const add = useAddExpense(projectId)
  const del = useDeleteExpense(projectId)
  const [adding, setAdding] = useState(false)
  const [amount, setAmount] = useState("")
  const [date, setDate] = useState<Date | undefined>(new Date())
  const [description, setDescription] = useState("")
  const [deleting, setDeleting] = useState<string | null>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const a = wholeNumber(amount)
    if (a == null || Number.isNaN(a) || a === 0) return toast.error("Enter a whole amount in rupees")
    if (!date) return toast.error("Pick a date")
    if (!description.trim()) return toast.error("Add a description")
    add.mutate({ amount: a, date: format(date, "yyyy-MM-dd"), description: description.trim() }, {
      onSuccess: () => { toast.success("Expense added"); setAdding(false); setAmount(""); setDescription("") },
      onError: (err: any) => toast.error(err?.message ?? "Failed to add expense"),
    })
  }

  return (
    <Card
      icon={Receipt}
      title="Expenses"
      action={canManage && !adding && (
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setAdding(true)}>
          <Plus className="h-3.5 w-3.5 mr-1" /> Add expense
        </Button>
      )}
    >
      {adding && (
        <form onSubmit={submit} className="grid md:grid-cols-[120px_180px_1fr_auto] gap-2 items-end px-6 py-4 border-b border-border bg-muted/20">
          <Field label="Amount" hint="INR"><Input type="number" min={1} step={1} autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium leading-none">Date</span>
            <DatePicker value={date} onChange={setDate} />
          </div>
          <Field label="Description"><Input value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
          <div className="flex gap-1">
            <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
            <Button type="submit" size="sm" disabled={add.isPending}>Add</Button>
          </div>
        </form>
      )}
      {isLoading ? (
        <div className="px-6 py-4"><Skeleton className="h-4 w-48" /></div>
      ) : expenses.length === 0 ? (
        <Empty>No expenses recorded.</Empty>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/20">
              <th className={cn(TH, "text-left w-32")}>Date</th>
              <th className={cn(TH, "text-left")}>Description</th>
              <th className={cn(TH, "text-right")}>Amount</th>
              {canManage && <th className="w-12" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {expenses.map((x) => (
              <tr key={x.id} className="hover:bg-muted/30 transition-colors group">
                <td className="px-6 py-3 text-xs text-muted-foreground whitespace-nowrap">{format(new Date(`${x.date}T00:00:00`), "MMM d, yyyy")}</td>
                <td className="px-6 py-3 truncate max-w-[320px]">{x.description}</td>
                <td className="px-6 py-3 text-right tabular-nums font-semibold">{money(x.amount)}</td>
                {canManage && (
                  <td className="pr-4 py-2 text-right">
                    <Button
                      size="sm" variant="ghost" aria-label="Delete expense" onClick={() => setDeleting(x.id)}
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate(deleting, {
          onSuccess: () => { toast.success("Expense deleted"); setDeleting(null) },
          onError: (err: any) => toast.error(err?.message ?? "Failed to delete expense"),
        })}
        title="Delete this expense?"
        description="It will no longer count towards the project's cost."
        confirmLabel="Delete"
        variant="destructive"
        loading={del.isPending}
      />
    </Card>
  )
}
