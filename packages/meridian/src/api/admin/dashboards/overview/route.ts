import type { Response, NextFunction } from "express"
import { can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { addDays, mondayOf } from "@meridianjs/allocation"
import { toYmd } from "@meridianjs/finance"
import { getAccessibleWorkspaceIds } from "../../../utils/workspace-access.js"
import { loadMyTasks } from "../../../utils/my-tasks.js"
import { peopleLoad, visibleProjectIds } from "../../../utils/resource-planning.js"
import { loadFinanceContext, loadProjectsFinance } from "../../../utils/project-finance.js"
import { loadProfitability } from "../../../utils/profitability.js"
import { doneStatusKeys, fullName, isDone, issueCounts, issueRow, openIssuesDueBy, pmProjects } from "../../../utils/dashboards.js"

const DUE_SOON_DAYS = 3
const ENDING_DAYS = 14
const GROUP_CAP = 25
const PRIORITY = ["urgent", "high", "medium", "low", "none"]

/**
 * GET /admin/dashboards/overview — the landing page: my tasks, a snapshot over the projects the caller
 * can see, utilisation/overload (resource:view), agency finance (finance:view_all) and risk alerts.
 */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  try {
    const scope = req.scope
    const ctx = await loadFinanceContext(scope)
    const today = ctx.today
    const soon = addDays(today, DUE_SOON_DAYS)

    // ── My tasks ──
    const wsIds = await getAccessibleWorkspaceIds(req)
    const mine = (await loadMyTasks(req, wsIds)).filter((i) => !["completed", "cancelled"].includes(i._status.category))
    const depIds = [...new Set(mine.flatMap((i) => (Array.isArray(i.depends_on_ids) ? i.depends_on_ids : [])))] as string[]
    const deps: any[] = depIds.length ? await (scope.resolve("issueModuleService") as any).listIssues({ id: { $in: depIds } }, { limit: depIds.length }) : []
    const depDone = await doneStatusKeys(scope, [...new Set(deps.map((d) => d.project_id))])
    const openDep = new Set(deps.filter((d) => !isDone(depDone, d)).map((d) => d.id))

    const taskRow = (i: any) => ({
      id: i.id, identifier: i.identifier, title: i.title, priority: i.priority,
      due_date: i.due_date ? toYmd(i.due_date) : null,
      status: i._status, project: i._project, project_id: i.project_id, workspace_id: i.workspace_id,
    })
    const groups = { overdue: [] as any[], due_soon: [] as any[], todo: [] as any[], blocked: [] as any[] }
    for (const i of mine) {
      const due = i.due_date ? toYmd(i.due_date) : null
      if ((i.depends_on_ids ?? []).some((d: string) => openDep.has(d))) groups.blocked.push(i)
      else if (due && due < today) groups.overdue.push(i)
      else if (due && due <= soon) groups.due_soon.push(i)
      else groups.todo.push(i)
    }
    const byDue = (a: any, b: any) => (a.due_date ? toYmd(a.due_date) : "9999").localeCompare(b.due_date ? toYmd(b.due_date) : "9999")
    const byPriority = (a: any, b: any) => PRIORITY.indexOf(a.priority) - PRIORITY.indexOf(b.priority)
    groups.overdue.sort((a, b) => byDue(a, b) || byPriority(a, b))
    groups.due_soon.sort((a, b) => byDue(a, b) || byPriority(a, b))
    groups.todo.sort((a, b) =>
      Number(b._status.category === "started") - Number(a._status.category === "started") || byPriority(a, b) || byDue(a, b))
    groups.blocked.sort((a, b) => byPriority(a, b) || byDue(a, b))
    const tasks = Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, { count: v.length, items: v.slice(0, GROUP_CAP).map(taskRow) }]))

    // ── Snapshot over visible active projects ──
    const visible = await visibleProjectIds(req)
    const projectSvc = scope.resolve("projectModuleService") as any
    const projects: any[] = visible && !visible.size ? [] : await projectSvc.listProjects(
      { status: "active", ...(visible ? { id: { $in: [...visible] } } : {}) }, { limit: 100000 })
    const ids = projects.map((p) => p.id as string)
    const projectById = new Map(projects.map((p) => [p.id, p]))
    const done = await doneStatusKeys(scope, ids)
    const [counts, atRiskIssues, workspaces] = await Promise.all([
      issueCounts(scope, ids, today, done),
      openIssuesDueBy(scope, ids, soon, done, today),
      (scope.resolve("workspaceModuleService") as any).listWorkspaces({ id: [...new Set([...projects.map((p) => p.workspace_id), ...wsIds])] }, { limit: 100000 }),
    ])
    const wsById = new Map((workspaces as any[]).map((w) => [w.id, w]))
    for (const t of Object.values(tasks) as any[]) for (const r of t.items) r.workspace_slug = wsById.get(r.workspace_id)?.slug ?? null

    const snapshot: Record<string, unknown> = {
      active_clients: new Set(projects.map((p) => p.workspace_id)).size,
      active_projects: projects.length,
      overdue_tickets: [...counts.values()].reduce((s, c) => s + c.overdue, 0),
      open_tickets: [...counts.values()].reduce((s, c) => s + c.open, 0),
    }

    // ── Utilisation and overload (people data: resource:view) ──
    let overloaded: any[] = []
    if (can(req, PERMISSIONS.RESOURCE_VIEW)) {
      const week = mondayOf(today)
      const att = { isWorking: ctx.isWorking, hoursPerDay: await hoursPerDay(scope) }
      const [load, logged] = await Promise.all([
        peopleLoad(scope, [week, addDays(week, 7)], att),
        (scope.resolve("issueModuleService") as any).aggregateTimeLogMinutes({ from: week, to: today, tz: ctx.tz }),
      ])
      const active = new Set(load.users.map((u: any) => u.id))
      // Capacity so far this week (Monday..today), so mid-week utilisation isn't understated
      let capacity = 0
      for (const u of load.users) {
        const leave = load.leaveByUser.get(u.id)
        for (let d = week; d <= today; d = addDays(d, 1)) if (ctx.isWorking(d)) capacity += att.hoursPerDay * (1 - (leave?.get(d) ?? 0))
      }
      const minutes = (logged as any[]).filter((r) => active.has(r.user_id)).reduce((s, r) => s + r.minutes, 0)
      snapshot.logged_hours = Math.round(minutes / 60 * 10) / 10
      snapshot.capacity_hours = Math.round(capacity * 10) / 10
      snapshot.utilisation_pct = capacity > 0 ? Math.round((minutes / 60 / capacity) * 100) : null
      overloaded = load.users.flatMap((u: any) => {
        const worst = load.weeksOf(u.id).filter((w) => (w.load_pct ?? 0) > 100).sort((a, b) => (b.load_pct ?? 0) - (a.load_pct ?? 0))[0]
        return worst ? [{ user_id: u.id, name: fullName(u), department: u.department ?? null, ...worst }] : []
      }).sort((a: any, b: any) => b.load_pct - a.load_pct)
    }

    // ── Agency finance (finance:view_all) ──
    let finance: Record<string, unknown> | null = null
    if (can(req, PERMISSIONS.FINANCE_VIEW_ALL)) {
      const month = today.slice(0, 7)
      const agency = await loadProfitability(req, "agency", { from: month, to: month })
      const budgets: any[] = await (scope.resolve("financeModuleService") as any).listProjectBudgets({}, { limit: 100000 })
      const budgeted = new Set(budgets.map((b) => b.project_id))
      const allActive: any[] = visible ? await projectSvc.listProjects({ status: "active" }, { limit: 100000 }) : projects
      const withBudget = allActive.filter((p) => budgeted.has(p.id))
      const fin = await loadProjectsFinance(scope, withBudget, month, () => true, ctx)
      const wsMore = withBudget.filter((p) => !wsById.has(p.workspace_id)).map((p) => p.workspace_id)
      if (wsMore.length) for (const w of await (scope.resolve("workspaceModuleService") as any).listWorkspaces({ id: [...new Set(wsMore)] })) wsById.set(w.id, w)
      finance = {
        month,
        currency: agency.currency,
        revenue: agency.total.revenue,
        cost: agency.total.actual_cost,
        profit: agency.total.profit,
        margin_pct: agency.total.margin_pct,
        over_budget: withBudget
          .map((p) => ({ p, m: fin.get(p.id)?.money }))
          .filter(({ m }) => (m?.budget_used_pct ?? 0) >= 100)
          .map(({ p, m }) => ({
            project_id: p.id, name: p.name, identifier: p.identifier, workspace_slug: wsById.get(p.workspace_id)?.slug ?? null,
            budget_used_pct: m.budget_used_pct, actual_cost: m.actual_cost, budget: m.budget,
          }))
          .sort((a, b) => b.budget_used_pct - a.budget_used_pct),
      }
    }

    // ── Alerts ──
    const endBy = addDays(today, ENDING_DAYS)
    const ending = projects
      .filter((p) => p.end_date && toYmd(p.end_date) >= today && toYmd(p.end_date) <= endBy && (counts.get(p.id)?.open ?? 0) > 0)
      .map((p) => ({ project_id: p.id, name: p.name, identifier: p.identifier, workspace_slug: wsById.get(p.workspace_id)?.slug ?? null, end_date: toYmd(p.end_date), open: counts.get(p.id)!.open }))
      .sort((a, b) => a.end_date.localeCompare(b.end_date))

    const pm = await pmProjects(req)
    res.json({
      today,
      tasks,
      snapshot,
      finance,
      alerts: {
        at_risk: atRiskIssues.slice(0, 10).map((i) => issueRow(i, projectById.get(i.project_id), wsById.get(i.workspace_id))),
        at_risk_total: atRiskIssues.length,
        ending_projects: ending,
        overloaded: overloaded.slice(0, 15),
        overloaded_total: overloaded.length,
      },
      can_view_pm: pm !== null,
    })
  } catch (err) {
    next(err)
  }
}

async function hoursPerDay(scope: any): Promise<number> {
  const cal = await (scope.resolve("orgCalendarModuleService") as any).getOrCreateCalendar()
  return (cal.hours_per_day as number | null) ?? 8
}
