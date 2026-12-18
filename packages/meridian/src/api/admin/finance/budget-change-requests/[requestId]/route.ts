import type { Response, NextFunction } from "express"
import { z } from "zod"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { sseManager } from "@meridianjs/framework"
import { toChangeRequestDto } from "../../../../utils/project-finance.js"
import { zodMessage } from "../../../../utils/resource-planning.js"

const decisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  note: z.string().trim().max(2000).nullable().optional(),
})

/** POST /admin/finance/budget-change-requests/:requestId — approve (updates the budget) or reject. */
export const POST = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.FINANCE_MANAGE)(req, res, async () => {
    try {
      const parsed = decisionSchema.safeParse(req.body)
      if (!parsed.success) {
        res.status(400).json({ error: { message: zodMessage(parsed.error) } })
        return
      }
      const finance = req.scope.resolve("financeModuleService") as any
      const request = await finance.retrieveBudgetChangeRequest(req.params.requestId).catch(() => null)
      if (!request) {
        res.status(404).json({ error: { message: "Request not found" } })
        return
      }
      if (request.status !== "pending") {
        res.status(409).json({ error: { message: `This request was already ${request.status}` } })
        return
      }
      const { decision, note } = parsed.data
      const budget = decision === "approved" ? await finance.getBudget(request.project_id) : null
      if (decision === "approved" && !budget) {
        res.status(409).json({ error: { message: "The project's budget no longer exists" } })
        return
      }
      // Claim the request first (only one concurrent decision wins), then touch the budget
      const decisionPatch = { status: decision, decided_by: req.user.id, decided_at: new Date(), decision_note: note ?? null }
      const won = await finance.decideChangeRequest(request.id, decisionPatch)
      if (!won) {
        res.status(409).json({ error: { message: "This request was already decided" } })
        return
      }
      if (budget) await finance.updateProjectBudget(budget.id, { amount: request.requested_amount })
      const updated = { ...request, ...decisionPatch } // the row was written natively, not via this entity

      try {
        const project = await (req.scope.resolve("projectModuleService") as any).retrieveProject(request.project_id)
        if (request.requested_by !== req.user.id) {
          await (req.scope.resolve("notificationModuleService") as any).createNotification({
            user_id: request.requested_by,
            entity_type: "project",
            entity_id: project.id,
            action: `budget_change_${decision}`,
            message: `Your budget change on "${project.name}" was ${decision}${note ? `: ${note}` : ""}`,
            workspace_id: project.workspace_id,
            metadata: { project_id: project.id, request_id: request.id },
          })
          sseManager.broadcast(project.workspace_id, "notification.created", {})
        }
      } catch (err) {
        ;(req.scope.resolve("logger") as any).error(`[finance] decision notification: ${err instanceof Error ? err.message : String(err)}`)
      }

      res.json({ request: toChangeRequestDto(updated) })
    } catch (err) {
      next(err)
    }
  })
}
