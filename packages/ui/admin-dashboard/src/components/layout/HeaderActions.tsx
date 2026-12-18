import { Link, useLocation } from "react-router-dom"
import { BarChart2, Bell, Building2, Home, IndianRupee, Settings, Users, Wallet, type LucideIcon } from "lucide-react"
import { ThemeToggle } from "@/components/theme/ThemeToggle"
import { GlobalTimer } from "@/components/layout/GlobalTimer"
import { HeaderAttendance } from "@/components/people/Attendance"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useUnreadCount } from "@/api/hooks/useNotifications"
import { useWorkspaceLabel } from "@/api/hooks/useAppConfig"
import { useAuth, usePermission } from "@/stores/auth"
import { cn } from "@/lib/utils"

function NavIcon({ to, label, icon: Icon, badge = 0, className }: {
  to: string
  label: string
  icon: LucideIcon
  badge?: number
  className?: string
}) {
  const { pathname } = useLocation()
  const active = pathname === to || pathname.startsWith(`${to}/`)
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          asChild
          className={cn(
            "relative size-8 text-muted-foreground hover:text-foreground",
            active && "text-foreground bg-accent",
            className,
          )}
        >
          <Link to={to} aria-label={label}>
            <Icon className="h-4 w-4" strokeWidth={1.5} />
            {badge > 0 && (
              <span className="absolute -top-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-indigo text-[9px] font-bold text-white flex items-center justify-center leading-none">
                {badge > 9 ? "9+" : badge}
              </span>
            )}
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** Right side of every top bar: timer, agency-wide pages, theme, all-notifications bell, settings gear. */
export function HeaderActions() {
  const { data: unreadCount = 0 } = useUnreadCount()
  const { workspace } = useAuth()
  const label = useWorkspaceLabel()
  const canSeeClients = usePermission("client:view", "client:view_all")
  const canSeeTeam = usePermission("workspace:admin")
  const canSeeSalaries = usePermission("finance:view_salary")
  const canSeeFinance = usePermission("finance:view_all", "finance:view_project_totals", "finance:view_salary", "finance:manage")
  const canOpenSettings = usePermission("org:settings", "role:assign", "finance:view_salary")
  // Agency icons are desktop-only for now; there is no mobile entry yet.
  const agency = "hidden md:inline-flex"
  return (
    <div className="ml-auto flex items-center gap-1">
      <GlobalTimer />
      <HeaderAttendance />
      <NavIcon to="/overview" label="Overview" icon={Home} />
      {canSeeClients && workspace && (
        <NavIcon to={`/${workspace.slug}/clients`} label={`All ${label.lowerMany}`} icon={Building2} className={agency} />
      )}
      {canSeeTeam && <NavIcon to="/team" label="Teams" icon={Users} className={agency} />}
      {canSeeTeam && <NavIcon to="/reporting" label="Agency reports" icon={BarChart2} className={agency} />}
      {canSeeFinance && <NavIcon to="/finance" label="Finance" icon={IndianRupee} className={agency} />}
      {canSeeSalaries && <NavIcon to="/settings/salaries" label="Salaries & cost" icon={Wallet} className={agency} />}
      <span className="hidden md:flex"><ThemeToggle /></span>
      <NavIcon to="/notifications" label="All notifications" icon={Bell} badge={unreadCount} />
      {canOpenSettings && <NavIcon to="/settings" label="Settings" icon={Settings} />}
    </div>
  )
}
