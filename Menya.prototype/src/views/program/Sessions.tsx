import { Fragment, useMemo, useState } from "react";
import { Navigate, NavLink, useParams } from "react-router";
import { Download, CalendarClock, ChevronRight, ChevronDown, X } from "lucide-react";
import type { Session, AttendanceScope } from "../../types";
import CourseTag from "../../components/CourseTag";
import SessionStatusPill from "../../components/SessionStatusPill";
import ReassignTutorModal from "../../components/ReassignTutorModal";
import FilterSelect from "../../components/FilterSelect";
import { checkedInTime } from "../../components/KioskWelcome";
import { useSessions } from "../../context/SessionsContext";
import { useTutors } from "../../context/TutorsContext";
import { useAttendance } from "../../context/AttendanceContext";
import { useStudents } from "../../context/StudentsContext";
import { useRecurringSlots } from "../../context/RecurringSlotsContext";
import { attendanceRate, attendanceSessionLabel, getTutorById } from "../../data";
import { ALL_COURSES, GRADE_GROUPS, gradesSummary, formatTime12h, rateCls, presenceCls, shortDate, weekdayName } from "../../lib/constants";
import { bySessionStart } from "../../lib/sessionOrder";

const STATUS_TABS = [
  { key: "all",       label: "All"       },
  { key: "today",     label: "Today"     },
  { key: "live",      label: "Live"      },
  { key: "scheduled", label: "Scheduled" },
] as const;

const DATE_PRESETS = [
  { value: "today",     label: "Today"      },
  { value: "yesterday", label: "Yesterday"  },
  { value: "week",      label: "Last 7 days" },
];

function csvEscape(value: string | number): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Local calendar dates (toISOString() is UTC, a day ahead in US evenings).
const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return isoDate(d); };
// "Mon, Nov 30" from a yyyy-mm-dd date.
const fmtDay = (iso: string) => `${weekdayName(iso)}, ${shortDate(iso)}`;

const pill = "text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap";
const inputCls = "px-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25";

// Underlined tabs inside a page (Grade / Course, online status), the same
// style as the mode tabs on tutor Schedule.
function Tabs<K extends string>({ tabs, value, onChange, label }: {
  tabs: readonly { key: K; label: string }[]; value: K; onChange: (key: K) => void; label: string;
}) {
  return (
    <div className="flex gap-1 border-b border-border" role="group" aria-label={label}>
      {tabs.map(({ key, label: text }) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}
          className={`px-4 py-2 text-sm font-semibold rounded-t-lg transition-colors -mb-px border-b-2 ${
            value === key ? "border-primary text-primary bg-primary/5" : "border-transparent text-muted-foreground hover:text-foreground"
          }`}>
          {text}
        </button>
      ))}
    </div>
  );
}

