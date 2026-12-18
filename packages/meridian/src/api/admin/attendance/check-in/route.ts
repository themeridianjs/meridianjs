import type { Response, NextFunction } from "express"
import { attendanceContext, toDayDto } from "../../../utils/attendance.js"

/** POST /admin/attendance/check-in — check yourself in for today. */
export const POST = async (req: any, res: Response, next: NextFunction) => {
  try {
    const svc = req.scope.resolve("attendanceModuleService") as any
    const ctx = await attendanceContext(req.scope)
    const row = await svc.getDay(req.user.id, ctx.today)
    if (row?.status === "leave") return res.status(409).json({ error: { message: "You are on leave today" } })
    if (row?.check_in_at) return res.status(409).json({ error: { message: "Already checked in today" } })
    // Half-day leave keeps its status: the person works the other half.
    const updated = await svc.upsertDay(req.user.id, ctx.today, {
      status: row?.status ?? "present",
      check_in_at: new Date(),
      check_out_at: null,
      updated_by: req.user.id,
    })
    res.json({ day: toDayDto(ctx.today, updated, ctx.isWorking(ctx.today)) })
  } catch (err) {
    next(err)
  }
}
