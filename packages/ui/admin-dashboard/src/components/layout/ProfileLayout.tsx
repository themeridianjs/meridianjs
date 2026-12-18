import { Outlet, useNavigate, NavLink, useLocation } from "react-router-dom"
import { User, ArrowLeft, Clock, ChevronsUpDown, LogOut, KeyRound, Bell } from "lucide-react"
import { useAuth } from "@/stores/auth"
import { HeaderActions } from "@/components/layout/HeaderActions"
import {
  Sidebar as SidebarRoot,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Separator } from "@/components/ui/separator"
import { useWorkspaceLabel } from "@/api/hooks/useAppConfig"

function ProfileNavUser() {
  const { user, logout } = useAuth()
  const initials = user
    ? `${user.first_name?.[0] ?? ""}${user.last_name?.[0] ?? ""}`.toUpperCase() || user.email[0].toUpperCase()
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
                {user?.avatar_url && (
                  <AvatarImage src={user.avatar_url} alt={fullName ?? ""} className="object-cover" />
                )}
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

function ProfileSidebar() {
  const label = useWorkspaceLabel()
  const { workspace } = useAuth()
  const navigate = useNavigate()
  const ws = workspace?.slug ?? ""

  return (
    <SidebarRoot collapsible="offcanvas" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-foreground text-background shrink-0">
                <User className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">Profile</span>
                <span className="truncate text-xs text-sidebar-foreground/60">Personal settings</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => navigate(ws ? `/${ws}/projects` : "/")}
                  tooltip={`Back to ${label.lower}`}
                >
                  <ArrowLeft />
                  <span>Back to {label.lower}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <NavLink to="/profile" end>
                  {({ isActive }) => (
                    <SidebarMenuButton isActive={isActive} tooltip="Profile">
                      <User />
                      <span>Profile</span>
                    </SidebarMenuButton>
                  )}
                </NavLink>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <NavLink to="/notifications">
                  {({ isActive }) => (
                    <SidebarMenuButton isActive={isActive} tooltip="All notifications">
                      <Bell />
                      <span>All notifications</span>
                    </SidebarMenuButton>
                  )}
                </NavLink>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <NavLink to="/profile/timesheets">
                  {({ isActive }) => (
                    <SidebarMenuButton isActive={isActive} tooltip="Timesheets">
                      <Clock />
                      <span>Timesheets</span>
                    </SidebarMenuButton>
                  )}
                </NavLink>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <NavLink to="/profile/api-tokens">
                  {({ isActive }) => (
                    <SidebarMenuButton isActive={isActive} tooltip="API Tokens">
                      <KeyRound />
                      <span>API Tokens</span>
                    </SidebarMenuButton>
                  )}
                </NavLink>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <ProfileNavUser />
      </SidebarFooter>
    </SidebarRoot>
  )
}

export function ProfileLayout() {
  const location = useLocation()
  const isTimesheets = location.pathname.includes("/timesheets")
  const isApiTokens = location.pathname.includes("/api-tokens")
  const pageTitle = isTimesheets ? "Timesheets" : isApiTokens ? "API Tokens" : "Profile"
  const PageIcon = isTimesheets ? Clock : isApiTokens ? KeyRound : User

  return (
    <SidebarProvider>
      <ProfileSidebar />
      <SidebarInset className="flex flex-col min-w-0">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b w-full">
          <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mx-2 data-[orientation=vertical]:h-4" />
            <div className="flex items-center gap-2 text-sm">
              <PageIcon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" strokeWidth={1.5} />
              <span className="font-medium">{pageTitle}</span>
            </div>
            <HeaderActions />
          </div>
        </header>
        <div className="flex flex-1 flex-col min-h-0 overflow-y-auto overflow-x-hidden">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
