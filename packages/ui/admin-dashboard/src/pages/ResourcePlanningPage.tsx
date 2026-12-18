import { useMemo, useState } from "react"
import { addDays, format, startOfWeek } from "date-fns"
import { toast } from "sonner"
import { CalendarRange, ChevronLeft, ChevronRight, Pencil, Plus, Search, Trash2 } from "lucide-react"
import {
  usePlanningGrid, useSaveAllocation, useDeleteAllocation,
  type Allocation, type PlanningPerson, type PlanningProject, type WeekCell,
} from "@/api/hooks/useResourcePlanning"
import { useWorkspaces } from "@/api/hooks/useWorkspaces"
import { useWorkspaceLabel } from "@/api/hooks/useAppConfig"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { DatePicker } from "@/components/ui/date-picker"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

const ALL = "__all"
const ymd = (d: Date) => format(d, "yyyy-MM-dd")
const fromYmd = (s: string) => new Date(`${s}T00:00:00`)
const initials = (name: string) => name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase()

type Band = "off" | "none" | "under" | "ok" | "over"
function band(cell: WeekCell): Band {
  if (cell.load_pct === null) return "off"
  if (cell.load_pct === 0) return "none"
  if (cell.load_pct < 50) return "under"
  return cell.load_pct > 100 ? "over" : "ok"
}
const BAND_CLASS: Record<Band, string> = {
  off: "bg-muted/40 text-muted-foreground",
  none: "text-muted-foreground",
  under: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300",
  ok: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
  over: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
}

const isOver = (p: PlanningPerson) => p.weeks.some((w) => (w.load_pct ?? 0) > 100)
/** Under-used: average load across weeks with working hours is below 50%. */
function isUnder(p: PlanningPerson) {
  const open = p.weeks.filter((w) => w.capacity > 0)
  if (!open.length) return false
  return open.reduce((s, w) => s + w.allocated, 0) / open.reduce((s, w) => s + w.capacity, 0) < 0.5
}

