import { describe, it, expect } from "vitest"
import { hoursSummary, carriedHours, moneySummary, levelsCrossed, periodFor, type HoursProject } from "./project-finance.js"

const retainer: HoursProject = { project_type: "retainer", monthly_hours: 10, total_hours: null, hours_carry_forward: false, start_date: "2026-10-01" }
const log = (user_id: string, date: string, hours: number) => ({ user_id, date, minutes: hours * 60 })

describe("hours", () => {
  const logs = [log("a", "2026-10-05", 4), log("a", "2026-11-03", 12), log("b", "2026-12-02", 6), log("a", "2026-12-09", 3)]

  it("retainer counts only the month and lists previous months", () => {
    const h = hoursSummary(retainer, logs, "2026-12", [{ user_id: "a", hours: 2 }])
    expect(h.period).toEqual({ key: "2026-12", from: "2026-12-01", to: "2026-12-31" })
    expect(h).toMatchObject({ allocated: 10, used: 9, remaining: 1, pct: 90, carried: 0 })
    expect(h.members).toEqual([
      { user_id: "b", used: 6, limit: null, pct: null },
      { user_id: "a", used: 3, limit: 2, pct: 150 },
    ])
    // September is before the project's start, so it is not listed
    expect(h.history.map((x) => [x.month, x.used])).toEqual([["2026-10", 4], ["2026-11", 12]])
  })

  it("carry-forward rolls unused hours on, overuse eats into it but not below 0", () => {
    const p = { ...retainer, hours_carry_forward: true }
    expect(carriedHours(p, logs, "2026-11")).toBe(6) // Oct: 10 - 4
    expect(carriedHours(p, logs, "2026-12")).toBe(4) // 6 + 10 - 12
    expect(carriedHours(p, [log("a", "2026-10-01", 30)], "2026-12")).toBe(10) // Oct overuse → 0, Nov +10
    expect(hoursSummary(p, logs, "2026-12").allocated).toBe(14)
  })

  it("fixed projects count every log against total hours", () => {
    const p: HoursProject = { ...retainer, project_type: "fixed", total_hours: 20 }
    expect(periodFor(p, "2026-12").key).toBe("total")
    expect(hoursSummary(p, logs, "2026-12")).toMatchObject({ allocated: 20, used: 25, pct: 125, history: [] })
  })

  it("no hours set gives null allocation", () => {
    const h = hoursSummary({ ...retainer, monthly_hours: null }, logs, "2026-12")
    expect(h).toMatchObject({ allocated: null, remaining: null, pct: null })
  })
})

describe("money", () => {
  const input = { hoursUsed: 10, labourCost: 6000, expenses: 2000, plannedCost: 7000 }
  it("retainer/fixed revenue is the amount; budget used = actual cost ÷ amount", () => {
    expect(moneySummary({ billing: "retainer", amount: 10000, billing_rate: null }, input)).toMatchObject({
      revenue: 10000, actual_cost: 8000, profit: 2000, margin_pct: 20, budget_used_pct: 80, budget_remaining: 2000,
    })
  })
  it("T&M revenue is hours × rate, the amount is an optional cap", () => {
    expect(moneySummary({ billing: "tm", amount: null, billing_rate: 1500, }, input)).toMatchObject({
      revenue: 15000, profit: 7000, budget: null, budget_used_pct: null,
    })
    expect(moneySummary({ billing: "tm", amount: 16000, billing_rate: 1500 }, input).budget_used_pct).toBe(50)
  })
  it("no budget: costs only", () => {
    expect(moneySummary(null, input)).toMatchObject({ revenue: null, profit: null, margin_pct: null, actual_cost: 8000 })
  })
})

describe("levelsCrossed", () => {
  it("returns each level reached once", () => {
    expect(levelsCrossed(79)).toEqual([])
    expect(levelsCrossed(85)).toEqual([80])
    expect(levelsCrossed(120, 90)).toEqual([90, 100])
    expect(levelsCrossed(100, 100)).toEqual([100])
    expect(levelsCrossed(null)).toEqual([])
  })
  it("lists project members with no time logged", () => {
    const h = hoursSummary(retainer, [log("a", "2026-12-09", 3)], "2026-12", [], ["a", "zero"])
    expect(h.members.find((m) => m.user_id === "zero")).toEqual({ user_id: "zero", used: 0, limit: null, pct: null })
    expect(h.members[h.members.length - 1].user_id).toBe("zero")
  })
})
