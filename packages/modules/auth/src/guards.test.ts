import { describe, it, expect, vi } from "vitest"
import { requirePermission, can } from "./guards.js"

function run(user: any, ...perms: string[]) {
  const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() }
  const next = vi.fn()
  requirePermission(...perms)({ user }, res, next)
  return { allowed: next.mock.calls.length === 1, res }
}

describe("requirePermission strict finance rules", () => {
  it("admin bypasses normal permissions", () => {
    expect(run({ roles: ["admin"], permissions: [] }, "project:create").allowed).toBe(true)
  })
  it("admin WITHOUT grant is denied salary", () => {
    const r = run({ roles: ["admin"], permissions: [] }, "finance:view_salary")
    expect(r.allowed).toBe(false)
    expect(r.res.status).toHaveBeenCalledWith(403)
  })
  it("admin WITH explicit grant passes", () => {
    expect(run({ roles: ["admin"], permissions: ["finance:view_salary"] }, "finance:view_salary").allowed).toBe(true)
  })
  it("super-admin passes strict permissions", () => {
    expect(run({ roles: ["super-admin"], permissions: [] }, "finance:view_salary").allowed).toBe(true)
  })
  it("member with PM totals cannot see salary", () => {
    const pm = { roles: ["member"], permissions: ["finance:view_project_totals"] }
    expect(can({ user: pm }, "finance:view_project_totals")).toBe(true)
    expect(can({ user: pm }, "finance:view_salary")).toBe(false)
  })
  it("no user is denied", () => {
    expect(run(undefined, "issue:create").allowed).toBe(false)
  })
})

import { effectiveRoles } from "@meridianjs/types"
describe("effectiveRoles", () => {
  it("adds admin for org:view_all holders", () => {
    expect(effectiveRoles(["member"], ["org:view_all"])).toEqual(["member", "admin"])
  })
  it("leaves others alone", () => {
    expect(effectiveRoles(["member"], ["finance:view_all"])).toEqual(["member"])
    expect(effectiveRoles(["super-admin"], ["org:view_all"])).toEqual(["super-admin"])
  })
})
