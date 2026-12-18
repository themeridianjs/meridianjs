// Canonical permission keys and the system app-roles seeded on boot (BRD "Access by role").

const BASE_MEMBER = [
  "issue:create", "issue:update", "issue:assign", "issue:update_status",
  "sprint:create", "workspace:create",
] as const

export const PERMISSIONS = {
  CLIENT_VIEW: "client:view",
  CLIENT_VIEW_ALL: "client:view_all",
  CLIENT_MANAGE: "client:manage",
  CLIENT_VIEW_COMMERCIALS: "client:view_commercials",
  RESOURCE_VIEW: "resource:view",
  RESOURCE_ALLOCATE: "resource:allocate",
  FINANCE_VIEW_PROJECT_TOTALS: "finance:view_project_totals",
  FINANCE_VIEW_ALL: "finance:view_all",
  FINANCE_VIEW_SALARY: "finance:view_salary",
  FINANCE_MANAGE: "finance:manage",
  FINANCE_REQUEST_BUDGET_CHANGE: "finance:request_budget_change",
  REPORT_JSR: "report:jsr",
  ORG_SETTINGS: "org:settings",
  /** Org-wide data visibility (all workspaces/projects), like the coarse `admin` role. */
  ORG_VIEW_ALL: "org:view_all",
  ROLE_ASSIGN: "role:assign",
} as const
export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

/**
 * Money-sensitive permissions. The coarse `admin` role does NOT bypass these;
 * only an explicit grant (or the org-owner `super-admin`) passes.
 */
export const STRICT_PERMISSIONS: readonly string[] = [
  PERMISSIONS.CLIENT_VIEW_COMMERCIALS,
  PERMISSIONS.FINANCE_VIEW_PROJECT_TOTALS,
  PERMISSIONS.FINANCE_VIEW_ALL,
  PERMISSIONS.FINANCE_VIEW_SALARY,
  PERMISSIONS.FINANCE_MANAGE,
  PERMISSIONS.FINANCE_REQUEST_BUDGET_CHANGE,
]

const P = PERMISSIONS
const MANAGEMENT = [
  "workspace:admin", "workspace:create", "workspace:update",
  "member:invite", "member:remove", "member:update_role",
  "project:create", "project:update", "project:delete", "project:archive", "project:manage_access",
  "issue:create", "issue:update", "issue:delete", "issue:assign", "issue:update_status",
  "sprint:create", "sprint:update", "sprint:start", "sprint:complete", "sprint:delete",
  "team:create", "team:update", "team:delete", "team:manage_members",
  "role:create", "role:update", "role:delete",
  ...Object.values(P),
]

export const SYSTEM_ROLE_NAMES = {
  EMPLOYEE: "Employee / Project Executive",
  PROJECT_MANAGER: "Project Manager",
  SUPER_ADMIN: "Super Admin",
  HR_FOUNDER: "HR / Founder",
} as const

export interface SystemRoleSeed {
  name: string
  description: string
  permissions: string[]
  /** Always removed on seed, even if granted by hand (for roles adopted from older custom roles). */
  revoke?: string[]
}

export const SYSTEM_ROLES: SystemRoleSeed[] = [
  {
    name: SYSTEM_ROLE_NAMES.EMPLOYEE,
    description: "Own tasks, availability and project hours. No salary, cost, budget or revenue data.",
    permissions: [...BASE_MEMBER, P.CLIENT_VIEW],
  },
  {
    name: SYSTEM_ROLE_NAMES.PROJECT_MANAGER,
    description: "Their clients and projects: workload, allocations, JSRs and finance totals. No individual salaries or hourly cost.",
    permissions: [
      ...BASE_MEMBER, "issue:delete", "sprint:update", "sprint:start", "sprint:complete",
      "project:update", "project:manage_access",
      P.CLIENT_VIEW, P.RESOURCE_VIEW, P.RESOURCE_ALLOCATE,
      P.FINANCE_VIEW_PROJECT_TOTALS, P.FINANCE_REQUEST_BUDGET_CHANGE, P.REPORT_JSR,
    ],
    // The adopted legacy "Project Manager" role granted these; PMs must not manage workspaces or roles.
    revoke: ["workspace:admin", "role:assign", "role:create", "role:update", "role:delete"],
  },
  {
    name: SYSTEM_ROLE_NAMES.SUPER_ADMIN,
    description: "Everything across the agency, including salaries, costs, budgets, revenue and profitability.",
    permissions: MANAGEMENT,
  },
  {
    name: SYSTEM_ROLE_NAMES.HR_FOUNDER,
    description: "Full access including role changes and organisation settings.",
    permissions: MANAGEMENT,
  },
]

/** True if the user (JWT payload shape) holds `perm`, honouring the strict list. */
export function hasPermission(
  user: { roles?: string[]; permissions?: string[] } | null | undefined,
  perm: string
): boolean {
  const roles = user?.roles ?? []
  if (roles.includes("super-admin")) return true
  if (!STRICT_PERMISSIONS.includes(perm) && roles.includes("admin")) return true
  return (user?.permissions ?? []).includes(perm)
}

/**
 * Roles to put in a token: holders of `org:view_all` (Super Admin, HR / Founder app-roles)
 * also get `admin`, so every coarse visibility check treats them as org-wide.
 */
export function effectiveRoles(roles: string[], permissions: string[]): string[] {
  if (!permissions.includes(PERMISSIONS.ORG_VIEW_ALL)) return roles
  if (roles.includes("super-admin") || roles.includes("admin")) return roles
  return [...roles, "admin"]
}
