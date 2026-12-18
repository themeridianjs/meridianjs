import { describe, it, expect } from "vitest"
import { accessibleProjectIds } from "./project-access.js"

const PROJECTS = [
  { id: "p1", workspace_id: "w1" }, // member project
  { id: "p2", workspace_id: "w2" }, // in a workspace the user was removed from
  { id: "p3", workspace_id: "w3" }, // workspace the user admins
  { id: "p4", workspace_id: "w1" }, // not shared with the user
]

function req(roles: string[], memberships: any[], direct: string[]) {
  const services: Record<string, any> = {
    workspaceMemberModuleService: { listWorkspaceMembers: async () => memberships },
    teamMemberModuleService: { getUserTeamIds: async () => [] },
    projectMemberModuleService: { getAccessibleProjectIds: async () => direct },
    projectModuleService: {
      // Minimal evaluator for the filter shape accessibleProjectIds sends.
      listProjects: async (f: any) =>
        PROJECTS.filter((p) => f.workspace_id.$in.includes(p.workspace_id) &&
          f.$or.some((c: any) => (c.id?.$in ?? []).includes(p.id) || (c.workspace_id?.$in ?? []).includes(p.workspace_id))),
    },
  }
  return { user: { id: "u1", roles }, scope: { resolve: (k: string) => services[k] } }
}

describe("accessibleProjectIds", () => {
  it("returns null for global admins", async () => {
    expect(await accessibleProjectIds(req(["admin"], [], []))).toBeNull()
  })

  it("drops projects of workspaces the user left and adds workspace-admin projects", async () => {
    const r = req(["member"], [{ workspace_id: "w1", role: "member" }, { workspace_id: "w3", role: "admin" }], ["p1", "p2"])
    expect((await accessibleProjectIds(r))?.sort()).toEqual(["p1", "p3"])
  })

  it("returns nothing without any workspace membership", async () => {
    expect(await accessibleProjectIds(req(["member"], [], ["p1"]))).toEqual([])
  })
})
