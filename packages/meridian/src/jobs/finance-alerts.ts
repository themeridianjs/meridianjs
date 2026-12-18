import { PERMISSIONS, type MeridianContainer, type ScheduledJobConfig } from "@meridianjs/types"
import { levelsCrossed } from "@meridianjs/finance"
import { sseManager } from "@meridianjs/framework"
import { financeManagerIds, loadFinanceContext, loadProjectsFinance } from "../api/utils/project-finance.js"
import { buildEmail, buildProjectUrl, userDisplayName } from "../subscribers/_email-helper.js"

const HOURS_WARN_PCT = 80

interface Alert {
  kind: "project_hours" | "member_hours" | "budget"
  user_id?: string
  level: number
  period_key: string
  /** Which limit, e.g. "Project hours" or "Hours limit for Asha" */
  limitLabel: string
  detail: string
  recipients: string[]
  /** Recorded as reached but not sent (a higher level was crossed in the same run) */
  silent?: boolean
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!))
const periodLabel = (key: string) =>
  key === "total"
    ? "Whole project"
    : new Date(`${key}-01T00:00:00Z`).toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })

/**
 * Hourly: project hours, per-member hours limits and budget used, at the warning level and 100%.
 * Each alert is recorded in finance_alert_log first, so it is sent once per level per period.
 * In-app always; email only when FINANCE_ALERT_EMAILS=1 (keeps local copies of prod data quiet).
 */
