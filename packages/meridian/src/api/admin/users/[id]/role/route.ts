import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { ungrantable, ungrantableMessage } from "../../../../utils/role-guard.js"

export const PATCH = async (req: any, res: Response, next: NextFunction) => {
  requirePermission("role:assign")(req, res, async () => {
    try {
      const userService = req.scope.resolve("userModuleService") as any

      const target = await userService.retrieveUser(req.params.id)
      if (!target) {
        res.status(404).json({ error: { message: "User not found" } })
        return
      }

      const { app_role_id } = req.body
      if (req.params.id === req.user?.id) {
        res.status(403).json({ error: { message: "You can't change your own role" } })
        return
      }
      if (app_role_id) {
        const role = await (req.scope.resolve("appRoleModuleService") as any).retrieveAppRole(app_role_id).catch(() => null)
        if (!role) {
          res.status(404).json({ error: { message: "Role not found" } })
          return
        }
        const missing = ungrantable(req, role.permissions)
        if (missing.length) {
          res.status(403).json({ error: { message: ungrantableMessage(missing) } })
          return
        }
      }

      // Allow null to clear the role assignment
      const updates: Record<string, unknown> = {
        app_role_id: app_role_id ?? null,
      }

      const user = await userService.updateUser(req.params.id, updates)
      await userService.revokeAllUserSessions(req.params.id).catch(() => {})
      res.json({
        user: {
          id: user.id,
          email: user.email,
          first_name: user.first_name,
          last_name: user.last_name,
          app_role_id: user.app_role_id,
        },
      })
    } catch (err) {
      next(err)
    }
  })
}
