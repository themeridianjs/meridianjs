import type { CostCalendar } from "@meridianjs/finance"

/** Org calendar + all holidays, in the shape the finance cost functions take. */
export async function loadCostCalendar(scope: any): Promise<CostCalendar> {
  const svc = scope.resolve("orgCalendarModuleService") as any
  const [calendar, holidays] = await Promise.all([svc.getOrCreateCalendar(), svc.listOrgHolidays({})])
  return {
    working_days: calendar.working_days,
    hours_per_day: calendar.hours_per_day ?? 8,
    working_days_mode: calendar.working_days_mode ?? "calendar",
    fixed_working_days: calendar.fixed_working_days ?? null,
    holidays,
  }
}
