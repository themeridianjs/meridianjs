import { PROJECT_ROLES } from "@meridianjs/types"

/** The project's PM becomes a manager member and the PE a member, so they get project access. */
export async function ensureManagerAndExecutive(
  projectMemberService: any,
  projectId: string,
  fields: { manager_id?: string | null; executive_id?: string | null }
): Promise<void> {
  if (fields.manager_id) await projectMemberService.ensureProjectMember(projectId, fields.manager_id, PROJECT_ROLES.MANAGER)
  if (fields.executive_id) await projectMemberService.ensureProjectMember(projectId, fields.executive_id, PROJECT_ROLES.MEMBER)
}
