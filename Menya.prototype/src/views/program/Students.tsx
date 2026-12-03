import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ChevronDown, ChevronRight, Flame, Minus, TrendingDown, TrendingUp, UserPlus, Upload, X } from "lucide-react";
import {
  createColumnHelper, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type FilterFn, type PaginationState, type SortingState,
} from "@tanstack/react-table";
import AddStudentModal from "../../components/AddStudentModal";
import ImportModal, { type ImportColumn } from "../../components/ImportModal";
import FilterSelect from "../../components/FilterSelect";
import SortableTable, { SearchBox, Toolbar } from "../../components/SortableTable";
import { useStudents } from "../../context/StudentsContext";
import { statusMeta, studentStatus } from "../../lib/constants";
import { getEnrolledCourses } from "../../hooks/useEnrollment";
import { studentCourseDetail } from "../../data";
import type { CourseDetail, Student, StudentStatus, TrendDirection } from "../../types";

interface StudentImportRow {
  name: string;
  grade: number;
  location: string;
  courses: string[];
}

const splitList = (raw: string) => raw.split(/[,;]/).map((s) => s.trim()).filter(Boolean);

const STUDENT_IMPORT_COLUMNS: ImportColumn<StudentImportRow>[] = [
  { key: "name", label: "Name", required: true, aliases: ["full name", "student name", "student"] },
  { key: "grade", label: "Grade", required: true, aliases: ["grade level"], parse: (raw) => Number(raw) },
  { key: "location", label: "Location", required: true, aliases: ["city", "city, state"] },
  { key: "courses", label: "Courses", required: true, aliases: ["course", "enrolled courses"], parse: splitList },
];

// Status order for sorting: the students who need a look first.
const STATUS_RANK: Record<StudentStatus, number> = { "at-risk": 0, "needs-support": 1, "on-track": 2, exceeding: 3 };

// One entry per enrolled course; `detail` is missing for a course with no
// recorded work yet (e.g. a student just added or imported).
type Row = { student: Student; courses: { course: string; detail?: CourseDetail }[] };

const TREND: Record<TrendDirection, { label: string; Icon: React.ElementType; cls: string }> = {
  up:   { label: "Improving", Icon: TrendingUp,   cls: "text-emerald-700 dark:text-emerald-300" },
  flat: { label: "Steady",    Icon: Minus,        cls: "text-muted-foreground" },
  down: { label: "Slipping",  Icon: TrendingDown, cls: "text-red-700 dark:text-red-300" },
};

