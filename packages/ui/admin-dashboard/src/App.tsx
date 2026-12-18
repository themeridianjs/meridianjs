import { Navigate, Route, Routes, useNavigate, useParams, useLocation } from "react-router-dom"
import { useEffect, useRef, lazy, Suspense, type ReactNode } from "react"
import { Home, IndianRupee } from "lucide-react"
import Logo from "@/components/Logo"
import { useQueryClient } from "@tanstack/react-query"
import { useAuth, usePermission } from "@/stores/auth"
import { useWorkspaces } from "@/api/hooks/useWorkspaces"
import { useSetupStatus } from "@/api/hooks/useAuth"
import { useRealtimeEvents } from "@/hooks/useRealtimeEvents"
import { AppShell } from "@/components/layout/AppShell"
import { ProjectLayout } from "@/components/layout/ProjectLayout"
import { ReportingLayout } from "@/components/layout/ReportingLayout"
import { TeamDashboardLayout } from "@/components/layout/TeamDashboardLayout"
import { OrgSettingsLayout } from "@/components/layout/OrgSettingsLayout"
import { ProfileLayout } from "@/components/layout/ProfileLayout"
import { CommandPalette } from "@/components/CommandPalette"
import { LoginPage } from "@/pages/LoginPage"
import { RegisterPage } from "@/pages/RegisterPage"
import { SetupWorkspacePage } from "@/pages/SetupWorkspacePage"
import { AwaitingAccessPage } from "@/pages/AwaitingAccessPage"
import { ProjectsPage } from "@/pages/ProjectsPage"
import { ProjectBoardPage } from "@/pages/ProjectBoardPage"
import { MyTasksPage } from "@/pages/MyTasksPage"
import { NotificationsPage } from "@/pages/NotificationsPage"
import { SprintsPage } from "@/pages/SprintsPage"
import { InviteAcceptPage } from "@/pages/InviteAcceptPage"
import { ReportingPage } from "@/pages/ReportingPage"
import { ProjectReportsPage } from "@/pages/ProjectReportsPage"
import { ProjectActivityPage } from "@/pages/ProjectActivityPage"
import { OrgReportsPage } from "@/pages/OrgReportsPage"
import { SalariesPage } from "@/pages/SalariesPage"
import { PersonProfilePage } from "@/pages/PersonProfilePage"
import { PublicProjectPage } from "@/pages/public/PublicProjectPage"
import { GoogleCallbackPage } from "@/pages/GoogleCallbackPage"
import { ForgotPasswordPage } from "@/pages/ForgotPasswordPage"
import { ResetPasswordPage } from "@/pages/ResetPasswordPage"
import { RequestProjectAccessPage } from "@/pages/RequestProjectAccessPage"
import { RequestWorkspaceAccessPage } from "@/pages/RequestWorkspaceAccessPage"

// Heavy, less-frequently-hit pages are code-split so they stay out of the
// initial bundle (a login/first paint shouldn't pull in settings/detail code).
const ProjectIssuesPage = lazy(() => import("@/pages/ProjectIssuesPage").then(m => ({ default: m.ProjectIssuesPage })))
const ProjectAccessPage = lazy(() => import("@/pages/ProjectAccessPage").then(m => ({ default: m.ProjectAccessPage })))
const IssueDetailPage = lazy(() => import("@/pages/IssueDetailPage").then(m => ({ default: m.IssueDetailPage })))
const IssueNewPage = lazy(() => import("@/pages/IssueNewPage").then(m => ({ default: m.IssueNewPage })))
const WorkspaceSettingsPage = lazy(() => import("@/pages/WorkspaceSettingsPage").then(m => ({ default: m.WorkspaceSettingsPage })))
const RolesPage = lazy(() => import("@/pages/RolesPage").then(m => ({ default: m.RolesPage })))
const OrgSettingsPage = lazy(() => import("@/pages/OrgSettingsPage").then(m => ({ default: m.OrgSettingsPage })))
const ProfilePage = lazy(() => import("@/pages/ProfilePage").then(m => ({ default: m.ProfilePage })))

