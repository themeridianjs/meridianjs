import { useLocation, useParams } from "react-router-dom"
import { Bell, Layers, GitBranch, LayoutDashboard, Settings, Zap, CalendarRange, Lock, BarChart2, Activity, Building2, CheckSquare, IndianRupee } from "lucide-react"
import { useWorkspaceLabel } from "@/api/hooks/useAppConfig"
import { HeaderActions } from "@/components/layout/HeaderActions"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { useProjects } from "@/api/hooks/useProjects"

function useBreadcrumb() {
  const location = useLocation()
  const { projectKey } = useParams<{ projectKey: string }>()
  const { data: projects } = useProjects()
  const project = projects?.find((p) => p.identifier === projectKey)
  const label = useWorkspaceLabel()

  const path = location.pathname
  if (path.includes("/board"))
    return { icon: Layers, label: project ? `${project.name} / Board` : "Board" }
  if (path.includes("/issues"))
    return { icon: GitBranch, label: project ? `${project.name} / Issues` : "Issues" }
  if (path.includes("/sprints"))
    return { icon: Zap, label: project ? `${project.name} / Sprints` : "Sprints" }
  if (path.includes("/timeline"))
    return { icon: CalendarRange, label: project ? `${project.name} / Timeline` : "Timeline" }
  if (path.includes("/access"))
    return { icon: Lock, label: project ? `${project.name} / Access` : "Access" }
  if (path.includes("/reports"))
    return { icon: BarChart2, label: project ? `${project.name} / Reports` : "Reports" }
  if (path.endsWith("/finance") && project)
    return { icon: IndianRupee, label: `${project.name} / Finance` }
  if (path.includes("/activity"))
    return { icon: Activity, label: project ? `${project.name} / Activity` : "Activity" }
  if (path.endsWith("/projects"))
    return { icon: LayoutDashboard, label: "Projects" }
  if (path.endsWith("/clients"))
    return { icon: Building2, label: `All ${label.lowerMany}` }
  if (path.endsWith("/resource-planning"))
    return { icon: CalendarRange, label: "Resource Planning" }
  if (path.endsWith("/my-tasks"))
    return { icon: CheckSquare, label: "Tickets & Tasks" }
  if (path.endsWith("/reporting"))
    return { icon: BarChart2, label: "Reports & JSR" }
  if (path.includes("/notifications"))
    return { icon: Bell, label: "Notifications" }
  if (path.includes("/settings"))
    return { icon: Settings, label: `${label.one} settings` }
  return { icon: LayoutDashboard, label: "Meridian" }
}

export function Header() {
  const { icon: Icon, label } = useBreadcrumb()

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear w-full">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        {/* Sidebar toggle */}
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mx-2 data-[orientation=vertical]:h-4" />

        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-sm">
          <Icon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" strokeWidth={1.5} />
          <span className="font-medium">{label}</span>
        </div>

        {/* Right actions */}
        <HeaderActions />
      </div>
    </header>
  )
}
