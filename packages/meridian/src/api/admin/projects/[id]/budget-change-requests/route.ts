import type { Response, NextFunction } from "express"
import { can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { sseManager } from "@meridianjs/framework"
import { changeRequestSchema, financeManagerIds, requireProjectFinance, toChangeRequestDto } from "../../../../utils/project-finance.js"
import { zodMessage } from "../../../../utils/resource-planning.js"

/** GET /admin/projects/:id/budget-change-requests — finance viewers of the project, newest first. */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  try {
    const found = await requireProjectFinance(req, res, "money")
    if (!found) return
    const rows = await (req.scope.resolve("financeModuleService") as any)
      .listBudgetChangeRequests({ project_id: found.project.id }, { orderBy: { created_at: "DESC" } })
    res.json({ requests: (rows as any[]).map(toChangeRequestDto) })
  } catch (err) {
    next(err)
  }
}

/**
 * POST /admin/projects/:id/budget-change-requests — the project's manager (`finance:request_budget_change`)
 * or Management raises a request; Management is notified.
 */
export const POST = async (req: any, res: Response, next: NextFunction) => {
  try {
    const found = await requireProjectFinance(req, res, "money")
    if (!found) return
    const { project, access } = found
    if (!can(req, PERMISSIONS.FINANCE_MANAGE) && !(access.manages && can(req, PERMISSIONS.FINANCE_REQUEST_BUDGET_CHANGE))) {
      res.status(403).json({ error: { message: "Only the project's manager can request a budget change" } })
      return
    }
    const parsed = changeRequestSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({ error: { message: zodMessage(parsed.error) } })
      return
    }
    const finance = req.scope.resolve("financeModuleService") as any
    const budget = await finance.getBudget(project.id)
    if (!budget) {
      res.status(400).json({ error: { message: "This project has no budget yet" } })
      return
    }
    const [pending] = await finance.listBudgetChangeRequests({ project_id: project.id, status: "pending" }, { limit: 1 })
    if (pending) {
      res.status(409).json({ error: { message: "A request for this project is already waiting for approval" } })
      return
    }
    const row = await finance.createBudgetChangeRequest({
      project_id: project.id,
      requested_by: req.user.id,
      current_amount: budget.amount ?? null,
      requested_amount: parsed.data.requested_amount,
      reason: parsed.data.reason,
    })

    try {
      const notif = req.scope.resolve("notificationModuleService") as any
      const recipients = (await financeManagerIds(req.scope)).filter((id) => id !== req.user.id)
      for (const user_id of recipients) {
        await notif.createNotification({
          user_id,
          entity_type: "project",
          entity_id: project.id,
          action: "budget_change_requested",
          message: `Budget change requested on "${project.name}": ${budget.amount ?? 0} → ${parsed.data.requested_amount}`,
          workspace_id: project.workspace_id,
          metadata: { project_id: project.id, request_id: row.id },
        })
      }
      if (recipients.length) sseManager.broadcast(project.workspace_id, "notification.created", {})
    } catch (err) {
      ;(req.scope.resolve("logger") as any).error(`[finance] change-request notification: ${err instanceof Error ? err.message : String(err)}`)
    }

    res.status(201).json({ request: toChangeRequestDto(row) })
  } catch (err) {
    next(err)
  }
}
