/** Pure profitability roll-ups over a month range. Dates are "YYYY-MM-DD", months "YYYY-MM". */
import { addMonths, lastDayOfMonth, type BudgetTerms } from "./project-finance.js"

export type ProfitLevel = "project" | "client" | "department" | "individual" | "agency"
export const PROFIT_LEVELS: ProfitLevel[] = ["project", "client", "department", "individual", "agency"]

export interface MonthRange { from: string; to: string }

export interface ProfitProject {
  id: string
  client_id: string | null
  start_date: string | null
  end_date: string | null
  total_hours: number | null
  budget: BudgetTerms | null
  /** Hours logged before the range — fixed projects without an end date earn against the remaining total */
  hours_before?: number
}

export interface HoursRow { user_id: string; project_id: string; date: string; minutes: number }
export interface ExpenseRow { project_id: string; amount: number; date: string }

/** Why a project has no revenue in the range. */
export type RevenueFlag = "no_budget" | "no_dates"

export interface ProfitRow {
  /** project / client / department / user id; null = the "none" bucket (no client, unassigned…) */
  key: string | null
  hours: number
  revenue: number
  labour_cost: number
  expenses: number
  actual_cost: number
  profit: number
  margin_pct: number | null
  /** Some contributing project has no revenue figure (no budget or no dates) */
  missing_revenue: boolean
  /** Project rows only */
  flag?: RevenueFlag
}

const round2 = (n: number) => Math.round(n * 100) / 100
const DAY = 86_400_000
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1

export const rangeBounds = (r: MonthRange) => ({ from: `${r.from}-01`, to: lastDayOfMonth(r.to) })

export function monthsIn(r: MonthRange): string[] {
  const out: string[] = []
  for (let m = r.from; m <= r.to; m = addMonths(m, 1)) out.push(m)
  return out
}

/**
 * Revenue earned in the range. Retainer: amount per active month. T&M: hours × rate. Fixed: the
 * amount spread by day over start→end; without an end date, by hours logged ÷ total_hours.
 */
export function projectRevenue(
  p: ProfitProject,
  range: MonthRange,
  hoursInRange: number,
): { revenue: number | null; flag?: RevenueFlag } {
  const b = p.budget
  if (!b) return { revenue: null, flag: "no_budget" }
  if (b.billing === "tm") {
    return b.billing_rate == null ? { revenue: null, flag: "no_budget" } : { revenue: round2(hoursInRange * b.billing_rate) }
  }
  if (b.amount == null) return { revenue: null, flag: "no_budget" }
  if (b.billing === "retainer") {
    const active = monthsIn(range).filter((m) =>
      (!p.start_date || p.start_date <= lastDayOfMonth(m)) && (!p.end_date || p.end_date >= `${m}-01`))
    return { revenue: round2(active.length * b.amount) }
  }
  // fixed
  if (p.start_date && p.end_date && p.end_date >= p.start_date) {
    const r = rangeBounds(range)
    const from = r.from > p.start_date ? r.from : p.start_date
    const to = r.to < p.end_date ? r.to : p.end_date
    const share = from > to ? 0 : days(from, to) / days(p.start_date, p.end_date)
    return { revenue: round2(b.amount * share) }
  }
  if (p.total_hours && p.total_hours > 0) {
    // Cap across months too: only the part of total_hours not used before the range can earn
    const T = p.total_hours, before = p.hours_before ?? 0
    return { revenue: round2(b.amount * (Math.min(T, before + hoursInRange) - Math.min(T, before)) / T) }
  }
  return { revenue: null, flag: "no_dates" }
}

function row(key: string | null, hours: number, revenue: number, labour: number, expenses: number, missing: boolean): ProfitRow {
  const actual = round2(labour + expenses)
  const profit = round2(revenue - actual)
  return {
    key,
    hours: round2(hours),
    revenue: round2(revenue),
    labour_cost: round2(labour),
    expenses: round2(expenses),
    actual_cost: actual,
    profit,
    margin_pct: revenue ? round2((profit / revenue) * 100) : null,
    missing_revenue: missing,
  }
}

function sumRows(key: string | null, rows: ProfitRow[]): ProfitRow {
  return row(
    key,
    rows.reduce((s, r) => s + r.hours, 0),
    rows.reduce((s, r) => s + r.revenue, 0),
    rows.reduce((s, r) => s + r.labour_cost, 0),
    rows.reduce((s, r) => s + r.expenses, 0),
    rows.some((r) => r.missing_revenue),
  )
}

