import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { TrendingUp, AlertTriangle, Download, BadgeCheck, Sparkles, X, ChevronDown, ChevronRight } from "lucide-react";
import {
  createColumnHelper, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type FilterFn, type PaginationState, type SortingState,
} from "@tanstack/react-table";
import { BarChart, Bar, Cell, LabelList, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import EditAlumniModal from "../../components/EditAlumniModal";
import ConfirmDialog from "../../components/ConfirmDialog";
import StatTile from "../../components/StatTile";
import DetailSection, { detailTable as t } from "../../components/DetailSection";
import FilterSelect from "../../components/FilterSelect";
import SortableTable, { RowActions, SearchBox, Toolbar } from "../../components/SortableTable";
import { students } from "../../data";
import { useAlumni } from "../../context/AlumniContext";
import { alumniOutcomeMeta, followUpStatusMeta, exitReasonMeta } from "../../lib/constants";
import type { AlumniRecord, AlumniOutcome, FollowUpStatus } from "../../types";

// Filter options; "" (shown as the "All …" label) means no filter.
const EXIT_OPTIONS: { value: string; label: string }[] = [
  { value: "graduated",     label: "Completed Program"   },
  { value: "left-program",  label: "Left Program"        },
];
const OUTCOME_OPTIONS = (Object.keys(alumniOutcomeMeta) as AlumniOutcome[]).map((o) => ({ value: o, label: alumniOutcomeMeta[o].label }));
const FOLLOWUP_OPTIONS = (Object.keys(followUpStatusMeta) as FollowUpStatus[]).map((f) => ({ value: f, label: followUpStatusMeta[f].label }));

// Follow-up order for sorting: the ones needing a call first.
const FOLLOWUP_RANK: Record<FollowUpStatus, number> = { overdue: 0, "due-soon": 1, "up-to-date": 2 };

type Tab = "insights" | "directory";

function csvEscape(value: string | number): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// "Jun 10, 2026" -> sortable number (unparseable dates sort first).
const contactTime = (label: string) => { const t = new Date(label).getTime(); return isNaN(t) ? 0 : t; };

// The Dashboard tiles' icon colour.
const TILE_COLOR = "#5E6B72";

const pill = "text-[11px] px-2 py-0.5 rounded-full font-semibold inline-flex items-center gap-1 whitespace-nowrap";

type Row = { alumnus: AlumniRecord };

// Opened under an alumnus's row: their details as a one-row table. Check-ins
// are on their full record (Open).
function AlumniDetailsPanel({ alumnus: a }: { alumnus: AlumniRecord }) {
  const isCollege = a.outcome.includes("college");
  const th = "px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground";
  const td = "px-3 py-2 text-foreground";
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  // Missing values leave the cell empty.
  const none = null;
  return (
    <div className="ml-6 border border-border rounded-lg bg-card overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">{a.name}'s details</caption>
        <thead className="bg-muted/40 border-b border-border">
          <tr>
            <th scope="col" className={`${th} pl-4`}>Left in</th>
            <th scope="col" className={th}>High school</th>
            <th scope="col" className={th}>Location</th>
            <th scope="col" className={th}>{isCollege ? "Institution" : "Employer"}</th>
            <th scope="col" className={th}>{isCollege ? "Major" : "Field"}</th>
            <th scope="col" className={th}>Email</th>
            <th scope="col" className={`${th} pr-4`}>Phone</th>
          </tr>
        </thead>
        <tbody>
          {/* One line per cell: every value has its own column. */}
          <tr className="whitespace-nowrap">
            <td className={`${td} pl-4`}>Grade {a.lastGrade}</td>
            <td className={td}>{a.hsGraduated ? "Graduated" : "Not yet"}</td>
            <td className={td}>{a.location}</td>
            <td className={td}>{a.institution ?? none}</td>
            <td className={td}>{a.fieldOfStudy ?? none}</td>
            <td className={td}>{a.email ? <a href={`mailto:${a.email}`} onClick={stop} className="text-primary hover:underline">{a.email}</a> : none}</td>
            <td className={`${td} pr-4`}>{a.phone ? <a href={`tel:${a.phone}`} onClick={stop} className="text-primary hover:underline font-mono">{a.phone}</a> : none}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const col = createColumnHelper<Row>();
const nameIncludes: FilterFn<Row> = (row, _id, value: string) => !value || row.original.alumnus.name.toLowerCase().includes(value.trim().toLowerCase());

// Insights and Directory are separate pages (Alumni menu in the top bar).
export default function AlumniTracking({ view: tab }: { view: Tab }) {
  const { alumni, updateAlumnus, removeAlumnus } = useAlumni();
  const [editing, setEditing] = useState<AlumniRecord | null>(null);
  const [deleting, setDeleting] = useState<AlumniRecord | null>(null);
  const [query, setQuery] = useState("");
  // The alumnus whose details are open: one row at a time, so
  // opening another row closes the first.
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set());
  const toggleExpanded = (id: number) => setExpanded((prev) => (prev.has(id) ? new Set() : new Set([id])));

  // Directory filters live in the URL (?followUp=overdue), so Insights can
  // link straight to a filtered Directory, and back/forward work.
  const [searchParams, setSearchParams] = useSearchParams();
  const exit = searchParams.get("exit") ?? "";
  const outcome = searchParams.get("outcome") ?? "";
  const followUp = searchParams.get("followUp") ?? "";
  const setParam = (key: string, value: string) => setSearchParams((prev) => {
    const next = new URLSearchParams(prev);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });
  const clearFilters = () => { setQuery(""); setSearchParams({}, { replace: true }); };

  // ---- Insights numbers -------------------------------------------------
  const stemCount = alumni.filter((a) => alumniOutcomeMeta[a.outcome].isStem).length;
  const stemRate = alumni.length ? Math.round((stemCount / alumni.length) * 100) : 0;
  const overdueCount = alumni.filter((a) => a.followUpStatus === "overdue").length;
  const verifiedCount = alumni.filter((a) => a.verification === "verified").length;

  // STEM outcome rate by exit cohort: is it trending up across cohorts, not
  // just where it stands today.
  const cohortTrend = useMemo(() => {
    const years = Array.from(new Set(alumni.map((a) => a.exitYear))).sort();
    return years.map((year) => {
      const cohort = alumni.filter((a) => a.exitYear === year);
      const stem = cohort.filter((a) => alumniOutcomeMeta[a.outcome].isStem).length;
      return { year: String(year), stemRate: Math.round((stem / cohort.length) * 100), count: cohort.length };
    });
  }, [alumni]);


  const outcomeBreakdown = useMemo(() => (Object.keys(alumniOutcomeMeta) as AlumniOutcome[])
    .map((o) => ({ outcome: alumniOutcomeMeta[o].label, isStem: alumniOutcomeMeta[o].isStem, count: alumni.filter((a) => a.outcome === o).length }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count), [alumni]);

  // Where alumni end up: partner institutions/employers worth deepening ties with.
  const topInstitutions = useMemo(() => {
    const counts = new Map<string, number>();
    alumni.forEach((a) => { if (a.institution) counts.set(a.institution, (counts.get(a.institution) ?? 0) + 1); });
    return Array.from(counts.entries()).map(([institution, count]) => ({ institution, count }))
      .sort((a, b) => b.count - a.count).slice(0, 5);
  }, [alumni]);

  // ---- Directory table --------------------------------------------------
  const data = useMemo<Row[]>(() => alumni
    .filter((a) => (!exit || a.exitReason === exit) && (!outcome || a.outcome === outcome) && (!followUp || a.followUpStatus === followUp))
    .map((alumnus) => ({ alumnus }))
    .sort((a, b) => a.alumnus.name.localeCompare(b.alumnus.name)), [alumni, exit, outcome, followUp]);

  const columns = useMemo(() => [
    col.accessor((r) => r.alumnus.name, {
      id: "name", header: "Name", filterFn: nameIncludes, sortDescFirst: false,
      // The chevron shows the row opens their details (Open, in Actions, goes
      // to their full record).
      cell: ({ row }) => {
        const a = row.original.alumnus;
        const open = expanded.has(a.id);
        return (
          <span className="flex items-center gap-2">
            {open ? <ChevronDown className="w-3.5 h-3.5 text-primary flex-shrink-0" aria-hidden /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" aria-hidden />}
            <span className="font-medium text-foreground whitespace-nowrap">{a.name}</span>
            {a.isSuccessStory && <Sparkles className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" aria-label="Success story" />}
          </span>
        );
      },
    }),
    col.accessor((r) => r.alumnus.exitYear, {
      id: "exit", header: "Exit", sortDescFirst: true,
      cell: ({ row }) => {
        const a = row.original.alumnus;
        const meta = exitReasonMeta[a.exitReason];
        return (
          <span className="flex items-center gap-2 whitespace-nowrap">
            <span className={`${pill} ${meta.cls}`}>{meta.label}</span>
            <span className="text-xs font-mono text-muted-foreground">{a.exitYear}</span>
          </span>
        );
      },
    }),
    col.accessor((r) => alumniOutcomeMeta[r.alumnus.outcome].label, {
      id: "outcome", header: "Outcome", sortDescFirst: false,
      cell: ({ row }) => {
        const meta = alumniOutcomeMeta[row.original.alumnus.outcome];
        return <span className={`${pill} ${meta.cls}`}>{meta.label}</span>;
      },
    }),
    col.accessor((r) => FOLLOWUP_RANK[r.alumnus.followUpStatus], {
      id: "followUp", header: "Follow-up", sortDescFirst: false,
      cell: ({ row }) => {
        const meta = followUpStatusMeta[row.original.alumnus.followUpStatus];
        return <span className={`${pill} ${meta.cls}`}><meta.Icon className="w-3 h-3" aria-hidden />{meta.label}</span>;
      },
    }),
    // Who makes the follow-up call (a Program staff member or a tutor).
    col.accessor((r) => r.alumnus.assignedStaff, {
      id: "followUpBy", header: "Follow-up by", sortDescFirst: false,
      cell: (c) => <span className="text-sm text-foreground whitespace-nowrap">{c.getValue() || <span className="text-muted-foreground">Nobody yet</span>}</span>,
    }),
    col.accessor((r) => contactTime(r.alumnus.lastContact), {
      id: "lastContact", header: "Last contact", sortDescFirst: true,
      cell: ({ row }) => <span className="text-xs font-mono text-foreground whitespace-nowrap">{row.original.alumnus.lastContact}</span>,
    }),
    col.display({
      id: "actions", header: "Actions", enableSorting: false,
      cell: ({ row }) => (
        <RowActions name={row.original.alumnus.name}
          openTo={`/program/alumni/${row.original.alumnus.id}`}
          onEdit={() => setEditing(row.original.alumnus)}
          onDelete={() => setDeleting(row.original.alumnus)} />
      ),
    }),
  ], [expanded]);

  // Overdue follow-ups first by default.
  const [sorting, setSorting] = useState<SortingState>([{ id: "followUp", desc: false }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 5 });
  const columnFilters = useMemo(() => (query ? [{ id: "name", value: query }] : []), [query]);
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
  useEffect(() => setPagination((p) => (p.pageIndex === 0 ? p : { ...p, pageIndex: 0 })), [query, exit, outcome, followUp]);
  const filtering = !!(query || exit || outcome || followUp);

  const handleSave = (updated: AlumniRecord) => {
    updateAlumnus(updated);
    setEditing(null);
  };

  // Exports what the filters show, in the table's order (all pages).
  const exportCsv = () => {
    const headers = ["Name", "Exit Reason", "Exit Year", "HS Graduated", "Outcome", "Institution", "Field", "Last Contact", "Follow-up", "Follow-up by", "Final Progress", "Email", "Phone", "LinkedIn", "Success Story", "Open to Mentor", "Notes"];
    const rows = table.getPrePaginationRowModel().rows.map(({ original: { alumnus: a } }) => {
      const student = a.studentId ? students.find((s) => s.id === a.studentId) : undefined;
      return [
        a.name, exitReasonMeta[a.exitReason].label, a.exitYear, a.hsGraduated ? "Yes" : "No",
        alumniOutcomeMeta[a.outcome].label,
        a.institution ?? "", a.fieldOfStudy ?? "", a.lastContact, followUpStatusMeta[a.followUpStatus].label,
        a.assignedStaff, student ? `${student.progress}%` : "",
        a.email ?? "", a.phone ?? "", a.linkedIn ?? "", a.isSuccessStory ? "Yes" : "No", a.openToMentoring ? "Yes" : "No",
        a.notes ?? "",
      ];
    });
    const csv = [headers, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    // Local date in the file name (toISOString() is UTC, a day ahead in US evenings).
    const d = new Date();
    link.download = `alumni-tracking-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const chartTooltip = { borderRadius: 8, fontSize: 12, border: "1px solid var(--border)", background: "var(--card)", color: "var(--foreground)" };
  const tick = { fontSize: 11, fill: "var(--muted-foreground)" };

  return (
    <div className="p-6 max-w-screen-xl mx-auto">
      {tab === "insights" && (
        <div className="space-y-5">
          {/* Headline numbers, as the Dashboard's tiles. Overdue opens the
              Directory filtered to the alumni who need a call. */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatTile label="STEM outcome rate" value={`${stemRate}%`} delta={`${stemCount} of ${alumni.length} in a STEM major or career`} Icon={TrendingUp} color={TILE_COLOR} />
            <StatTile label="Verified outcomes" value={`${verifiedCount}/${alumni.length}`} delta="Confirmed by transcript or employer" Icon={BadgeCheck} color={TILE_COLOR} />
            {overdueCount > 0 ? (
              <Link to="/program/alumni/directory?followUp=overdue" aria-label={`${overdueCount} follow-ups overdue: see who`}
                className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [&>div]:hover:border-primary/30 [&>div]:transition-colors">
                <StatTile label="Follow-ups overdue" value={overdueCount} delta="Need a check-in call or email" Icon={AlertTriangle} color={TILE_COLOR} />
              </Link>
            ) : (
              <StatTile label="Follow-ups overdue" value={0} delta="Everyone's been reached" Icon={AlertTriangle} color={TILE_COLOR} />
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <DetailSection id="cohort" title="STEM outcome rate by exit cohort" note="Share of each cohort in a STEM major or career.">
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={cohortTrend} margin={{ top: 18, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="year" tick={tick} axisLine={false} tickLine={false} />
                  <YAxis tick={tick} axisLine={false} tickLine={false} domain={[0, 100]} unit="%" />
                  <Tooltip cursor={{ fill: "var(--muted)" }} contentStyle={chartTooltip}
                    formatter={(value: number, _name, item) => [`${value}% (${item.payload.count} alumni)`, "STEM rate"]} />
                  <Bar dataKey="stemRate" className="[&_path]:fill-primary" radius={[4, 4, 0, 0]} maxBarSize={56} name="STEM rate">
                    <LabelList dataKey="stemRate" position="top" formatter={(v: number) => `${v}%`} fill="var(--foreground)" fontSize={11} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </DetailSection>

            <DetailSection id="outcomes" title="Outcome breakdown" note="Where every alumnus landed."
              action={
                <span className="flex items-center gap-3 text-xs text-muted-foreground whitespace-nowrap">
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-primary" aria-hidden />STEM</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-muted-foreground/40" aria-hidden />Other</span>
                </span>
              }>
              <ResponsiveContainer width="100%" height={Math.max(120, outcomeBreakdown.length * 34)}>
                <BarChart data={outcomeBreakdown} layout="vertical" margin={{ top: 0, right: 28, left: 0, bottom: 0 }}>
                  <XAxis type="number" hide allowDecimals={false} />
                  <YAxis type="category" dataKey="outcome" tick={tick} axisLine={false} tickLine={false} width={120} />
                  <Tooltip cursor={{ fill: "var(--muted)" }} contentStyle={chartTooltip} formatter={(v: number) => [v, "Alumni"]} />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={18} name="Alumni">
                    {outcomeBreakdown.map((row) => (
                      <Cell key={row.outcome} className={row.isStem ? "fill-primary" : "fill-muted-foreground/40"} />
                    ))}
                    {/* Drawn by hand: the built-in label takes each bar's colour. */}
                    <LabelList dataKey="count" content={({ x, y, width, height, value }) => (
                      <text x={Number(x) + Number(width) + 6} y={Number(y) + Number(height) / 2} dy={4} fill="var(--foreground)" fontSize={11}>{value}</text>
                    )} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </DetailSection>

            <DetailSection id="institutions" title="Top institutions and employers" note="Where alumni most often land: worth deepening ties with." flush>
              {topInstitutions.length === 0 ? (
                <p className="px-5 pb-5 text-sm text-muted-foreground">No institutions or employers on record yet.</p>
              ) : (
                <table className={t.table}>
                  <thead><tr className={t.headRow}>
                    <th scope="col" className={`${t.th} w-10`}>#</th>
                    <th scope="col" className={t.th}>Institution or employer</th>
                    <th scope="col" className={`${t.th} text-right`}>Alumni</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {topInstitutions.map((row, i) => (
                      <tr key={row.institution}>
                        <td className={`${t.td} font-mono text-muted-foreground`}>{i + 1}</td>
                        <td className={`${t.td} text-foreground`}>{row.institution}</td>
                        <td className={`${t.td} text-right font-mono text-foreground`}>{row.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </DetailSection>
          </div>
        </div>
      )}

      {tab === "directory" && (
        <div className="space-y-4">
          <Toolbar>
            <SearchBox label="Search alumni" placeholder="Search by name" value={query} onChange={setQuery} />
            <FilterSelect label="Exit" value={exit} onChange={(v) => setParam("exit", v)} allLabel="All exits" options={EXIT_OPTIONS} />
            <FilterSelect label="Outcome" value={outcome} onChange={(v) => setParam("outcome", v)} allLabel="All outcomes" options={OUTCOME_OPTIONS} />
            <FilterSelect label="Follow-up" value={followUp} onChange={(v) => setParam("followUp", v)} allLabel="All follow-ups" options={FOLLOWUP_OPTIONS} />
            {filtering && (
              <button type="button" onClick={clearFilters} className="flex items-center gap-1 px-2 py-2 text-xs font-semibold text-primary hover:underline">
                <X className="w-3.5 h-3.5" /> Clear
              </button>
            )}
            {/* The count lives in the pager under the table. */}
            <button onClick={exportCsv} className="ml-auto flex items-center gap-2 border border-border text-foreground text-sm font-medium px-3.5 py-2 rounded-lg hover:bg-muted transition-colors">
              <Download className="w-4 h-4" /> Export CSV
            </button>
          </Toolbar>

          <SortableTable
            table={table}
            minWidth="56rem"
            paged
            itemLabel="alumni"
            // The whole row opens and closes their details.
            onRowClick={(row) => toggleExpanded(row.original.alumnus.id)}
            rowExpanded={(row) => expanded.has(row.original.alumnus.id)}
            rowLabel={(row) => `${row.original.alumnus.name}'s details`}
            renderExpanded={(row) => expanded.has(row.original.alumnus.id) ? <AlumniDetailsPanel alumnus={row.original.alumnus} /> : null}
            empty={filtering
              ? <>No alumni match these filters. <button type="button" onClick={clearFilters} className="font-semibold text-primary hover:underline">Clear filters</button></>
              : "No alumni tracked yet."}
          />
        </div>
      )}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => { if (!open) setDeleting(null); }}
        title="Delete this alumni record?"
        description={deleting ? `${deleting.name} · ${exitReasonMeta[deleting.exitReason].label} ${deleting.exitYear}` : undefined}
        body="Their outcome, check-ins and notes are removed from Alumni tracking. This can't be undone."
        confirmLabel="Delete record"
        cancelLabel="Keep record"
        onConfirm={() => { if (deleting) removeAlumnus(deleting.id); }}
      />

      {editing && <EditAlumniModal alumnus={editing} onClose={() => setEditing(null)} onSave={handleSave} />}
    </div>
  );
}