// Program > Students > Attendance. Two tabs, like the tutor's two pages:
// In-person (the group roll calls tutors log, with an export) and Online
// (every online session, where a tutor can be reassigned).
export default function Sessions() {
  const { mode } = useParams<{ mode: string }>();
  if (mode !== "in-person" && mode !== "online") return <Navigate to="/program/students/attendance/in-person" replace />;
  return (
    <>
      <div className="px-6 pt-5 max-w-screen-xl mx-auto">
        <nav className="flex gap-1 border-b border-border" aria-label="Attendance">
          {([["in-person", "In-person"], ["online", "Online"]] as const).map(([key, label]) => (
            <NavLink key={key} to={`/program/students/attendance/${key}`}
              className={({ isActive }) => `px-4 py-2 text-sm font-semibold rounded-t-lg transition-colors -mb-px border-b-2 ${
                isActive ? "border-primary text-primary bg-primary/5" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}>
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
      {mode === "online" ? <OnlineSessions /> : <InPersonAttendance />}
    </>
  );
}

function InPersonAttendance() {
  const { tutors } = useTutors();
  const { attendanceSessions } = useAttendance();
  const { students } = useStudents();
  const { recurringSlots } = useRecurringSlots();

  // One roll call open at a time; open it to see who was there.
  const [expandedRollCall, setExpandedRollCall] = useState<number | null>(null);
  const toggleRollCall = (id: number) => setExpandedRollCall((prev) => (prev === id ? null : id));

  const [scope, setScope] = useState<AttendanceScope>("grade");
  const [value, setValue] = useState("");
  // "" = every date; a preset; or "range" with its own From / To.
  const [datePreset, setDatePreset] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const todayStr = isoDate(new Date());
  const [from, to] =
    datePreset === "today" ? [todayStr, todayStr]
    : datePreset === "yesterday" ? [daysAgo(1), daysAgo(1)]
    : datePreset === "week" ? [daysAgo(6), todayStr]
    : datePreset === "range" ? [fromDate, toDate]
    : ["", ""];
  const filtering = value !== "" || datePreset !== "";
  const clearFilters = () => { setValue(""); setDatePreset(""); setFromDate(""); setToDate(""); };

  // Today's recurring slots that have an assigned tutor but no roll call logged yet:
  // the check between what's on the Schedule and what's actually been taken.
  const todayWeekday = new Date().toLocaleDateString("en-US", { weekday: "long" });
  const missingRollCalls = recurringSlots
    .filter((slot) => slot.day === todayWeekday && slot.tutorIds.length > 0)
    .filter((slot) => !attendanceSessions.some((a) =>
      a.date === todayStr && (a.slotId === slot.id || (a.scope === "grade" && (a.grades ?? []).some((g) => slot.grades.includes(g))))
    ));

  const filteredAttendance = attendanceSessions
    .filter((s) => s.scope === scope)
    .filter((s) => !value || (scope === "grade" ? (s.grades ?? []).some((g) => value.split(",").map(Number).includes(g)) : s.course === value))
    .filter((s) => !from || s.date >= from)
    .filter((s) => !to || s.date <= to)
    .sort((a, b) => b.date.localeCompare(a.date));

  // One row per student per roll call, for the CSV export.
  const attendanceLog = useMemo(() => filteredAttendance
    .flatMap((s) => s.entries.map((e) => {
      const student = students.find((st) => st.id === e.studentId);
      return { date: s.date, group: attendanceSessionLabel(s), studentName: student?.name ?? "Unknown", grade: student?.grade, status: e.status };
    }))
    .sort((a, b) => (a.studentName === b.studentName ? b.date.localeCompare(a.date) : a.studentName.localeCompare(b.studentName))),
  [filteredAttendance, students]);

  const exportAttendanceCsv = () => {
    const headers = ["Student", "Date", "Group", "Grade", "Status"];
    const rows = attendanceLog.map((r) => [r.studentName, r.date, r.group, r.grade ?? "", r.status === "present" ? "Present" : "Not Present"]);
    const csv = [headers, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `attendance-${from || to ? `${from || "start"}_to_${to || "now"}` : todayStr}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-6 space-y-5 max-w-screen-xl mx-auto">
      {/* Today's slots with no roll call: a white card with an amber edge,
          like the attention boxes on tutor Home. */}
      {missingRollCalls.length > 0 && (
        <section className="bg-card border border-border border-l-4 border-l-amber-500 rounded-xl p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            {missingRollCalls.length} session{missingRollCalls.length === 1 ? "" : "s"} today without a roll call yet
          </h2>
          <ul className="mt-3 divide-y divide-border">
            {missingRollCalls.map((slot) => (
              <li key={slot.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 first:pt-0 last:pb-0 text-sm">
                <span className="font-medium text-foreground">Grades {slot.grades.join(", ")}</span>
                <span className="font-mono text-xs text-muted-foreground">{formatTime12h(slot.time)}</span>
                <span className="text-xs text-muted-foreground">
                  {slot.tutorIds.map((tid) => { const t = getTutorById(tutors, tid); return t ? `${t.firstName} ${t.lastName}` : null; }).filter(Boolean).join(", ")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Roll calls</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Filled in as students and tutors check in, then confirmed by the tutor. Open one to see who was there.</p>
          </div>
          <button onClick={exportAttendanceCsv} disabled={filteredAttendance.length === 0}
            className="flex items-center gap-2 border border-border text-foreground text-sm font-medium px-3.5 py-2 rounded-lg hover:bg-muted transition-colors disabled:opacity-40 disabled:pointer-events-none">
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>

        <Tabs label="Roll calls by" value={scope} onChange={(s) => { setScope(s); setValue(""); }}
          tabs={[{ key: "grade", label: "By grade" }, { key: "course", label: "By course" }] as const} />

        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect label={scope === "grade" ? "Grade group" : "Course"} value={value} onChange={setValue}
            allLabel={scope === "grade" ? "All grades" : "All courses"}
            options={scope === "grade"
              ? GRADE_GROUPS.map((g) => ({ value: g.join(","), label: gradesSummary(g) }))
              : ALL_COURSES.map((c) => ({ value: c, label: c }))} />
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
            {filteredAttendance.length} roll call{filteredAttendance.length === 1 ? "" : "s"}
          </p>
        </div>

        <div className="border border-border rounded-xl overflow-x-auto bg-card">
          <table className="w-full min-w-[36rem] text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wide border-b border-border bg-muted/40">
                <th scope="col" className="pl-5 pr-3 py-2">Date</th>
                <th scope="col" className="px-3 py-2">Group</th>
                <th scope="col" className="px-3 py-2">Present</th>
                <th scope="col" className="pl-3 pr-5 py-2 text-right">Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredAttendance.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-sm text-muted-foreground">
                    {filtering ? <>No roll calls match these filters. <button type="button" onClick={clearFilters} className="font-semibold text-primary hover:underline">Clear filters</button></> : "No roll calls logged yet."}
                  </td>
                </tr>
              )}
              {filteredAttendance.map((rollCall) => {
                const rate = attendanceRate(rollCall.entries);
                const presentCount = rollCall.entries.filter((e) => e.status === "present").length;
                const isOpen = expandedRollCall === rollCall.id;
                return (
                  <Fragment key={rollCall.id}>
                    <tr className={`h-12 align-middle ${isOpen ? "bg-muted/20" : ""}`}>
                      <td className="pl-5 pr-3 py-2">
                        <button type="button" onClick={() => toggleRollCall(rollCall.id)} aria-expanded={isOpen}
                          className="inline-flex items-center gap-2 text-sm text-foreground hover:text-primary whitespace-nowrap">
                          {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />}
                          <span className="font-mono">{fmtDay(rollCall.date)}</span>
                        </button>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <p className="font-medium text-foreground">{attendanceSessionLabel(rollCall)}</p>
                        {/* The tutor, and when they checked in at the front desk */}
                        {(() => {
                          const t = getTutorById(tutors, rollCall.tutorId);
                          return (
                            <p className="text-[11px] text-muted-foreground">
                              {t ? `${t.firstName} ${t.lastName}` : "Unassigned tutor"}
                              {" · "}
                              {rollCall.tutorCheckedInAt
                                ? <span className="text-emerald-700 dark:text-emerald-300">checked in {checkedInTime(rollCall.tutorCheckedInAt)}</span>
                                : "no tutor check-in"}
                            </p>
                          );
                        })()}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-foreground">
                        {presentCount}/{rollCall.entries.length}
                        {rollCall.fromCheckIn && (
                          <span className={`${pill} ml-2 font-sans text-blue-700 bg-blue-50 dark:bg-blue-950/50 dark:text-blue-200`} title="From the classroom check-in; the tutor hasn't confirmed it yet">
                            Check-in only
                          </span>
                        )}
                      </td>
                      <td className="pl-3 pr-5 py-2 text-right"><span className={`${pill} font-mono ${rateCls(rate)}`}>{rate}%</span></td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-muted/20">
                        <td colSpan={4} className="pl-11 pr-5 pb-3 pt-0">
                          <ul className="divide-y divide-border/60 border-t border-border/60">
                            {rollCall.entries.map((e) => {
                              const student = students.find((st) => st.id === e.studentId);
                              return (
                                <li key={e.studentId} className="flex items-center gap-3 py-1.5 text-sm">
                                  <span className="flex-1 min-w-0 truncate text-foreground">{student?.name ?? "Unknown"}</span>
                                  <span className="w-20 text-xs text-muted-foreground">{student ? `Grade ${student.grade}` : ""}</span>
                                  <span className="w-32 text-xs text-muted-foreground">{e.checkedInAt ? `Checked in ${checkedInTime(e.checkedInAt)}` : ""}</span>
                                  <span className={`${pill} ${e.status === "present" ? presenceCls.present : presenceCls.absent}`}>
                                    {e.status === "present" ? "Present" : "Absent"}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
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

type StatusTab = (typeof STATUS_TABS)[number]["key"];

function OnlineSessions() {
  const { sessions } = useSessions();
  const { tutors } = useTutors();
  const [statusTab, setStatusTab] = useState<StatusTab>("all");
  const [reassigning, setReassigning] = useState<Session | null>(null);

  const online = sessions.filter((s) => s.location !== "in-person");
  const filtered = [...online].sort(bySessionStart).filter((s) => {
    if (statusTab === "today")     return s.time === "Today";
    if (statusTab === "live")      return s.status === "in-progress";
    if (statusTab === "scheduled") return s.status === "scheduled";
    return true;
  });

  return (
    <div className="p-6 space-y-4 max-w-screen-xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs label="Show" value={statusTab} onChange={setStatusTab} tabs={STATUS_TABS} />
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {statusTab === "all" ? `${online.length} online session${online.length === 1 ? "" : "s"}` : `${filtered.length} of ${online.length} online sessions`}
        </p>
      </div>

      <div className="border border-border rounded-xl overflow-x-auto bg-card">
        <table className="w-full min-w-[48rem] text-sm">
          <thead>
            <tr className="text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wide border-b border-border bg-muted/40">
              <th scope="col" className="pl-5 pr-3 py-2">Student</th>
              <th scope="col" className="px-3 py-2">Course</th>
              <th scope="col" className="px-3 py-2">Tutor</th>
              <th scope="col" className="px-3 py-2">When</th>
              <th scope="col" className="px-3 py-2">Length</th>
              <th scope="col" className="px-3 py-2">Status</th>
              <th scope="col" className="pl-3 pr-5 py-2 text-right"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.length === 0 && (
              <tr><td colSpan={7} className="px-5 py-10 text-center text-sm text-muted-foreground">No online sessions match this filter.</td></tr>
            )}
            {filtered.map((s) => {
              const t = getTutorById(tutors, s.tutorId);
              return (
                <tr key={s.id} className="h-12 align-middle">
                  <td className="pl-5 pr-3 py-2 font-medium text-foreground whitespace-nowrap">{s.student}</td>
                  <td className="px-3 py-2"><CourseTag course={s.course} /></td>
                  <td className="px-3 py-2 text-foreground whitespace-nowrap">{t ? `${t.firstName} ${t.lastName}` : <span className="text-muted-foreground">Unassigned</span>}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className="text-foreground font-mono">{s.date ? fmtDay(s.date) : s.time}</span>
                    <span className="text-muted-foreground font-mono"> · {s.clock}</span>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground font-mono text-xs">{s.duration} min</td>
                  <td className="px-3 py-2"><SessionStatusPill status={s.status} /></td>
                  <td className="pl-3 pr-5 py-2 text-right">
                    <button onClick={() => setReassigning(s)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-primary border border-primary/40 hover:bg-primary/5 transition-colors whitespace-nowrap">
                      Reassign tutor
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {reassigning && <ReassignTutorModal session={reassigning} onClose={() => setReassigning(null)} />}
    </div>
  );
}
