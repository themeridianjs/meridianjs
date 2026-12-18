import type { Response, NextFunction } from "express"
import { can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { hoursLimitsSchema, requireProjectFinance } from "../../../../utils/project-finance.js"
import { zodMessage } from "../../../../utils/resource-planning.js"

const toDto = (l: any) => ({ user_id: l.user_id, hours: l.hours })

/** GET /admin/projects/:id/hours-limits — anyone with project access (hours only, no money). */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  try {
    const found = await requireProjectFinance(req, res)
    if (!found) return
    const rows = await (req.scope.resolve("financeModuleService") as any).listProjectHoursLimits({ project_id: found.project.id })
    res.json({ limits: (rows as any[]).map(toDto) })
  } catch (err) {
    next(err)
  }
}

/**
 * PUT /admin/projects/:id/hours-limits — replaces the list. `finance:manage`, or the project's
 * manager with `resource:allocate`.
 */
export const PUT = async (req: any, res: Response, next: NextFunction) => {
  try {
    const found = await requireProjectFinance(req, res)
    if (!found) return
    if (!can(req, PERMISSIONS.FINANCE_MANAGE) && !(found.access.manages && can(req, PERMISSIONS.RESOURCE_ALLOCATE))) {
      res.status(403).json({ error: { message: "Only the project's manager or Management can set hours limits" } })
      return
    }
    const parsed = hoursLimitsSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({ error: { message: zodMessage(parsed.error) } })
      return
    }
    const ids = [...new Set(parsed.data.limits.map((l) => l.user_id))]
    if (ids.length !== parsed.data.limits.length) {
      res.status(400).json({ error: { message: "Each person can have one limit" } })
      return
    }
    const active = await (req.scope.resolve("userModuleService") as any).listUsersByIds(ids)
    const unknown = ids.filter((id) => !active.has(id))
    if (unknown.length) {
      res.status(400).json({ error: { message: `Unknown or inactive users: ${unknown.join(", ")}` } })
      return
    }
    const rows = await (req.scope.resolve("financeModuleService") as any).replaceHoursLimits(found.project.id, parsed.data.limits)
    res.json({ limits: (rows as any[]).map(toDto) })
  } catch (err) {
    next(err)
  }
}
