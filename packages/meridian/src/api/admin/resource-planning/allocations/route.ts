import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { allocationSchema, requireAllocatableProject, toAllocationDto } from "../../../utils/resource-planning.js"
import { zodMessage } from "../../../utils/client-schemas.js"

/** POST /admin/resource-planning/allocations — book a person on a project (hours per week) for a period. */
export const POST = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.RESOURCE_ALLOCATE)(req, res, async () => {
    try {
      const parsed = allocationSchema.safeParse(req.body)
      if (!parsed.success) return res.status(400).json({ error: { message: zodMessage(parsed.error) } })
      const data = parsed.data
      if (!(await requireAllocatableProject(req, res, data.project_id))) return
      const user = await (req.scope.resolve("userModuleService") as any).retrieveUser(data.user_id).catch(() => null)
      if (!user?.is_active) return res.status(400).json({ error: { message: "User not found or deactivated" } })
      const created = await (req.scope.resolve("allocationModuleService") as any).createResourceAllocation({
        ...data,
        note: data.note || null,
        created_by: req.user?.id ?? null,
      })
      res.status(201).json({ allocation: toAllocationDto(created) })
    } catch (err) {
      next(err)
    }
  })
}
