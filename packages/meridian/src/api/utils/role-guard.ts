import { hasPermission } from "@meridianjs/types"

/** Permissions in `perms` the caller does not hold: nobody may grant (to a role or a user) more than they have. */
export function ungrantable(req: any, perms: unknown): string[] {
  const list = Array.isArray(perms) ? perms.filter((p): p is string => typeof p === "string") : []
  return list.filter((p) => !hasPermission(req.user, p))
}

export function ungrantableMessage(missing: string[]): string {
  return `You can't grant permissions you don't hold: ${missing.join(", ")}`
}
