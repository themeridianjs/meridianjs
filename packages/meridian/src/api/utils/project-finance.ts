import { z } from "zod"
import { can } from "@meridianjs/auth"
import { PERMISSIONS, PROJECT_ROLES } from "@meridianjs/types"
import {
  costOfLogs, hourlyCostOn, hoursSummary, inPeriod, moneySummary, toYmd,
  type CostCalendar, type HoursLog, type HoursProject, type SalaryRow,
} from "@meridianjs/finance"
import { allocatedHours, weekStarts } from "@meridianjs/allocation"
import { attendanceContext } from "./attendance.js"
import { loadCostCalendar } from "./cost-calendar.js"
import { hasProjectAccess } from "./project-access.js"

export const MONTH_RE = /^\d{4}-\d{2}$/

export const budgetSchema = z.object({
  billing: z.enum(["retainer", "fixed", "tm"]),
  amount: z.number().int("Whole amounts only").nonnegative().nullable().optional(),
  billing_rate: z.number().int("Whole amounts only").nonnegative().nullable().optional(),
  alert_threshold_pct: z.number().int().min(1).max(100).optional(),
  currency: z.string().trim().min(1).max(8).optional(),
})

export const expenseSchema = z.object({
  amount: z.number().int("Whole amounts only").positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  description: z.string().trim().min(1).max(500),
})

export const hoursLimitsSchema = z.object({
  limits: z.array(z.object({
    user_id: z.string().min(1),
    hours: z.number().int("Whole hours only").positive().max(100000),
  })).max(500),
})

export const changeRequestSchema = z.object({
  requested_amount: z.number().int("Whole amounts only").nonnegative(),
  reason: z.string().trim().min(1).max(2000),
})

/** True when the caller is the project's manager (project field or project-member role). */
export async function managesProject(req: any, project: { id: string; manager_id?: string | null }): Promise<boolean> {
  const me = req.user?.id
  if (!me) return false
  if (project.manager_id === me) return true
  const members = await (req.scope.resolve("projectMemberModuleService") as any).listProjectMembers(project.id)
  return (members as any[]).some((m) => m.user_id === me && m.role === PROJECT_ROLES.MANAGER)
}

export interface FinanceAccess {
  /** Can see the project at all (hours) */
  hours: boolean
  /** Totals: revenue, cost, profit, budget */
  money: boolean
  /** Per-person cost lines (salary-derived) */
  costLines: boolean
  manages: boolean
}

/** What the caller may see of a project's finance. BRD: PMs see totals on their own projects only. */
export async function financeAccess(req: any, project: any): Promise<FinanceAccess> {
  const [hours, manages] = await Promise.all([hasProjectAccess(req, project), managesProject(req, project)])
  const money = can(req, PERMISSIONS.FINANCE_VIEW_ALL) || (manages && can(req, PERMISSIONS.FINANCE_VIEW_PROJECT_TOTALS))
  return {
    hours: hours || money,
    money,
    costLines: money && can(req, PERMISSIONS.FINANCE_VIEW_SALARY),
    manages,
  }
}

/** Loads the project from `req.params.id` and its finance access; sends 404/403 and returns null when not allowed. */
export async function requireProjectFinance(
  req: any,
  res: any,
  need: keyof Omit<FinanceAccess, "manages"> = "hours",
): Promise<{ project: any; access: FinanceAccess } | null> {
  const project = await (req.scope.resolve("projectModuleService") as any).retrieveProject(req.params.id).catch(() => null)
  if (!project) {
    res.status(404).json({ error: { message: "Project not found" } })
    return null
  }
  const access = await financeAccess(req, project)
  if (!access[need]) {
    res.status(403).json({ error: { message: "You do not have access to this project's finance" } })
    return null
  }
  return { project, access }
}

/** Calendar, salaries and today, loaded once and shared across projects (the alerts job loops over many). */
export interface FinanceContext {
  today: string
  isWorking: (date: string) => boolean
  cal: CostCalendar
  histories: Map<string, SalaryRow[]>
}

export async function loadFinanceContext(scope: any): Promise<FinanceContext> {
  const [att, cal, histories] = await Promise.all([
    attendanceContext(scope),
    loadCostCalendar(scope),
    (scope.resolve("financeModuleService") as any).listAllHistories(),
  ])
  return { today: att.today, isWorking: att.isWorking, cal, histories }
}

export function toHoursProject(p: any): HoursProject {
  return {
    project_type: p.project_type ?? null,
    monthly_hours: p.monthly_hours ?? null,
    total_hours: p.total_hours ?? null,
    hours_carry_forward: !!p.hours_carry_forward,
    start_date: p.start_date ? toYmd(p.start_date) : null,
  }
}

async function projectLogs(scope: any, projectId: string): Promise<HoursLog[]> {
  const { time_logs } = await (scope.resolve("issueModuleService") as any)
    .listTimeLogsForReporting({ project_id: projectId, limit: Number.MAX_SAFE_INTEGER })
  const logs: HoursLog[] = []
  for (const l of time_logs as any[]) {
    const when = l.logged_date ?? l.started_at
    if (!l.duration_minutes || !when) continue // running timers have no duration yet
    logs.push({ user_id: l.user_id, minutes: l.duration_minutes, date: toYmd(new Date(when)) })
  }
  return logs
}

