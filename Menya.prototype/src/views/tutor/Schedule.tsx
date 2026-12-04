import { useState } from "react";
import { Plus, X, ChevronRight } from "lucide-react";
import ZoomModal from "../../components/ZoomModal";
import type { Session } from "../../types";
import Avatar from "../../components/Avatar";
import CourseTag from "../../components/CourseTag";
import SessionStatusPill from "../../components/SessionStatusPill";
import ScheduleModal from "../../components/ScheduleModal";
import TutorCancelSessionDialog from "../../components/tutor/CancelSessionDialog";
import EditSessionDialog from "../../components/tutor/EditSessionDialog";
import StudentDialog, { DialogActions } from "../../components/student/StudentDialog";
import SessionArtifacts from "../../components/SessionArtifacts";
import SessionTopicLinks from "../../components/tutor/SessionTopicLinks";
import { useSessionTopics } from "../../hooks/useSessionTopics";
import { useSessions } from "../../context/SessionsContext";
import { useAuth } from "../../context/AuthContext";
import { useTutors } from "../../context/TutorsContext";
import { useStudents } from "../../context/StudentsContext";
import { useAttendance } from "../../context/AttendanceContext";
import { useRecurringSlots } from "../../context/RecurringSlotsContext";
import { getTutorStudents, studentSessionHistory, getTutorById, CURRENT_TUTOR_ID } from "../../data";
import { gradesSummary, parseGroupLabel, attendanceForSession, nextDateForWeekday, formatSessionTime, weekdayName, shortDate, PREFERENCE_DAYS } from "../../lib/constants";
import { mondayOf, toISODate } from "../program/Schedule";
import type { AttendanceSession, Student } from "../../types";
import { clockMinutes, byRecordDateDesc, bySessionStartDesc, labelToISO } from "../../lib/sessionOrder";

// The grade band or course an in-person group session was booked for — reversed
// from the "Grade 7 Group" / "High School Group" / "<Course> Group" label the same way editing one
// (or taking attendance for one) already does.
function groupLabel(session: Session): string {
  const parsed = parseGroupLabel(session.student, session.course);
  return parsed.scope === "grade" ? gradesSummary(parsed.grades) : parsed.courseValue;
}

// The per-student notes logged for a session — shared across every co-tutor on it
// (see attendanceForSession) — as (name, note) pairs for the History table preview
// and the "view all" modal.
function noteEntries(attendance: AttendanceSession | undefined, students: Student[]): { studentId: number; studentName: string; note: string }[] {
  if (!attendance) return [];
  return attendance.entries
    .filter((e) => e.notes?.trim())
    .map((e) => ({ studentId: e.studentId, studentName: students.find((s) => s.id === e.studentId)?.name ?? "Unknown", note: e.notes! }));
}

interface SessionNotesModalProps {
  session: Session;
  attendance: AttendanceSession;
  students: Student[];
  onClose: () => void;
}

