import { dmlToEntitySchema, createRepository, createModuleOrm } from "@meridianjs/framework-utils"
import { SYSTEM_ROLES } from "@meridianjs/types"
import type { LoaderOptions, MeridianConfig } from "@meridianjs/types"
import AppRoleModel from "../models/app-role.js"

const SEED_ROLES = [
  {
    name: "User",
    description: "Standard permissions for regular team members",
    is_system: true,
    permissions: ["issue:create", "issue:update", "issue:assign", "issue:update_status", "sprint:create", "workspace:create"],
  },
  {
    name: "Viewer",
    description: "Read-only access — cannot create or modify anything",
    is_system: true,
    permissions: [],
  },
  {
    name: "Workspace Admin",
    description: "Full workspace management — members, projects, teams, and roles",
    is_system: true,
    permissions: [
      "workspace:admin", "workspace:create", "workspace:update",
      "member:invite", "member:remove", "member:update_role",
      "project:create", "project:update", "project:delete", "project:archive", "project:manage_access",
      "issue:create", "issue:update", "issue:delete", "issue:assign", "issue:update_status",
      "sprint:create", "sprint:start", "sprint:complete", "sprint:delete",
      "team:create", "team:update", "team:delete", "team:manage_members",
      "role:create", "role:update", "role:delete", "role:assign",
    ],
  },
]

export default async function defaultLoader({ container }: LoaderOptions): Promise<void> {
  const config = container.resolve<MeridianConfig>("config")
  const orm = await createModuleOrm(
    [dmlToEntitySchema(AppRoleModel)],
    config.projectConfig.databaseUrl
  )
  const repo = createRepository(orm, "app_role")

  container.register({
    appRoleRepository: repo,
    appRoleOrm: orm,
  })

  // Seed system roles on cold boot (non-critical)
  try {
    // Migrate legacy "Default Member" → "User"
    const legacyMember = await repo.findOne({ name: "Default Member" })
    if (legacyMember) {
      legacyMember.name = "User"
      legacyMember.permissions = ["issue:create", "issue:update", "issue:assign", "issue:update_status", "sprint:create", "workspace:create"]
      await repo.persistAndFlush(legacyMember)
    }

    for (const seed of SEED_ROLES) {
      const existing = await repo.findOne({ name: seed.name })
      if (!existing) {
        const role = repo.create(seed)
        await repo.persistAndFlush(role)
      }
    }

    await seedSystemRoles(repo)
  } catch {
    // Don't block startup if seeding fails
  }
}

/**
 * Idempotent upsert of the BRD system roles. Missing roles are created; existing
 * system roles GAIN newly-added canonical permissions and lose only their `revoke`
 * list, so other edits made in the Roles UI survive redeploys. Returns what changed.
 */
export async function seedSystemRoles(repo: any): Promise<{ created: string[]; updated: string[] }> {
  const created: string[] = []
  const updated: string[] = []
  for (const seed of SYSTEM_ROLES) {
    const existing = await repo.findOne({ name: seed.name })
    if (!existing) {
      await repo.persistAndFlush(repo.create({ ...seed, is_system: true }))
      created.push(seed.name)
      continue
    }
    const revoke = seed.revoke ?? []
    const current: string[] = existing.permissions ?? []
    const kept = current.filter((p) => !revoke.includes(p))
    const missing = seed.permissions.filter((p) => !kept.includes(p))
    if (missing.length || kept.length !== current.length || !existing.is_system) {
      existing.permissions = [...kept, ...missing]
      existing.is_system = true
      await repo.persistAndFlush(existing)
      updated.push(seed.name)
    }
  }
  return { created, updated }
}
