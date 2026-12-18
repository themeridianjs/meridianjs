import { SYSTEM_ROLE_NAMES } from "@meridianjs/types"

// Custom roles created before the BRD system roles existed, mapped to their replacement.
// ("Project Manager" needs no entry: the app-role seed adopts it by name.)
const LEGACY_ROLE_TARGETS: Record<string, string> = {
  "Project Exec": SYSTEM_ROLE_NAMES.EMPLOYEE,
}

/**
 * Moves users off legacy custom roles onto their system replacement. Idempotent:
 * once moved, the legacy role has no users. The empty legacy role is left for an admin to delete.
 */
export async function migrateLegacyRoles(container: any): Promise<number> {
  const roles = container.resolve("appRoleModuleService") as any
  const users = container.resolve("userModuleService") as any
  let moved = 0
  for (const [legacyName, targetName] of Object.entries(LEGACY_ROLE_TARGETS)) {
    const [legacy] = await roles.listAppRoles({ name: legacyName, is_system: false })
    const [target] = await roles.listAppRoles({ name: targetName, is_system: true })
    if (!legacy || !target) continue
    for (const u of await users.listUsers({ app_role_id: legacy.id })) {
      await users.updateUser(u.id, { app_role_id: target.id })
      await users.revokeAllUserSessions?.(u.id).catch(() => {}) // force a JWT with the new permissions
      moved++
    }
  }
  return moved
}