// A student's courses, opened under their row: score, sessions, last session
// and trend per course.
function CourseDetails({ studentName, courses }: { studentName: string; courses: Row["courses"] }) {
  if (courses.length === 0) return <p className="py-2 text-sm text-muted-foreground">Not enrolled in any courses yet.</p>;
  const th = "px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground";
  return (
    <div className="ml-6 border border-border rounded-lg bg-card overflow-hidden">
      {/* Fixed widths so every student's course table lines up with the others. */}
      <table className="w-full text-sm table-fixed">
        <caption className="sr-only">{studentName}'s courses</caption>
        <colgroup>
          <col className="w-[24%]" /><col className="w-[24%]" /><col className="w-[14%]" /><col className="w-[18%]" /><col />
        </colgroup>
        <thead className="bg-muted/40 border-b border-border">
          <tr>
            <th scope="col" className={`${th} pl-4`}>Course</th>
            <th scope="col" className={th}>Score</th>
            <th scope="col" className={th}>Sessions</th>
            <th scope="col" className={th}>Last session</th>
            <th scope="col" className={`${th} pr-4`}>Trend</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {courses.map(({ course, detail }) => {
            const trend = detail ? TREND[detail.trend] : null;
            return (
              <tr key={course}>
                <th scope="row" className="pl-4 pr-3 py-2 text-left font-medium text-foreground whitespace-nowrap">{course}</th>
                {detail ? (
                  <>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-brand-amber" style={{ width: `${detail.score}%` }} />
                        </div>
                        <span className="text-xs font-mono text-foreground">{detail.score}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs font-mono text-foreground">{detail.sessions}</td>
                    <td className="px-3 py-2 text-xs font-mono text-foreground whitespace-nowrap">{detail.lastSession}</td>
                    <td className="pl-3 pr-4 py-2">
                      {trend && (
                        <span className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap ${trend.cls}`}>
                          <trend.Icon className="w-3.5 h-3.5" aria-hidden /> {trend.label}
                        </span>
                      )}
                    </td>
                  </>
                ) : (
                  <td colSpan={4} className="px-3 py-2 text-xs text-muted-foreground">No work recorded yet</td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const equals: FilterFn<Row> = (row, id, value) => !value || String(row.getValue(id)) === String(value);
const hasCourse: FilterFn<Row> = (row, _id, value) => !value || row.original.courses.some((c) => c.course === value);
const nameIncludes: FilterFn<Row> = (row, _id, value: string) =>
  !value || row.original.student.name.toLowerCase().includes(value.trim().toLowerCase());

const col = createColumnHelper<Row>();

// The whole roster as one table, like tutor My Students: search and filters
// above, click a heading to sort, click a row to open the student's profile.
export default function Students() {
  const { students, addStudents } = useStudents();
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  // Students whose course details are open (any number at once).
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set());
  const toggleExpanded = (id: number) => setExpanded((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  // Status lives in the URL (?status=at-risk) so links from elsewhere (the
  // Dashboard's outcome chart) land here pre-filtered, and back/forward keep it.
  const [searchParams, setSearchParams] = useSearchParams();
  const statusParam = searchParams.get("status") ?? "";
  const status = statusParam in STATUS_RANK ? statusParam : "";
  const setStatus = (value: string) => setSearchParams((prev) => {
    const next = new URLSearchParams(prev);
    if (value) next.set("status", value); else next.delete("status");
    return next;
  }, { replace: true });

  // Pre-sorted by name so ties in any sort read A–Z.
  const data = useMemo<Row[]>(() => students
    .map((student) => {
      const scores = studentCourseDetail[student.id] ?? [];
      const courses = getEnrolledCourses(student.id, student.courses)
        .map((course) => ({ course, detail: scores.find((d) => d.course === course) }));
      return { student, courses };
    })
    .sort((a, b) => a.student.name.localeCompare(b.student.name)), [students]);

  const columns = useMemo(() => [
    col.accessor((r) => r.student.name, {
      id: "name", header: "Name", filterFn: nameIncludes, sortDescFirst: false,
      // The chevron shows the row opens the student's courses; the name is the
      // way to their profile.
      cell: ({ row }) => {
        const open = expanded.has(row.original.student.id);
        return (
          <span className="flex items-center gap-2">
            {open ? <ChevronDown className="w-3.5 h-3.5 text-primary flex-shrink-0" aria-hidden /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" aria-hidden />}
            <Link to={`/program/students/${row.original.student.id}`} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}
              className="font-medium text-foreground hover:text-primary hover:underline underline-offset-2 whitespace-nowrap">
              {row.original.student.name}
            </Link>
          </span>
        );
      },
    }),
    col.accessor((r) => r.student.grade, {
      id: "grade", header: "Grade", filterFn: equals, sortDescFirst: false,
      cell: (c) => <span className="text-xs font-mono text-foreground">{c.getValue()}</span>,
    }),
    col.accessor((r) => r.student.status, {
      id: "status", header: "Status", sortDescFirst: false,
      sortingFn: (a, b) => STATUS_RANK[a.original.student.status] - STATUS_RANK[b.original.student.status],
      cell: (c) => {
        const meta = statusMeta[c.getValue()];
        return <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold whitespace-nowrap ${meta.cls}`}>{meta.label}</span>;
      },
    }),
    col.accessor((r) => r.student.progress, {
      id: "progress", header: "Progress", sortDescFirst: true,
      cell: (c) => (
        <div className="flex items-center gap-2">
          <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden">
            <div className="h-full rounded-full bg-brand-amber" style={{ width: `${c.getValue()}%` }} />
          </div>
          <span className="text-xs font-mono text-foreground">{c.getValue()}%</span>
        </div>
      ),
    }),
    // Hidden (see columnVisibility): only here so the Course filter can use it.
    // Courses show in the details under each row.
    col.accessor((r) => r.courses.map((c) => c.course).join(", "), {
      id: "courses", header: "Courses", filterFn: hasCourse, enableSorting: false,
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
  ], [expanded]);

  // Needs-attention first by default.
  const [sorting, setSorting] = useState<SortingState>([{ id: "status", desc: false }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 5 });
  const [name, setName] = useState("");
  const [grade, setGrade] = useState("");
  const [course, setCourse] = useState("");
  // Status is applied here rather than as a column filter, so the URL stays the one source.
  const rows = useMemo(() => (status ? data.filter((r) => r.student.status === status) : data), [data, status]);
  const columnFilters = useMemo(() => [
    ...(name ? [{ id: "name", value: name }] : []),
    ...(grade ? [{ id: "grade", value: grade }] : []),
    ...(course ? [{ id: "courses", value: course }] : []),
  ], [name, grade, course]);

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, columnFilters, pagination, columnVisibility: { courses: false } },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    // TanStack's own reset runs during the first render and React warns about
    // it, so go back to page 1 ourselves when the filters change (below).
    autoResetPageIndex: false,
    enableSortingRemoval: false,
  });

  useEffect(() => setPagination((p) => (p.pageIndex === 0 ? p : { ...p, pageIndex: 0 })), [columnFilters, status]);

  const filtering = !!(status || name || grade || course);
  const clearFilters = () => { setName(""); setGrade(""); setCourse(""); setStatus(""); };
  const grades = [...new Set(data.map((r) => r.student.grade))].sort((a, b) => a - b);
  const allCourses = [...new Set(data.flatMap((r) => r.courses.map((c) => c.course)))].sort();

  return (
    <div className="p-6 space-y-4 max-w-screen-xl mx-auto">
      <Toolbar>
        <SearchBox label="Search students" placeholder="Search by name" value={name} onChange={setName} />
        <FilterSelect label="Status" value={status} onChange={setStatus} allLabel="All statuses"
          options={(Object.keys(STATUS_RANK) as StudentStatus[]).map((st) => ({ value: st, label: statusMeta[st].label }))} />
        <FilterSelect label="Grade" value={grade} onChange={setGrade} allLabel="All grades"
          options={grades.map((g) => ({ value: String(g), label: `Grade ${g}` }))} />
        <FilterSelect label="Course" value={course} onChange={setCourse} allLabel="All courses"
          options={allCourses.map((c) => ({ value: c, label: c }))} />
        {filtering && (
          <button type="button" onClick={clearFilters} className="flex items-center gap-1 px-2 py-2 text-xs font-semibold text-primary hover:underline">
            <X className="w-3.5 h-3.5" /> Clear
          </button>
        )}
        {/* The count lives in the pager under the table. */}
        <button onClick={() => setImporting(true)}
          className="ml-auto flex items-center gap-2 border border-border text-foreground text-sm font-medium px-3.5 py-2 rounded-lg hover:bg-muted transition-colors">
          <Upload className="w-4 h-4" /> Import
        </button>
        <button onClick={() => setAdding(true)}
          className="flex items-center gap-2 bg-primary text-primary-foreground text-sm font-semibold px-3.5 py-2 rounded-lg hover:bg-primary/90 transition-colors">
          <UserPlus className="w-4 h-4" /> Add student
        </button>
      </Toolbar>

      <SortableTable
        table={table}
        minWidth="52rem"
        // The whole row opens and closes the student's courses.
        onRowClick={(row) => toggleExpanded(row.original.student.id)}
        rowExpanded={(row) => expanded.has(row.original.student.id)}
        rowLabel={(row) => `${row.original.student.name}'s courses`}
        paged
        itemLabel="students"
        renderExpanded={(row) => expanded.has(row.original.student.id)
          ? <div id={`courses-${row.original.student.id}`}><CourseDetails studentName={row.original.student.name} courses={row.original.courses} /></div>
          : null}
        empty={filtering
          ? <>No students match these filters. <button type="button" onClick={clearFilters} className="font-semibold text-primary hover:underline">Clear filters</button></>
          : "No students yet. Add one, or import a spreadsheet."}
      />

      {adding && <AddStudentModal onClose={() => setAdding(false)} />}
      {importing && (
        <ImportModal<StudentImportRow>
          title="Import Students"
          entityLabelSingular="student"
          entityLabelPlural="students"
          columns={STUDENT_IMPORT_COLUMNS}
          onImport={(rows) => addStudents(rows.map((r) => ({ ...r, status: studentStatus(0) })))}
          onClose={() => setImporting(false)}
        />
      )}
    </div>
  );
}
