import { z } from "zod"
import type { Response } from "express"
import { assignDefaultUserRole } from "../../../utils/assign-default-role.js"
import { ROLES } from "@meridianjs/types"

/** Public endpoint — no auth middleware. Returns invitation + workspace name for the accept page. */
export const GET = async (req: any, res: Response) => {
  const invitationService = req.scope.resolve("invitationModuleService") as any
  const workspaceService = req.scope.resolve("workspaceModuleService") as any

  const [invitations] = await invitationService.listAndCountInvitations(
    { token: req.params.token },
    { limit: 1 }
  )
  const invitation = invitations[0]

  if (!invitation) {
    res.status(404).json({ error: { message: "Invitation not found" } })
    return
  }

  if (invitation.status !== "pending") {
    res.status(410).json({ error: { message: `Invitation has been ${invitation.status}` } })
    return
  }

  if (invitation.expires_at && new Date(invitation.expires_at) < new Date()) {
    res.status(410).json({ error: { message: "Invitation has expired. Ask for a new one." } })
    return
  }

  const workspace = invitation.workspace_id
    ? await workspaceService.retrieveWorkspace(invitation.workspace_id)
    : null

  // Same display rule as the invite email: the app role's name when one was chosen
  const appRoleName = invitation.app_role_id
    ? await (req.scope.resolve("appRoleModuleService") as any).retrieveAppRole(invitation.app_role_id).then((r: any) => r.name as string, () => null)
    : null

  res.json({
    invitation: {
      id: invitation.id,
      role: invitation.role,
      app_role_name: appRoleName,
      email: invitation.email,
      status: invitation.status,
    },
    workspace: workspace ? { id: workspace.id, name: workspace.name, slug: workspace.slug } : null,
  })
}

const acceptSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  first_name: z.string().min(1, "First name is required"),
  last_name: z.string().min(1, "Last name is required"),
})

/**
 * POST /auth/invite/:token
 * Public — registers a new user via an invite link.
 */
export const POST = async (req: any, res: Response) => {
  const invitationService = req.scope.resolve("invitationModuleService") as any
  const authService = req.scope.resolve("authModuleService") as any
  const workspaceMemberService = req.scope.resolve("workspaceMemberModuleService") as any

  const [invitations] = await invitationService.listAndCountInvitations(
    { token: req.params.token },
    { limit: 1 }
  )
  const invitation = invitations[0]

  if (!invitation) {
    res.status(404).json({ error: { message: "Invitation not found" } })
    return
  }

  if (invitation.status !== "pending") {
    res.status(410).json({ error: { message: `Invitation has already been ${invitation.status}` } })
    return
  }

  if (invitation.expires_at && new Date(invitation.expires_at) < new Date()) {
    res.status(410).json({ error: { message: "Invitation has expired. Ask for a new one." } })
    return
  }

  const parsed = acceptSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: { message: "Validation error", details: parsed.error.flatten().fieldErrors } })
    return
  }

  if (invitation.email && invitation.email.toLowerCase() !== parsed.data.email.toLowerCase()) {
    res.status(422).json({
      error: { message: `This invitation was sent to ${invitation.email}. Please use that email address.` },
    })
    return
  }

  // Atomically claim the invitation BEFORE doing any work — two concurrent
  // POSTs with the same token would otherwise both pass the pending check
  // and double-spend it.
  const claimed = await invitationService.claimInvitation(invitation.id)
  if (!claimed) {
    res.status(410).json({ error: { message: "Invitation has already been accepted" } })
    return
  }

  let authResult: { user: { id: string }; token: string }
  try {
    // Check for a previously soft-deleted account with this email so we can
    // restore it. The IncludingDeleted variant makes that intent explicit.
    const userService = req.scope.resolve("userModuleService") as any
    const existingUser = await userService.retrieveUserByEmailIncludingDeleted(parsed.data.email)

    if (existingUser?.deleted_at) {
      // Restore the old account — preserves their user ID, issue history, comments, etc.
      authResult = await authService.restoreFromInvite(existingUser.id, {
        password: parsed.data.password,
        first_name: parsed.data.first_name,
        last_name: parsed.data.last_name,
        role: invitation.role,
      })
    } else {
      authResult = await authService.register({
        email: parsed.data.email,
        password: parsed.data.password,
        first_name: parsed.data.first_name,
        last_name: parsed.data.last_name,
        _inviteRole: invitation.role,
      })
    }
  } catch (err: any) {
    // Registration failed — release the claim so the invitee can retry.
    await invitationService.reopenInvitation(invitation.id).catch(() => {})
    res.status(err.status ?? 500).json({ error: { message: err.message ?? "Registration failed" } })
    return
  }

  if (invitation.workspace_id) {
    // workspace_member.role only supports "admin" | "member" — map super-admin → admin
    const wsRole = invitation.role === ROLES.MEMBER ? ROLES.MEMBER : ROLES.ADMIN
    await workspaceMemberService.ensureMember(invitation.workspace_id, authResult.user.id, wsRole)
  }

  await assignDefaultUserRole(req, authResult.user.id, invitation.app_role_id)
  // The first token was signed before the role existed; re-sign so the first session has its permissions
  try {
    authResult = await authService.issueToken(authResult.user.id)
  } catch {
    // Non-fatal — the next login picks up the role
  }

  res.status(201).json(authResult)
}
