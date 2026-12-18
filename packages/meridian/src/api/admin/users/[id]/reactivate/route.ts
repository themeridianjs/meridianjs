import type { Response, NextFunction } from "express"
import { requirePermission } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"

export const POST = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.ORG_SETTINGS)(req, res, async () => {
    try {
      const userService = req.scope.resolve("userModuleService") as any
      const user = await userService.reactivateUser(req.params.id)
      const { password_hash: _, ...safe } = user as any
      res.json({ user: safe })
    } catch (err) {
      next(err)
    }
  })
}
