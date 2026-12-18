import { describe, it, expect } from "vitest"
import { todayIn, isWorkingDay, displayStatus } from "./status.js"

const WEEKDAYS = { mon: true, tue: true, wed: true, thu: true, fri: true, sat: false, sun: false }

describe("attendance status", () => {
  it("gets today in a timezone, with fallback", () => {
    const now = new Date("2026-12-18T20:00:00Z") // 01:30 next day in IST
    expect(todayIn("Asia/Kolkata", now)).toBe("2026-12-19")
    expect(todayIn("UTC", now)).toBe("2026-12-18")
    expect(todayIn("Not/AZone", now)).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it("knows working days and holidays", () => {
    expect(isWorkingDay("2026-12-18", WEEKDAYS, [])).toBe(true)   // Friday
    expect(isWorkingDay("2026-12-19", WEEKDAYS, [])).toBe(false)  // Saturday
    expect(isWorkingDay("2026-12-25", WEEKDAYS, [{ date: "2026-12-25" }])).toBe(false)
    expect(isWorkingDay("2027-01-26", WEEKDAYS, [{ date: "2020-01-26", recurring: true }])).toBe(false)
  })

  it("derives the display status", () => {
    expect(displayStatus(null, true)).toBe("yet_to_check_in")
    expect(displayStatus(null, false)).toBe("off_day")
    expect(displayStatus(null, true, true)).toBe("not_recorded")
    expect(displayStatus(null, false, true)).toBe("off_day")
    expect(displayStatus({ status: "leave", check_in_at: "x" }, true)).toBe("on_leave")
    expect(displayStatus({ status: "half_day_leave" }, true)).toBe("half_day_leave")
    expect(displayStatus({ status: "half_day_leave", check_in_at: "x" }, true)).toBe("checked_in")
    expect(displayStatus({ status: "present", check_in_at: "x" }, false)).toBe("checked_in")
    expect(displayStatus({ status: "present", check_in_at: "x", check_out_at: "y" }, true)).toBe("checked_out")
  })
})
