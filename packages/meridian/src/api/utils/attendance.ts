import { todayIn, isWorkingDay, displayStatus } from "@meridianjs/attendance"

/** Today's date (org timezone) and a working-day check, from the org calendar. */
export async function attendanceContext(scope: any) {
  const svc = scope.resolve("orgCalendarModuleService") as any
  const [calendar, holidays] = await Promise.all([svc.getOrCreateCalendar(), svc.listOrgHolidays({})])
  return {
    today: todayIn(calendar.timezone),
    timezone: calendar.timezone as string,
    hoursPerDay: (calendar.hours_per_day as number | null) ?? 8,
    isWorking: (date: string) => isWorkingDay(date, calendar.working_days, holidays),
  }
}

export function toDayDto(date: string, row: any | null, workingDay: boolean, today?: string) {
  return {
    date,
    status: row?.status ?? null,
    check_in_at: row?.check_in_at ?? null,
    check_out_at: row?.check_out_at ?? null,
    note: row?.note ?? null,
    display: displayStatus(row, workingDay, !!today && date < today),
  }
}

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
