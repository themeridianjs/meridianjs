import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
  transform,
} from "@meridianjs/workflow-engine"
import { PROJECT_ROLES, ROLES } from "@meridianjs/types"
import { createProjectWorkflow, type ProjectCommercials } from "./create-project.js"
import { newWorkspaceSlug } from "../api/utils/workspace-slug.js"

export interface CreateClientInput {
  /** The client's name becomes the workspace name. */
  client: {
    name: string
    industry?: string | null
    status?: "active" | "paused" | "churned"
    account_owner_id?: string | null
    start_date?: string | null
    engagement?: "retainer" | "project"
    retainer_amount_monthly?: number | null
    contract_value?: number | null
    billing_terms?: string | null
    currency?: string
  }
  /** First project, created with the client (BRD §3). Name defaults to the client's name. */
  project: ProjectCommercials & { name?: string; identifier?: string }
  actor_id: string | null
}

const createClientWorkspaceStep = createStep(
  "create-client-workspace",
  async (input: { name: string; actor_id: string | null }, { container }) => {
    const workspaceService = container.resolve("workspaceModuleService") as any
    const slug = await newWorkspaceSlug(workspaceService, input.name)
    const workspace = await workspaceService.createWorkspace({ name: input.name.trim(), slug })
    if (input.actor_id) {
      await (container.resolve("workspaceMemberModuleService") as any).ensureMember(workspace.id, input.actor_id, ROLES.ADMIN)
    }
    return new StepResponse(workspace, { workspaceId: workspace.id })
  },
  async ({ workspaceId }: { workspaceId: string }, { container }) => {
    const memberService = container.resolve("workspaceMemberModuleService") as any
    const members = await memberService.listWorkspaceMembers({ workspace_id: workspaceId })
    for (const m of members) await memberService.deleteWorkspaceMember(m.id)
    await (container.resolve("workspaceModuleService") as any).deleteWorkspace(workspaceId)
  }
)

const createClientStep = createStep(
  "create-client-profile",
  async (input: { workspace_id: string; client: CreateClientInput["client"] }, { container }) => {
    const svc = container.resolve("clientModuleService") as any
    const { name: _name, ...profile } = input.client
    const client = await svc.createClient({ ...profile, workspace_id: input.workspace_id })
    return new StepResponse(client, { clientId: client.id })
  },
  async ({ clientId }: { clientId: string }, { container }) => {
    const svc = container.resolve("clientModuleService") as any
    await svc.deleteClient(clientId)
  }
)

const createClientProjectStep = createStep(
  "create-client-project",
  async (
    input: { workspace: { id: string; name: string }; project: CreateClientInput["project"]; actor_id: string | null },
    { container }
  ) => {
    const { name, identifier, ...commercials } = input.project
    const { result, errors, transaction_status } = await createProjectWorkflow(container).run({
      input: {
        name: name || input.workspace.name,
        identifier,
        workspace_id: input.workspace.id,
        owner_id: input.actor_id,
        actor_id: input.actor_id,
        commercials,
      },
    })
    if (transaction_status === "reverted") throw errors[0]
    return new StepResponse(result, { projectId: result.id })
  },
  async ({ projectId }: { projectId: string }, { container }) => {
    const svc = container.resolve("projectModuleService") as any
    const statuses = await svc.listProjectStatuses({ project_id: projectId })
    for (const s of statuses) await svc.deleteProjectStatus(s.id)
    await svc.deleteProject(projectId)
  }
)

const addProjectTeamStep = createStep(
  "add-client-project-team",
  async (
    input: { workspace_id: string; project_id: string; actor_id: string | null; manager_id?: string | null; executive_id?: string | null },
    { container }
  ) => {
    const svc = container.resolve("projectMemberModuleService") as any
    const workspaceMembers = container.resolve("workspaceMemberModuleService") as any
    const added: string[] = []
    const members: [string | null | undefined, "manager" | "member"][] = [
      [input.actor_id, PROJECT_ROLES.MANAGER],
      [input.manager_id, PROJECT_ROLES.MANAGER],
      [input.executive_id, PROJECT_ROLES.MEMBER],
    ]
    for (const [userId, role] of members) {
      if (!userId || added.includes(userId)) continue
      // Workspace members are removed by the workspace step's compensation.
      await workspaceMembers.ensureMember(input.workspace_id, userId, ROLES.MEMBER)
      await svc.ensureProjectMember(input.project_id, userId, role)
      added.push(userId)
    }
    return new StepResponse(added, { projectId: input.project_id, added })
  },
  async ({ projectId, added }: { projectId: string; added: string[] }, { container }) => {
    const svc = container.resolve("projectMemberModuleService") as any
    for (const userId of added) await svc.removeProjectMember(projectId, userId)
  }
)

/** Workspace (= the client) + client profile + first project + PM/PE membership, all-or-nothing. */
export const createClientWorkflow = createWorkflow(
  "create-client",
  async (input: CreateClientInput) => {
    const workspace = await createClientWorkspaceStep({ name: input.client.name, actor_id: input.actor_id })
    const client = await createClientStep(
      transform(workspace, (w) => ({ workspace_id: w.id, client: input.client }))
    )
    const project = await createClientProjectStep(
      transform(workspace, (w) => ({ workspace: w, project: input.project, actor_id: input.actor_id }))
    )
    await addProjectTeamStep(
      transform(project, (p) => ({
        workspace_id: p.workspace_id,
        project_id: p.id,
        actor_id: input.actor_id,
        manager_id: input.project.manager_id,
        executive_id: input.project.executive_id,
      }))
    )
    return new WorkflowResponse({ workspace, client, project })
  }
)
