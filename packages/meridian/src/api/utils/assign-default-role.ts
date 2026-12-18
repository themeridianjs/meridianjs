import { SYSTEM_ROLE_NAMES } from "@meridianjs/types"

/** Default role for new users; falls back to the legacy "User" role. */
export async function findDefaultAppRoleId(appRoleService: any): Promise<string | null> {
  for (const name of [SYSTEM_ROLE_NAMES.EMPLOYEE, "User"]) {
    const [roles] = await appRoleService.listAndCountAppRoles({ name, is_system: true }, { limit: 1 })
    if (roles.length > 0) return roles[0].id
  }
  return null
}

/**
 * Assigns the default (Employee) app-role to a user if no custom role is specified.
 * Non-fatal — silently catches errors (e.g. app-role module not loaded).
 */
export async function assignDefaultUserRole(req: any, userId: string, appRoleId?: string): Promise<void> {
  try {
    const userService = req.scope.resolve("userModuleService") as any
    if (appRoleId) {
      await userService.updateUser(userId, { app_role_id: appRoleId })
    } else {
      const roleId = await findDefaultAppRoleId(req.scope.resolve("appRoleModuleService"))
      if (roleId) await userService.updateUser(userId, { app_role_id: roleId })
    }
  } catch {
    // Non-fatal — app-role module may not be loaded
  }
}