function SessionNotesModal({ session, attendance, students, onClose }: SessionNotesModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative bg-card rounded-2xl border border-border shadow-2xl w-full max-w-lg flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-6 py-5 border-b border-border flex-shrink-0">
          <div>
            <h2 className="font-display font-semibold text-foreground text-lg leading-none">{groupLabel(session)} Notes</h2>
            <p className="text-[11px] font-mono text-muted-foreground mt-1">{session.date} · {session.clock}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-2 scrollbar-hide">
          {attendance.entries.map((e) => {
            const student = students.find((s) => s.id === e.studentId);
            return (
              <div key={e.studentId} className="flex items-start gap-3 p-2.5 border border-border rounded-lg">
                <Avatar name={student?.name ?? "Unknown"} size={7} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-foreground">{student?.name ?? "Unknown"}</p>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full font-mono font-semibold ${e.status === "present" ? "text-emerald-700 bg-emerald-50" : "text-red-700 bg-red-50"}`}>
                      {e.status === "present" ? "Present" : "Absent"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{e.notes?.trim() || "No note."}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// Session history, master table row: one grade group or student. The whole
// row selects it; the name is a real button (aria-pressed) for the keyboard.
function MasterRow({ selected, onSelect, name, count, last }: {
  selected: boolean; onSelect: () => void; name: string; count: number; last: string;
}) {
  return (
    <tr onClick={onSelect}
      className={`h-12 cursor-pointer transition-colors ${selected ? "bg-primary/5" : "hover:bg-muted/30"}`}>
      <td className={`pl-4 pr-3 py-2 border-l-2 ${selected ? "border-l-primary" : "border-l-transparent"}`}>
        <button type="button" aria-pressed={selected} onClick={(e) => { e.stopPropagation(); onSelect(); }}
          className={`text-left text-sm font-medium ${selected ? "text-primary" : "text-foreground"}`}>
          {name}
        </button>
      </td>
      <td className="px-3 py-2 text-xs font-mono text-muted-foreground whitespace-nowrap">{last}</td>
      <td className="pl-3 pr-4 py-2 text-xs font-mono text-foreground text-right">{count}</td>
    </tr>
  );
}

// In-person blocks are always 2 hours (see SessionModal's IN_PERSON_DURATION).
const IN_PERSON_MINUTES = 120;

const MODES = [
  { key: "in-person", label: "In-Person" },
  { key: "online",    label: "Online"    },
] as const;
type Mode = (typeof MODES)[number]["key"];

export default function TutorSchedule() {
  const { user } = useAuth();
  const { tutors } = useTutors();
  const tutorId = user?.tutorId ?? CURRENT_TUTOR_ID;
  const { sessions, removeSession, updateSession } = useSessions();
  const { students } = useStudents();
  const { attendanceSessions } = useAttendance();
  const { recurringSlots, skipOccurrence, isOccurrenceSkipped } = useRecurringSlots();
  // Library topics put into each session from Curriculum.
  const topicsFor = useSessionTopics(tutorId);
  const tutorSessions = sessions.filter((s) => s.tutorId === tutorId);
  const [mode, setMode] = useState<Mode>("in-person");
  const [modal, setModal] = useState(false);
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [notesModalSession, setNotesModalSession] = useState<Session | null>(null);
  // Cancel / Decline confirm first (see TutorCancelSessionDialog).
  const [confirming, setConfirming] = useState<{ session: Session; mode: "cancel" | "decline" } | null>(null);
  // Session being edited (with its resolved date), and a weekly slot's
  // occurrence about to be skipped.
  const [editing, setEditing] = useState<{ session: Session; date: string } | null>(null);
  const [skipping, setSkipping] = useState<{ slotId: string; date: string; label: string } | null>(null);
  const currentTutor = getTutorById(tutors, tutorId);
  const tutorStudents = getTutorStudents(tutorId);

  const modeSessions = tutorSessions.filter((s) => (mode === "online" ? s.location !== "in-person" : s.location === "in-person"));

  const mySlots = PREFERENCE_DAYS
    .flatMap((day) => recurringSlots.filter((s) => s.day === day && s.tutorIds.includes(tutorId)))
    .sort((a, b) => PREFERENCE_DAYS.indexOf(a.day) - PREFERENCE_DAYS.indexOf(b.day) || a.time.localeCompare(b.time));

  // "Upcoming" is bounded to this week + next week and sorted soonest-first, rather
  // than dumping every session for the mode in whatever order it was created —
  // older/stale ones belong in Session History below, not here. Sessions carry a
  // real `date` once scheduled; the handful of older mock sessions that predate that
  // field fall back to their "Today"/"Tomorrow" label so they still resolve to a
  // real day instead of being silently dropped.
  const todayDate = new Date();
  const todayISOForUpcoming = toISODate(todayDate);
  const tomorrowISO = toISODate(new Date(todayDate.getTime() + 86400000));
  const windowEnd = mondayOf(todayDate);
  windowEnd.setDate(windowEnd.getDate() + 13);
  const windowEndISO = toISODate(windowEnd);

  const effectiveDate = (s: Session): string =>
    s.date ?? (s.time === "Today" ? todayISOForUpcoming : s.time === "Tomorrow" ? tomorrowISO : "");

  const upcomingModeSessions = modeSessions
    .filter((s) => s.status !== "completed")
    .map((s) => ({ session: s, eff: effectiveDate(s) }))
    .filter(({ eff }) => eff !== "" && eff >= todayISOForUpcoming && eff <= windowEndISO)
    // Today's in-person session moves to Session history once its roll call is logged.
    .filter(({ session, eff }) => !(session.location === "in-person" && eff === todayISOForUpcoming && attendanceForSession(session, sessions, attendanceSessions)))
    .map(({ session, eff }) => ({ session, date: eff }));

  // Project each recurring slot forward to its next one or two calendar occurrences
  // within the same this-week/next-week window — Program may not have "Notified
  // Tutors" (turned the slot into a real dated Session) for a future week yet, but
  // the tutor's standing commitment is still real and worth showing. Skipped for any
  // date that already has a real Session, so a published slot isn't shown twice.
  const bookedInPersonDates = new Set(tutorSessions.filter((s) => s.location === "in-person" && s.date).map((s) => s.date));
  const projectedOccurrences = mode === "in-person"
    ? mySlots.flatMap((slot) => {
        const first = nextDateForWeekday(slot.day, todayDate);
        const [fy, fm, fd] = first.split("-").map(Number);
        const second = toISODate(new Date(fy, fm - 1, fd + 7));
        return [first, second]
          .filter((date) => date <= windowEndISO && !bookedInPersonDates.has(date) && !isOccurrenceSkipped(slot.id, date))
          .map((date) => ({ slot, date }));
      })
    : [];

  const upcomingRows = [
    ...upcomingModeSessions.map(({ session, date }) => ({ kind: "real" as const, session, date, clock: session.clock })),
    ...projectedOccurrences.map(({ slot, date }) => {
      const { clock } = formatSessionTime(date, slot.time);
      return { kind: "projected" as const, slot, date, clock };
    }),
  ].sort((a, b) => a.date.localeCompare(b.date) || clockMinutes(a.clock) - clockMinutes(b.clock));

  // Online history grouped by student — each student's course sessions nest
  // underneath their row once expanded.
  const onlineHistoryGroups = tutorStudents
    .map((s) => ({ student: s, records: (studentSessionHistory[s.id] ?? []).slice().sort(byRecordDateDesc) }))
    .filter((g) => g.records.length > 0);

  const todayISO = toISODate(new Date());
  // Past in-person sessions. Today's moves here once its attendance is
  // logged; until then it stays in Upcoming only, so it isn't listed twice.
  const inPersonHistory = tutorSessions
    .filter((s) => s.location === "in-person" && !!s.date &&
      (s.date < todayISO || (s.date === todayISO && !!attendanceForSession(s, sessions, attendanceSessions))))
    .sort(bySessionStartDesc);

  // Online session history is master/detail side by side: pick a student on
  // the left, see their sessions on the right. The first one starts selected.
  const [selectedOnline, setSelectedOnline] = useState<number | null>(null);
  const onlinePick = onlineHistoryGroups.find((g) => g.student.id === selectedOnline) ?? onlineHistoryGroups[0];

  // "Mon, Nov 30" from a yyyy-mm-dd date, or the record's own label.
  const fmtDay = (iso: string) => `${weekdayName(iso)}, ${shortDate(iso)}`;
  const th = "px-3 py-2 font-semibold";
  const headRow = "text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wide border-b border-border bg-muted/40";
  const btn = "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap";
  const btnPrimary = `${btn} bg-primary text-primary-foreground hover:bg-primary/90`;
  const btnOutline = `${btn} text-foreground border border-border hover:bg-muted`;
  const btnDanger = `${btn} text-red-700 border border-red-300 hover:bg-red-100`;
  const pill = "text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap";
  // Every body row in this page's tables: same padding (py-2 on cells) and
  // the same minimum height, content centred, so rows with buttons, tags or
  // plain text all line up.
  const bodyRow = "h-12 align-middle";

  return (
    <div className="p-6 space-y-6 max-w-screen-xl mx-auto">
      {/* Mode Tabs */}
      <div className="flex gap-1 border-b border-border">
        {MODES.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setMode(key)}
            className={`px-4 py-2 text-sm font-semibold rounded-t-lg transition-colors -mb-px border-b-2 ${
              mode === key
                ? "border-primary text-primary bg-primary/5"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Upcoming: this week and next, as a table like Home's (no avatars).
          In-person also lists the tutor's weekly slots Program hasn't
          published as dated sessions yet; those can be skipped. */}
      <section>
        {/* Heading with Schedule session on the right (like Request Session
            on the student's My Schedule), rather than in the top bar. */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="text-sm font-semibold text-foreground">Upcoming</h2>
          <button
            onClick={() => setModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Schedule session
          </button>
        </div>
        {upcomingRows.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8 border border-dashed border-border rounded-xl">
            No upcoming {mode === "online" ? "online" : "in-person"} sessions this week or next.
          </p>
        ) : (
          <div className="border border-border rounded-xl overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <thead>
                <tr className={headRow}>
                  <th scope="col" className={`${th} pl-5`}>Name</th>
                  <th scope="col" className={th}>Course</th>
                  <th scope="col" className={th}>Date</th>
                  <th scope="col" className={th}>Length</th>
                  <th scope="col" className={th}>Status</th>
                  <th scope="col" className={`${th} pr-5`}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {upcomingRows.map((row) => {
                  if (row.kind === "projected") {
                    return (
                      <tr key={`${row.slot.id}-${row.date}`} className={bodyRow}>
                        <td className="pl-5 pr-3 py-2 font-medium text-foreground">{gradesSummary(row.slot.grades)}</td>
                        <td className="px-3 py-2"><CourseTag course="All Courses" /></td>
                        <td className="px-3 py-2 text-xs font-mono text-muted-foreground whitespace-nowrap">
                          <span className="font-semibold text-foreground">{fmtDay(row.date)}</span> · {row.clock}
                        </td>
                        <td className="px-3 py-2 text-xs font-mono text-muted-foreground">{IN_PERSON_MINUTES}m</td>
                        <td className="px-3 py-2">
                          <span className={`${pill} bg-muted text-muted-foreground`} title="A weekly slot Program hasn't published as a dated session yet">Not published yet</span>
                        </td>
                        <td className="pl-3 pr-5 py-2">
                          <div className="flex items-center justify-end gap-2">
                            <button data-skip={`${row.slot.id}-${row.date}`} onClick={() => setSkipping({ slotId: row.slot.id, date: row.date, label: `${gradesSummary(row.slot.grades)} · ${fmtDay(row.date)}, ${row.clock}` })} className={btnDanger}>
                              Skip
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  const s = row.session;
                  const live = s.status === "in-progress";
                  return (
                    <tr key={s.id} className={bodyRow}>
                      <td className="pl-5 pr-3 py-2">
                        <p className="font-medium text-foreground">{s.location === "in-person" ? groupLabel(s) : s.student}</p>
                        <SessionTopicLinks topics={topicsFor(s.id)} className="mt-0.5" />
                      </td>
                      <td className="px-3 py-2"><CourseTag course={s.course} /></td>
                      <td className="px-3 py-2 text-xs font-mono text-muted-foreground whitespace-nowrap">
                        <span className="font-semibold text-foreground">{fmtDay(row.date)}</span> · {s.clock}
                      </td>
                      <td className="px-3 py-2 text-xs font-mono text-muted-foreground">{s.duration}m</td>
                      <td className="px-3 py-2">
                        {/* Only statuses that ask something of the tutor */}
                        {s.requested && <span className={`${pill} bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200`}>Requested</span>}
                        {live && <SessionStatusPill status={s.status} />}
                      </td>
                      <td className="pl-3 pr-5 py-2">
                        <div className="flex items-center justify-end gap-2">
                          {s.requested ? (
                            <>
                              <button data-session-action={s.id} onClick={() => setConfirming({ session: s, mode: "decline" })} className={btnOutline}>Decline</button>
                              <button onClick={() => updateSession({ ...s, requested: false })} className={btnPrimary}>Confirm</button>
                            </>
                          ) : live ? (
                            s.meetingId && <button onClick={() => setActiveSession(s)} className={btnPrimary}>Start</button>
                          ) : (
                            <>
                              <button data-session-edit={s.id} onClick={() => setEditing({ session: s, date: row.date })} className={btnOutline}>Edit</button>
                              <button data-session-action={s.id} onClick={() => setConfirming({ session: s, mode: "cancel" })} className={btnDanger}>Cancel</button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Session history. In-person: one table of every past session (a
          tutor usually has a single grade group). Online: side by side, the
          students on the left and the selected one's sessions on the right;
          stacks on phones. */}
      <section>
        <h2 className="text-sm font-semibold text-foreground mb-3">Session history</h2>
        {mode === "in-person" ? (
          inPersonHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8 border border-dashed border-border rounded-xl">No past in-person sessions yet.</p>
          ) : (
            <div className="border border-border rounded-xl overflow-x-auto">
              <table className="w-full min-w-[48rem] text-sm">
                <thead>
                  <tr className={headRow}>
                    <th scope="col" className={`${th} pl-5`}>Name</th>
                    <th scope="col" className={th}>Course</th>
                    <th scope="col" className={th}>Date</th>
                    <th scope="col" className={th}>Length</th>
                    <th scope="col" className={th}>Attendance</th>
                    <th scope="col" className={`${th} pr-5`}>Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                    {inPersonHistory.map((s) => {
                      const attendance = attendanceForSession(s, sessions, attendanceSessions);
                      const notes = noteEntries(attendance, students);
                      const present = attendance?.entries.filter((e) => e.status === "present").length ?? 0;
                      return (
                        <tr key={s.id} className={bodyRow}>
                          <td className="pl-5 pr-3 py-2 font-medium text-foreground whitespace-nowrap">{groupLabel(s)}</td>
                          <td className="px-3 py-2 whitespace-nowrap"><CourseTag course={s.course} /></td>
                          <td className="px-3 py-2 text-xs font-mono text-muted-foreground whitespace-nowrap">
                            <span className="text-foreground">{s.date ? fmtDay(s.date) : s.time}</span> · {s.clock}
                          </td>
                          <td className="px-3 py-2 text-xs font-mono text-muted-foreground">{s.duration}m</td>
                          <td className="px-3 py-2">
                            {attendance
                              ? <span className={`${pill} text-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-200`}>{present}/{attendance.entries.length} present</span>
                              : <span className={`${pill} text-amber-800 bg-amber-100 dark:bg-amber-900/40 dark:text-amber-200`}>Not logged</span>}
                          </td>
                          <td className="pl-3 pr-5 py-2 max-w-xs">
                            {!attendance ? (
                              <span className="text-xs text-muted-foreground">None</span>
                            ) : notes.length === 0 ? (
                              <span className="text-xs text-muted-foreground">No notes</span>
                            ) : (
                              // One line, so every row keeps the same height: the first
                              // note, cut short, then View all for the full list.
                              <div className="flex items-baseline gap-2 min-w-0 max-w-[28rem]">
                                <p className="text-xs text-muted-foreground truncate">
                                  <span className="font-medium text-foreground">{notes[0].studentName}:</span> {notes[0].note}
                                </p>
                                <button type="button" onClick={() => setNotesModalSession(s)}
                                  className="text-[11px] font-semibold text-primary hover:underline whitespace-nowrap flex-shrink-0">
                                  View all{notes.length > 1 ? ` (${notes.length})` : ""}
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )
        ) : !onlinePick ? (
          <p className="text-sm text-muted-foreground text-center py-8 border border-dashed border-border rounded-xl">No past online sessions yet.</p>
        ) : (
          <div className="flex flex-col lg:flex-row lg:items-start gap-4">
            {/* Master: Name, Last session, Sessions. Takes the spare width, so
                it leads; the detail beside it is only as wide as its content. */}
            <div className="lg:flex-1 min-w-0 border border-border rounded-xl overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className={headRow}>
                    <th scope="col" className={`${th} pl-4`}>Name</th>
                    <th scope="col" className={th}>Last session</th>
                    <th scope="col" className={`${th} pr-4 text-right`}>Sessions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {onlineHistoryGroups.map(({ student, records }) => {
                    const last = records[0]; // newest first
                    const lastISO = last ? labelToISO(last.date) : null;
                    return (
                      <MasterRow
                        key={student.id}
                        selected={student.id === onlinePick?.student.id}
                        onSelect={() => setSelectedOnline(student.id)}
                        name={student.name}
                        count={records.length}
                        last={last ? (lastISO ? fmtDay(lastISO) : last.date) : "None"}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Detail: the selected student's sessions */}
            <div className="lg:w-fit lg:max-w-[60%] lg:flex-shrink-0 border border-border rounded-xl overflow-x-auto" aria-live="polite">
              {/* The name is already shown by the selected row on the left */}
              <p className="sr-only">Sessions for {onlinePick.student.name}</p>
                <table className="w-full text-sm">
                  <thead>
                    <tr className={headRow}>
                      <th scope="col" className={`${th} pl-5`}>Course</th>
                      <th scope="col" className={th}>Date</th>
                      <th scope="col" className={th}>Length</th>
                      <th scope="col" className={`${th} pr-5`}>Materials</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {onlinePick.records.map((h, i) => {
                      const iso = labelToISO(h.date);
                      return (
                        <tr key={i} className={bodyRow}>
                          <td className="pl-5 pr-3 py-2 whitespace-nowrap"><CourseTag course={h.course} /></td>
                          <td className="px-3 py-2 text-xs font-mono text-foreground whitespace-nowrap">{iso ? fmtDay(iso) : h.date}</td>
                          <td className="px-3 py-2 text-xs font-mono text-muted-foreground">{h.duration}m</td>
                          <td className="pl-3 pr-5 py-2">
                            {h.artifacts?.length ? <SessionArtifacts artifacts={h.artifacts} /> : <span className="text-xs text-muted-foreground">None</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
            </div>
          </div>
        )}
      </section>

      {notesModalSession && (() => {
        const attendance = attendanceForSession(notesModalSession, sessions, attendanceSessions);
        return attendance ? (
          <SessionNotesModal session={notesModalSession} attendance={attendance} students={students} onClose={() => setNotesModalSession(null)} />
        ) : null;
      })()}

      <TutorCancelSessionDialog
        session={confirming?.session ?? null}
        mode={confirming?.mode ?? "cancel"}
        onOpenChange={(open) => { if (!open) setConfirming(null); }}
        onConfirm={(sess) => removeSession(sess.id)}
      />
      <EditSessionDialog
        session={editing?.session ?? null}
        date={editing?.date ?? ""}
        onOpenChange={(open) => { if (!open) setEditing(null); }}
        onSave={updateSession}
      />
      {/* Skipping one week of a recurring slot: confirm first, like Cancel */}
      <StudentDialog
        open={!!skipping}
        onOpenChange={(open) => { if (!open) setSkipping(null); }}
        title="Skip this session?"
        description={skipping?.label}
        returnFocus={skipping ? `[data-skip="${skipping.slotId}-${skipping.date}"]` : undefined}
      >
        <p className="text-sm text-foreground">Only this week's session is skipped. The weekly slot stays on your schedule.</p>
        <DialogActions cancelLabel="Keep it">
          <button
            type="button"
            onClick={() => { if (skipping) skipOccurrence(skipping.slotId, skipping.date); setSkipping(null); }}
            className="px-5 py-2 rounded-lg text-sm font-semibold bg-red-600 text-white hover:bg-red-700 transition-colors"
          >
            Skip session
          </button>
        </DialogActions>
      </StudentDialog>
      {modal && <ScheduleModal onClose={() => setModal(false)} />}
      {activeSession?.meetingId && (
        <ZoomModal
          sessionId={activeSession.id}
          meetingId={activeSession.meetingId}
          password={activeSession.password ?? ""}
          userName={currentTutor ? `${currentTutor.firstName} ${currentTutor.lastName}` : undefined}
          course={activeSession.course}
          onClose={() => setActiveSession(null)}
        />
      )}
    </div>
  );
}
