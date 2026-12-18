import type { Response, NextFunction } from "express"
import { requirePermission, can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { createClientWorkflow } from "../../../workflows/create-client.js"
import { getAccessibleWorkspaceIds } from "../../utils/workspace-access.js"
import { toClientDto } from "../../utils/client-access.js"
import { isGlobalAdmin } from "../../utils/project-access.js"
import {
  clientFieldsSchema, projectCommercialsSchema, COMMERCIAL_INPUT_FIELDS, zodMessage,
} from "../../utils/client-schemas.js"
import { z } from "zod"

/** GET /admin/clients — directory of visible workspaces (= clients) with their profile and project count. */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  try {
    // Same visibility as the workspace switcher: global admins see all non-private, members their own.
    const workspaceIds: string[] = isGlobalAdmin(req)
      ? await getAccessibleWorkspaceIds(req)
      : await (req.scope.resolve("workspaceMemberModuleService") as any).getWorkspaceIdsForUser(req.user?.id)
    if (!workspaceIds.length) return res.json({ clients: [], count: 0 })

    const workspaceService = req.scope.resolve("workspaceModuleService") as any
    const clientService = req.scope.resolve("clientModuleService") as any
    const projectService = req.scope.resolve("projectModuleService") as any
    const [workspaces, profiles, projects] = await Promise.all([
      workspaceService.listWorkspaces({ id: workspaceIds }, { orderBy: { name: "ASC" } }),
      clientService.listClients({ workspace_id: workspaceIds }, { orderBy: { created_at: "ASC" } }),
      projectService.listProjects({ workspace_id: workspaceIds }),
    ])
    const profileByWs = new Map<string, any>()
    for (const p of profiles) if (!profileByWs.has(p.workspace_id)) profileByWs.set(p.workspace_id, p)
    const counts = new Map<string, number>()
    for (const p of projects) counts.set(p.workspace_id, (counts.get(p.workspace_id) ?? 0) + 1)

    let clients = workspaces.map((w: any) => ({
      workspace: { id: w.id, name: w.name, slug: w.slug, logo_url: w.logo_url },
      profile: profileByWs.has(w.id) ? toClientDto(profileByWs.get(w.id), req) : null,
      project_count: counts.get(w.id) ?? 0,
    }))
    if (req.query.status) clients = clients.filter((c: any) => (c.profile?.status ?? "active") === req.query.status)
    res.json({ clients, count: clients.length })
  } catch (err) {
    next(err)
  }
}

const createSchema = z.object({
  client: clientFieldsSchema,
  project: projectCommercialsSchema.extend({
    name: z.string().trim().min(1).optional(),
    identifier: z.string().trim().min(1).optional(),
  }),
})

/** POST /admin/clients — creates the workspace (= client), its profile and first project (BRD §3). */
export const POST = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.CLIENT_MANAGE)(req, res, async () => {
    try {
      const parsed = createSchema.safeParse(req.body)
      if (!parsed.success) return res.status(400).json({ error: { message: zodMessage(parsed.error) } })
      const { client, project } = parsed.data

      const clientInput: Record<string, unknown> = { ...client }
      if (!can(req, PERMISSIONS.CLIENT_VIEW_COMMERCIALS)) {
        for (const f of COMMERCIAL_INPUT_FIELDS) delete clientInput[f]
      }

      const { result, errors, transaction_status } = await createClientWorkflow(req.scope).run({
        input: { client: clientInput as any, project, actor_id: req.user?.id ?? null },
      })
      if (transaction_status === "reverted") {
        const err = errors[0] as any
        return res.status(err?.status ?? 500).json({ error: { message: err?.message ?? "Failed to create client", code: err?.code } })
      }
      res.status(201).json({ workspace: result.workspace, client: toClientDto(result.client, req), project: result.project })
    } catch (err) {
      next(err)
    }
  })
}
