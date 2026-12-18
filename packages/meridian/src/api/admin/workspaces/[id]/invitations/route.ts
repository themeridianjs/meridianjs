import type { Response } from "express"
import { requirePermission } from "@meridianjs/auth"
import { createInvitationWorkflow } from "../../../../../workflows/create-invitation.js"
import { assertWorkspaceAccess, isWorkspaceAdmin } from "../../../../utils/workspace-access.js"
import { ROLES } from "@meridianjs/types"

export const GET = async (req: any, res: Response) => {
  if (!await assertWorkspaceAccess(req, res)) return
  const svc = req.scope.resolve("invitationModuleService") as any
  const [invitations, count] = await svc.listAndCountInvitations(
    { workspace_id: req.params.id },
    { limit: 100 }
  )
  // The token is the invite link: only workspace admins may see it (a member could accept an admin invite)
  if (await isWorkspaceAdmin(req, req.params.id)) {
    res.json({ invitations, count })
    return
  }
  res.json({ invitations: (invitations as any[]).map(({ token: _token, ...rest }) => rest), count })
}

export const POST = async (req: any, res: Response) => {
  requirePermission("member:invite")(req, res, async () => {
    if (!await assertWorkspaceAccess(req, res)) return
    const { email, role, app_role_id } = req.body

  if (!role || ![ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.MEMBER].includes(role)) {
    res.status(400).json({ error: { message: "role must be 'super-admin', 'admin', or 'member'" } })
    return
  }

  // Privilege check: only admins/super-admins can invite admins; only super-admins can invite super-admins
  const callerRoles: string[] = req.user?.roles ?? []
  if (role === ROLES.SUPER_ADMIN) {
    if (!callerRoles.includes(ROLES.SUPER_ADMIN)) {
      res.status(403).json({ error: { message: "Only super-admins can invite users with the super-admin role" } })
      return
    }
  } else if (role !== ROLES.MEMBER) {
    if (!callerRoles.includes(ROLES.SUPER_ADMIN) && !callerRoles.includes(ROLES.ADMIN)) {
      res.status(403).json({ error: { message: "Only admins can invite users with elevated roles" } })
      return
    }
  }

  if (email?.trim()) {
    const normalizedEmail = email.trim().toLowerCase()
    const userService = req.scope.resolve("userModuleService") as any
    const invitationService = req.scope.resolve("invitationModuleService") as any

    const [existing] = await userService.listAndCountUsers({ email: normalizedEmail }, { limit: 1 })
    if (existing.length > 0) {
      res.status(409).json({ error: { message: `A user with email ${normalizedEmail} already exists. They can be added directly as a workspace member.` } })
      return
    }

    // Check for any pending invitation for this email (any scope)
    const [pendingInvites] = await invitationService.listAndCountInvitations(
      { email: normalizedEmail, status: "pending" },
      { limit: 1 }
    )
    if (pendingInvites.length > 0) {
      res.status(409).json({ error: { message: `A pending invitation for ${normalizedEmail} already exists.` } })
      return
    }
  }

  const { result, errors, transaction_status } = await createInvitationWorkflow(req.scope).run({
    input: {
      workspace_id: req.params.id,
      email: email?.trim() || null,
      role,
      app_role_id: app_role_id ?? null,
      created_by: req.user?.id ?? "system",
    },
  })

  if (transaction_status === "reverted") {
    res.status(500).json({ error: { message: errors[0]?.message ?? "Failed to create invitation" } })
    return
  }

    res.status(201).json({ invitation: result })
  })
}
