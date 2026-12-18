import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
  transform,
} from "@meridianjs/workflow-engine"
import { emitEventStep } from "./emit-event.js"
import { EVENTS } from "@meridianjs/types"

export interface AssignIssueInput {
  issueId: string
  assignee_ids: string[]
  actor_id?: string | null
}

const fetchIssueForAssignStep = createStep(
  "fetch-issue-for-assign",
  async (input: AssignIssueInput, { container }) => {
    const svc = container.resolve("issueModuleService") as any
    const issue = await svc.retrieveIssue(input.issueId)
    return { issue, newAssignees: input.assignee_ids, actor_id: input.actor_id, oldAssignees: [...(issue.assignee_ids ?? [])] }
  }
)

const setAssigneesStep = createStep(
  "set-issue-assignees",
  async (input: { issue: any; newAssignees: string[]; oldAssignees: string[]; actor_id?: string | null }, { container }) => {
    const svc = container.resolve("issueModuleService") as any
    const updated = await svc.updateIssue(input.issue.id, { assignee_ids: input.newAssignees })
    // input.issue is the same (now updated) entity, so the old value comes from the fetch step
    return new StepResponse(updated, { issueId: input.issue.id, previousAssignees: input.oldAssignees })
  },
  async ({ issueId, previousAssignees }, { container }) => {
    const svc = container.resolve("issueModuleService") as any
    await svc.updateIssue(issueId, { assignee_ids: previousAssignees })
  }
)

const logAssigneesStep = createStep(
  "log-issue-assignees",
  async (
    input: { entity_id: string; actor_id: string; workspace_id: string; assignee_ids: string[]; oldAssignees: string[] },
    { container }
  ) => {
    const svc = container.resolve("activityModuleService") as any
    const action = input.assignee_ids.length > 0 ? "assigned" : "unassigned"
    await svc.recordActivity({
      entity_type: "issue", entity_id: input.entity_id,
      actor_id: input.actor_id, action, workspace_id: input.workspace_id,
      changes: { assignee_ids: { from: input.oldAssignees, to: input.assignee_ids } },
    })
  }
)

export const assignIssueWorkflow = createWorkflow(
  "assign-issue",
  async (input: AssignIssueInput) => {
    const { issue, newAssignees, actor_id, oldAssignees } = await fetchIssueForAssignStep(input)
    const updated = await setAssigneesStep({ issue, newAssignees, oldAssignees, actor_id })
    const activityInput = transform(updated, (u) => ({
      entity_id: u.id, actor_id: actor_id ?? "system",
      workspace_id: u.workspace_id, assignee_ids: newAssignees, oldAssignees,
    }))
    await logAssigneesStep(activityInput)
    await emitEventStep({
      name: EVENTS.ISSUE_ASSIGNED,
      data: { issue_id: updated.id, project_id: updated.project_id, workspace_id: updated.workspace_id, actor_id: actor_id ?? "system", assignee_ids: newAssignees },
    })
    return new WorkflowResponse(updated)
  }
)
