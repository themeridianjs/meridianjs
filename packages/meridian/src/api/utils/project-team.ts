import { PROJECT_ROLES, ROLES } from "@meridianjs/types"

/**
 * The project's PM becomes a manager member and the PE a member, so they get project access.
 * Both also join the workspace (= the client), so it shows in their workspace list.
 */
export async function ensureManagerAndExecutive(
  scope: any,
  project: { id: string; workspace_id: string },
  fields: { manager_id?: string | null; executive_id?: string | null }
): Promise<void> {
  const projectMembers = scope.resolve("projectMemberModuleService") as any
  const workspaceMembers = scope.resolve("workspaceMemberModuleService") as any
  const people: [string | null | undefined, "manager" | "member"][] = [
    [fields.manager_id, PROJECT_ROLES.MANAGER],
    [fields.executive_id, PROJECT_ROLES.MEMBER],
  ]
  for (const [userId, role] of people) {
    if (!userId) continue
    await workspaceMembers.ensureMember(project.workspace_id, userId, ROLES.MEMBER)
    await projectMembers.ensureProjectMember(project.id, userId, role)
  }
}
