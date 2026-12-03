import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Flame, UserPlus, Upload, X } from "lucide-react";
import {
  createColumnHelper, getCoreRowModel, getFilteredRowModel, getSortedRowModel, useReactTable,
  type FilterFn, type SortingState,
} from "@tanstack/react-table";
import AddStudentModal from "../../components/AddStudentModal";
import ImportModal, { type ImportColumn } from "../../components/ImportModal";
import FilterSelect from "../../components/FilterSelect";
import SortableTable, { SearchBox, Toolbar } from "../../components/SortableTable";
import { useStudents } from "../../context/StudentsContext";
import { statusMeta, studentStatus } from "../../lib/constants";
import { getEnrolledCourses } from "../../hooks/useEnrollment";
import { studentCourseDetail } from "../../data";
import type { Student, StudentStatus } from "../../types";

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

type Row = { student: Student; courses: { course: string; score?: number }[] };

const equals: FilterFn<Row> = (row, id, value) => !value || String(row.getValue(id)) === String(value);
const hasCourse: FilterFn<Row> = (row, _id, value) => !value || row.original.courses.some((c) => c.course === value);
const nameIncludes: FilterFn<Row> = (row, _id, value: string) =>
  !value || row.original.student.name.toLowerCase().includes(value.trim().toLowerCase());

const col = createColumnHelper<Row>();

// The whole roster as one table, like tutor My Students: search and filters
// above, click a heading to sort, click a row to open the student's profile.
export default function Students() {
  const navigate = useNavigate();
  const { students, addStudents } = useStudents();
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);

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
        .map((course) => ({ course, score: scores.find((d) => d.course === course)?.score }));
      return { student, courses };
    })
    .sort((a, b) => a.student.name.localeCompare(b.student.name)), [students]);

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
    col.accessor((r) => r.courses.map((c) => c.course).join(", "), {
      id: "courses", header: "Courses", filterFn: hasCourse, enableSorting: false,
      cell: ({ row }) => row.original.courses.length === 0
        ? <span className="text-xs text-muted-foreground">None</span>
        : (
          <ul className="space-y-0.5">
            {row.original.courses.map((c) => (
              <li key={c.course} className="text-xs text-foreground whitespace-nowrap">
                {c.course}{c.score !== undefined && <span className="font-mono text-muted-foreground"> {c.score}%</span>}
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
  ], []);

  // Needs-attention first by default.
  const [sorting, setSorting] = useState<SortingState>([{ id: "status", desc: false }]);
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
    state: { sorting, columnFilters },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    enableSortingRemoval: false,
  });

  const filtering = !!(status || name || grade || course);
  const clearFilters = () => { setName(""); setGrade(""); setCourse(""); setStatus(""); };
  const shown = table.getRowModel().rows.length;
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
        <p className="ml-auto text-xs text-muted-foreground" aria-live="polite">
          {filtering ? `${shown} of ${data.length} students` : `${data.length} student${data.length === 1 ? "" : "s"}`}
        </p>
        <button onClick={() => setImporting(true)}
          className="flex items-center gap-2 border border-border text-foreground text-sm font-medium px-3.5 py-2 rounded-lg hover:bg-muted transition-colors">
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
        onRowClick={(row) => navigate(`/program/students/${row.original.student.id}`)}
        rowLabel={(row) => `Open ${row.original.student.name}`}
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
