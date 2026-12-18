import { NavLink, useParams, useNavigate, useLocation } from "react-router-dom"
import {
  Layers,
  Bell,
  Settings,
  Search,
  Check,
  CheckSquare,
  ChevronsUpDown,
  LogOut,
  BarChart2,
  User as UserIcon,
  Users,
  Lock,
  Clock,
  KeyRound,
  Building2,
} from "lucide-react"
import { toast } from "sonner"
import { useProjects } from "@/api/hooks/useProjects"
import { useWorkspaces, useSearchWorkspaces, useRequestWorkspaceAccess, useWorkspaceAccessRequests } from "@/api/hooks/useWorkspaces"
import { useAuth, usePermission } from "@/stores/auth"
import { useCommandPalette } from "@/stores/command-palette"
import { useWorkspaceLabel } from "@/api/hooks/useAppConfig"
import { useUnreadCount } from "@/api/hooks/useNotifications"
import {
  Sidebar as SidebarRoot,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from "@/components/ui/sidebar"
import { useEffect, useState } from "react"
import type { ComponentProps } from "react"
type SidebarProps = ComponentProps<typeof SidebarRoot>
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

interface NavItem {
  to: string
  label: string
  icon: React.ComponentType
  active: boolean
  badge?: number
  end?: boolean
  show?: boolean
}

function renderNav(items: NavItem[]) {
  return items
    .filter((item) => item.show !== false)
    .map((item) => (
      <SidebarMenuItem key={item.to}>
        <SidebarMenuButton asChild isActive={item.active} tooltip={item.label}>
          <NavLink to={item.to} end={item.end}>
            <item.icon />
            <span className="flex-1">{item.label}</span>
            {!!item.badge && (
              <span className="ml-auto flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-medium text-white">
                {item.badge > 9 ? "9+" : item.badge}
              </span>
            )}
          </NavLink>
        </SidebarMenuButton>
      </SidebarMenuItem>
    ))
}

// ── Workspace Switcher (header) ───────────────────────────────────────────────

function WorkspaceSwitcher() {
  const label = useWorkspaceLabel()
  const { workspace, setWorkspace } = useAuth()
  const { data: workspaces } = useWorkspaces()
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [query, setQuery] = useState("")
  // Debounced copy of the search input — drives the server-side search of
  // public workspaces while cmdk filters the already-loaded lists instantly.
  const [debouncedQuery, setDebouncedQuery] = useState("")
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 250)
    return () => clearTimeout(t)
  }, [query])
  const { data: allPublic = [] } = useSearchWorkspaces(debouncedQuery, { enabled: dropdownOpen })
  const requestAccess = useRequestWorkspaceAccess()
  const navigate = useNavigate()

  // Track which workspaces the user has already requested access to (local state)
  const [requestedIds, setRequestedIds] = useState<Set<string>>(new Set())
  const [confirmWorkspace, setConfirmWorkspace] = useState<{ id: string; name: string } | null>(null)
  const [confirmMessage, setConfirmMessage] = useState("")

  const sortedWorkspaces = [...(workspaces ?? [])].sort((a, b) => a.name.localeCompare(b.name))
  const joinable = allPublic.filter((w) => !w.is_member).sort((a, b) => a.name.localeCompare(b.name))

  const handleConfirmRequest = () => {
    if (!confirmWorkspace) return
    requestAccess.mutate(
      { workspaceId: confirmWorkspace.id, message: confirmMessage.trim() || undefined },
      {
        onSuccess: () => {
          setRequestedIds((prev) => new Set([...prev, confirmWorkspace.id]))
          toast.success(`Access request sent for ${confirmWorkspace.name}`)
          setConfirmWorkspace(null)
        },
        onError: (err: any) => {
          toast.error(err.message ?? "Failed to send request")
          setConfirmWorkspace(null)
        },
      }
    )
  }

  return (
    <>
    <SidebarMenu>
      <SidebarMenuItem>
        <Popover
          open={dropdownOpen}
          onOpenChange={(open) => {
            setDropdownOpen(open)
            if (!open) {
              setQuery("")
              setDebouncedQuery("")
            }
          }}
        >
          <PopoverTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              {workspace?.logo_url ? (
                <img src={workspace.logo_url} alt={workspace.name} className="size-8 rounded-lg object-cover shrink-0" />
              ) : (
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-foreground text-background shrink-0">
                  <span className="text-[13px] font-bold">
                    {(workspace?.name?.[0] ?? "M").toUpperCase()}
                  </span>
                </div>
              )}
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">{workspace?.name ?? "Meridian"}</span>
                <span className="truncate text-xs text-sidebar-foreground/60">{workspace?.slug ?? ""}</span>
              </div>
              <ChevronsUpDown className="ml-auto size-4 shrink-0" />
            </SidebarMenuButton>
          </PopoverTrigger>
          <PopoverContent
            className="w-(--radix-popover-trigger-width) min-w-56 rounded-lg p-0"
            side="bottom"
            align="start"
            sideOffset={4}
          >
            <Command>
              <CommandInput
                placeholder={`Search ${label.lowerMany}...`}
                className="h-9 text-sm"
                value={query}
                onValueChange={setQuery}
              />
              <CommandList>
                <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">
                  No {label.lowerMany} found.
                </CommandEmpty>
                <CommandGroup heading={`My ${label.lowerMany}`}>
                  {sortedWorkspaces.map((w) => (
                    <CommandItem
                      key={w.id}
                      value={`${w.name} ${w.slug}`}
                      className="cursor-pointer gap-2 p-2"
                      onSelect={() => {
                        setWorkspace({ id: w.id, name: w.name, slug: w.slug, logo_url: w.logo_url })
                        setDropdownOpen(false)
                        navigate(`/${w.slug}/projects`)
                      }}
                    >
                      {w.logo_url ? (
                        <img src={w.logo_url} alt={w.name} className="size-6 rounded-sm object-cover shrink-0" />
                      ) : (
                        <div className="flex size-6 items-center justify-center rounded-sm bg-foreground text-background shrink-0">
                          <span className="text-[10px] font-bold">{w.name[0].toUpperCase()}</span>
                        </div>
                      )}
                      <span className="flex-1 truncate">{w.name}</span>
                      {w.id === workspace?.id && (
                        <Check className="size-3.5 text-muted-foreground shrink-0" />
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>

                {joinable.length > 0 && (
                  <CommandGroup heading={`Other ${label.lowerMany}`}>
                    {joinable.map((w) => {
                      const requested = requestedIds.has(w.id) || w.has_pending_request
                      return (
                        <CommandItem
                          key={w.id}
                          value={`${w.name} ${w.slug}`}
                          className="cursor-pointer gap-2 p-2"
                          disabled={requested}
                          onSelect={() => {
                            if (!requested) {
                              setConfirmWorkspace({ id: w.id, name: w.name })
                              setConfirmMessage("")
                            }
                          }}
                        >
                          <div className="flex size-6 items-center justify-center rounded-sm bg-muted text-muted-foreground shrink-0">
                            <span className="text-[10px] font-bold">{w.name[0].toUpperCase()}</span>
                          </div>
                          <span className="flex-1 truncate text-muted-foreground">{w.name}</span>
                          {requested ? (
                            <span className="text-[10px] text-muted-foreground shrink-0">Requested</span>
                          ) : (
                            <Lock className="size-3.5 text-muted-foreground shrink-0" />
                          )}
                        </CommandItem>
                      )
                    })}
                  </CommandGroup>
                )}
              </CommandList>
            </Command>
            {/* Outside the Command so it stays visible regardless of the filter */}
            <div className="border-t p-1">
              <button
                type="button"
                className="flex w-full cursor-pointer items-center gap-2 rounded-sm p-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                onClick={() => {
                  setDropdownOpen(false)
                  navigate("/setup")
                }}
              >
                <div className="flex size-6 items-center justify-center rounded-md border bg-background">
                  <span className="text-xs font-semibold">+</span>
                </div>
                <span>Create {label.lower}</span>
              </button>
            </div>
          </PopoverContent>
        </Popover>
      </SidebarMenuItem>
    </SidebarMenu>

    <Dialog open={!!confirmWorkspace} onOpenChange={(open) => { if (!open) setConfirmWorkspace(null) }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Request access to {confirmWorkspace?.name}?</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <p className="text-sm text-muted-foreground">
            A request will be sent to the {label.lower} admins. You'll be notified once it's approved.
          </p>
          <Input
            placeholder="Optional message to admins..."
            value={confirmMessage}
            onChange={(e) => setConfirmMessage(e.target.value)}
            className="h-9 text-sm"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => setConfirmWorkspace(null)}>
            Cancel
          </Button>
          <Button size="sm" disabled={requestAccess.isPending} onClick={handleConfirmRequest}>
            {requestAccess.isPending ? "Sending..." : "Send request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>
  )
}

// ── User nav (footer) ─────────────────────────────────────────────────────────

function NavUser() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const initials = user
    ? `${user.first_name?.[0] ?? ""}${user.last_name?.[0] ?? ""}`.toUpperCase() || user.email?.[0]?.toUpperCase() || "?"
    : "?"
  const fullName = user
    ? [user.first_name, user.last_name].filter(Boolean).join(" ") || user.email
    : "User"

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Avatar className="h-8 w-8 rounded-lg shrink-0">
                {user?.avatar_url && <AvatarImage src={user.avatar_url} alt={fullName ?? ""} className="object-cover" />}
                <AvatarFallback className="rounded-lg bg-foreground text-background text-xs font-medium">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">{fullName}</span>
                <span className="truncate text-xs text-sidebar-foreground/60">{user?.email ?? ""}</span>
              </div>
              <ChevronsUpDown className="ml-auto size-4 shrink-0" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side="top"
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <Avatar className="h-8 w-8 rounded-lg">
                  {user?.avatar_url && <AvatarImage src={user.avatar_url} alt={fullName ?? ""} className="object-cover" />}
                  <AvatarFallback className="rounded-lg bg-foreground text-background text-xs font-medium">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">{fullName}</span>
                  <span className="truncate text-xs text-muted-foreground">{user?.email ?? ""}</span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="cursor-pointer gap-2"
              onClick={() => navigate("/profile")}
            >
              <UserIcon className="size-4" />
              Profile
            </DropdownMenuItem>
            <DropdownMenuItem
              className="cursor-pointer gap-2"
              onClick={() => navigate("/profile/timesheets")}
            >
              <Clock className="size-4" />
              Timesheets
            </DropdownMenuItem>
            <DropdownMenuItem
              className="cursor-pointer gap-2"
              onClick={() => navigate("/profile/api-tokens")}
            >
              <KeyRound className="size-4" />
              API tokens
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive cursor-pointer"
              onClick={logout}
            >
              <LogOut className="size-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

// ── Main sidebar ──────────────────────────────────────────────────────────────

export function AppSidebar({ ...props }: SidebarProps) {
  const { workspace: workspaceSlug, projectKey } = useParams<{ workspace: string; projectKey: string }>()
  const { data: projects } = useProjects()
  const projectPendingCount = (projects ?? []).reduce((s, p) => s + (p.pending_request_count ?? 0), 0)
  const { toggle: openCommandPalette } = useCommandPalette()
  const { user, workspace: wsRef } = useAuth()
  const workspaceId = wsRef?.id ?? ""
  const _roles: string[] = user?.roles ?? []
  const _isAdmin = _roles.includes("super-admin") || _roles.includes("admin")
  const { data: _pendingRequests = [] } = useWorkspaceAccessRequests(workspaceId)
  const pendingCount = _isAdmin ? _pendingRequests.length : 0
  const location = useLocation()
  const ws = workspaceSlug ?? ""

  const isProjectsActive = location.pathname === `/${ws}/projects`
  const isMyTasksActive = location.pathname === `/${ws}/my-tasks`
  const isNotificationsActive = location.pathname.includes("/notifications")
  const { data: wsUnread = 0 } = useUnreadCount(workspaceId || undefined)
  const isSettingsActive = location.pathname.includes("/settings")
  const isWorkspaceReportingActive = location.pathname === `/${ws}/reporting`
  const isGlobalReportingActive = location.pathname.startsWith("/reporting")
  const isTeamDashboardActive = location.pathname.startsWith("/team")
  const canSeeTeam = usePermission("workspace:admin")
  const canSeeClients = usePermission("client:view", "client:view_all")
  const label = useWorkspaceLabel()

  return (
    <SidebarRoot collapsible="offcanvas" {...props}>
      {/* Workspace switcher */}
      <SidebarHeader>
        <WorkspaceSwitcher />
      </SidebarHeader>

      <SidebarContent>
        {/* Main nav */}
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {/* Search */}
              <SidebarMenuItem>
                <SidebarMenuButton onClick={openCommandPalette} tooltip="Search">
                  <Search />
                  <span>Search</span>
                  <kbd className="ml-auto hidden text-[10px] text-sidebar-foreground/40 font-mono sm:inline-flex">
                    ⌘K
                  </kbd>
                </SidebarMenuButton>
              </SidebarMenuItem>

              {/* This workspace (= client) */}
              {renderNav([
                { to: `/${ws}/projects`, label: "Projects", icon: Layers, active: isProjectsActive, badge: projectPendingCount, end: true },
                { to: `/${ws}/my-tasks`, label: "Tickets & Tasks", icon: CheckSquare, active: isMyTasksActive },
                { to: `/${ws}/reporting`, label: "Reports & JSR", icon: BarChart2, active: isWorkspaceReportingActive },
              ])}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* Agency-wide pages (Resource planning and Finance join with their phases) */}
        {(canSeeClients || canSeeTeam) && (
          <SidebarGroup>
            <SidebarGroupLabel>Agency</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {renderNav([
                  { to: `/${ws}/clients`, label: `All ${label.lowerMany}`, icon: Building2, active: location.pathname.startsWith(`/${ws}/clients`), show: canSeeClients },
                  { to: "/team", label: "Teams", icon: Users, active: isTeamDashboardActive, show: canSeeTeam },
                  { to: "/reporting", label: "Agency Reports", icon: BarChart2, active: isGlobalReportingActive, show: canSeeTeam },
                ])}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        <SidebarSeparator />
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {/* Notifications */}
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={isNotificationsActive} tooltip="Notifications">
                  <NavLink to={`/${ws}/notifications`}>
                    <Bell />
                    <span className="flex-1">Notifications</span>
                    {wsUnread > 0 && (
                      <span className="ml-auto flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-500 px-1 text-[10px] font-medium text-white">
                        {wsUnread > 9 ? "9+" : wsUnread}
                      </span>
                    )}
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>

              {/* Workspace Settings */}
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={isSettingsActive} tooltip="Settings">
                  <NavLink to={`/${ws}/settings`}>
                    <Settings />
                    <span className="flex-1">{label.one} settings</span>
                    {pendingCount > 0 && (
                      <span className="ml-auto flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-medium text-white">
                        {pendingCount > 9 ? "9+" : pendingCount}
                      </span>
                    )}
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* Recent projects */}
        {projects && projects.length > 0 && (
          <>
            <SidebarSeparator />
            <SidebarGroup>
              <SidebarGroupLabel>Recent</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {projects.slice(0, 5).map((p) => (
                    <SidebarMenuItem key={p.id}>
                      <SidebarMenuButton
                        asChild
                        isActive={p.identifier === projectKey}
                        tooltip={p.name}
                        className="data-[active=true]:bg-indigo-50 dark:data-[active=true]:bg-indigo-950/50 data-[active=true]:text-indigo-700 dark:data-[active=true]:text-indigo-300"
                      >
                        <NavLink to={`/${ws}/projects/${p.identifier}/board`}>
                          <span className="font-mono text-[10px] text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 px-1 py-0.5 rounded shrink-0">
                            {p.identifier}
                          </span>
                          <span className="truncate">{p.name}</span>
                        </NavLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </>
        )}

      </SidebarContent>

      {/* User footer */}
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </SidebarRoot>
  )
}