function groupBy<T>(items: T[], keyOf: (t: T) => string | null): Map<string | null, T[]> {
  const m = new Map<string | null, T[]>()
  for (const it of items) {
    const k = keyOf(it)
    m.set(k, [...(m.get(k) ?? []), it])
  }
  return m
}

export interface ProfitInput {
  projects: ProfitProject[]
  /** Hours rows inside the range */
  hours: HoursRow[]
  /** Expenses inside the range */
  expenses: ExpenseRow[]
  range: MonthRange
  /** Labour cost of one person's logs (salary-based) */
  costOf: (userId: string, logs: { minutes: number; date: string }[]) => number
  departmentOf?: (userId: string) => string | null
}

/**
 * Rows for one level plus their total. Department and individual levels share each project's
 * revenue by the person's share of its hours; expenses stay at project level, and revenue on a
 * project nobody logged time on goes to the `null` bucket so totals still add up.
 */
export function profitability(level: ProfitLevel, input: ProfitInput): { rows: ProfitRow[]; total: ProfitRow } {
  const hoursByProject = groupBy(input.hours, (h) => h.project_id)
  const expensesByProject = groupBy(input.expenses, (e) => e.project_id)

  // Per project: revenue, and per person minutes + cost
  const perProject = input.projects.map((p) => {
    const rows = hoursByProject.get(p.id) ?? []
    const minutes = rows.reduce((s, r) => s + r.minutes, 0)
    const { revenue, flag } = projectRevenue(p, input.range, minutes / 60)
    const people = [...groupBy(rows, (r) => r.user_id)].map(([user_id, logs]) => ({
      user_id: user_id as string,
      minutes: logs!.reduce((s, l) => s + l.minutes, 0),
      cost: input.costOf(user_id as string, logs!.map((l) => ({ minutes: l.minutes, date: l.date }))),
    }))
    const expenses = (expensesByProject.get(p.id) ?? []).reduce((s, e) => s + e.amount, 0)
    return { p, minutes, revenue, flag, people, expenses }
  }).filter((x) => x.minutes > 0 || x.expenses > 0 || (x.revenue ?? 0) > 0)

  const projectRows = perProject.map((x) => ({
    ...row(x.p.id, x.minutes / 60, x.revenue ?? 0, x.people.reduce((s, u) => s + u.cost, 0), x.expenses, x.revenue == null),
    ...(x.flag ? { flag: x.flag } : {}),
  }))

  let rows: ProfitRow[]
  if (level === "project") {
    rows = projectRows
  } else if (level === "client") {
    const clientOf = new Map(input.projects.map((p) => [p.id, p.client_id]))
    rows = [...groupBy(projectRows, (r) => clientOf.get(r.key!) ?? null)].map(([k, rs]) => sumRows(k, rs))
  } else if (level === "agency") {
    rows = [sumRows("agency", projectRows)]
  } else {
    // individual / department: share project revenue by hours
    const shares: { user_id: string | null; minutes: number; revenue: number; cost: number; missing: boolean }[] = []
    for (const x of perProject) {
      if (!x.minutes) {
        if (x.revenue) shares.push({ user_id: null, minutes: 0, revenue: x.revenue, cost: 0, missing: false })
        continue
      }
      for (const u of x.people) {
        shares.push({
          user_id: u.user_id,
          minutes: u.minutes,
          revenue: (x.revenue ?? 0) * (u.minutes / x.minutes),
          cost: u.cost,
          missing: x.revenue == null,
        })
      }
    }
    const keyOf = level === "individual"
      ? (s: typeof shares[number]) => s.user_id
      : (s: typeof shares[number]) => (s.user_id ? input.departmentOf?.(s.user_id) || null : null)
    rows = [...groupBy(shares, keyOf)].map(([k, ss]) => row(
      k,
      ss.reduce((s, x) => s + x.minutes, 0) / 60,
      ss.reduce((s, x) => s + x.revenue, 0),
      ss.reduce((s, x) => s + x.cost, 0),
      0,
      ss.some((x) => x.missing),
    ))
  }
  rows.sort((a, b) => b.revenue - a.revenue || b.actual_cost - a.actual_cost)
  return { rows, total: sumRows(null, rows) }
}
