import { describe, expect, it } from "vitest"
import { profitability, projectRevenue, type ProfitProject } from "./profitability.js"

const base = { client_id: null, start_date: null, end_date: null, total_hours: null }
const range = { from: "2026-10", to: "2026-12" }

describe("projectRevenue", () => {
  it("retainer: amount per active month", () => {
    const p: ProfitProject = { ...base, id: "r", start_date: "2026-11-15", budget: { billing: "retainer", amount: 1000, billing_rate: null } }
    expect(projectRevenue(p, range, 0).revenue).toBe(2000)
    expect(projectRevenue({ ...p, end_date: "2026-11-20" }, range, 0).revenue).toBe(1000)
  })
  it("fixed: spread by day over start→end", () => {
    // 2026-12-01..2027-01-30 = 61 days, 31 in December
    const p: ProfitProject = { ...base, id: "f", start_date: "2026-12-01", end_date: "2027-01-30", budget: { billing: "fixed", amount: 6100, billing_rate: null } }
    expect(projectRevenue(p, range, 0).revenue).toBe(3100)
  })
  it("fixed without an end date falls back to hours ÷ total_hours, capped at the amount", () => {
    const p: ProfitProject = { ...base, id: "f", total_hours: 100, budget: { billing: "fixed", amount: 5000, billing_rate: null } }
    expect(projectRevenue(p, range, 25).revenue).toBe(1250)
    expect(projectRevenue(p, range, 300).revenue).toBe(5000)
    expect(projectRevenue({ ...p, total_hours: null }, range, 25)).toEqual({ revenue: null, flag: "no_dates" })
  })
  it("fixed without an end date never earns more than the contract across months", () => {
    const p: ProfitProject = { ...base, id: "f", total_hours: 100, budget: { billing: "fixed", amount: 100000, billing_rate: null } }
    const jan = projectRevenue(p, { from: "2026-01", to: "2026-01" }, 120).revenue!
    const feb = projectRevenue({ ...p, hours_before: 120 }, { from: "2026-02", to: "2026-02" }, 50).revenue!
    expect(jan + feb).toBe(100000)
    expect(projectRevenue(p, { from: "2026-01", to: "2026-02" }, 170).revenue).toBe(100000)
    // 40h before + 30h now on 100h → 30% of the amount
    expect(projectRevenue({ ...p, hours_before: 40 }, range, 30).revenue).toBe(30000)
  })

  it("tm: hours × rate; no budget is flagged", () => {
    expect(projectRevenue({ ...base, id: "t", budget: { billing: "tm", amount: null, billing_rate: 50 } }, range, 10).revenue).toBe(500)
    expect(projectRevenue({ ...base, id: "x", budget: null }, range, 10)).toEqual({ revenue: null, flag: "no_budget" })
  })
})

describe("profitability", () => {
  const projects: ProfitProject[] = [
    { ...base, id: "p1", client_id: "c1", budget: { billing: "tm", amount: null, billing_rate: 100 } },
    { ...base, id: "p2", client_id: "c1", budget: null },
    { ...base, id: "p3", client_id: null, start_date: "2026-01-01", budget: { billing: "retainer", amount: 900, billing_rate: null } },
  ]
  const hours = [
    { user_id: "a", project_id: "p1", date: "2026-10-05", minutes: 180 },
    { user_id: "b", project_id: "p1", date: "2026-10-06", minutes: 60 },
    { user_id: "b", project_id: "p2", date: "2026-11-01", minutes: 120 },
  ]
  const input = {
    projects, hours, range,
    expenses: [{ project_id: "p1", amount: 40, date: "2026-10-10" }],
    costOf: (_u: string, logs: { minutes: number }[]) => logs.reduce((s, l) => s + l.minutes, 0) / 60 * 10,
    departmentOf: (u: string) => (u === "a" ? "Design" : null),
  }

  it("project rows carry revenue, cost and flags", () => {
    const { rows } = profitability("project", input)
    const p1 = rows.find((r) => r.key === "p1")!
    expect(p1).toMatchObject({ hours: 4, revenue: 400, labour_cost: 40, expenses: 40, profit: 320, margin_pct: 80 })
    expect(rows.find((r) => r.key === "p2")).toMatchObject({ revenue: 0, missing_revenue: true, flag: "no_budget" })
    expect(rows.find((r) => r.key === "p3")).toMatchObject({ revenue: 2700, hours: 0 })
  })

  it("client rows group projects, with a null bucket for no client", () => {
    const { rows } = profitability("client", input)
    expect(rows.find((r) => r.key === "c1")).toMatchObject({ revenue: 400, hours: 6, missing_revenue: true })
    expect(rows.find((r) => r.key === null)).toMatchObject({ revenue: 2700 })
  })

  it("individual and department revenue add back up to the agency revenue", () => {
    const agency = profitability("agency", input).total
    const people = profitability("individual", input)
    const depts = profitability("department", input)
    expect(people.total.revenue).toBe(agency.revenue)
    expect(depts.total.revenue).toBe(agency.revenue)
    expect(people.rows.find((r) => r.key === "a")).toMatchObject({ revenue: 300, labour_cost: 30 })
    expect(depts.rows.find((r) => r.key === "Design")).toMatchObject({ revenue: 300 })
    // labour matches; expenses stay at project level
    expect(people.total.labour_cost).toBe(agency.labour_cost)
    expect(agency.expenses).toBe(40)
  })
})
