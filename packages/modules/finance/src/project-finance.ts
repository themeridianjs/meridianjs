/** Pure project hours and money maths. Dates are "YYYY-MM-DD", months "YYYY-MM". */

export type ProjectType = "retainer" | "fixed" | "tm"

export interface HoursProject {
  project_type: ProjectType | null
  monthly_hours: number | null
  total_hours: number | null
  hours_carry_forward: boolean
  /** YYYY-MM-DD, or null */
  start_date: string | null
}

export interface HoursLog {
  user_id: string
  minutes: number
  /** YYYY-MM-DD */
  date: string
}

export interface FinancePeriod {
  /** "YYYY-MM" for retainer months, "total" otherwise; also the alert period key */
  key: string
  /** Inclusive bounds; null = unbounded (whole project) */
  from: string | null
  to: string | null
}

const round2 = (n: number) => Math.round(n * 100) / 100
const pct = (used: number, of: number | null) => (of && of > 0 ? round2((used / of) * 100) : null)

export function lastDayOfMonth(month: string): string {
  const [y, m] = month.split("-").map(Number)
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return d.toISOString().slice(0, 7)
}

/** Retainer projects are tracked per calendar month; others over the whole project. */
export function periodFor(project: Pick<HoursProject, "project_type">, month: string): FinancePeriod {
  return project.project_type === "retainer"
    ? { key: month, from: `${month}-01`, to: lastDayOfMonth(month) }
    : { key: "total", from: null, to: null }
}

export const inPeriod = (date: string, p: FinancePeriod) => (!p.from || date >= p.from) && (!p.to || date <= p.to)

function hoursByMonth(logs: HoursLog[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const l of logs) m.set(l.date.slice(0, 7), (m.get(l.date.slice(0, 7)) ?? 0) + l.minutes / 60)
  return m
}

/**
 * Unused retainer hours carried into `month`: walks every earlier month from the project start
 * (or the first log), adding what was left over; overuse eats into the carry but never below 0.
 */
export function carriedHours(project: HoursProject, logs: HoursLog[], month: string): number {
  if (project.project_type !== "retainer" || !project.hours_carry_forward || !project.monthly_hours) return 0
  const used = hoursByMonth(logs)
  const firstLog = [...used.keys()].sort()[0]
  let m = project.start_date?.slice(0, 7) ?? firstLog
  if (!m) return 0
  let carry = 0
  for (; m < month; m = addMonths(m, 1)) carry = Math.max(0, carry + project.monthly_hours - (used.get(m) ?? 0))
  return round2(carry)
}

export interface MemberHours {
  user_id: string
  used: number
  limit: number | null
  pct: number | null
}

export interface HoursSummary {
  period: FinancePeriod
  /** Base hours for the period (monthly or total), before carry-forward */
  base: number | null
  carried: number
  /** base + carried; null when the project has no hours set */
  allocated: number | null
  used: number
  remaining: number | null
  pct: number | null
  members: MemberHours[]
  /** Retainers: the previous 3 months, oldest first */
  history: { month: string; used: number; allocated: number | null }[]
}

/**
 * Hours used vs allocated for the period, per member against their limits. `logs` = all of the project's logs.
 * `memberIds` (project members) are listed even with no time logged.
 */
export function hoursSummary(
  project: HoursProject,
  logs: HoursLog[],
  month: string,
  limits: { user_id: string; hours: number }[] = [],
  memberIds: string[] = [],
): HoursSummary {
  const period = periodFor(project, month)
  const isRetainer = project.project_type === "retainer"
  const base = isRetainer ? project.monthly_hours : project.total_hours
  const carried = carriedHours(project, logs, month)
  const allocated = base == null ? null : base + carried

  const byUser = new Map<string, number>()
  let usedMin = 0
  for (const l of logs) {
    if (!inPeriod(l.date, period)) continue
    usedMin += l.minutes
    byUser.set(l.user_id, (byUser.get(l.user_id) ?? 0) + l.minutes)
  }
  const limitOf = new Map(limits.map((x) => [x.user_id, x.hours]))
  const members = [...new Set([...memberIds, ...byUser.keys(), ...limitOf.keys()])].map((user_id) => {
    const used = round2((byUser.get(user_id) ?? 0) / 60)
    const limit = limitOf.get(user_id) ?? null
    return { user_id, used, limit, pct: pct(used, limit) }
  }).sort((a, b) => b.used - a.used)

  const used = round2(usedMin / 60)
  const history = isRetainer
    ? [3, 2, 1].map((n) => addMonths(month, -n))
      .filter((m) => !project.start_date || m >= project.start_date.slice(0, 7))
      .map((m) => {
        const p = periodFor(project, m)
        const u = round2(logs.filter((l) => inPeriod(l.date, p)).reduce((s, l) => s + l.minutes, 0) / 60)
        return { month: m, used: u, allocated: base == null ? null : base + carriedHours(project, logs, m) }
      })
    : []

  return {
    period,
    base,
    carried,
    allocated,
    used,
    remaining: allocated == null ? null : round2(allocated - used),
    pct: pct(used, allocated),
    members,
    history,
  }
}

export interface BudgetTerms {
  billing: ProjectType
  amount: number | null
  billing_rate: number | null
}

export interface MoneySummary {
  revenue: number | null
  planned_cost: number
  labour_cost: number
  expenses: number
  /** labour_cost + expenses */
  actual_cost: number
  profit: number | null
  margin_pct: number | null
  /** The amount actual cost is measured against (tm: the cap) */
  budget: number | null
  budget_used_pct: number | null
  budget_remaining: number | null
}

/**
 * Money for one period. Budget = what the client pays: retainer amount per month, fixed contract
 * total, or for T&M logged hours × rate (with the amount as an optional cap).
 */
export function moneySummary(
  terms: BudgetTerms | null,
  input: { hoursUsed: number; labourCost: number; expenses: number; plannedCost: number },
): MoneySummary {
  const actual = round2(input.labourCost + input.expenses)
  let revenue: number | null = null
  if (terms?.billing === "tm") revenue = terms.billing_rate != null ? round2(input.hoursUsed * terms.billing_rate) : null
  else if (terms) revenue = terms.amount
  const budget = terms?.amount ?? null
  const profit = revenue == null ? null : round2(revenue - actual)
  return {
    revenue,
    planned_cost: round2(input.plannedCost),
    labour_cost: round2(input.labourCost),
    expenses: round2(input.expenses),
    actual_cost: actual,
    profit,
    margin_pct: profit != null && revenue ? round2((profit / revenue) * 100) : null,
    budget,
    budget_used_pct: pct(actual, budget),
    budget_remaining: budget == null ? null : round2(budget - actual),
  }
}

/** Alert levels crossed by a percentage: the warning level and/or 100. */
export function levelsCrossed(pctUsed: number | null, warnAt = 80): number[] {
  if (pctUsed == null) return []
  return [warnAt, 100].filter((l, i, a) => pctUsed >= l && a.indexOf(l) === i)
}
