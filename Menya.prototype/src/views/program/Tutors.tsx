import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { UserPlus, Upload, X } from "lucide-react";
import {
  createColumnHelper, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type FilterFn, type PaginationState, type SortingState,
} from "@tanstack/react-table";
import CourseTag from "../../components/CourseTag";
import AddTutorModal from "../../components/AddTutorModal";
import ImportModal, { type ImportColumn } from "../../components/ImportModal";
import FilterSelect from "../../components/FilterSelect";
import SortableTable, { SearchBox, Toolbar } from "../../components/SortableTable";
import { useTutors } from "../../context/TutorsContext";
import { useSessions } from "../../context/SessionsContext";
import { useRecurringSlots } from "../../context/RecurringSlotsContext";
import { ALL_COURSES, PREFERENCE_DAYS, TUTOR_GRADES } from "../../lib/constants";
import type { Tutor } from "../../types";

// Mon-first ordering for a tutor's recurring days, so "Mon, Wed" never renders "Wed, Mon".
const WEEKDAY_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

interface TutorImportRow {
  firstName: string;
  lastName: string;
  courses: string[];
  grades: number[];
  description: string;
}

const splitList = (raw: string) => raw.split(/[,;]/).map((s) => s.trim()).filter(Boolean);

const TUTOR_IMPORT_COLUMNS: ImportColumn<TutorImportRow>[] = [
  { key: "firstName", label: "First Name", required: true, aliases: ["first"] },
  { key: "lastName", label: "Last Name", required: true, aliases: ["last"] },
  { key: "courses", label: "Courses", required: true, aliases: ["preferred courses", "course"], parse: splitList },
  { key: "grades", label: "Grades", required: true, aliases: ["preferred grades", "grade levels", "grade"], parse: (raw) => splitList(raw).map(Number).filter((n) => !Number.isNaN(n)) },
  { key: "description", label: "Description", aliases: ["bio", "notes"] },
];

type Row = { tutor: Tutor; name: string; days: string[]; sessions: number };

const nameIncludes: FilterFn<Row> = (row, _id, value: string) => !value || row.original.name.toLowerCase().includes(value.trim().toLowerCase());
const teachesCourse: FilterFn<Row> = (row, _id, value) => !value || row.original.tutor.courses.includes(value);
const teachesGrade: FilterFn<Row> = (row, _id, value) => !value || row.original.tutor.grades.includes(Number(value));
const worksDay: FilterFn<Row> = (row, _id, value) => !value || row.original.days.includes(value);

const gradeRange = (grades: number[]) => grades.length === 0 ? "None" : `${Math.min(...grades)}–${Math.max(...grades)}`;

const col = createColumnHelper<Row>();

