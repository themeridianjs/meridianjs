import type { Response } from "express"
import { can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"

const COMMERCIAL_FIELDS = ["retainer_amount_monthly", "contract_value", "billing_terms"] as const

/** Client as returned by the API: commercials only for `client:view_commercials` holders. */
export function toClientDto(client: any, req: any): any {
  const dto = { ...client }
  if (!can(req, PERMISSIONS.CLIENT_VIEW_COMMERCIALS)) {
    for (const f of COMMERCIAL_FIELDS) delete dto[f]
  }
  return dto
}

/**
 * Client IDs the caller may see, or `null` for "all" (`client:view_all`).
 * Otherwise: clients they own, plus clients of projects they can access.
 */
export async function getVisibleClientIds(req: any): Promise<Set<string> | null> {
  if (can(req, PERMISSIONS.CLIENT_VIEW_ALL)) return null
  const userId: string = req.user?.id
  const clientService = req.scope.resolve("clientModuleService") as any
  const projectService = req.scope.resolve("projectModuleService") as any
  const teamMemberService = req.scope.resolve("teamMemberModuleService") as any
  const projectMemberService = req.scope.resolve("projectMemberModuleService") as any

  const ids = new Set<string>()
  if (!can(req, PERMISSIONS.CLIENT_VIEW)) return ids

  const owned = await clientService.listClients({ account_owner_id: userId })
  for (const c of owned) ids.add(c.id)

  const teamIds = await teamMemberService.getUserTeamIds(userId)
  const projectIds: string[] = await projectMemberService.getAccessibleProjectIds(userId, teamIds)
  if (projectIds.length) {
    const projects = await projectService.listProjects({ id: projectIds })
    for (const p of projects) if (p.client_id) ids.add(p.client_id)
  }
  return ids
}

/** Loads `req.params.id` as a client the caller can see; sends 404 otherwise. */
export async function resolveVisibleClient(req: any, res: Response): Promise<any | null> {
  const clientService = req.scope.resolve("clientModuleService") as any
  const client = await clientService.retrieveClient(req.params.id).catch(() => null)
  const visible = client ? await getVisibleClientIds(req) : new Set<string>()
  if (!client || (visible && !visible.has(client.id))) {
    res.status(404).json({ error: { message: "Client not found" } })
    return null
  }
  return client
}
