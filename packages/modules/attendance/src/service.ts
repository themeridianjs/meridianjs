import { MeridianService } from "@meridianjs/framework-utils"
import type { MeridianContainer } from "@meridianjs/types"
import AttendanceModel from "./models/attendance.js"

// Auto-generated CRUD: listAttendances, createAttendance, updateAttendance, deleteAttendance, ...
export class AttendanceModuleService extends MeridianService({
  Attendance: AttendanceModel,
}) {
  private readonly container: MeridianContainer

  constructor(container: MeridianContainer) {
    super(container)
    this.container = container
  }

  async getDay(userId: string, date: string): Promise<any | null> {
    const [row] = await (this as any).listAttendances({ user_id: userId, date }, { limit: 1 })
    return row ?? null
  }

  /** Days in [from, to], newest first. */
  async listRange(userId: string, from: string, to: string): Promise<any[]> {
    return (this as any).listAttendances(
      { user_id: userId, date: { $gte: from, $lte: to } },
      { orderBy: { date: "DESC" } },
    )
  }

  async listForDate(date: string): Promise<any[]> {
    return (this as any).listAttendances({ date })
  }

  async upsertDay(userId: string, date: string, patch: Record<string, unknown>): Promise<any> {
    const existing = await this.getDay(userId, date)
    if (existing) return (this as any).updateAttendance(existing.id, patch)
    return (this as any).createAttendance({ user_id: userId, date, ...patch })
  }

  async clearDay(userId: string, date: string): Promise<void> {
    const existing = await this.getDay(userId, date)
    if (existing) await (this as any).deleteAttendance(existing.id)
  }
}
