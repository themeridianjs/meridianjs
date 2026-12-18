import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { costDaysInMonth, hourlyCost, salaryOn, toYmd } from "@meridianjs/finance"
import { loadCostCalendar } from "../../../utils/cost-calendar.js"
import { attendanceContext } from "../../../utils/attendance.js"

/**
 * GET /admin/finance/salaries — every active user with their current salary and this month's hourly cost.
 * `finance:view_salary` is strict: plain admins are denied too.
 */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.FINANCE_VIEW_SALARY)(req, res, async () => {
    try {
      const userService = req.scope.resolve("userModuleService") as any
      const finance = req.scope.resolve("financeModuleService") as any
      const [users, histories, cal] = await Promise.all([
        userService.listUsers({ is_active: true }, { orderBy: { first_name: "ASC" } }),
        finance.listAllHistories(),
        loadCostCalendar(req.scope),
      ])
      const today = (await attendanceContext(req.scope)).today // org time zone
      const [y, m] = today.split("-").map(Number)
      const workingDays = costDaysInMonth(cal, y, m)
      const hoursPerDay = cal.hours_per_day ?? 8
      const rows = (users as any[]).map((u) => {
        const current: any = salaryOn(histories.get(u.id) ?? [], today)
        return {
          user_id: u.id,
          name: [u.first_name, u.last_name].filter(Boolean).join(" ") || u.email,
          email: u.email,
          avatar_url: u.avatar_url ?? null,
          designation: u.designation ?? null,
          monthly_salary: current?.monthly_salary ?? null,
          currency: current?.currency ?? null,
          effective_from: current ? toYmd(current.effective_from) : null,
          hourly_cost: current ? hourlyCost(current.monthly_salary, workingDays, hoursPerDay) : null,
        }
      })
      res.json({ salaries: rows, working_days: workingDays, hours_per_day: hoursPerDay })
    } catch (err) {
      next(err)
    }
  })
}