export default async function fn(container: MeridianContainer): Promise<void> {
  const logger = container.resolve("logger") as any
  const finance = container.resolve("financeModuleService") as any
  const projectSvc = container.resolve("projectModuleService") as any
  const userSvc = container.resolve("userModuleService") as any
  const notif = container.resolve("notificationModuleService") as any
  const sendEmails = process.env.FINANCE_ALERT_EMAILS === "1"

  const ctx = await loadFinanceContext(container)
  const month = ctx.today.slice(0, 7)
  const budgets: any[] = await finance.listProjectBudgets({}, { limit: 100000 })
  const budgetBy = new Map(budgets.map((b) => [b.project_id, b]))
  const limits: any[] = await finance.listProjectHoursLimits({}, { limit: 100000 })
  const withLimits = new Set(limits.map((l) => l.project_id))

  const projects: any[] = (await projectSvc.listProjects({ status: "active" }, { limit: 100000 }))
    .filter((p: any) => p.monthly_hours || p.total_hours || budgetBy.has(p.id) || withLimits.has(p.id))

  // Loaded once per run (no per-project queries)
  const users: any[] = await userSvc.listUsers({ is_active: true }, { limit: 100000 })
  const active = new Map(users.map((u) => [u.id as string, u]))
  const rolePerms = new Map(((await (container.resolve("appRoleModuleService") as any).listAppRoles({}, { limit: 1000 })) as any[])
    .map((r) => [r.id as string, (r.permissions ?? []) as string[]]))
  const seesTotals = (userId: string | null | undefined) => {
    const u = userId ? active.get(userId) : null
    if (!u) return false
    const perms = u.app_role_id ? rolePerms.get(u.app_role_id) ?? [] : []
    return u.role === "super-admin" || perms.includes(PERMISSIONS.FINANCE_VIEW_PROJECT_TOTALS) || perms.includes(PERMISSIONS.FINANCE_VIEW_ALL)
  }
  const workspaces = new Map(((await (container.resolve("workspaceModuleService") as any).listWorkspaces({}, { limit: 100000 })) as any[])
    .map((w) => [w.id as string, w]))
  const finances = await loadProjectsFinance(container, projects, month, (p) => budgetBy.has(p.id), ctx)
  /** One alert per crossed level; only the highest is sent, lower ones are just recorded (no double email). */
  const perLevel = (levels: number[], make: (level: number) => Omit<Alert, "level" | "silent">): Alert[] =>
    levels.map((level, i) => ({ ...make(level), level, silent: i < levels.length - 1 }))

  let managers: string[] | null = null
  let sent = 0

  for (const project of projects) {
    try {
      const budget = budgetBy.get(project.id)
      const data: any = finances.get(project.id)
      const h = data.hours
      const key: string = h.period.key
      const hoursTeam = [project.manager_id, project.executive_id].filter(Boolean) as string[]
      const alerts: Alert[] = []

      alerts.push(...perLevel(levelsCrossed(h.pct, HOURS_WARN_PCT), () => ({
        kind: "project_hours", period_key: key, recipients: hoursTeam,
        limitLabel: "Project hours",
        detail: `${h.used} of ${h.allocated} hours used (${h.pct}%)`,
      })))
      for (const m of h.members as any[]) {
        const name = active.get(m.user_id) ? userDisplayName(active.get(m.user_id)) : "A team member"
        alerts.push(...perLevel(levelsCrossed(m.pct, HOURS_WARN_PCT), () => ({
          kind: "member_hours", user_id: m.user_id, period_key: key, recipients: hoursTeam,
          limitLabel: `Hours limit for ${name}`,
          detail: `${m.used} of ${m.limit} hours used (${m.pct}%)`,
        })))
      }
      if (budget && data.money) {
        managers ??= await financeManagerIds(container)
        const warn = budget.alert_threshold_pct ?? 80
        // The project manager gets money figures only if their role may see project totals
        const recipients = [...new Set([seesTotals(project.manager_id) ? project.manager_id : null, ...managers].filter(Boolean) as string[])]
        alerts.push(...perLevel(levelsCrossed(data.money.budget_used_pct, warn), () => ({
          kind: "budget", period_key: key, recipients,
          limitLabel: "Budget",
          detail: `${data.money.budget_used_pct}% of the budget used (cost ${data.money.actual_cost} of ${data.money.budget} ${budget.currency ?? "INR"})`,
        })))
      }
      if (!alerts.length) continue

      const client = workspaces.get(project.workspace_id)?.name ?? "—"
      for (const a of alerts) {
        if (!a.recipients.length) continue
        const fresh = await finance.recordAlert({ kind: a.kind, project_id: project.id, user_id: a.user_id, level: a.level, period_key: a.period_key })
        if (!fresh || a.silent) continue
        sent++
        const reached = a.level >= 100 ? "used up" : `at ${a.level}%`
        const message = `${a.limitLabel} ${reached} on "${project.name}" (${periodLabel(a.period_key)}): ${a.detail}`
        for (const user_id of a.recipients) {
          if (!active.has(user_id)) continue
          await notif.createNotification({
            user_id,
            entity_type: "project",
            entity_id: project.id,
            action: "finance_alert",
            message,
            workspace_id: project.workspace_id,
            metadata: { project_id: project.id, kind: a.kind, level: a.level, period_key: a.period_key },
          })
        }
        sseManager.broadcast(project.workspace_id, "notification.created", {})

        if (!sendEmails) continue
        try {
          const emailService = container.resolve("emailService") as any
          const config = container.resolve("config") as any
          const appUrl: string = config?.appUrl ?? process.env.APP_URL ?? "http://localhost:9001"
          const url = await buildProjectUrl(container, appUrl, project.id, project.workspace_id)
          const subject = `${a.limitLabel} ${reached}: ${project.name}`
          const rows: [string, string][] = [
            ["Project", project.name], ["Client", client], ["Limit", a.limitLabel],
            ["Used vs allocated", a.detail], ["Period", periodLabel(a.period_key)],
          ]
          for (const user_id of a.recipients) {
            const u = active.get(user_id)
            if (!u?.email) continue
            await emailService.send({
              to: u.email,
              subject,
              text: `${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nOpen the project: ${url}`,
              html: buildEmail({
                preheader: message,
                heading: esc(subject),
                body: rows.map(([k, v]) => `<strong>${esc(k)}:</strong> ${esc(v)}`).join("<br>"),
                ctaText: "Open project",
                ctaUrl: url,
              }),
            })
          }
        } catch (err) {
          logger.error(`[job:finance-alerts] email for ${project.identifier}: ${err instanceof Error ? err.message : String(err)}`)
        }
      }
    } catch (err) {
      logger.error(`[job:finance-alerts] ${project.identifier}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  logger.info(`[job:finance-alerts] Checked ${projects.length} project(s), ${sent} new alert(s)${sendEmails ? "" : " (emails off)"}`)
}

export const config: ScheduledJobConfig = {
  name: "finance-alerts",
  schedule: "0 * * * *", // hourly
}