const ProjectTimelinePage = lazy(() => import("@/pages/ProjectTimelinePage").then(m => ({ default: m.ProjectTimelinePage })))
const ProjectFinancePage = lazy(() => import("@/pages/ProjectFinancePage").then(m => ({ default: m.ProjectFinancePage })))
const OverviewPage = lazy(() => import("@/pages/OverviewPage").then(m => ({ default: m.OverviewPage })))
const FinancePage = lazy(() => import("@/pages/FinancePage").then(m => ({ default: m.FinancePage })))
const ProjectHealthPage = lazy(() => import("@/pages/ProjectHealthPage").then(m => ({ default: m.ProjectHealthPage })))
const HealthReportDetailPage = lazy(() => import("@/pages/HealthReportDetailPage").then(m => ({ default: m.HealthReportDetailPage })))
const WorkspaceReportingPage = lazy(() => import("@/pages/WorkspaceReportingPage").then(m => ({ default: m.WorkspaceReportingPage })))
const TimesheetPage = lazy(() => import("@/pages/TimesheetPage").then(m => ({ default: m.TimesheetPage })))
const ApiTokensPage = lazy(() => import("@/pages/ApiTokensPage").then(m => ({ default: m.ApiTokensPage })))
const ClientsPage = lazy(() => import("@/pages/ClientsPage").then(m => ({ default: m.ClientsPage })))
const ResourcePlanningPage = lazy(() => import("@/pages/ResourcePlanningPage").then(m => ({ default: m.ResourcePlanningPage })))
const TeamDashboardPage = lazy(() => import("@/pages/TeamDashboardPage").then(m => ({ default: m.TeamDashboardPage })))

function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <>{children}</>
}

function RequireSuperAdmin({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  if (!user?.roles?.includes("super-admin")) return <Navigate to="/" replace />
  return <>{children}</>
}

/** /settings → the first settings page the user may open. */
function SettingsIndexRedirect() {
  const canOrg = usePermission("org:settings")
  const canRoles = usePermission("role:assign")
  const canSalaries = usePermission("finance:view_salary")
  return <Navigate to={canOrg ? "organization" : canRoles ? "roles" : canSalaries ? "salaries" : "/finance?tab=requests"} replace />
}

function RequirePermission({ perm, children }: { perm: string | string[]; children: ReactNode }) {
  if (!usePermission(...[perm].flat())) return <Navigate to="/" replace />
  return <>{children}</>
}

function RedirectIfAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth()
  const { data: setupStatus } = useSetupStatus()
  const location = useLocation()

  if (isAuthenticated) return <Navigate to="/" replace />

  // First-time setup: redirect /login → /register when no users exist yet
  if (setupStatus?.needsSetup && location.pathname === "/login") {
    return <Navigate to="/register" replace />
  }

  // After first setup, /register is only accessible when open registration is enabled
  if (setupStatus && !setupStatus.needsSetup && !setupStatus.registrationEnabled && location.pathname === "/register") {
    return <Navigate to="/login" replace />
  }

  return <>{children}</>
}

/** Redirects to the stored or first available workspace, or /setup if none. */
function WorkspaceRedirect() {
  const { workspace, setWorkspace, user } = useAuth()
  const navigate = useNavigate()
  // Always fetch workspaces to validate the stored workspace is still accessible
  const { data: workspaces, isLoading } = useWorkspaces()

  useEffect(() => {
    if (isLoading) return
    if (workspaces === undefined) return

    // If we have a stored workspace, validate it's still in the accessible list
    if (workspace) {
      const stillAccessible = workspaces.some((w) => w.id === workspace.id)
      if (stillAccessible) {
        navigate("/overview", { replace: true })
        return
      }
      // Stored workspace is no longer accessible — clear it and fall through
      setWorkspace(null)
    }

    if (workspaces.length > 0) {
      const w = workspaces[0]
      setWorkspace({ id: w.id, name: w.name, slug: w.slug, logo_url: w.logo_url })
      navigate("/overview", { replace: true })
    } else {
      navigate("/awaiting-access", { replace: true })
    }
  }, [workspaces, isLoading, navigate, setWorkspace, user, workspace])

  return (
    <div className="min-h-screen flex items-center justify-center">
      <Logo width={48} height={48} showText={false} loading />
    </div>
  )
}

