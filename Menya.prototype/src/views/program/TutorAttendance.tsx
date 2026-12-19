import { Fragment, useMemo, useState } from "react";
import { Link } from "react-router";
import { ChevronDown, ChevronRight, Download, X } from "lucide-react";
import Avatar from "../../components/Avatar";
import FilterSelect from "../../components/FilterSelect";
import { checkedInTime } from "../../components/KioskWelcome";
import { useTutors } from "../../context/TutorsContext";
import { useSessions } from "../../context/SessionsContext";
import { useAttendance } from "../../context/AttendanceContext";
import { attendanceSessionLabel } from "../../data";
import { attendanceForSession, rateCls, sessionGroupKey, shortDate, weekdayName } from "../../lib/constants";

// Program > Tutors > Attendance: whether each tutor checked in at the front
// desk for the in-person sessions they led. Built from the same records as
// Attendance > In-person (a tutor's check-in is saved on the session's roll
// call), plus today's in-person sessions nobody has checked in to yet, so a
// tutor who hasn't arrived shows up here too.

const DATE_PRESETS = [
  { value: "today",     label: "Today"        },
  { value: "week",      label: "Last 7 days"  },
  { value: "month",     label: "Last 30 days" },
];

const pill = "text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap";
const inputCls = "px-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25";

// Local calendar dates (toISOString() is UTC, a day ahead in US evenings).
const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return isoDate(d); };
const fmtDay = (iso: string) => `${weekdayName(iso)}, ${shortDate(iso)}`;

function csvEscape(value: string | number): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// One in-person session a tutor was expected at.
type Shift = {
  key: string;
  tutorId: number;
  date: string;
  group: string;
  checkedInAt?: string;
  // Today, and no check-in yet: not counted as missed until the day is over.
  pendingToday: boolean;
};

type TutorRow = {
  tutorId: number;
  name: string;
  shifts: Shift[];
  checkedIn: number;
  missed: number;
  pending: number;
  rate: number | null;
  lastCheckIn?: string;
};

