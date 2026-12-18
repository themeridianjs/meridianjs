import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import {
  allocationFields, allocationSchema, requireAllocatableProject, toAllocationDto,
} from "../../../../utils/resource-planning.js"
import { zodMessage } from "../../../../utils/client-schemas.js"

/** Loads the allocation and checks the caller may change it (manager of its project or admin). */
async function loadEditable(req: any, res: Response): Promise<any | null> {
  const svc = req.scope.resolve("allocationModuleService") as any
  const existing = await svc.retrieveResourceAllocation(req.params.id).catch(() => null)
  if (!existing) {
    res.status(404).json({ error: { message: "Allocation not found" } })
    return null
  }
  return (await requireAllocatableProject(req, res, existing.project_id)) ? existing : null
}

/** PUT /admin/resource-planning/allocations/:id — change dates, hours, note, or move to another project. */
export const PUT = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.RESOURCE_ALLOCATE)(req, res, async () => {
    try {
      const patch = allocationFields.omit({ user_id: true }).partial().safeParse(req.body)
      if (!patch.success) return res.status(400).json({ error: { message: zodMessage(patch.error) } })
      const existing = await loadEditable(req, res)
      if (!existing) return
      const merged = allocationSchema.safeParse({ ...toAllocationDto(existing), ...patch.data })
      if (!merged.success) return res.status(400).json({ error: { message: zodMessage(merged.error) } })
      if (merged.data.project_id !== existing.project_id && !(await requireAllocatableProject(req, res, merged.data.project_id))) return
      const { user_id: _keep, ...changes } = merged.data
      const updated = await (req.scope.resolve("allocationModuleService") as any).updateResourceAllocation(existing.id, {
        ...changes,
        note: changes.note || null,
      })
      res.json({ allocation: toAllocationDto(updated) })
    } catch (err) {
      next(err)
    }
  })
}

/** DELETE /admin/resource-planning/allocations/:id */
export const DELETE = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.RESOURCE_ALLOCATE)(req, res, async () => {
    try {
      const existing = await loadEditable(req, res)
      if (!existing) return
      await (req.scope.resolve("allocationModuleService") as any).deleteResourceAllocation(existing.id)
      res.json({ id: existing.id, deleted: true })
    } catch (err) {
      next(err)
    }
  })
}
