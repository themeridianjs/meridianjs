import { describe, it, expect } from "vitest"
import { createClientWorkflow } from "./create-client.js"

/** In-memory services covering what the create-client workflow touches. */
function fakeContainer(opts: { identifierTaken: boolean }) {
  const db = { workspaces: [] as any[], members: [] as any[], clients: [] as any[], projects: [] as any[] }
  let n = 0
  const id = () => `id_${++n}`
  const services: Record<string, any> = {
    workspaceModuleService: {
      generateSlug: (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      retrieveWorkspaceBySlug: async (slug: string) => db.workspaces.find((w) => w.slug === slug) ?? null,
      createWorkspace: async (d: any) => { const w = { id: id(), ...d }; db.workspaces.push(w); return w },
      deleteWorkspace: async (wid: string) => { db.workspaces = db.workspaces.filter((w) => w.id !== wid) },
    },
    workspaceMemberModuleService: {
      ensureMember: async (workspace_id: string, user_id: string, role: string) => { db.members.push({ id: id(), workspace_id, user_id, role }) },
      listWorkspaceMembers: async (f: any) => db.members.filter((m) => m.workspace_id === f.workspace_id),
      deleteWorkspaceMember: async (mid: string) => { db.members = db.members.filter((m) => m.id !== mid) },
    },
    clientModuleService: {
      createClient: async (d: any) => { const c = { id: id(), ...d }; db.clients.push(c); return c },
      deleteClient: async (cid: string) => { db.clients = db.clients.filter((c) => c.id !== cid) },
    },
    projectModuleService: {
      generateIdentifier: () => "ACME",
      retrieveProjectByIdentifier: async () => (opts.identifierTaken ? { id: "other" } : null),
      createProject: async (d: any) => { const p = { id: id(), ...d }; db.projects.push(p); return p },
      createProjectStatus: async () => ({}),
      listProjectStatuses: async () => [],
      deleteProject: async (pid: string) => { db.projects = db.projects.filter((p) => p.id !== pid) },
    },
    projectMemberModuleService: { ensureProjectMember: async () => {}, removeProjectMember: async () => {} },
    activityModuleService: { recordActivity: async () => ({}) },
    eventBus: { emit: async () => {} },
  }
  const container: any = {
    resolve: (key: string) => {
      if (!(key in services)) throw new Error(`unregistered: ${key}`)
      return services[key]
    },
  }
  return { container, db }
}

const input = {
  client: { name: "Acme Foods", engagement: "retainer" as const },
  project: { project_type: "retainer" as const, monthly_hours: 40 },
  actor_id: "u_actor",
}

describe("createClientWorkflow", () => {
  it("creates the workspace, its profile and first project", async () => {
    const { container, db } = fakeContainer({ identifierTaken: false })
    const { result, transaction_status } = await createClientWorkflow(container).run({ input })
    expect(transaction_status).toBe("done")
    expect(db.workspaces).toHaveLength(1)
    expect(result.client.workspace_id).toBe(result.workspace.id)
    expect(result.client).not.toHaveProperty("name")
    expect(db.projects[0].workspace_id).toBe(result.workspace.id)
  })

  it("removes the workspace, members and profile when the project fails", async () => {
    const { container, db } = fakeContainer({ identifierTaken: true })
    const { transaction_status } = await createClientWorkflow(container).run({ input })
    expect(transaction_status).toBe("reverted")
    expect(db).toEqual({ workspaces: [], members: [], clients: [], projects: [] })
  })
})
