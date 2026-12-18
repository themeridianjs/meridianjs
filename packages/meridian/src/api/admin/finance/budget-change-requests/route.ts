import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { toChangeRequestDto } from "../../../utils/project-finance.js"

const STATUSES = ["pending", "approved", "rejected"]

/** GET /admin/finance/budget-change-requests?status=pending — Management's approval queue across projects. */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.FINANCE_MANAGE)(req, res, async () => {
    try {
      const status = typeof req.query.status === "string" ? req.query.status : "pending"
      if (status !== "all" && !STATUSES.includes(status)) {
        res.status(400).json({ error: { message: "status must be pending, approved, rejected or all" } })
        return
      }
      const rows: any[] = await (req.scope.resolve("financeModuleService") as any)
        .listBudgetChangeRequests(status === "all" ? {} : { status }, { orderBy: { created_at: "DESC" }, limit: 500 })
      const projectIds = [...new Set(rows.map((r) => r.project_id))]
      const projects: any[] = projectIds.length
        ? await (req.scope.resolve("projectModuleService") as any).listProjects({ id: { $in: projectIds } })
        : []
      const byId = new Map(projects.map((p) => [p.id, p]))
      res.json({
        requests: rows.map((r) => {
          const p = byId.get(r.project_id)
          return { ...toChangeRequestDto(r), project_name: p?.name ?? null, project_identifier: p?.identifier ?? null, workspace_id: p?.workspace_id ?? null }
        }),
      })
    } catch (err) {
      next(err)
    }
  })
}
