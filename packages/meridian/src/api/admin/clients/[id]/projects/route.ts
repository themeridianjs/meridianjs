import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { resolveVisibleClient } from "../../../../utils/client-access.js"
import { isGlobalAdmin } from "../../../../utils/project-access.js"

/** GET /admin/clients/:id/projects — the client's projects the caller can access. */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.CLIENT_VIEW, PERMISSIONS.CLIENT_VIEW_ALL)(req, res, async () => {
    try {
      const client = await resolveVisibleClient(req, res)
      if (!client) return
      const projectService = req.scope.resolve("projectModuleService") as any
      let projects: any[] = await projectService.listProjects({ client_id: client.id }, { orderBy: { created_at: "ASC" } })
      if (!isGlobalAdmin(req)) {
        const teamIds = await (req.scope.resolve("teamMemberModuleService") as any).getUserTeamIds(req.user?.id)
        const ids: string[] = await (req.scope.resolve("projectMemberModuleService") as any)
          .getAccessibleProjectIds(req.user?.id, teamIds)
        projects = projects.map((p) => ({ ...p, is_member: ids.includes(p.id) }))
      }
      res.json({ projects })
    } catch (err) {
      next(err)
    }
  })
}
