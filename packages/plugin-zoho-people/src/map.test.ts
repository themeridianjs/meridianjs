import { describe, it, expect, vi, afterEach } from "vitest"
import { mapReport, parseClock, toAttendancePatch, zonedTime } from "./map.js"
import { fetchAttendance } from "./zoho.js"

const TZ = "Asia/Kolkata"
const day = (over: Partial<Parameters<typeof toAttendancePatch>[0]>) =>
  ({ email: "a@x.test", date: "2026-12-18", firstIn: "", lastOut: "", status: "", ...over })

describe("map", () => {
  it("flattens the report and lowercases emails", () => {
    const days = mapReport([
      { employeeDetails: { "mail id": "A@X.test" }, attendanceDetails: { "2026-12-18": { FirstIn: "18-12-2026 09:05 AM", LastOut: "-", Status: "Present" } } },
      { employeeDetails: {}, attendanceDetails: { "2026-12-18": {} } },
    ])
    expect(days).toEqual([{ email: "a@x.test", date: "2026-12-18", firstIn: "18-12-2026 09:05 AM", lastOut: "-", status: "Present" }])
  })

  it("parses clock formats", () => {
    expect(parseClock("09:05")).toBe(545)
    expect(parseClock("06:30 PM")).toBe(18 * 60 + 30)
    expect(parseClock("12:10 AM")).toBe(10)
    expect(parseClock("18-Dec-2026 09:05:00")).toBe(545)
    expect(parseClock("-")).toBeNull()
  })

  it("converts wall time in a zone to UTC, across DST", () => {
    expect(zonedTime("2026-12-18", 545, TZ).toISOString()).toBe("2026-12-18T03:35:00.000Z")
    expect(zonedTime("2026-07-01", 540, "America/New_York").toISOString()).toBe("2026-07-01T13:00:00.000Z")
    expect(zonedTime("2026-12-01", 540, "America/New_York").toISOString()).toBe("2026-12-01T14:00:00.000Z")
  })

  it("maps present, leave, half-day and no-punch days", () => {
    const p = toAttendancePatch(day({ firstIn: "09:05", lastOut: "18:00", status: "Present" }), TZ)!
    expect(p.status).toBe("present")
    expect(p.check_out_at!.toISOString()).toBe("2026-12-18T12:30:00.000Z")
    expect(toAttendancePatch(day({ firstIn: "09:05", lastOut: "09:05" }), TZ)!.check_out_at).toBeNull()
    expect(toAttendancePatch(day({ status: "Casual Leave" }), TZ)).toMatchObject({ status: "leave", check_in_at: null, note: "Casual Leave" })
    expect(toAttendancePatch(day({ status: "A. Paid Leave(First Half), 0.5 day Present", firstIn: "18-12-2026 02:00 PM" }), TZ))
      .toMatchObject({ status: "half_day_leave", check_in_at: new Date("2026-12-18T08:30:00.000Z") })
    expect(toAttendancePatch(day({ status: "", firstIn: "-" }), TZ)).toBeNull()
    expect(toAttendancePatch(day({ status: "Absent" }), TZ)).toBeNull()
    expect(toAttendancePatch(day({ status: "Weekend" }), TZ)).toBeNull()
  })
})

describe("fetchAttendance", () => {
  afterEach(() => vi.unstubAllGlobals())
  const opts = { clientId: "c", clientSecret: "s", refreshToken: "r", accountsUrl: "http://acc", peopleUrl: "http://ppl", timezone: TZ }
  const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))

  it("pages until a short page and merges results", async () => {
    const page1 = Array.from({ length: 100 }, () => ({}))
    const calls: string[] = []
    vi.stubGlobal("fetch", (url: string) => {
      calls.push(url)
      if (url.includes("/oauth/")) return json({ access_token: "t", expires_in: 3600 })
      return json({ result: url.includes("startIndex=0") ? page1 : [{}] })
    })
    const all = await fetchAttendance(opts, "2026-12-17", "2026-12-18")
    expect(all).toHaveLength(101)
    expect(calls.at(-1)).toContain("startIndex=100")
  })

  it("throws on an error payload instead of returning a partial list", async () => {
    vi.stubGlobal("fetch", (url: string) =>
      url.includes("/oauth/") ? json({ access_token: "t" }) : json({ errors: { code: 7202, message: "Invalid OAuth scope" } }))
    await expect(fetchAttendance(opts, "2026-12-18", "2026-12-18")).rejects.toThrow(/Invalid OAuth scope/)
  })
})