// Tutor directory as one table, like Students: search and filters above,
// click a heading to sort, click a row to open the tutor.
export default function Tutors() {
  const navigate = useNavigate();
  const { tutors, addTutors } = useTutors();
  const { sessions } = useSessions();
  const { recurringSlots } = useRecurringSlots();
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);

  const data = useMemo<Row[]>(() => tutors
    .map((tutor) => ({
      tutor,
      name: `${tutor.firstName} ${tutor.lastName}`,
      // Preferred days = the days of the recurring weekly slots this tutor is
      // assigned to on Program > Schedule (seed tutors have no saved preference).
      days: Array.from(new Set(recurringSlots.filter((s) => s.tutorIds.includes(tutor.id)).map((s) => s.day)))
        .sort((a, b) => WEEKDAY_ORDER.indexOf(a) - WEEKDAY_ORDER.indexOf(b)),
      sessions: sessions.filter((s) => s.tutorId === tutor.id).length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name)), [tutors, sessions, recurringSlots]);

  const columns = useMemo(() => [
    col.accessor("name", {
      header: "Name", filterFn: nameIncludes, sortDescFirst: false,
      cell: (c) => <span className="font-medium text-foreground whitespace-nowrap">{c.getValue()}</span>,
    }),
    // The tutor's profession, e.g. "Civil Engineer". Blank ones sort last.
    col.accessor((r) => r.tutor.profession ?? "", {
      id: "title", header: "Title", sortDescFirst: false,
      sortingFn: (a, b) => {
        const x = a.original.tutor.profession ?? "", y = b.original.tutor.profession ?? "";
        if (!x || !y) return x ? -1 : y ? 1 : 0;
        return x.localeCompare(y);
      },
      cell: (c) => c.getValue()
        ? <span className="text-sm text-foreground">{c.getValue()}</span>
        : <span className="text-xs text-muted-foreground">Not set</span>,
    }),
    col.accessor((r) => Math.min(...r.tutor.grades), {
      id: "grades", header: "Grades", filterFn: teachesGrade, sortDescFirst: false,
      cell: ({ row }) => <span className="text-xs font-mono text-foreground whitespace-nowrap">{gradeRange(row.original.tutor.grades)}</span>,
    }),
    col.accessor((r) => r.tutor.courses.join(", "), {
      id: "courses", header: "Courses", filterFn: teachesCourse, enableSorting: false,
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          {row.original.tutor.courses.map((c) => <CourseTag key={c} course={c} />)}
        </div>
      ),
    }),
    col.accessor((r) => r.days.join(", "), {
      id: "days", header: "Preferred Days", filterFn: worksDay, enableSorting: false,
      cell: ({ row }) => row.original.days.length > 0
        ? <span className="text-sm text-foreground whitespace-nowrap">{row.original.days.join(", ")}</span>
        : <span className="text-xs text-muted-foreground whitespace-nowrap">None</span>,
    }),
    col.accessor("sessions", {
      header: "Sessions", sortDescFirst: true,
      cell: (c) => <span className="text-xs font-mono text-foreground">{c.getValue()}</span>,
    }),
  ], []);

  const [sorting, setSorting] = useState<SortingState>([{ id: "name", desc: false }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 5 });
  const [name, setName] = useState("");
  const [course, setCourse] = useState("");
  const [grade, setGrade] = useState("");
  const [day, setDay] = useState("");
  const columnFilters = useMemo(() => [
    ...(name ? [{ id: "name", value: name }] : []),
    ...(course ? [{ id: "courses", value: course }] : []),
    ...(grade ? [{ id: "grades", value: grade }] : []),
    ...(day ? [{ id: "days", value: day }] : []),
  ], [name, course, grade, day]);

  const table = useReactTable({
    data,
    columns,
    state: { sorting, columnFilters, pagination },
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

  useEffect(() => setPagination((p) => (p.pageIndex === 0 ? p : { ...p, pageIndex: 0 })), [columnFilters]);

  const filtering = !!(name || course || grade || day);
  const clearFilters = () => { setName(""); setCourse(""); setGrade(""); setDay(""); };

  return (
    <div className="p-6 space-y-4 max-w-screen-xl mx-auto">
      <Toolbar>
        <SearchBox label="Search tutors" placeholder="Search by name" value={name} onChange={setName} />
        <FilterSelect label="Course" value={course} onChange={setCourse} allLabel="All courses"
          options={ALL_COURSES.map((c) => ({ value: c, label: c }))} />
        <FilterSelect label="Grade" value={grade} onChange={setGrade} allLabel="All grades"
          options={TUTOR_GRADES.map((g) => ({ value: String(g), label: `Grade ${g}` }))} />
        <FilterSelect label="Preferred day" value={day} onChange={setDay} allLabel="Any day"
          options={PREFERENCE_DAYS.map((d) => ({ value: d, label: d }))} />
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
          <UserPlus className="w-4 h-4" /> Add tutor
        </button>
      </Toolbar>

      <SortableTable
        table={table}
        minWidth="52rem"
        onRowClick={(row) => navigate(`/program/tutors/${row.original.tutor.id}`)}
        rowLabel={(row) => `Open ${row.original.name}`}
        paged
        itemLabel="tutors"
        empty={filtering
          ? <>No tutors match these filters. <button type="button" onClick={clearFilters} className="font-semibold text-primary hover:underline">Clear filters</button></>
          : "No tutors yet. Add one, or import a spreadsheet."}
      />

      {adding && <AddTutorModal onClose={() => setAdding(false)} />}
      {importing && (
        <ImportModal<TutorImportRow>
          title="Import Tutors"
          entityLabelSingular="tutor"
          entityLabelPlural="tutors"
          columns={TUTOR_IMPORT_COLUMNS}
          onImport={(rows) => addTutors(rows.map((r) => ({ ...r, description: r.description ?? "" })))}
          onClose={() => setImporting(false)}
        />
      )}
    </div>
  );
}
