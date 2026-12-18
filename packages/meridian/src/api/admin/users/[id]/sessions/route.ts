import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS, ROLES } from "@meridianjs/types"

const ROLE_RANK: Record<string, number> = {
  [ROLES.SUPER_ADMIN]: 3,
  [ROLES.ADMIN]: 2,
  "moderator": 1,
  [ROLES.MEMBER]: 0,
}

function actorRank(req: any): number {
  const roles: string[] = req.user?.roles ?? []
  return Math.max(...roles.map((r) => ROLE_RANK[r] ?? 0), 0)
}

/** DELETE /admin/users/:id/sessions — revoke all active sessions for a user (admin action). */
export const DELETE = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.ORG_SETTINGS)(req, res, async () => {
    try {
      const userService = req.scope.resolve("userModuleService") as any
      const target = await userService.retrieveUser(req.params.id)

      if (!target) {
        res.status(404).json({ error: { message: "User not found" } })
        return
      }

      const tRank = ROLE_RANK[target.role] ?? 0
      if (tRank >= actorRank(req)) {
        res.status(403).json({ error: { message: "You cannot revoke sessions of a user at or above your level" } })
        return
      }

      await userService.revokeAllUserSessions(req.params.id)
      res.status(204).end()
    } catch (err) {
      next(err)
    }
  })
}
