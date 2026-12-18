import { PRIVILEGED_ROLES, ROLES, PROJECT_ROLES } from "@meridianjs/types"

/**
 * Shared project access check.
 *
 * Usage:
 *   const allowed = await hasProjectAccess(req, project)
 *   if (!allowed) { res.status(403).json({ error: { message: "Forbidden" } }); return }
 */
/** True when the caller holds an org-wide admin role. */
export function isGlobalAdmin(req: any): boolean {
  const roles: string[] = req.user?.roles ?? []
  return roles.some((r) => PRIVILEGED_ROLES.includes(r))
}

export async function hasProjectAccess(req: any, project: { id: string; workspace_id: string }): Promise<boolean> {
  if (isGlobalAdmin(req)) return true

  const workspaceMemberService = req.scope.resolve("workspaceMemberModuleService") as any
  const teamMemberService = req.scope.resolve("teamMemberModuleService") as any
  const projectMemberService = req.scope.resolve("projectMemberModuleService") as any
  const userId = req.user?.id

  const membership = await workspaceMemberService.getMembership(project.workspace_id, userId)
  if (!membership) return false
  if (membership.role === ROLES.ADMIN) return true

  const userTeamIds = await teamMemberService.getUserTeamIds(userId)
  const accessibleProjectIds = await projectMemberService.getAccessibleProjectIds(userId, userTeamIds)
  return accessibleProjectIds.includes(project.id)
}

/**
 * Resolves project (by id or identifier) and checks if caller is its manager (project field or
 * member role), a workspace admin, or a global admin. Returns null (and sends 404) if not found.
 * Returns { project, isAuthorized } otherwise.
 */
export async function resolveProjectAndAccess(
  req: any,
  res: import("express").Response
): Promise<{ project: any; isAuthorized: boolean } | null> {
  const projectService = req.scope.resolve("projectModuleService") as any
  const ref = req.params.id
  const project =
    (await projectService.retrieveProject(ref).catch(() => null)) ??
    (await projectService.retrieveProjectByIdentifier?.(ref).catch(() => null))
  if (!project) {
    res.status(404).json({ error: { message: `Project "${ref}" not found` } })
    return null
  }

  if (isGlobalAdmin(req)) return { project, isAuthorized: true }
  if (project.manager_id && project.manager_id === req.user?.id) return { project, isAuthorized: true }

  const workspaceMemberService = req.scope.resolve("workspaceMemberModuleService") as any
  const wsMembership = await workspaceMemberService.getMembership(project.workspace_id, req.user?.id)
  if (wsMembership?.role === ROLES.ADMIN) return { project, isAuthorized: true }

  const projectMemberService = req.scope.resolve("projectMemberModuleService") as any
  const members = await projectMemberService.listProjectMembers(project.id)
  const myMembership = members.find((m: any) => m.user_id === req.user?.id)
  if (myMembership?.role === PROJECT_ROLES.MANAGER) return { project, isAuthorized: true }

  return { project, isAuthorized: false }
}

/** resolveProjectAndAccess + 403 when the caller may not manage the project. Returns the project or null. */
export async function requireProjectManage(req: any, res: import("express").Response): Promise<any | null> {
  const r = await resolveProjectAndAccess(req, res)
  if (!r) return null
  if (!r.isAuthorized) {
    res.status(403).json({ error: { message: "Only the project's manager or an admin can do this" } })
    return null
  }
  return r.project
}

/**
 * Project ids the caller may read, by the same rules as hasProjectAccess; null = all (global admins).
 * Workspace admins see every project of their workspaces; others their member/team projects,
 * limited to workspaces they still belong to.
 */
export async function accessibleProjectIds(req: any): Promise<string[] | null> {
  if (isGlobalAdmin(req)) return null
  const userId = req.user?.id
  const memberships = await (req.scope.resolve("workspaceMemberModuleService") as any)
    .listWorkspaceMembers({ user_id: userId }, { limit: Number.MAX_SAFE_INTEGER })
  if (!memberships.length) return []
  const wsIds = memberships.map((m: any) => m.workspace_id as string)
  const adminWsIds = memberships.filter((m: any) => m.role === ROLES.ADMIN).map((m: any) => m.workspace_id as string)
  const teamIds = await (req.scope.resolve("teamMemberModuleService") as any).getUserTeamIds(userId)
  const direct: string[] = await (req.scope.resolve("projectMemberModuleService") as any).getAccessibleProjectIds(userId, teamIds)
  const or: any[] = []
  if (direct.length) or.push({ id: { $in: direct } })
  if (adminWsIds.length) or.push({ workspace_id: { $in: adminWsIds } })
  if (!or.length) return []
  const projects = await (req.scope.resolve("projectModuleService") as any)
    .listProjects({ workspace_id: { $in: wsIds }, $or: or }, { limit: Number.MAX_SAFE_INTEGER })
  return projects.map((p: any) => p.id as string)
}