/** Σ allocated hours × hourly cost for the project's allocations, clipped to the period. */
function plannedCost(allocs: any[], period: { from: string | null; to: string | null }, ctx: FinanceContext): number {
  let total = 0
  for (const a of allocs) {
    const from = period.from && period.from > a.start_date ? period.from : a.start_date
    const to = period.to && period.to < a.end_date ? period.to : a.end_date
    if (from > to) continue
    const clipped = { start_date: from, end_date: to, hours_per_week: a.hours_per_week }
    const history = ctx.histories.get(a.user_id) ?? []
    for (const w of weekStarts(from, to)) {
      const hours = allocatedHours(clipped, w, ctx.isWorking)
      if (hours) total += hours * hourlyCostOn(history, ctx.cal, w < from ? from : w)
    }
  }
  return Math.round(total * 100) / 100
}

/**
 * Hours (and, when asked, money) for one project and month. Money is only computed — never just
 * hidden — when the caller may see it.
 */
export async function loadProjectFinance(
  scope: any,
  project: any,
  month: string,
  opts: { money: boolean; costLines: boolean; ctx?: FinanceContext },
) {
  const finance = scope.resolve("financeModuleService") as any
  const [logs, limits, members] = await Promise.all([
    projectLogs(scope, project.id),
    finance.listProjectHoursLimits({ project_id: project.id }),
    (scope.resolve("projectMemberModuleService") as any).listProjectMembers(project.id),
  ])
  const memberIds = (members as { user_id: string }[]).map((m) => m.user_id)
  const hours = hoursSummary(toHoursProject(project), logs, month, limits, memberIds)
  const result: Record<string, unknown> = { project_id: project.id, month, hours }
  if (!opts.money) return result

  const ctx = opts.ctx ?? (await loadFinanceContext(scope))
  const [budget, expenses, allocs] = await Promise.all([
    finance.getBudget(project.id),
    finance.listProjectExpenses({ project_id: project.id }, { limit: 100000 }),
    (scope.resolve("allocationModuleService") as any).listResourceAllocations({ project_id: project.id }, { limit: 100000 }),
  ])
  const periodLogs = logs.filter((l) => inPeriod(l.date, hours.period))
  const byUser = new Map<string, HoursLog[]>()
  for (const l of periodLogs) byUser.set(l.user_id, [...(byUser.get(l.user_id) ?? []), l])
  const lines = [...byUser].map(([user_id, ls]) => ({
    user_id,
    hours: Math.round(ls.reduce((s, l) => s + l.minutes, 0) / 60 * 100) / 100,
    cost: costOfLogs(ls.map((l) => ({ minutes: l.minutes, logged_date: l.date })), ctx.histories.get(user_id) ?? [], ctx.cal),
  }))
  const expenseTotal = (expenses as any[]).filter((e) => inPeriod(e.date, hours.period)).reduce((s, e) => s + e.amount, 0)

  result.budget = budget ? toBudgetDto(budget) : null
  result.money = moneySummary(budget, {
    hoursUsed: hours.used,
    labourCost: lines.reduce((s, l) => s + l.cost, 0),
    expenses: expenseTotal,
    plannedCost: plannedCost(allocs, hours.period, ctx),
  })
  if (opts.costLines) result.cost_lines = lines.sort((a, b) => b.cost - a.cost)
  return result
}

export function toBudgetDto(b: any) {
  return {
    project_id: b.project_id,
    billing: b.billing,
    amount: b.amount ?? null,
    billing_rate: b.billing_rate ?? null,
    alert_threshold_pct: b.alert_threshold_pct ?? 80,
    currency: b.currency ?? "INR",
  }
}

export function toExpenseDto(e: any) {
  return { id: e.id, project_id: e.project_id, amount: e.amount, date: e.date, description: e.description, created_by: e.created_by ?? null, created_at: e.created_at }
}

export function toChangeRequestDto(r: any) {
  return {
    id: r.id,
    project_id: r.project_id,
    requested_by: r.requested_by,
    current_amount: r.current_amount ?? null,
    requested_amount: r.requested_amount,
    reason: r.reason,
    status: r.status,
    decided_by: r.decided_by ?? null,
    decided_at: r.decided_at ?? null,
    decision_note: r.decision_note ?? null,
    created_at: r.created_at,
  }
}

/** Users who approve budgets: holders of `finance:manage` via their app role, plus super-admins. */
export async function financeManagerIds(scope: any): Promise<string[]> {
  const roleSvc = scope.resolve("appRoleModuleService") as any
  const roles: any[] = await roleSvc.listAppRoles({}, { limit: 1000 })
  const roleIds = roles.filter((r) => (r.permissions ?? []).includes(PERMISSIONS.FINANCE_MANAGE)).map((r) => r.id)
  const users: any[] = await (scope.resolve("userModuleService") as any).listUsers({ is_active: true }, { limit: 100000 })
  return users.filter((u) => u.role === "super-admin" || (u.app_role_id && roleIds.includes(u.app_role_id))).map((u) => u.id)
}
