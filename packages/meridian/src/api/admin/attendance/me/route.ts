import type { Response, NextFunction } from "express"
import { attendanceContext, toDayDto } from "../../../utils/attendance.js"

/** GET /admin/attendance/me — your status today (top-bar check-in button). */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  try {
    const ctx = await attendanceContext(req.scope)
    const row = await (req.scope.resolve("attendanceModuleService") as any).getDay(req.user.id, ctx.today)
    res.json({ day: toDayDto(ctx.today, row, ctx.isWorking(ctx.today)) })
  } catch (err) {
    next(err)
  }
}
