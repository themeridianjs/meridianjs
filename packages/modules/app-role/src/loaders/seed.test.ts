import { describe, it, expect } from "vitest"
import { SYSTEM_ROLES, SYSTEM_ROLE_NAMES } from "@meridianjs/types"
import { seedSystemRoles } from "./default.js"

function fakeRepo() {
  const rows: any[] = []
  return {
    rows,
    findOne: async (q: any) => rows.find((r) => r.name === q.name) ?? null,
    create: (d: any) => ({ ...d }),
    persistAndFlush: async (r: any) => { if (!rows.includes(r)) rows.push(r) },
  }
}

describe("seedSystemRoles", () => {
  it("creates all roles once, then is a no-op", async () => {
    const repo = fakeRepo()
    const first = await seedSystemRoles(repo)
    expect(first.created).toHaveLength(SYSTEM_ROLES.length)
    const second = await seedSystemRoles(repo)
    expect(second).toEqual({ created: [], updated: [] })
    expect(repo.rows).toHaveLength(SYSTEM_ROLES.length)
  })

  it("adds missing permissions but keeps custom ones", async () => {
    const repo = fakeRepo()
    repo.rows.push({ name: SYSTEM_ROLE_NAMES.PROJECT_MANAGER, is_system: true, permissions: ["custom:thing"] })
    const res = await seedSystemRoles(repo)
    expect(res.updated).toContain(SYSTEM_ROLE_NAMES.PROJECT_MANAGER)
    const pm = repo.rows.find((r) => r.name === SYSTEM_ROLE_NAMES.PROJECT_MANAGER)
    expect(pm.permissions).toContain("custom:thing")
    expect(pm.permissions).toContain("finance:view_project_totals")
    expect(pm.permissions).not.toContain("finance:view_salary")
  })

  it("removes revoked permissions from an adopted role", async () => {
    const repo = fakeRepo()
    repo.rows.push({ name: SYSTEM_ROLE_NAMES.PROJECT_MANAGER, is_system: true, permissions: ["workspace:admin", "role:assign", "custom:thing"] })
    await seedSystemRoles(repo)
    const pm = repo.rows.find((r) => r.name === SYSTEM_ROLE_NAMES.PROJECT_MANAGER)
    expect(pm.permissions).not.toContain("workspace:admin")
    expect(pm.permissions).not.toContain("role:assign")
    expect(pm.permissions).toContain("custom:thing")
    expect((await seedSystemRoles(repo)).updated).toEqual([])
  })
})
