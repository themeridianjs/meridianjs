import { Outlet, useNavigate } from "react-router-dom"
import { BarChart2, ArrowLeft, ChevronsUpDown, LogOut, type LucideIcon } from "lucide-react"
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
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Separator } from "@/components/ui/separator"
import { useWorkspaceLabel } from "@/api/hooks/useAppConfig"

function ReportingNavUser() {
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

interface LayoutProps { icon?: LucideIcon; title?: string; subtitle?: string }

function ReportingSidebar({ icon: Icon = BarChart2, title = "Reporting", subtitle = "Time analytics" }: LayoutProps) {
  const label = useWorkspaceLabel()
  const { workspace } = useAuth()
  const navigate = useNavigate()
  const ws = workspace?.slug ?? ""

  return (
    <SidebarRoot collapsible="offcanvas" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent"
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-foreground text-background shrink-0">
                <Icon className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">{title}</span>
                <span className="truncate text-xs text-sidebar-foreground/60">{subtitle}</span>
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
      </SidebarContent>

      <SidebarFooter>
        <ReportingNavUser />
      </SidebarFooter>
    </SidebarRoot>
  )
}

/** Standalone agency page shell (Reporting, Finance): back link, header actions, outlet. */
export function ReportingLayout(props: LayoutProps) {
  const { icon: Icon = BarChart2, title = "Reporting" } = props
  return (
    <SidebarProvider>
      <ReportingSidebar {...props} />
      <SidebarInset className="flex flex-col min-w-0">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b w-full">
          <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mx-2 data-[orientation=vertical]:h-4" />
            <div className="flex items-center gap-2 text-sm">
              <Icon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" strokeWidth={1.5} />
              <span className="font-medium">{title}</span>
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
