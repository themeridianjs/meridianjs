import type { Response, NextFunction } from "express"
import { requirePermission, can } from "@meridianjs/auth"
import { PERMISSIONS } from "@meridianjs/types"
import { createClientWorkflow } from "../../../workflows/create-client.js"
import { getAccessibleWorkspaceIds } from "../../utils/workspace-access.js"
import { toClientDto, getVisibleClientIds } from "../../utils/client-access.js"
import {
  clientFieldsSchema, projectCommercialsSchema, COMMERCIAL_INPUT_FIELDS, zodMessage,
} from "../../utils/client-schemas.js"
import { z } from "zod"

/** GET /admin/clients?workspace_id=&status= — clients the caller can see, with project counts. */
export const GET = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.CLIENT_VIEW, PERMISSIONS.CLIENT_VIEW_ALL)(req, res, async () => {
    try {
      const clientService = req.scope.resolve("clientModuleService") as any
      const projectService = req.scope.resolve("projectModuleService") as any
      const wsHint = req.query.workspace_id ? [String(req.query.workspace_id)] : undefined
      const workspaceIds = await getAccessibleWorkspaceIds(req, wsHint)
      if (!workspaceIds.length) return res.json({ clients: [], count: 0 })

      const filters: Record<string, unknown> = { workspace_id: workspaceIds }
      if (req.query.status) filters.status = String(req.query.status)
      let clients: any[] = await clientService.listClients(filters, { orderBy: { name: "ASC" } })

      const visible = await getVisibleClientIds(req)
      if (visible) clients = clients.filter((c) => visible.has(c.id))

      const counts = new Map<string, number>()
      if (clients.length) {
        const projects = await projectService.listProjects({ client_id: clients.map((c) => c.id) })
        for (const p of projects) counts.set(p.client_id, (counts.get(p.client_id) ?? 0) + 1)
      }
      res.json({
        clients: clients.map((c) => ({ ...toClientDto(c, req), project_count: counts.get(c.id) ?? 0 })),
        count: clients.length,
      })
    } catch (err) {
      next(err)
    }
  })
}

const createSchema = z.object({
  workspace_id: z.string().min(1),
  client: clientFieldsSchema,
  project: projectCommercialsSchema.extend({
    name: z.string().trim().min(1).optional(),
    identifier: z.string().trim().min(1).optional(),
  }),
})

/** POST /admin/clients — creates the client AND its first project (BRD §3). */
export const POST = async (req: any, res: Response, next: NextFunction) => {
  requirePermission(PERMISSIONS.CLIENT_MANAGE)(req, res, async () => {
    try {
      const parsed = createSchema.safeParse(req.body)
      if (!parsed.success) return res.status(400).json({ error: { message: zodMessage(parsed.error) } })
      const { workspace_id, client, project } = parsed.data

      if (!(await getAccessibleWorkspaceIds(req, [workspace_id])).length) {
        return res.status(403).json({ error: { message: "Forbidden — no access to this workspace" } })
      }
      const clientInput: Record<string, unknown> = { ...client, workspace_id }
      if (!can(req, PERMISSIONS.CLIENT_VIEW_COMMERCIALS)) {
        for (const f of COMMERCIAL_INPUT_FIELDS) delete clientInput[f]
      }

      const { result, errors, transaction_status } = await createClientWorkflow(req.scope).run({
        input: { client: clientInput as any, project, actor_id: req.user?.id ?? null },
      })
      if (transaction_status === "reverted") {
        const err = errors[0] as any
        return res.status(err?.status ?? 500).json({ error: { message: err?.message ?? "Failed to create client" } })
      }
      res.status(201).json({ client: toClientDto(result.client, req), project: result.project })
    } catch (err) {
      next(err)
    }
  })
}