/** Team-by-week grid: who is booked on what, and how full each week is. */
export function ResourcePlanningPage() {
  const label = useWorkspaceLabel()
  const [start, setStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }))
  const [weekCount, setWeekCount] = useState(8)
  const [department, setDepartment] = useState(ALL)
  const [workspaceId, setWorkspaceId] = useState(ALL)
  const [projectId, setProjectId] = useState(ALL)
  const [highlight, setHighlight] = useState<"all" | "over" | "under">("all")
  const [search, setSearch] = useState("")
  const [openUserId, setOpenUserId] = useState<string | null>(null)

  const { data, isLoading, isError, error } = usePlanningGrid({
    from: ymd(start),
    to: ymd(addDays(start, weekCount * 7 - 1)),
    department: department === ALL ? undefined : department,
    workspace_id: workspaceId === ALL ? undefined : workspaceId,
    project_id: projectId === ALL ? undefined : projectId,
  })
  const { data: workspaces = [] } = useWorkspaces()

  const people = data?.people ?? []
  const counts = useMemo(() => ({ over: people.filter(isOver).length, under: people.filter(isUnder).length }), [people])
  const term = search.trim().toLowerCase()
  const shown = (highlight === "all" ? people : people.filter(highlight === "over" ? isOver : isUnder))
    .filter((p) => !term || [p.name, p.designation, p.department].some((v) => v?.toLowerCase().includes(term)))
  const openPerson = people.find((p) => p.user_id === openUserId) ?? null
  const projectOptions = (data?.projects ?? []).filter((p) => workspaceId === ALL || p.workspace_id === workspaceId)

  return (
    <div className="p-2 pb-24 md:pb-2">
      <div className="bg-white dark:bg-card border border-border rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-b border-border">
          <h1 className="text-base font-semibold">Resource planning</h1>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" aria-label="Previous weeks" onClick={() => setStart(addDays(start, -7))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" className="h-8" onClick={() => setStart(startOfWeek(new Date(), { weekStartsOn: 1 }))}>This week</Button>
            <Button variant="outline" size="icon" className="h-8 w-8" aria-label="Next weeks" onClick={() => setStart(addDays(start, 7))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Select value={String(weekCount)} onValueChange={(v) => setWeekCount(Number(v))}>
              <SelectTrigger className="h-8 w-[110px]" aria-label="Weeks shown"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[4, 8, 12, 26].map((n) => <SelectItem key={n} value={String(n)}>{n} weeks</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-col gap-2 px-4 md:px-6 py-3 border-b border-border md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect label="Department" value={department} onChange={setDepartment} options={(data?.departments ?? []).map((d) => ({ value: d, label: d }))} />
            <FilterSelect
              label={label.one}
              value={workspaceId}
              onChange={(v) => { setWorkspaceId(v); setProjectId(ALL) }}
              options={workspaces.map((w) => ({ value: w.id, label: w.name }))}
            />
            <FilterSelect label="Project" value={projectId} onChange={setProjectId} options={projectOptions.map((p) => ({ value: p.id, label: p.name }))} />
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                aria-label="Search people"
                placeholder="Search people..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-8 w-full md:w-[200px] text-xs bg-transparent"
              />
            </div>
          </div>
          <div className="flex items-center gap-1">
            {([
              ["all", `Everyone · ${people.length}`],
              ["over", `Over-allocated · ${counts.over}`],
              ["under", `Under-used · ${counts.under}`],
            ] as const).map(([key, text]) => (
              <button
                key={key}
                onClick={() => setHighlight(key)}
                className={cn(
                  "px-3 h-7 rounded-md text-xs font-medium transition-colors",
                  highlight === key ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground hover:bg-muted",
                )}
              >
                {text}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="divide-y divide-border">
            {[1, 2, 3, 4].map((i) => <div key={i} className="px-6 py-3"><Skeleton className="h-6 w-full" /></div>)}
          </div>
        ) : isError ? (
          <p className="px-6 py-10 text-sm text-muted-foreground">{(error as Error)?.message ?? "Could not load the plan."}</p>
        ) : !shown.length ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center mb-3">
              <CalendarRange className="h-5 w-5 text-muted-foreground" />
            </div>
            <p className="text-sm font-medium mb-1">No people match</p>
            <p className="text-sm text-muted-foreground">Try adjusting your filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-medium text-[#6b7280]">
                  <th className="sticky left-0 z-10 bg-white dark:bg-card text-left font-medium px-6 py-2.5 min-w-[220px]">Person</th>
                  {data!.weeks.map((w) => (
                    <th key={w} className="font-medium px-1 py-2.5 min-w-[76px] text-center whitespace-nowrap">{format(fromYmd(w), "MMM d")}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shown.map((p) => (
                  <tr key={p.user_id} className="hover:bg-[#f9fafb] dark:hover:bg-muted/30">
                    <td className="sticky left-0 z-10 bg-white dark:bg-card px-6 py-2">
                      <button className="flex items-center gap-2 min-w-0 text-left" onClick={() => setOpenUserId(p.user_id)}>
                        <Avatar className="h-7 w-7 rounded-md shrink-0">
                          {p.avatar_url && <AvatarImage src={p.avatar_url} alt={p.name} />}
                          <AvatarFallback className="rounded-md bg-foreground text-background text-[10px] font-medium">{initials(p.name)}</AvatarFallback>
                        </Avatar>
                        <span className="min-w-0">
                          <span className="block truncate font-medium hover:underline">{p.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">{[p.designation, p.department].filter(Boolean).join(" · ") || "—"}</span>
                        </span>
                      </button>
                    </td>
                    {p.weeks.map((cell) => <Cell key={cell.week} cell={cell} person={p} />)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 px-6 py-3 border-t border-border text-xs text-muted-foreground">
          <Legend band="under" text="Under 50%" />
          <Legend band="ok" text="50–100%" />
          <Legend band="over" text="Over 100%" />
          <Legend band="off" text="No working hours" />
          <span className="ml-auto">Capacity = working days − holidays − leave, × {data?.hours_per_day ?? 8}h. Click a person to manage allocations.</span>
        </div>
      </div>

      <AllocationSheet person={openPerson} projects={data?.projects ?? []} onClose={() => setOpenUserId(null)} />
    </div>
  )
}

function FilterSelect({ label, value, onChange, options }: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <SearchableSelect
      aria-label={label}
      value={value}
      onValueChange={onChange}
      className="h-8 w-[170px] text-xs"
      searchPlaceholder={`Search ${label.toLowerCase()}s…`}
      emptyText="No matches."
      options={[{ value: ALL, label: `All ${label.toLowerCase()}s` }, ...options]}
    />
  )
}

function Legend({ band: b, text }: { band: Band; text: string }) {
  return <span className="flex items-center gap-1.5"><span className={cn("h-3 w-3 rounded-sm border border-border", BAND_CLASS[b])} />{text}</span>
}

function Cell({ cell, person }: { cell: WeekCell; person: PlanningPerson }) {
  const b = band(cell)
  const weekEnd = ymd(addDays(fromYmd(cell.week), 6))
  const inWeek = person.allocations.filter((a) => a.start_date <= weekEnd && a.end_date >= cell.week)
  const visibleHours = inWeek.reduce((s, a) => s + a.hours_per_week, 0)
  return (
    <td className="px-1 py-1.5">
      <Tooltip>
        <TooltipTrigger asChild>
          <div className={cn("mx-auto flex h-9 w-[72px] flex-col items-center justify-center rounded-md tabular-nums", BAND_CLASS[b])}>
            <span className="text-xs font-semibold leading-none">{cell.load_pct === null ? "Off" : `${cell.load_pct}%`}</span>
            <span className="text-[10px] leading-none mt-1 opacity-80">{cell.allocated}/{cell.capacity}h</span>
          </div>
        </TooltipTrigger>
        <TooltipContent className="text-xs">
          <p className="font-medium mb-1">Week of {format(fromYmd(cell.week), "MMM d")}: {cell.allocated}h booked of {cell.capacity}h</p>
          {inWeek.map((a) => <p key={a.id}>{a.project_name ?? "Project"} · {a.hours_per_week}h/wk</p>)}
          {/* Allocations on projects the viewer can't see are counted but not named. */}
          {cell.allocated > 0 && !inWeek.length && <p>Other projects</p>}
          {inWeek.length > 0 && cell.allocated > visibleHours + 0.01 && <p>+ other projects</p>}
        </TooltipContent>
      </Tooltip>
    </td>
  )
}

interface FormState {
  id?: string
  project_id: string
  start_date: string
  end_date: string
  hours_per_week: string
  note: string
}

function AllocationSheet({ person, projects, onClose }: { person: PlanningPerson | null; projects: PlanningProject[]; onClose: () => void }) {
  const [form, setForm] = useState<FormState | null>(null)
  const [deleting, setDeleting] = useState<Allocation | null>(null)
  const save = useSaveAllocation()
  const remove = useDeleteAllocation()
  const allocatable = projects.filter((p) => p.can_allocate)

  const startNew = () => {
    const monday = startOfWeek(new Date(), { weekStartsOn: 1 })
    setForm({ project_id: "", start_date: ymd(monday), end_date: ymd(addDays(monday, 27)), hours_per_week: "", note: "" })
  }
  const close = () => { setForm(null); onClose() }

  const submit = () => {
    if (!person || !form) return
    const hours = Number(form.hours_per_week)
    if (!form.project_id) return toast.error("Pick a project")
    if (!Number.isInteger(hours) || hours <= 0) return toast.error("Enter whole hours per week")
    if (form.end_date < form.start_date) return toast.error("End date must be on or after the start date")
    save.mutate(
      { id: form.id, user_id: person.user_id, project_id: form.project_id, start_date: form.start_date, end_date: form.end_date, hours_per_week: hours, note: form.note.trim() || null },
      {
        onSuccess: () => { toast.success(form.id ? "Allocation updated" : "Allocation added"); setForm(null) },
        onError: (e: any) => toast.error(e?.message ?? "Failed to save allocation"),
      },
    )
  }

  return (
    <Sheet open={!!person} onOpenChange={(o) => { if (!o) close() }}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        {person && (
          <>
            <SheetHeader>
              <SheetTitle>{person.name}</SheetTitle>
              <SheetDescription>{[person.designation, person.department].filter(Boolean).join(" · ") || "Allocations"}</SheetDescription>
            </SheetHeader>

            <div className="px-6 pb-6">
            <div className="mt-2 space-y-2">
              {!person.allocations.length && <p className="text-sm text-muted-foreground">No allocations in this period.</p>}
              {person.allocations.map((a) => (
                <div key={a.id} className="flex items-start justify-between gap-2 rounded-lg border border-border px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{a.project_name ?? "Project"}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.hours_per_week}h/week · {format(fromYmd(a.start_date), "MMM d")} – {format(fromYmd(a.end_date), "MMM d, yyyy")}
                    </p>
                    {a.note && <p className="text-xs text-muted-foreground mt-0.5">{a.note}</p>}
                  </div>
                  {a.editable && (
                    <div className="flex shrink-0">
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Edit allocation"
                        onClick={() => setForm({ id: a.id, project_id: a.project_id, start_date: a.start_date, end_date: a.end_date, hours_per_week: String(a.hours_per_week), note: a.note ?? "" })}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" aria-label="Delete allocation" onClick={() => setDeleting(a)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {form ? (
              <form className="mt-5 space-y-3 rounded-lg border border-border p-3" onSubmit={(e) => { e.preventDefault(); submit() }}>
                <p className="text-sm font-semibold">{form.id ? "Edit allocation" : "New allocation"}</p>
                <div className="space-y-1.5">
                  <Label>Project</Label>
                  <SearchableSelect
                    aria-label="Project"
                    value={form.project_id}
                    onValueChange={(v) => setForm({ ...form, project_id: v })}
                    placeholder="Pick a project"
                    searchPlaceholder="Search projects…"
                    emptyText="No projects found."
                    options={allocatable.map((p) => ({ value: p.id, label: p.name, keywords: p.identifier }))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-1.5">
                    <Label>From</Label>
                    <DatePicker className="h-9 w-full" value={fromYmd(form.start_date)} onChange={(d) => d && setForm({ ...form, start_date: ymd(d) })} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label>To</Label>
                    <DatePicker className="h-9 w-full" value={fromYmd(form.end_date)} onChange={(d) => d && setForm({ ...form, end_date: ymd(d) })} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="alloc-hours">Hours per week</Label>
                  <Input id="alloc-hours" type="number" min={1} max={168} step={1} className="h-9" value={form.hours_per_week}
                    onChange={(e) => setForm({ ...form, hours_per_week: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="alloc-note">Note</Label>
                  <Input id="alloc-note" maxLength={500} className="h-9" placeholder="Optional" value={form.note}
                    onChange={(e) => setForm({ ...form, note: e.target.value })} />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setForm(null)}>Cancel</Button>
                  <Button type="submit" size="sm" disabled={save.isPending}>{form.id ? "Save" : "Add"}</Button>
                </div>
              </form>
            ) : allocatable.length > 0 ? (
              <Button size="sm" variant="outline" className="mt-4" onClick={startNew}>
                <Plus className="h-4 w-4" />
                Allocate to a project
              </Button>
            ) : (
              <p className="mt-4 text-xs text-muted-foreground">You can allocate people only on projects you manage.</p>
            )}
            </div>
          </>
        )}
      </SheetContent>
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id, {
          onSuccess: () => { toast.success("Allocation removed"); setDeleting(null) },
          onError: (e: any) => toast.error(e?.message ?? "Failed to remove allocation"),
        })}
        title="Remove allocation?"
        description={deleting ? `${deleting.project_name ?? "Project"}, ${deleting.hours_per_week}h/week. This can't be undone.` : ""}
        confirmLabel="Remove"
        variant="destructive"
        loading={remove.isPending}
      />
    </Sheet>
  )
}
