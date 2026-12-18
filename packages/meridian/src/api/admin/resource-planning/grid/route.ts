import type { Response, NextFunction } from "express"
import { z } from "zod"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { addDays, allocatedHours, mondayOf, weekCapacity, weekStarts } from "@meridianjs/allocation"
import { attendanceContext } from "../../../utils/attendance.js"
import { allocatableProjectIds, toAllocationDto, visibleProjectIds, zodMessage } from "../../../utils/resource-planning.js"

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

      const userSvc = req.scope.resolve("userModuleService") as any
      const projectSvc = req.scope.resolve("projectModuleService") as any
      const [users, allocations, leaveRows, visible] = await Promise.all([
        userSvc.listUsers({ is_active: true }, { orderBy: { first_name: "ASC" } }),
        (req.scope.resolve("allocationModuleService") as any).listOverlapping(from, to),
        (req.scope.resolve("attendanceModuleService") as any).listAttendances({
          date: { $gte: from, $lte: to },
          status: { $in: ["leave", "half_day_leave"] },
        }),
        visibleProjectIds(req),
      ]) as [any[], any[], any[], Set<string> | null]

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

      const leaveByUser = new Map<string, Map<string, number>>()
      for (const r of leaveRows) {
        const m = leaveByUser.get(r.user_id) ?? new Map<string, number>()
        m.set(r.date, r.status === "leave" ? 1 : 0.5)
        leaveByUser.set(r.user_id, m)
      }
      const allocsByUser = new Map<string, any[]>()
      for (const a of allocations) allocsByUser.set(a.user_id, [...(allocsByUser.get(a.user_id) ?? []), a])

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
        const leave = leaveByUser.get(u.id)
        return {
          user_id: u.id,
          name: [u.first_name, u.last_name].filter(Boolean).join(" ") || u.email,
          avatar_url: u.avatar_url ?? null,
          designation: u.designation ?? null,
          department: u.department ?? null,
          weeks: weeks.map((w) => {
            const capacity = weekCapacity(w, ctx.isWorking, ctx.hoursPerDay, leave)
            const allocated = Math.round(mine.reduce((s, a) => s + allocatedHours(a, w, ctx.isWorking), 0) * 100) / 100
            return { week: w, capacity, allocated, load_pct: capacity > 0 ? Math.round((allocated / capacity) * 100) : null }
          }),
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
