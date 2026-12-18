import type { Response, NextFunction } from "express"
import { z } from "zod"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { attendanceContext, toDayDto } from "../../../../utils/attendance.js"

const HISTORY_DAYS = 14

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** GET /admin/users/:id/profile — any signed-in user: public profile, today's status, last 14 days. */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userService = req.scope.resolve("userModuleService") as any
    const user = await userService.retrieveUser(req.params.id).catch(() => null)
    if (!user) return res.status(404).json({ error: { message: "User not found" } })

    let appRole: string | null = null
    if (user.app_role_id) {
      try {
        const role = await (req.scope.resolve("appRoleModuleService") as any).retrieveAppRole(user.app_role_id)
        appRole = role?.name ?? null
      } catch { /* role deleted or module absent */ }
    }

    const ctx = await attendanceContext(req.scope)
    const from = shiftDate(ctx.today, -(HISTORY_DAYS - 1))
    const rows: any[] = await (req.scope.resolve("attendanceModuleService") as any).listRange(user.id, from, ctx.today)
    const byDate = new Map(rows.map((r) => [r.date, r]))
    const history = Array.from({ length: HISTORY_DAYS }, (_, i) => {
      const date = shiftDate(ctx.today, -i)
      return toDayDto(date, byDate.get(date) ?? null, ctx.isWorking(date), ctx.today)
    })

    res.json({
      profile: {
        id: user.id,
        name: [user.first_name, user.last_name].filter(Boolean).join(" ") || user.email,
        email: user.email,
        avatar_url: user.avatar_url ?? null,
        designation: user.designation ?? null,
        department: user.department ?? null,
        app_role: appRole,
        is_active: user.is_active,
      },
      today: history[0],
      history,
    })
  } catch (err) {
    next(err)
  }
}

const putSchema = z.object({
  designation: z.string().trim().max(100).nullable().optional(),
  department: z.string().trim().max(100).nullable().optional(),
})

/** PUT /admin/users/:id/profile — edit designation and/or department (org:settings). */
export const PUT = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.ORG_SETTINGS)(req, res, async () => {
    try {
      const parsed = putSchema.safeParse(req.body)
      if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join("; ") } })
      const userService = req.scope.resolve("userModuleService") as any
      const user = await userService.retrieveUser(req.params.id).catch(() => null)
      if (!user) return res.status(404).json({ error: { message: "User not found" } })
      const patch: Record<string, string | null> = {}
      for (const key of ["designation", "department"] as const) {
        if (parsed.data[key] !== undefined) patch[key] = parsed.data[key] || null
      }
      const updated = await userService.updateUser(user.id, patch)
      res.json({ designation: updated.designation ?? null, department: updated.department ?? null })
    } catch (err) {
      next(err)
    }
  })
}
