import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router";
import { ArrowDown, ArrowUp, ArrowUpDown, Flame, Search, X } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../app/components/ui/select";
import {
  createColumnHelper, flexRender, getCoreRowModel, getFilteredRowModel, getSortedRowModel, useReactTable,
  type ColumnFiltersState, type FilterFn, type SortingState,
} from "@tanstack/react-table";
import ScheduleModal from "../../components/ScheduleModal";
import { useAuth } from "../../context/AuthContext";
import {
  getTutorStudents, studentCourseDetail, studentSessionHistory, CURRENT_TUTOR_ID,
} from "../../data";
import { statusMeta } from "../../lib/constants";
import { getEnrolledCourses } from "../../hooks/useEnrollment";
import { byRecordDateDesc, labelToISO } from "../../lib/sessionOrder";
import type { Student, StudentStatus } from "../../types";

// Status order for sorting: the students who need the tutor most first.
const STATUS_RANK: Record<StudentStatus, number> = { "at-risk": 0, "needs-support": 1, "on-track": 2, exceeding: 3 };

type Row = {
  student: Student;
  courses: { course: string; score: number }[];
  lastSession?: { course: string; date: string };
  lastISO: string;
};

// Filters that compare exactly (status, grade) or look inside the course list.
const equals: FilterFn<Row> = (row, id, value) => value === "" || String(row.getValue(id)) === String(value);
const hasCourse: FilterFn<Row> = (row, _id, value) => !value || row.original.courses.some((c) => c.course === value);
const nameIncludes: FilterFn<Row> = (row, _id, value: string) =>
  !value || row.original.student.name.toLowerCase().includes(value.trim().toLowerCase());

const col = createColumnHelper<Row>();