/** Reads :workspace slug from URL, validates it, sets it in auth store, renders AppShell. */
function WorkspaceLayout() {
  const { workspace: slugParam } = useParams<{ workspace: string }>()
  const { workspace, setWorkspace, user } = useAuth()
  useRealtimeEvents()
  const navigate = useNavigate()
  const { data: workspaces, isLoading, isFetching } = useWorkspaces()

  const isSuperAdmin = user?.roles?.includes("super-admin") || user?.roles?.includes("admin")
  // If the slug isn't in the user's regular workspace list and user is privileged,
  // fire an org-scoped query to find any workspace (e.g. cross-workspace notification links).
  const needsOrgFallback = !isLoading && workspaces && !workspaces.find((w) => w.slug === slugParam) && isSuperAdmin
  const { data: orgWorkspaces, isLoading: orgLoading } = useWorkspaces(
    needsOrgFallback ? { orgScope: true } : false
  )

  useEffect(() => {
    if (isLoading || !workspaces) return

    const found = workspaces.find((w) => w.slug === slugParam)
    if (found) {
      if (found.id !== workspace?.id) {
        setWorkspace({ id: found.id, name: found.name, slug: found.slug, logo_url: found.logo_url })
      }
      return
    }

    // Super-admin fallback: check org-scoped workspaces
    if (isSuperAdmin) {
      if (orgLoading || !orgWorkspaces) return // still loading org list
      const orgFound = orgWorkspaces.find((w) => w.slug === slugParam)
      if (orgFound) {
        if (orgFound.id !== workspace?.id) {
          setWorkspace({ id: orgFound.id, name: orgFound.name, slug: orgFound.slug, logo_url: orgFound.logo_url })
        }
        return
      }
    }

    if (isFetching) {
      // Still refetching — wait for fresh data before redirecting
      return
    } else if (workspaces.length > 0) {
      // User has workspaces but not this one — let them request access
      navigate(`/request-workspace-access/${slugParam}`, { replace: true })
    } else {
      // No accessible workspaces at all — let them request access to the specific slug they tried
      setWorkspace(null)
      navigate(slugParam ? `/request-workspace-access/${slugParam}` : "/awaiting-access", { replace: true })
    }
  }, [workspaces, orgWorkspaces, slugParam, isLoading, isFetching, orgLoading, isSuperAdmin, workspace?.id, navigate, setWorkspace, user])

  const resolving = isLoading || (needsOrgFallback && orgLoading)
  if (resolving || !workspace || workspace.slug !== slugParam) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Logo width={48} height={48} showText={false} loading />
      </div>
    )
  }

  return (
    <>
      <AppShell />
      <CommandPalette />
    </>
  )
}

function useClearCacheOnLogout() {
  const { isAuthenticated } = useAuth()
  const queryClient = useQueryClient()
  const prevRef = useRef(isAuthenticated)

  useEffect(() => {
    if (prevRef.current && !isAuthenticated) {
      queryClient.clear()
    }
    prevRef.current = isAuthenticated
  }, [isAuthenticated, queryClient])
}

