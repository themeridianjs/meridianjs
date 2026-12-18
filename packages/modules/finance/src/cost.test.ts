import { describe, it, expect } from "vitest"
import { workingDaysInMonth, costDaysInMonth, hourlyCost, salaryOn, hourlyCostOn, costOfLogs, type CostCalendar } from "./cost.js"

const WEEKDAYS = { mon: true, tue: true, wed: true, thu: true, fri: true, sat: false, sun: false }
const cal = (extra: Partial<CostCalendar> = {}): CostCalendar => ({ working_days: WEEKDAYS, hours_per_day: 8, holidays: [], ...extra })

describe("cost", () => {
  it("counts weekdays in a month", () => {
    // Dec 2026: 1st is a Tuesday → 23 weekdays
    expect(workingDaysInMonth(2026, 12, WEEKDAYS, [])).toBe(23)
    expect(workingDaysInMonth(2026, 2, WEEKDAYS, [])).toBe(20)
  })

  it("removes holidays on working days only", () => {
    const holidays = [{ date: "2026-12-25" }, { date: "2026-12-26" }] // Fri, Sat
    expect(workingDaysInMonth(2026, 12, WEEKDAYS, holidays)).toBe(22)
  })

  it("matches recurring holidays in any year", () => {
    expect(workingDaysInMonth(2027, 12, WEEKDAYS, [{ date: "2020-12-01", recurring: true }])).toBe(22)
    expect(workingDaysInMonth(2027, 11, WEEKDAYS, [{ date: "2020-12-01", recurring: true }])).toBe(22)
  })

  it("uses the fixed number of days in fixed mode", () => {
    expect(costDaysInMonth(cal({ working_days_mode: "fixed", fixed_working_days: 22 }), 2026, 2)).toBe(22)
    expect(costDaysInMonth(cal(), 2026, 2)).toBe(20)
  })

  it("computes hourly cost and guards a zero divisor", () => {
    expect(hourlyCost(160000, 20, 8)).toBe(1000)
    expect(hourlyCost(100000, 23, 8)).toBe(543.48)
    expect(hourlyCost(100000, 0, 8)).toBe(0)
  })

  it("picks the salary in effect and costs logs across a raise", () => {
    const history = [
      { monthly_salary: 160000, effective_from: "2026-01-01" },
      { monthly_salary: 320000, effective_from: "2026-02-15" },
    ]
    expect(salaryOn(history, "2025-12-31")).toBeNull()
    expect(salaryOn(history, "2026-02-14")?.monthly_salary).toBe(160000)
    expect(salaryOn(history, "2026-02-15")?.monthly_salary).toBe(320000)
    expect(hourlyCostOn(history, cal(), "2026-02-10")).toBe(1000) // Feb 2026 = 20 days
    const logs = [
      { minutes: 60, logged_date: "2026-02-10" },  // 1000
      { minutes: 30, logged_date: "2026-02-20" },  // 0.5 × 2000
      { minutes: 600, logged_date: "2025-06-01" }, // before any salary → 0
    ]
    expect(costOfLogs(logs, history, cal())).toBe(2000)
  })
})
