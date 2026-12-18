import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
  transform,
} from "@meridianjs/workflow-engine"
import { PROJECT_ROLES } from "@meridianjs/types"
import { createProjectWorkflow, type ProjectCommercials } from "./create-project.js"

export interface CreateClientInput {
  client: {
    workspace_id: string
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

const createClientStep = createStep(
  "create-client",
  async (input: CreateClientInput["client"], { container }) => {
    const svc = container.resolve("clientModuleService") as any
    const client = await svc.createClient(input)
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
    input: { client: { id: string; name: string; workspace_id: string }; project: CreateClientInput["project"]; actor_id: string | null },
    { container }
  ) => {
    const { name, identifier, ...commercials } = input.project
    const { result, errors, transaction_status } = await createProjectWorkflow(container).run({
      input: {
        name: name || input.client.name,
        identifier,
        workspace_id: input.client.workspace_id,
        owner_id: input.actor_id,
        actor_id: input.actor_id,
        commercials: { ...commercials, client_id: input.client.id },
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
    input: { project_id: string; actor_id: string | null; manager_id?: string | null; executive_id?: string | null },
    { container }
  ) => {
    const svc = container.resolve("projectMemberModuleService") as any
    const added: string[] = []
    const members: [string | null | undefined, "manager" | "member"][] = [
      [input.actor_id, PROJECT_ROLES.MANAGER],
      [input.manager_id, PROJECT_ROLES.MANAGER],
      [input.executive_id, PROJECT_ROLES.MEMBER],
    ]
    for (const [userId, role] of members) {
      if (!userId || added.includes(userId)) continue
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

/** Client + its first project + PM/PE membership, all-or-nothing. */
export const createClientWorkflow = createWorkflow(
  "create-client",
  async (input: CreateClientInput) => {
    const client = await createClientStep(input.client)
    const project = await createClientProjectStep(
      transform(client, (c) => ({ client: c, project: input.project, actor_id: input.actor_id }))
    )
    await addProjectTeamStep(
      transform(project, (p) => ({
        project_id: p.id,
        actor_id: input.actor_id,
        manager_id: input.project.manager_id,
        executive_id: input.project.executive_id,
      }))
    )
    return new WorkflowResponse({ client, project })
  }
)
