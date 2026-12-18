import { z } from "zod"
import { can } from "@meridianjs/auth"
import { PERMISSIONS, PROJECT_ROLES } from "@meridianjs/types"
import { addDays, allocatedHours, weekCapacity } from "@meridianjs/allocation"
import { isGlobalAdmin } from "./project-access.js"

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")

export const allocationFields = z.object({
  user_id: z.string().min(1),
  project_id: z.string().min(1),
  start_date: DATE,
  end_date: DATE,
  hours_per_week: z.number().int("Whole hours only").positive().max(168),
  note: z.string().trim().max(500).nullable().optional(),
})

export const allocationSchema = allocationFields.refine((d) => d.end_date >= d.start_date, {
  message: "end_date must be on or after start_date",
  path: ["end_date"],
})

/** Project ids the caller may see allocations on; null = all (org-wide admins). */
export async function visibleProjectIds(req: any): Promise<Set<string> | null> {
  if (isGlobalAdmin(req)) return null
  const teamIds = await (req.scope.resolve("teamMemberModuleService") as any).getUserTeamIds(req.user?.id)
  const ids = await (req.scope.resolve("projectMemberModuleService") as any).getAccessibleProjectIds(req.user?.id, teamIds)
  return new Set(ids as string[])
}

/** Of `projects`, the ids the caller may allocate on: org-wide admins, or the project's manager. */
export async function allocatableProjectIds(req: any, projects: { id: string; manager_id?: string | null }[]): Promise<Set<string>> {
  if (!can(req, PERMISSIONS.RESOURCE_ALLOCATE) || !projects.length) return new Set()
  if (isGlobalAdmin(req)) return new Set(projects.map((p) => p.id))
  const me = req.user?.id
  const ids = new Set(projects.filter((p) => p.manager_id === me).map((p) => p.id))
  const members = await (req.scope.resolve("projectMemberModuleService") as any)
    .listProjectMembersForProjects(projects.map((p) => p.id))
  for (const m of members) if (m.user_id === me && m.role === PROJECT_ROLES.MANAGER) ids.add(m.project_id)
  return ids
}

/** Loads the project and checks the caller may allocate on it; sends 404/403 and returns null otherwise. */
export async function requireAllocatableProject(req: any, res: any, projectId: string): Promise<any | null> {
  const project = await (req.scope.resolve("projectModuleService") as any).retrieveProject(projectId).catch(() => null)
  if (!project) {
    res.status(404).json({ error: { message: "Project not found" } })
    return null
  }
  if (!(await allocatableProjectIds(req, [project])).has(project.id)) {
    res.status(403).json({ error: { message: "Only the project's manager or an admin can allocate people to it" } })
    return null
  }
  return project
}

export function toAllocationDto(a: any) {
  return {
    id: a.id,
    user_id: a.user_id,
    project_id: a.project_id,
    start_date: a.start_date,
    end_date: a.end_date,
    hours_per_week: a.hours_per_week,
    note: a.note ?? null,
  }
}

export function zodMessage(error: z.ZodError): string {
  return error.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message)).join("; ")
}

export interface WeekLoad { week: string; capacity: number; allocated: number; load_pct: number | null }

/**
 * Active people with capacity, allocated hours and load % per week (Monday starts).
 * Capacity = working days (calendar, holidays) minus approved leave, × hours per day.
 */
export async function peopleLoad(
  scope: any,
  weeks: string[],
  ctx: { isWorking: (d: string) => boolean; hoursPerDay: number },
) {
  const from = weeks[0]
  const to = addDays(weeks[weeks.length - 1], 6)
  const [users, allocations, leaveRows] = await Promise.all([
    (scope.resolve("userModuleService") as any).listUsers({ is_active: true }, { orderBy: { first_name: "ASC" } }),
    (scope.resolve("allocationModuleService") as any).listOverlapping(from, to),
    (scope.resolve("attendanceModuleService") as any).listAttendances({
      date: { $gte: from, $lte: to },
      status: { $in: ["leave", "half_day_leave"] },
    }),
  ]) as [any[], any[], any[]]
  const leaveByUser = new Map<string, Map<string, number>>()
  for (const r of leaveRows) {
    const m = leaveByUser.get(r.user_id) ?? new Map<string, number>()
    m.set(r.date, r.status === "leave" ? 1 : 0.5)
    leaveByUser.set(r.user_id, m)
  }
  const allocsByUser = new Map<string, any[]>()
  for (const a of allocations) allocsByUser.set(a.user_id, [...(allocsByUser.get(a.user_id) ?? []), a])
  const weeksOf = (userId: string): WeekLoad[] => {
    const mine = allocsByUser.get(userId) ?? []
    const leave = leaveByUser.get(userId)
    return weeks.map((w) => {
      const capacity = weekCapacity(w, ctx.isWorking, ctx.hoursPerDay, leave)
      const allocated = Math.round(mine.reduce((s, a) => s + allocatedHours(a, w, ctx.isWorking), 0) * 100) / 100
      return { week: w, capacity, allocated, load_pct: capacity > 0 ? Math.round((allocated / capacity) * 100) : null }
    })
  }
  return { users, allocations, allocsByUser, leaveByUser, weeksOf }
}