export function App() {
  useClearCacheOnLogout()
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-full text-sm text-muted-foreground">Loading…</div>}>
    <Routes>
      {/* Public */}
      <Route
        path="/login"
        element={
          <RedirectIfAuth>
            <LoginPage />
          </RedirectIfAuth>
        }
      />
      <Route
        path="/register"
        element={
          <RedirectIfAuth>
            <RegisterPage />
          </RedirectIfAuth>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <RedirectIfAuth>
            <ForgotPasswordPage />
          </RedirectIfAuth>
        }
      />
      <Route
        path="/reset-password"
        element={
          <RedirectIfAuth>
            <ResetPasswordPage />
          </RedirectIfAuth>
        }
      />

      {/* Invite accept — fully public, no auth required */}
      <Route path="/invite/:token" element={<InviteAcceptPage />} />

      {/* Google OAuth callback — fully public, outside /auth/* prefix so Vite proxy doesn't intercept */}
      <Route path="/oauth/google/callback" element={<GoogleCallbackPage />} />

      {/* Public project share — no auth required */}
      <Route path="/share/:token" element={<PublicProjectPage />} />

      {/* Global reporting — admin/super-admin only */}
      <Route
        path="/reporting"
        element={
          <RequireAuth>
            <RequirePermission perm="workspace:admin">
              <ReportingLayout />
            </RequirePermission>
          </RequireAuth>
        }
      >
        <Route index element={<ReportingPage />} />
      </Route>

      {/* Landing page: overview + PM dashboard */}
      <Route
        path="/overview"
        element={
          <RequireAuth>
            <ReportingLayout icon={Home} title="Overview" subtitle="Your day & the agency" />
          </RequireAuth>
        }
      >
        <Route index element={<Suspense fallback={<div className="flex items-center justify-center h-full text-sm text-muted-foreground">Loading…</div>}><OverviewPage /></Suspense>} />
      </Route>

      {/* Agency finance: profitability + budget requests */}
      <Route
        path="/finance"
        element={
          <RequireAuth>
            <RequirePermission perm={["finance:view_all", "finance:view_project_totals", "finance:view_salary", "finance:manage"]}>
              <ReportingLayout icon={IndianRupee} title="Finance" subtitle="Profitability & budgets" />
            </RequirePermission>
          </RequireAuth>
        }
      >
        <Route index element={<Suspense fallback={<div className="flex items-center justify-center h-full text-sm text-muted-foreground">Loading…</div>}><FinancePage /></Suspense>} />
      </Route>

      {/* Team Dashboard — admin/privileged only */}
      <Route
        path="/team"
        element={
          <RequireAuth>
            <RequirePermission perm="workspace:admin">
              <TeamDashboardLayout />
            </RequirePermission>
          </RequireAuth>
        }
      >
        <Route index element={<Suspense fallback={<div className="flex items-center justify-center h-full text-sm text-muted-foreground">Loading...</div>}><TeamDashboardPage /></Suspense>} />
      </Route>

      {/* Global settings (gear icon in the header) */}
      <Route
        path="/settings"
        element={
          <RequireAuth>
            <RequirePermission perm={["org:settings", "role:assign", "finance:view_salary", "finance:manage"]}>
              <OrgSettingsLayout />
            </RequirePermission>
          </RequireAuth>
        }
      >
        <Route index element={<SettingsIndexRedirect />} />
        <Route path="organization" element={<RequirePermission perm="org:settings"><OrgSettingsPage /></RequirePermission>} />
        <Route path="roles" element={<RequirePermission perm="role:assign"><RolesPage /></RequirePermission>} />
        <Route path="salaries" element={<RequirePermission perm="finance:view_salary"><SalariesPage /></RequirePermission>} />
        <Route path="budget-requests" element={<Navigate to="/finance?tab=requests" replace />} />
        <Route path="reports" element={<RequireSuperAdmin><OrgReportsPage /></RequireSuperAdmin>} />
      </Route>
      <Route path="/org/*" element={<Navigate to="/settings" replace />} />

      {/* User profile — auth required, workspace-independent */}
      <Route
        path="/profile"
        element={
          <RequireAuth>
            <ProfileLayout />
          </RequireAuth>
        }
      >
        <Route index element={<ProfilePage />} />
        <Route path="timesheets" element={<Suspense fallback={<div className="flex items-center justify-center h-full text-sm text-muted-foreground">Loading…</div>}><TimesheetPage /></Suspense>} />
        <Route path="api-tokens" element={<Suspense fallback={<div className="flex items-center justify-center h-full text-sm text-muted-foreground">Loading…</div>}><ApiTokensPage /></Suspense>} />
      </Route>

      {/* Employee profile + today's attendance */}
      <Route
        path="/people/:userId"
        element={
          <RequireAuth>
            <ProfileLayout />
          </RequireAuth>
        }
      >
        <Route index element={<PersonProfilePage />} />
      </Route>

      {/* All notifications across workspaces (the header bell) */}
      <Route
        path="/notifications"
        element={
          <RequireAuth>
            <ProfileLayout />
          </RequireAuth>
        }
      >
        <Route index element={<NotificationsPage scope="global" />} />
      </Route>

      {/* Workspace setup — auth required, no workspace needed */}
      <Route
        path="/setup"
        element={
          <RequireAuth>
            <SetupWorkspacePage />
          </RequireAuth>
        }
      />

      {/* Awaiting access — member with no workspace yet */}
      <Route
        path="/awaiting-access"
        element={
          <RequireAuth>
            <AwaitingAccessPage />
          </RequireAuth>
        }
      />

      {/* Request workspace access — navigated to a workspace the user doesn't belong to */}
      <Route
        path="/request-workspace-access/:slug"
        element={
          <RequireAuth>
            <RequestWorkspaceAccessPage />
          </RequireAuth>
        }
      />

      {/* Index — redirect to workspace */}
      <Route
        index
        element={
          <RequireAuth>
            <WorkspaceRedirect />
          </RequireAuth>
        }
      />

      {/* Workspace-scoped protected routes */}
      <Route
        path="/:workspace"
        element={
          <RequireAuth>
            <WorkspaceLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="projects" replace />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="projects/:projectKey" element={<ProjectLayout />}>
          <Route path="board" element={<ProjectBoardPage />} />
          <Route path="issues" element={<ProjectIssuesPage />} />
          <Route path="issues/new" element={<IssueNewPage />} />
          <Route path="issues/:issueId" element={<IssueDetailPage />} />
          <Route path="sprints" element={<SprintsPage />} />
          <Route path="timeline" element={<Suspense fallback={<div className="flex items-center justify-center h-full text-sm text-muted-foreground">Loading…</div>}><ProjectTimelinePage /></Suspense>} />
          <Route path="access" element={<ProjectAccessPage />} />
          <Route path="reports" element={<ProjectReportsPage />} />
          <Route path="finance" element={<Suspense fallback={<div className="flex items-center justify-center h-full text-sm text-muted-foreground">Loading…</div>}><ProjectFinancePage /></Suspense>} />
          <Route path="activity" element={<ProjectActivityPage />} />
          <Route path="health" element={<Suspense fallback={<div className="flex items-center justify-center h-full text-sm text-muted-foreground">Loading…</div>}><ProjectHealthPage /></Suspense>} />
          <Route path="health/:reportId" element={<Suspense fallback={<div className="flex items-center justify-center h-full text-sm text-muted-foreground">Loading…</div>}><HealthReportDetailPage /></Suspense>} />
        </Route>
        {/* Sibling of ProjectLayout — renders in AppShell without the project tab bar */}
        <Route path="projects/:projectKey/request-access" element={<RequestProjectAccessPage />} />
        <Route path="clients" element={<RequirePermission perm={["client:view", "client:view_all"]}><ClientsPage /></RequirePermission>} />
        <Route path="clients/:clientId" element={<Navigate to="../settings" replace />} />
        <Route path="resource-planning" element={<RequirePermission perm="resource:view"><ResourcePlanningPage /></RequirePermission>} />
        <Route path="my-tasks" element={<MyTasksPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="reporting" element={<Suspense fallback={<div className="flex items-center justify-center h-full text-sm text-muted-foreground">Loading…</div>}><WorkspaceReportingPage /></Suspense>} />
        <Route path="settings" element={<WorkspaceSettingsPage />} />
        <Route path="roles" element={<Navigate to="/settings/roles" replace />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  )
}
