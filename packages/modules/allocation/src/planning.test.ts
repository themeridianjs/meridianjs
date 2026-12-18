import { describe, it, expect } from "vitest"
import { mondayOf, weekStarts, weekCapacity, allocatedHours } from "./planning.js"

const weekdays = (d: string) => { const n = new Date(`${d}T00:00:00Z`).getUTCDay(); return n >= 1 && n <= 5 }

describe("resource planning maths", () => {
  it("finds Mondays and the weeks in a range", () => {
    expect(mondayOf("2026-12-18")).toBe("2026-12-14") // Friday
    expect(mondayOf("2026-12-20")).toBe("2026-12-14") // Sunday
    expect(mondayOf("2026-12-14")).toBe("2026-12-14")
    expect(weekStarts("2026-12-16", "2027-01-04")).toEqual(["2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04"])
  })

  it("computes capacity from working days, holidays and leave", () => {
    expect(weekCapacity("2026-12-14", weekdays, 8)).toBe(40)
    const noXmas = (d: string) => weekdays(d) && d !== "2026-12-25"
    expect(weekCapacity("2026-12-21", noXmas, 8)).toBe(32)
    expect(weekCapacity("2026-12-14", weekdays, 8, new Map([["2026-12-15", 1], ["2026-12-16", 0.5], ["2026-12-19", 1]]))).toBe(28)
  })

  it("prorates allocations that start or end mid-week", () => {
    const a = { start_date: "2026-12-16", end_date: "2026-12-31", hours_per_week: 20 }
    expect(allocatedHours(a, "2026-12-07", weekdays)).toBe(0)
    expect(allocatedHours(a, "2026-12-14", weekdays)).toBe(12)  // Wed–Fri
    expect(allocatedHours(a, "2026-12-21", weekdays)).toBe(20)
    expect(allocatedHours(a, "2026-12-28", weekdays)).toBe(16)  // Mon–Thu
    expect(allocatedHours(a, "2026-12-14", () => false)).toBe(0)
  })
})
