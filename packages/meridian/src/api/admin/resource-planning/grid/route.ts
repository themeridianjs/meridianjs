import type { Response, NextFunction } from "express"
import { z } from "zod"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { addDays, mondayOf, weekStarts } from "@meridianjs/allocation"
import { attendanceContext } from "../../../utils/attendance.js"
import { allocatableProjectIds, peopleLoad, toAllocationDto, visibleProjectIds } from "../../../utils/resource-planning.js"
import { zodMessage } from "../../../utils/client-schemas.js"

const MAX_WEEKS = 26
const DEFAULT_WEEKS = 8
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
const querySchema = z.object({
  from: DATE.optional(),
  to: DATE.optional(),
  department: z.string().trim().max(100).optional(),
  project_id: z.string().optional(),
  /** The client: a workspace is the client */
  workspace_id: z.string().optional(),
})

/**
 * GET /admin/resource-planning/grid — people × weeks with capacity, allocated hours and load %.
 * Capacity = working days (calendar, holidays) minus approved leave, × hours per day.
 * Loads count every allocation; the allocation list only shows projects the caller can see.
 */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.RESOURCE_VIEW)(req, res, async () => {
    try {
      const parsed = querySchema.safeParse(req.query)
      if (!parsed.success) return res.status(400).json({ error: { message: zodMessage(parsed.error) } })
      const q = parsed.data
      const ctx = await attendanceContext(req.scope)
      const first = mondayOf(q.from ?? ctx.today)
      const weeks = weekStarts(first, q.to ?? addDays(first, DEFAULT_WEEKS * 7 - 1))
      if (weeks.length > MAX_WEEKS) return res.status(400).json({ error: { message: `At most ${MAX_WEEKS} weeks at a time` } })
      const from = weeks[0]
      const to = addDays(weeks[weeks.length - 1], 6)

      const projectSvc = req.scope.resolve("projectModuleService") as any
      const [load, visible] = await Promise.all([peopleLoad(req.scope, weeks, ctx), visibleProjectIds(req)])
      const { users, allocations, allocsByUser } = load

      // Projects for the filter and the allocation form: everything the caller can see, active only.
      const projectFilter: Record<string, unknown> = { status: "active" }
      if (visible) projectFilter.id = { $in: [...visible] }
      const visibleProjects: any[] = visible && !visible.size ? [] : await projectSvc.listProjects(projectFilter, { orderBy: { name: "ASC" } })
      const projectById = new Map(visibleProjects.map((p) => [p.id, p]))
      // Archived projects can still hold allocations in range; fetch those the caller may see.
      const missing = [...new Set(allocations.map((a) => a.project_id))]
        .filter((id) => !projectById.has(id) && (!visible || visible.has(id)))
      if (missing.length) for (const p of await projectSvc.listProjects({ id: { $in: missing } })) projectById.set(p.id, p)
      const editable = await allocatableProjectIds(req, [...projectById.values()])

      const matchesFilters = (u: any) => {
        if (q.department && (u.department ?? "") !== q.department) return false
        if (!q.project_id && !q.workspace_id) return true
        return (allocsByUser.get(u.id) ?? []).some((a) => {
          if (q.project_id && a.project_id !== q.project_id) return false
          if (q.workspace_id && projectById.get(a.project_id)?.workspace_id !== q.workspace_id) return false
          return true
        })
      }

      const people = users.filter(matchesFilters).map((u) => {
        const mine = allocsByUser.get(u.id) ?? []
        return {
          user_id: u.id,
          name: [u.first_name, u.last_name].filter(Boolean).join(" ") || u.email,
          avatar_url: u.avatar_url ?? null,
          designation: u.designation ?? null,
          department: u.department ?? null,
          weeks: load.weeksOf(u.id),
          allocations: mine
            .filter((a) => !visible || visible.has(a.project_id))
            .map((a) => ({ ...toAllocationDto(a), project_name: projectById.get(a.project_id)?.name ?? null, editable: editable.has(a.project_id) })),
        }
      })

      const departments = [...new Set(users.map((u) => u.department).filter(Boolean))].sort()
      res.json({
        from,
        to,
        weeks,
        hours_per_day: ctx.hoursPerDay,
        people,
        departments,
        projects: visibleProjects.map((p) => ({ id: p.id, name: p.name, identifier: p.identifier, workspace_id: p.workspace_id, can_allocate: editable.has(p.id) })),
      })
    } catch (err) {
      next(err)
    }
  })
}