export default function TutorAttendance() {
  const { tutors } = useTutors();
  const { sessions } = useSessions();
  const { attendanceSessions } = useAttendance();

  const [tutorFilter, setTutorFilter] = useState("");
  const [datePreset, setDatePreset] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [expanded, setExpanded] = useState<number | null>(null);

  const todayStr = isoDate(new Date());
  const [from, to] =
    datePreset === "today" ? [todayStr, todayStr]
    : datePreset === "week" ? [daysAgo(6), todayStr]
    : datePreset === "month" ? [daysAgo(29), todayStr]
    : datePreset === "range" ? [fromDate, toDate]
    : ["", ""];
  const filtering = tutorFilter !== "" || datePreset !== "";
  const clearFilters = () => { setTutorFilter(""); setDatePreset(""); setFromDate(""); setToDate(""); };

  const shifts = useMemo<Shift[]>(() => {
    const sessionById = new Map(sessions.map((s) => [s.id, s]));
    // In-person roll calls (a roll call tied to an online session is a 1:1, not a front-desk shift).
    const fromRecords: Shift[] = attendanceSessions
      .filter((a) => a.sessionId === undefined || sessionById.get(a.sessionId)?.location === "in-person")
      .map((a) => ({
        key: `a${a.id}`,
        tutorId: a.tutorId,
        date: a.date,
        group: attendanceSessionLabel(a),
        checkedInAt: a.tutorCheckedInAt,
        pendingToday: a.date === todayStr && !a.tutorCheckedInAt,
      }));
    // Today's in-person sessions with no record yet: nobody has checked in.
    const seen = new Set<string>();
    const notStarted: Shift[] = sessions
      .filter((s) => s.location === "in-person" && s.date === todayStr)
      .filter((s) => !attendanceForSession(s, sessions, attendanceSessions))
      .filter((s) => { const k = sessionGroupKey(s); if (seen.has(k)) return false; seen.add(k); return true; })
      .map((s) => ({ key: `s${s.id}`, tutorId: s.tutorId, date: todayStr, group: s.student.replace(/ Group$/, ""), pendingToday: true }));
    return [...fromRecords, ...notStarted];
  }, [sessions, attendanceSessions, todayStr]);

  const rows = useMemo<TutorRow[]>(() => {
    const inRange = shifts
      .filter((s) => !from || s.date >= from)
      .filter((s) => !to || s.date <= to);
    return tutors
      .filter((t) => !tutorFilter || String(t.id) === tutorFilter)
      .map((t) => {
        const mine = inRange.filter((s) => s.tutorId === t.id).sort((a, b) => b.date.localeCompare(a.date));
        const checkedIn = mine.filter((s) => s.checkedInAt).length;
        const pending = mine.filter((s) => s.pendingToday).length;
        const missed = mine.length - checkedIn - pending;
        const counted = checkedIn + missed;
        const last = mine.filter((s) => s.checkedInAt).map((s) => s.checkedInAt!).sort().pop();
        return {
          tutorId: t.id,
          name: `${t.firstName} ${t.lastName}`,
          shifts: mine,
          checkedIn,
          missed,
          pending,
          rate: counted ? Math.round((checkedIn / counted) * 100) : null,
          lastCheckIn: last,
        };
      })
      // Tutors with sessions first (most missed on top), then everyone else by name.
      .sort((a, b) => (b.shifts.length > 0 ? 1 : 0) - (a.shifts.length > 0 ? 1 : 0) || b.missed - a.missed || a.name.localeCompare(b.name));
  }, [shifts, tutors, tutorFilter, from, to]);

  const totals = rows.reduce((acc, r) => ({ checkedIn: acc.checkedIn + r.checkedIn, missed: acc.missed + r.missed, pending: acc.pending + r.pending }), { checkedIn: 0, missed: 0, pending: 0 });

  const exportCsv = () => {
    const headers = ["Tutor", "Date", "Group", "Checked in"];
    const lines = rows.flatMap((r) => r.shifts.map((s) => [
      r.name, s.date, s.group, s.checkedInAt ? checkedInTime(s.checkedInAt) : s.pendingToday ? "Not yet" : "No check-in",
    ]));
    const csv = [headers, ...lines].map((l) => l.map(csvEscape).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `tutor-attendance-${from || to ? `${from || "start"}_to_${to || "now"}` : todayStr}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const shiftCount = rows.reduce((n, r) => n + r.shifts.length, 0);

  return (
    <div className="p-6 space-y-5 max-w-screen-xl mx-auto">
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Tutor check-ins</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              From the front-desk check-in for each in-person session. Open a tutor to see their sessions.
            </p>
          </div>
          <button onClick={exportCsv} disabled={shiftCount === 0}
            className="flex items-center gap-2 border border-border text-foreground text-sm font-medium px-3.5 py-2 rounded-lg hover:bg-muted transition-colors disabled:opacity-40 disabled:pointer-events-none">
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect label="Tutor" value={tutorFilter} onChange={setTutorFilter} allLabel="All tutors"
            options={[...tutors].sort((a, b) => a.firstName.localeCompare(b.firstName)).map((t) => ({ value: String(t.id), label: `${t.firstName} ${t.lastName}` }))} />
          <FilterSelect label="Dates" value={datePreset} onChange={setDatePreset} allLabel="All dates"
            options={[...DATE_PRESETS, { value: "range", label: "Date range" }]} />
          {datePreset === "range" && (
            <>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} max={toDate || undefined} aria-label="From date" className={inputCls} />
              <span className="text-xs text-muted-foreground">to</span>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} min={fromDate || undefined} aria-label="To date" className={inputCls} />
            </>
          )}
          {filtering && (
            <button type="button" onClick={clearFilters} className="flex items-center gap-1 px-2 py-2 text-xs font-semibold text-primary hover:underline">
              <X className="w-3.5 h-3.5" /> Clear
            </button>
          )}
          <p className="ml-auto text-xs text-muted-foreground" aria-live="polite">
            {totals.checkedIn} checked in · {totals.missed} missed{totals.pending > 0 ? ` · ${totals.pending} not yet today` : ""}
          </p>
        </div>

        <div className="border border-border rounded-xl overflow-x-auto bg-card">
          <table className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wide border-b border-border bg-muted/40">
                <th scope="col" className="pl-5 pr-3 py-2">Tutor</th>
                <th scope="col" className="px-3 py-2">Sessions</th>
                <th scope="col" className="px-3 py-2">Checked in</th>
                <th scope="col" className="px-3 py-2">Missed</th>
                <th scope="col" className="px-3 py-2">Last check-in</th>
                <th scope="col" className="pl-3 pr-5 py-2 text-right">Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-muted-foreground">No tutors yet.</td>
                </tr>
              )}
              {rows.map((r) => {
                const isOpen = expanded === r.tutorId;
                const hasShifts = r.shifts.length > 0;
                return (
                  <Fragment key={r.tutorId}>
                    <tr className={`h-12 align-middle ${isOpen ? "bg-muted/20" : ""}`}>
                      <td className="pl-5 pr-3 py-2">
                        <button type="button" onClick={() => setExpanded(isOpen ? null : r.tutorId)} aria-expanded={isOpen} disabled={!hasShifts}
                          className="inline-flex items-center gap-2.5 text-sm text-foreground hover:text-primary disabled:hover:text-foreground disabled:cursor-default">
                          {hasShifts
                            ? (isOpen ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />)
                            : <span className="w-3.5" />}
                          <Avatar name={r.name} size={7} />
                          <span className="font-medium whitespace-nowrap">{r.name}</span>
                        </button>
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-foreground">{r.shifts.length}</td>
                      <td className="px-3 py-2 font-mono text-xs text-emerald-700 dark:text-emerald-300">{r.checkedIn}</td>
                      <td className={`px-3 py-2 font-mono text-xs ${r.missed > 0 ? "text-amber-700 dark:text-amber-300 font-semibold" : "text-muted-foreground"}`}>
                        {r.missed}
                        {r.pending > 0 && <span className="ml-2 font-sans font-normal text-muted-foreground">+{r.pending} today</span>}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground whitespace-nowrap">
                        {r.lastCheckIn ? `${fmtDay(isoDate(new Date(r.lastCheckIn)))}, ${checkedInTime(r.lastCheckIn)}` : "—"}
                      </td>
                      <td className="pl-3 pr-5 py-2 text-right">
                        {r.rate === null ? <span className="text-xs text-muted-foreground">—</span> : <span className={`${pill} font-mono ${rateCls(r.rate)}`}>{r.rate}%</span>}
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-muted/20">
                        <td colSpan={6} className="pl-16 pr-5 pb-3 pt-0">
                          <ul className="divide-y divide-border/60 border-t border-border/60">
                            {r.shifts.map((s) => (
                              <li key={s.key} className="flex items-center gap-3 py-1.5 text-sm">
                                <span className="w-32 font-mono text-xs text-foreground">{fmtDay(s.date)}</span>
                                <span className="flex-1 min-w-0 truncate text-foreground">{s.group}</span>
                                {s.checkedInAt
                                  ? <span className={`${pill} text-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-200`}>Checked in {checkedInTime(s.checkedInAt)}</span>
                                  : s.pendingToday
                                    ? <span className={`${pill} text-muted-foreground bg-muted`}>Not checked in yet</span>
                                    : <span className={`${pill} text-amber-700 bg-amber-50 dark:bg-amber-950/50 dark:text-amber-200`}>No check-in</span>}
                              </li>
                            ))}
                          </ul>
                          <Link to={`/program/tutors/${r.tutorId}`} className="inline-block mt-2 text-xs font-semibold text-primary hover:underline">
                            Open {r.name.split(" ")[0]}'s profile
                          </Link>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
