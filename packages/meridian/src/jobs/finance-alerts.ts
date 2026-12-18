import type { MeridianContainer, ScheduledJobConfig } from "@meridianjs/types"
import { levelsCrossed } from "@meridianjs/finance"
import { sseManager } from "@meridianjs/framework"
import { financeManagerIds, loadFinanceContext, loadProjectFinance } from "../api/utils/project-finance.js"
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

  let managers: string[] | null = null
  let sent = 0

  for (const project of projects) {
    try {
      const budget = budgetBy.get(project.id)
      const data: any = await loadProjectFinance(container, project, month, { money: !!budget, costLines: false, ctx })
      const h = data.hours
      const key: string = h.period.key
      const hoursTeam = [project.manager_id, project.executive_id].filter(Boolean) as string[]
      const alerts: Alert[] = []

      for (const level of levelsCrossed(h.pct, HOURS_WARN_PCT)) {
        alerts.push({
          kind: "project_hours", level, period_key: key, recipients: hoursTeam,
          limitLabel: "Project hours",
          detail: `${h.used} of ${h.allocated} hours used (${h.pct}%)`,
        })
      }
      const memberIds = (h.members as any[]).filter((m) => m.limit).map((m) => m.user_id)
      const names = memberIds.length ? await userSvc.listUsersByIds(memberIds) : new Map()
      for (const m of h.members as any[]) {
        for (const level of levelsCrossed(m.pct, HOURS_WARN_PCT)) {
          const name = names.get(m.user_id) ? userDisplayName(names.get(m.user_id)) : "A team member"
          alerts.push({
            kind: "member_hours", user_id: m.user_id, level, period_key: key, recipients: hoursTeam,
            limitLabel: `Hours limit for ${name}`,
            detail: `${m.used} of ${m.limit} hours used (${m.pct}%)`,
          })
        }
      }
      if (budget && data.money) {
        managers ??= await financeManagerIds(container)
        const warn = budget.alert_threshold_pct ?? 80
        for (const level of levelsCrossed(data.money.budget_used_pct, warn)) {
          alerts.push({
            kind: "budget", level, period_key: key,
            recipients: [...new Set([project.manager_id, ...managers].filter(Boolean) as string[])],
            limitLabel: "Budget",
            detail: `${data.money.budget_used_pct}% of the budget used (cost ${data.money.actual_cost} of ${data.money.budget} ${budget.currency ?? "INR"})`,
          })
        }
      }
      if (!alerts.length) continue

      const workspace = await (container.resolve("workspaceModuleService") as any).retrieveWorkspace(project.workspace_id).catch(() => null)
      const client = workspace?.name ?? "—"
      for (const a of alerts) {
        if (!a.recipients.length) continue
        const fresh = await finance.recordAlert({ kind: a.kind, project_id: project.id, user_id: a.user_id, level: a.level, period_key: a.period_key })
        if (!fresh) continue
        sent++
        const reached = a.level >= 100 ? "used up" : `at ${a.level}%`
        const message = `${a.limitLabel} ${reached} on "${project.name}" (${periodLabel(a.period_key)}): ${a.detail}`
        const active = await userSvc.listUsersByIds(a.recipients)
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
