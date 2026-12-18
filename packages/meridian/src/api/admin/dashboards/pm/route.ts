import type { Response, NextFunction } from "express"
import { can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { addDays } from "@meridianjs/allocation"
import { loadFinanceContext, loadProjectsFinance, managedProjectIds, MONTH_RE } from "../../../utils/project-finance.js"
import { doneStatusKeys, fullName, issueCounts, issueRow, openIssuesDueBy, pmProjects } from "../../../utils/dashboards.js"

const HOURS_WARN_PCT = 80
const KIND_LABEL: Record<string, string> = { project_hours: "Project hours", member_hours: "Hours limit", budget: "Budget" }
const round = (n: number) => Math.round(n * 100) / 100

/**
 * GET /admin/dashboards/pm?month=YYYY-MM — the PM dashboard: clients and projects the caller manages
 * (all for org-wide viewers) with hours vs allocation, open/overdue work, money totals, alerts.
 * Money is computed only where the caller may see project totals; never per-person cost.
 */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  try {
    const scope = req.scope
    const ctx = await loadFinanceContext(scope)
    const month = typeof req.query.month === "string" && MONTH_RE.test(req.query.month) ? req.query.month : ctx.today.slice(0, 7)
    const projects = await pmProjects(req)
    if (!projects) return res.json({ can_view: false })

    const ids = projects.map((p) => p.id as string)
    const viewAll = can(req, PERMISSIONS.FINANCE_VIEW_ALL)
    const managed = viewAll || !can(req, PERMISSIONS.FINANCE_VIEW_PROJECT_TOTALS) ? new Set<string>() : await managedProjectIds(req, projects)
    const moneyFor = (p: any) => viewAll || managed.has(p.id)

    const finance = scope.resolve("financeModuleService") as any
    const [fin, done, alertRows, workspaces, profiles] = await Promise.all([
      loadProjectsFinance(scope, projects, month, moneyFor, ctx),
      doneStatusKeys(scope, ids),
      ids.length ? finance.listFinanceAlertLogs({ project_id: { $in: ids }, period_key: { $in: [month, "total"] } }, { limit: 100000 }) : [],
      (scope.resolve("workspaceModuleService") as any).listWorkspaces({ id: [...new Set(projects.map((p) => p.workspace_id))] }, { limit: 100000 }),
      (scope.resolve("clientModuleService") as any).listClients({ workspace_id: [...new Set(projects.map((p) => p.workspace_id))] }, { limit: 100000 }),
    ])
    const [counts, overdueIssues] = await Promise.all([
      issueCounts(scope, ids, ctx.today, done),
      openIssuesDueBy(scope, ids, addDays(ctx.today, -1), done),
    ])

    const memberIds = new Set<string>()
    for (const f of fin.values()) for (const m of f.hours.members) memberIds.add(m.user_id)
    for (const a of alertRows as any[]) if (a.user_id) memberIds.add(a.user_id)
    const users: Map<string, any> = memberIds.size ? await (scope.resolve("userModuleService") as any).listUsersByIds([...memberIds], { includeInactive: true }) : new Map()
    const wsById = new Map((workspaces as any[]).map((w) => [w.id, w]))
    const profileByWs = new Map((profiles as any[]).map((c) => [c.workspace_id, c]))
    const projectById = new Map(projects.map((p) => [p.id, p]))

    const rows = projects.map((p) => {
      const f = fin.get(p.id)
      const h = f.hours
      const money = f.money
        ? {
            revenue: f.money.revenue, actual_cost: f.money.actual_cost, expenses: f.money.expenses,
            profit: f.money.profit, margin_pct: f.money.margin_pct, budget_used_pct: f.money.budget_used_pct,
          }
        : null
      const warnBudget = f.budget?.alert_threshold_pct ?? 80
      const hoursPct: number | null = h.pct
      const budgetPct: number | null = money?.budget_used_pct ?? null
      return {
        id: p.id,
        name: p.name,
        identifier: p.identifier,
        workspace_id: p.workspace_id,
        workspace_slug: wsById.get(p.workspace_id)?.slug ?? null,
        project_type: p.project_type ?? null,
        hours: { used: h.used, allocated: h.allocated, pct: hoursPct, period: h.period },
        hours_month: f.logged.month,
        hours_total: f.logged.total,
        members: (h.members as any[])
          .filter((m) => m.used > 0 || m.limit)
          .map((m) => ({ user_id: m.user_id, name: fullName(users.get(m.user_id)), hours: m.used, limit: m.limit, pct: m.pct }))
          .sort((a, b) => b.hours - a.hours),
        ...counts.get(p.id)!,
        money,
        // Retainers are measured per month; fixed and T&M money is the whole contract so far
        money_period: (h.period.key === "total" ? "lifetime" : "month") as "lifetime" | "month",
        currency: f.budget?.currency ?? null,
        near_exhaustion: (hoursPct ?? 0) >= HOURS_WARN_PCT || (budgetPct ?? 0) >= warnBudget,
        exhausted: (hoursPct ?? 0) >= 100 || (budgetPct ?? 0) >= 100,
      }
    })

    // Per client (= workspace)
    const byWs = new Map<string, typeof rows>()
    for (const r of rows) byWs.set(r.workspace_id, [...(byWs.get(r.workspace_id) ?? []), r])
    const clients = [...byWs].map(([wsId, rs]) => {
      const withAlloc = rs.filter((r) => r.hours.allocated != null)
      const sum = (xs: typeof rs, f: (r: (typeof rs)[number]) => number | null | undefined) => round(xs.reduce((s, r) => s + (f(r) ?? 0), 0))
      // Never add a retainer's month to a fixed project's lifetime: one total per period kind
      const moneyOf = (xs: typeof rs) => {
        if (!xs.length) return null
        const revenue = xs.some((r) => r.money!.revenue != null) ? sum(xs, (r) => r.money!.revenue) : null
        const cost = sum(xs, (r) => r.money!.actual_cost)
        const profit = revenue == null ? null : round(revenue - cost)
        return {
          revenue, actual_cost: cost, expenses: sum(xs, (r) => r.money!.expenses), profit,
          margin_pct: revenue && profit != null ? Math.round((profit / revenue) * 1000) / 10 : null,
        }
      }
      const withMoney = rs.filter((r) => r.money)
      return {
        workspace_id: wsId,
        workspace_slug: wsById.get(wsId)?.slug ?? null,
        name: wsById.get(wsId)?.name ?? "Unknown client",
        engagement: profileByWs.get(wsId)?.engagement ?? null,
        projects: rs.length,
        hours_month: sum(rs, (r) => r.hours_month),
        hours_total: sum(rs, (r) => r.hours_total),
        hours_used: sum(withAlloc, (r) => r.hours.used),
        hours_allocated: withAlloc.length ? sum(withAlloc, (r) => r.hours.allocated) : null,
        open: sum(rs, (r) => r.open),
        overdue: sum(rs, (r) => r.overdue),
        money: moneyOf(withMoney.filter((r) => r.money_period === "month")),
        money_lifetime: moneyOf(withMoney.filter((r) => r.money_period === "lifetime")),
        near_exhaustion: rs.some((r) => r.near_exhaustion),
      }
    }).sort((a, b) => Number(b.near_exhaustion) - Number(a.near_exhaustion) || a.name.localeCompare(b.name))

    // Highest level per (kind, project, user)
    const top = new Map<string, any>()
    for (const a of alertRows as any[]) {
      const k = `${a.kind}:${a.project_id}:${a.user_id ?? ""}`
      if (!top.has(k) || top.get(k).level < a.level) top.set(k, a)
    }
    const alerts = [...top.values()].map((a) => {
      const p = projectById.get(a.project_id)
      const what = a.kind === "member_hours" ? `Hours limit for ${fullName(users.get(a.user_id))}` : KIND_LABEL[a.kind] ?? a.kind
      return {
        kind: a.kind, level: a.level, period_key: a.period_key, created_at: a.created_at,
        project_id: a.project_id, project_name: p?.name ?? null, project_identifier: p?.identifier ?? null,
        workspace_slug: wsById.get(p?.workspace_id)?.slug ?? null,
        label: `${what} ${a.level >= 100 ? "used up" : `at ${a.level}%`}`,
      }
    }).sort((a, b) => b.level - a.level || String(b.created_at).localeCompare(String(a.created_at)))

    const currencies = [...new Set(rows.map((r) => r.currency).filter(Boolean))]
    res.json({
      can_view: true,
      month,
      today: ctx.today,
      currency: currencies[0] ?? "INR",
      shows_money: rows.some((r) => r.money),
      clients,
      // Flagged first, so they are not buried among dozens of projects
      projects: rows.sort((a, b) => Number(b.exhausted) - Number(a.exhausted) || Number(b.near_exhaustion) - Number(a.near_exhaustion)),
      alerts,
      overdue_issues: overdueIssues.slice(0, 20).map((i) => issueRow(i, projectById.get(i.project_id), wsById.get(i.workspace_id))),
      overdue_total: overdueIssues.length,
    })
  } catch (err) {
    next(err)
  }
}