// A filter dropdown (Radix Select from the UI kit). Unlike the browser's own
// <select>, whose option list opens on top of the box on macOS, this opens
// its list below the box. "" means no filter; Radix items can't use an empty
// value, so it's "all" inside.
function FilterSelect({ label, value, onChange, allLabel, options }: {
  label: string; value: string; onChange: (value: string) => void; allLabel: string;
  options: { value: string; label: string }[];
}) {
  return (
    <Select value={value || "all"} onValueChange={(v) => onChange(v === "all" ? "" : v)}>
      <SelectTrigger aria-label={label}
        className="w-auto min-w-[9rem] h-auto py-2 pl-3 pr-3 bg-background dark:bg-background border-border rounded-lg text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary/25 focus-visible:border-border cursor-pointer">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="rounded-lg">
        <SelectItem value="all" className="focus:bg-muted focus:text-foreground">{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="focus:bg-muted focus:text-foreground">{o.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// The tutor's students as one table, built on TanStack Table: search and
// filters above it; click a column heading to sort by it (again to reverse).
// Same look as Upcoming Sessions on Home (outlined card, grey header row,
// no avatars).
export default function MyStudents() {
  const { user } = useAuth();
  const tutorId = user?.tutorId ?? CURRENT_TUTOR_ID;
  const [modalStudent, setModalStudent] = useState<{ name: string; needsAttention: boolean } | null>(null);

  // Opened from a student elsewhere (/tutor/students#student-12): scroll to
  // that student's row and tint it briefly so it's easy to spot.
  const location = useLocation();
  const [highlightId, setHighlightId] = useState<string | null>(null);
  useEffect(() => {
    const id = location.hash.slice(1);
    if (!id) return;
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightId(id);
    const t = setTimeout(() => setHighlightId(null), 2500);
    return () => clearTimeout(t);
  }, [location.hash]);

  // One row per student, pre-sorted by name so ties in any sort read A–Z
  // (TanStack's sort keeps the original order for equal values).
  const data = useMemo<Row[]>(() => getTutorStudents(tutorId)
    .map((student) => {
      const enrolled = getEnrolledCourses(student.id, student.courses);
      const courses = (studentCourseDetail[student.id] ?? []).filter((sd) => enrolled.includes(sd.course));
      const lastSession = [...(studentSessionHistory[student.id] ?? [])].sort(byRecordDateDesc)[0];
      return { student, courses, lastSession, lastISO: lastSession ? labelToISO(lastSession.date) ?? "" : "" };
    })
    .sort((a, b) => a.student.name.localeCompare(b.student.name)), [tutorId]);

  const columns = useMemo(() => [
    col.accessor((r) => r.student.name, {
      id: "name", header: "Name", filterFn: nameIncludes, sortDescFirst: false,
      cell: (c) => <span className="font-medium text-foreground">{c.getValue()}</span>,
    }),
    col.accessor((r) => r.student.grade, {
      id: "grade", header: "Grade", filterFn: equals, sortDescFirst: false,
      cell: (c) => <span className="text-xs font-mono text-foreground">{c.getValue()}</span>,
    }),
    col.accessor((r) => r.student.status, {
      id: "status", header: "Status", filterFn: equals, sortDescFirst: false,
      sortingFn: (a, b) => STATUS_RANK[a.original.student.status] - STATUS_RANK[b.original.student.status],
      cell: (c) => {
        const meta = statusMeta[c.getValue()];
        return <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold whitespace-nowrap ${meta.cls}`}>{meta.label}</span>;
      },
    }),
    col.accessor((r) => r.student.progress, {
      id: "progress", header: "Progress", sortDescFirst: true,
      cell: (c) => (
        <div className="flex items-center gap-2">
          <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden">
            <div className="h-full rounded-full bg-primary" style={{ width: `${c.getValue()}%` }} />
          </div>
          <span className="text-xs font-mono text-foreground">{c.getValue()}%</span>
        </div>
      ),
    }),
    // An accessor (not a display column) so the course filter can apply to it.
    col.accessor((r) => r.courses.map((c) => c.course).join(", "), {
      id: "courses", header: "Courses", filterFn: hasCourse, enableSorting: false,
      cell: ({ row }) => row.original.courses.length === 0
        ? <span className="text-xs text-muted-foreground">None</span>
        : (
          <ul className="space-y-0.5">
            {row.original.courses.map((c) => (
              <li key={c.course} className="text-xs text-foreground whitespace-nowrap">
                {c.course} <span className="font-mono text-muted-foreground">{c.score}%</span>
              </li>
            ))}
          </ul>
        ),
    }),
    col.accessor((r) => r.student.streak, {
      id: "streak", header: "Streak", sortDescFirst: true,
      cell: (c) => (
        <span className="flex items-center gap-1 text-xs font-mono text-foreground whitespace-nowrap">
          <Flame className={`w-3.5 h-3.5 ${c.getValue() > 0 ? "text-brand-amber" : "text-muted-foreground"}`} />
          {c.getValue()}d
        </span>
      ),
    }),
    col.accessor((r) => r.student.sessions, {
      id: "sessions", header: "Sessions", sortDescFirst: true,
      cell: (c) => <span className="text-xs font-mono text-foreground">{c.getValue()}</span>,
    }),
    col.accessor("lastISO", {
      id: "last", header: "Last session", sortDescFirst: true,
      cell: ({ row }) => {
        const last = row.original.lastSession;
        return last
          ? <span className="text-xs text-muted-foreground"><span className="text-foreground">{last.course}</span><span className="block font-mono">{last.date}</span></span>
          : <span className="text-xs text-muted-foreground">None yet</span>;
      },
    }),
    col.display({
      id: "actions", header: () => <span className="sr-only">Actions</span>, enableSorting: false,
      cell: ({ row }) => {
        const s = row.original.student;
        const needsAttention = s.status === "at-risk" || s.status === "needs-support";
        return (
          <button
            onClick={() => setModalStudent({ name: s.name, needsAttention })}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-primary border border-primary/40 hover:bg-primary/5 transition-colors whitespace-nowrap"
          >
            {needsAttention ? "Schedule check-in" : "Schedule session"}
          </button>
        );
      },
    }),
  ], []);

  // Needs-attention first by default.
  const [sorting, setSorting] = useState<SortingState>([{ id: "status", desc: false }]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);

  const table = useReactTable({
    data,
    columns,
    state: { sorting, columnFilters },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    enableSortingRemoval: false,
  });

  // Filter controls read and write the table's column filters.
  const filterValue = (id: string) => (table.getColumn(id)?.getFilterValue() as string | undefined) ?? "";
  const setFilter = (id: string, value: string) => table.getColumn(id)?.setFilterValue(value || undefined);
  const filtering = columnFilters.length > 0;
  const shown = table.getRowModel().rows.length;

  const grades = [...new Set(data.map((r) => r.student.grade))].sort((a, b) => a - b);
  const allCourses = [...new Set(data.flatMap((r) => r.courses.map((c) => c.course)))].sort();


  return (
    <div className="p-6 space-y-4 max-w-screen-xl mx-auto">
      {/* Search and filters, with how many students they leave */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex-1 min-w-[12rem] max-w-xs">
          <span className="sr-only">Search students</span>
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input type="search" value={filterValue("name")} onChange={(e) => setFilter("name", e.target.value)} placeholder="Search by name"
            className="w-full appearance-none pl-9 pr-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
        </label>
        <FilterSelect label="Status" value={filterValue("status")} onChange={(v) => setFilter("status", v)} allLabel="All statuses"
          options={(Object.keys(STATUS_RANK) as StudentStatus[]).map((st) => ({ value: st, label: statusMeta[st].label }))} />
        <FilterSelect label="Grade" value={filterValue("grade")} onChange={(v) => setFilter("grade", v)} allLabel="All grades"
          options={grades.map((g) => ({ value: String(g), label: `Grade ${g}` }))} />
        <FilterSelect label="Course" value={filterValue("courses")} onChange={(v) => setFilter("courses", v)} allLabel="All courses"
          options={allCourses.map((c) => ({ value: c, label: c }))} />
        {filtering && (
          <button type="button" onClick={() => table.resetColumnFilters()}
            className="flex items-center gap-1 px-2 py-2 text-xs font-semibold text-primary hover:underline">
            <X className="w-3.5 h-3.5" /> Clear
          </button>
        )}
        <p className="ml-auto text-xs text-muted-foreground" aria-live="polite">
          {filtering ? `${shown} of ${data.length} students` : `${data.length} student${data.length === 1 ? "" : "s"}`}
        </p>
      </div>

      <div className="border border-border rounded-xl overflow-x-auto">
        <table className="w-full min-w-[60rem] text-sm">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wide border-b border-border bg-muted/40">
                {hg.headers.map((h, i) => {
                  const sorted = h.column.getIsSorted();
                  const edge = i === 0 ? "pl-5" : i === hg.headers.length - 1 ? "pr-5 text-right" : "";
                  if (!h.column.getCanSort()) {
                    return <th key={h.id} scope="col" className={`px-3 py-2 font-semibold ${edge}`}>{flexRender(h.column.columnDef.header, h.getContext())}</th>;
                  }
                  const Icon = !sorted ? ArrowUpDown : sorted === "asc" ? ArrowUp : ArrowDown;
                  return (
                    <th key={h.id} scope="col" aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : "none"} className={`px-3 py-2 font-semibold ${edge}`}>
                      <button type="button" onClick={h.column.getToggleSortingHandler()}
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide hover:text-foreground transition-colors ${sorted ? "text-foreground" : ""}`}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        <Icon className={`w-3 h-3 ${sorted ? "" : "opacity-40"}`} aria-hidden />
                      </button>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-border">
            {shown === 0 && (
              <tr>
                <td colSpan={columns.length} className="px-5 py-10 text-center text-sm text-muted-foreground">
                  No students match these filters.{" "}
                  <button type="button" onClick={() => table.resetColumnFilters()} className="font-semibold text-primary hover:underline">Clear filters</button>
                </td>
              </tr>
            )}
            {table.getRowModel().rows.map((row) => {
              const rowId = `student-${row.original.student.id}`;
              return (
                <tr key={row.id} id={rowId}
                  className={`align-top scroll-mt-4 transition-colors duration-500 ${highlightId === rowId ? "bg-primary/10" : ""}`}>
                  {row.getVisibleCells().map((cell, i, cells) => (
                    <td key={cell.id} className={`px-3 py-3 ${i === 0 ? "pl-5" : ""} ${i === cells.length - 1 ? "pr-5 text-right" : ""}`}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {modalStudent && (
        <ScheduleModal
          defaultStudent={modalStudent.name}
          defaultType={modalStudent.needsAttention ? "check-in" : undefined}
          onClose={() => setModalStudent(null)}
        />
      )}
    </div>
  );
}
