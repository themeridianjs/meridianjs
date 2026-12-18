import { can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import {
  costOfLogs, profitability, rangeBounds, toYmd,
  type MonthRange, type ProfitLevel, type ProfitProject,
} from "@meridianjs/finance"
import { loadFinanceContext, managedProjectIds } from "./project-finance.js"

/** Levels the caller may open. Per-person levels expose salary-derived cost. */
export function profitLevels(req: any): ProfitLevel[] {
  const all = can(req, PERMISSIONS.FINANCE_VIEW_ALL)
  const salary = can(req, PERMISSIONS.FINANCE_VIEW_SALARY)
  const totals = all || can(req, PERMISSIONS.FINANCE_VIEW_PROJECT_TOTALS)
  return [
    ...(totals ? (["project", "client"] as const) : []),
    ...(salary ? (["department", "individual"] as const) : []),
    ...(all ? (["agency"] as const) : []),
  ]
}

const fullName = (u: any) => [u.first_name, u.last_name].filter(Boolean).join(" ") || u.email

export async function loadProfitability(req: any, level: ProfitLevel, range: MonthRange) {
  const scope = req.scope
  const finance = scope.resolve("financeModuleService") as any
  const bounds = rangeBounds(range)

  let projects: any[] = await (scope.resolve("projectModuleService") as any).listProjects({}, { limit: 100000 })
  // Only finance:view_all sees every project; totals-only holders see the projects they manage
  if (!can(req, PERMISSIONS.FINANCE_VIEW_ALL) && (level === "project" || level === "client")) {
    const mine = await managedProjectIds(req, projects)
    projects = projects.filter((p) => mine.has(p.id))
  }
  const projectIds = projects.map((p) => p.id as string)

  const [budgets, expenses, hours, ctx] = await Promise.all([
    finance.listProjectBudgets({}, { limit: 100000 }),
    finance.listProjectExpenses({}, { limit: 100000 }),
    (scope.resolve("issueModuleService") as any).aggregateTimeLogMinutes({ ...bounds, project_ids: projectIds }),
    loadFinanceContext(scope),
  ])
  const budgetOf = new Map((budgets as any[]).map((b) => [b.project_id, b]))
  const input: ProfitProject[] = projects.map((p) => {
    const b = budgetOf.get(p.id)
    return {
      id: p.id,
      // The workspace is the client
      client_id: p.workspace_id ?? null,
      // No start date: a retainer starts when the project was created, not at the dawn of time
      start_date: p.start_date ? toYmd(p.start_date) : p.created_at ? toYmd(p.created_at) : null,
      end_date: p.end_date ? toYmd(p.end_date) : null,
      total_hours: p.total_hours ?? null,
      budget: b ? { billing: b.billing, amount: b.amount ?? null, billing_rate: b.billing_rate ?? null } : null,
    }
  })
  const visible = new Set(projectIds)
  const expenseRows = (expenses as any[])
    .map((e) => ({ project_id: e.project_id, amount: e.amount, date: toYmd(e.date) }))
    .filter((e) => visible.has(e.project_id) && e.date >= bounds.from && e.date <= bounds.to)

  const needUsers = level === "individual" || level === "department"
  const users: any[] = needUsers
    ? await (scope.resolve("userModuleService") as any).listUsers({}, { limit: 100000 })
    : []
  const userById = new Map(users.map((u) => [u.id, u]))

  const { rows, total } = profitability(level, {
    projects: input,
    hours,
    expenses: expenseRows,
    range,
    costOf: (userId, logs) => costOfLogs(logs.map((l) => ({ minutes: l.minutes, logged_date: l.date })), ctx.histories.get(userId) ?? [], ctx.cal),
    departmentOf: (userId) => userById.get(userId)?.department ?? null,
  })

  // Labels
  const projectById = new Map(projects.map((p) => [p.id, p]))
  let clientById = new Map<string, any>()
  if (level === "client" || level === "project") {
    const wsIds = [...new Set(projects.map((p) => p.workspace_id).filter(Boolean))]
    const workspaces: any[] = wsIds.length
      ? await (scope.resolve("workspaceModuleService") as any).listWorkspaces({ id: wsIds }, { limit: 100000 })
      : []
    clientById = new Map(workspaces.map((w) => [w.id, w]))
  }
  const labelled = rows.map((r) => {
    if (level === "project") {
      const p = projectById.get(r.key)
      return { ...r, label: p?.name ?? "Unknown project", identifier: p?.identifier ?? null, workspace_id: p?.workspace_id ?? null, client_name: clientById.get(p?.workspace_id)?.name ?? null }
    }
    if (level === "client") return { ...r, label: r.key ? clientById.get(r.key)?.name ?? "Unknown client" : "No client" }
    if (level === "individual") {
      const u = r.key ? userById.get(r.key) : null
      return { ...r, label: r.key ? (u ? fullName(u) : "Unknown person") : "No time logged", department: u?.department ?? null }
    }
    if (level === "department") return { ...r, label: r.key ?? "Unassigned" }
    return { ...r, label: "Agency" }
  })

  const currencies = [...new Set((budgets as any[]).filter((b) => visible.has(b.project_id)).map((b) => b.currency ?? "INR"))]
  return { level, from: range.from, to: range.to, currency: currencies[0] ?? "INR", mixed_currency: currencies.length > 1, rows: labelled, total }
}
