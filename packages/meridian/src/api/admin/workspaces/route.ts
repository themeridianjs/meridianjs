import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { ROLES, SYSTEM_ROLE_NAMES } from "@meridianjs/types"
import { isGlobalAdmin } from "../../utils/project-access.js"
import { newWorkspaceSlug, WorkspaceExistsError } from "../../utils/workspace-slug.js"

export const GET = async (req: any, res: Response) => {
  const workspaceService = req.scope.resolve("workspaceModuleService") as any
  const workspaceMemberService = req.scope.resolve("workspaceMemberModuleService") as any
  const limit = Number(req.query.limit) || 200
  const offset = Number(req.query.offset) || 0

  const roles: string[] = req.user?.roles ?? []
  const isPrivileged = isGlobalAdmin(req)

  // Always fetch the user's workspace memberships (needed for private workspace filtering)
  const userWorkspaceIds = await workspaceMemberService.getWorkspaceIdsForUser(req.user.id)

  if (isPrivileged) {
    const [workspaces, count] = await workspaceService.listAndCountWorkspaces({}, { limit, offset })
    // Super-admin org-scope bypass: return all workspaces unfiltered
    if (roles.includes(ROLES.SUPER_ADMIN) && req.query.org_scope === "true") {
      res.json({ workspaces, count, limit, offset })
      return
    }
    // Exclude private workspaces the user is not a member of
    const memberSet = new Set(userWorkspaceIds)
    const filtered = workspaces.filter(
      (w: any) => !w.is_private || memberSet.has(w.id)
    )
    res.json({ workspaces: filtered, count: filtered.length, limit, offset })
    return
  }

  // Members: filter to workspaces they belong to
  if (userWorkspaceIds.length === 0) {
    res.json({ workspaces: [], count: 0, limit, offset })
    return
  }

  const [workspaces, count] = await workspaceService.listAndCountWorkspaces(
    { id: userWorkspaceIds },
    { limit, offset }
  )
  res.json({ workspaces, count, limit, offset })
}

export const POST = async (req: any, res: Response, next: NextFunction) => {
  requirePermission("workspace:create")(req, res, async () => {
    try {
      const workspaceService = req.scope.resolve("workspaceModuleService") as any
      const workspaceMemberService = req.scope.resolve("workspaceMemberModuleService") as any
      const { name, plan, is_private } = req.body

      if (!name || typeof name !== "string" || name.trim().length === 0) {
        res.status(400).json({ error: { message: "name is required" } })
        return
      }

      let slug: string
      try {
        slug = await newWorkspaceSlug(workspaceService, name)
      } catch (err) {
        if (!(err instanceof WorkspaceExistsError)) throw err
        res.status(409).json({ error: { message: err.message, code: err.code, workspace: err.workspace } })
        return
      }

      const workspace = await workspaceService.createWorkspace({
        name: name.trim(),
        slug,
        plan: plan ?? "free",
        is_private: is_private ?? false,
      })

      // Auto-create workspace membership for the creator (admin role)
      if (req.user?.id) {
        await workspaceMemberService.ensureMember(workspace.id, req.user.id, ROLES.ADMIN)

        // Give the creator the "Workspace Admin" app role only if they have none:
        // overwriting would downgrade a Super Admin or HR who creates a client
        try {
          const appRoleService = req.scope.resolve("appRoleModuleService") as any
          const userService = req.scope.resolve("userModuleService") as any
          const creator = await userService.retrieveUser(req.user.id)
          const [roles] = creator.app_role_id ? [[]] : await appRoleService.listAndCountAppRoles(
            { name: creator.role === ROLES.SUPER_ADMIN ? SYSTEM_ROLE_NAMES.SUPER_ADMIN : "Workspace Admin", is_system: true },
            { limit: 1 },
          )
          if (roles.length > 0) {
            await userService.updateUser(req.user.id, { app_role_id: roles[0].id })
          }
        } catch {
          // Non-fatal — don't block workspace creation
        }
      }

      res.status(201).json({ workspace })
    } catch (err) {
      next(err)
    }
  })
}
