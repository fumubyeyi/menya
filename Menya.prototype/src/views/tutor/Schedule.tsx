import { Fragment, useState } from "react";
import { Clock, Plus, Users as GroupIcon, School, X, ChevronRight } from "lucide-react";
import ZoomModal from "../../components/ZoomModal";
import type { Session } from "../../types";
import Avatar from "../../components/Avatar";
import CourseTag from "../../components/CourseTag";
import SessionStatusPill from "../../components/SessionStatusPill";
import ScheduleModal from "../../components/ScheduleModal";
import TutorCancelSessionDialog from "../../components/tutor/CancelSessionDialog";
import SessionArtifacts from "../../components/SessionArtifacts";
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
import { PageHeaderSubtitle, PageHeaderActions } from "../../context/PageHeaderContext";
import { clockMinutes, byRecordDateDesc, bySessionStartDesc } from "../../lib/sessionOrder";

// The grade band or course an in-person group session was booked for — reversed
// from the "Grades 6, 7 Group" / "<Course> Group" label the same way editing one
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
  const tutorSessions = sessions.filter((s) => s.tutorId === tutorId);
  const [mode, setMode] = useState<Mode>("in-person");
  const [modal, setModal] = useState(false);
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [notesModalSession, setNotesModalSession] = useState<Session | null>(null);
  // Cancel / Decline confirm first (see TutorCancelSessionDialog).
  const [confirming, setConfirming] = useState<{ session: Session; mode: "cancel" | "decline" } | null>(null);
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
  // Sunday of the current week — projected occurrences on or before this date are
  // this week's, and get the confident "scheduled" pill; anything past it is next
  // week's and still just a standing commitment Program hasn't published yet.
  const thisWeekEnd = mondayOf(todayDate);
  thisWeekEnd.setDate(thisWeekEnd.getDate() + 6);
  const thisWeekEndISO = toISODate(thisWeekEnd);

  const effectiveDate = (s: Session): string =>
    s.date ?? (s.time === "Today" ? todayISOForUpcoming : s.time === "Tomorrow" ? tomorrowISO : "");

  const upcomingModeSessions = modeSessions
    .filter((s) => s.status !== "completed")
    .map((s) => ({ session: s, eff: effectiveDate(s) }))
    .filter(({ eff }) => eff !== "" && eff >= todayISOForUpcoming && eff <= windowEndISO)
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

  const todayISO = new Date().toISOString().slice(0, 10);
  const inPersonHistory = tutorSessions
    .filter((s) => s.location === "in-person" && !!s.date && s.date <= todayISO)
    .sort(bySessionStartDesc);

  // Same idea for In-Person — grouped by the recurring grade-group/course label
  // (e.g. "Grades 6, 7 Group"), with each occurrence's own course tag nested
  // underneath as a child row.
  const inPersonHistoryGroups = Object.values(
    inPersonHistory.reduce<Record<string, { key: string; label: string; sessions: Session[] }>>((acc, s) => {
      const key = s.student;
      (acc[key] ??= { key, label: groupLabel(s), sessions: [] }).sessions.push(s);
      return acc;
    }, {})
  );

  // Session History is grouped hierarchically — a parent row per student (Online)
  // or per recurring grade group (In-Person), with that group's individual course
  // sessions nested underneath. The first row of each starts expanded so the
  // table isn't just a wall of collapsed headers on first load.
  const [expandedOnlineGroups, setExpandedOnlineGroups] = useState<Set<number>>(
    () => new Set(onlineHistoryGroups.length > 0 ? [onlineHistoryGroups[0].student.id] : [])
  );
  const [expandedInPersonGroups, setExpandedInPersonGroups] = useState<Set<string>>(
    () => new Set(inPersonHistoryGroups.length > 0 ? [inPersonHistoryGroups[0].key] : [])
  );
  const toggleOnlineGroup = (id: number) =>
    setExpandedOnlineGroups((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const toggleInPersonGroup = (key: string) =>
    setExpandedInPersonGroups((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });

  return (
    <div className="p-6 space-y-6 max-w-screen-xl mx-auto">
      <PageHeaderSubtitle>
        {mode === "online" ? `${modeSessions.length} online sessions` : `${modeSessions.length} in-person sessions`}
      </PageHeaderSubtitle>
      <PageHeaderActions>
        <button
          onClick={() => setModal(true)}
          className="flex items-center gap-1.5 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 transition-colors"
        >
          <Plus className="w-4 h-4" /> Schedule Session
        </button>
      </PageHeaderActions>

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

      {/* Tab panel — Upcoming Sessions + Session History share one container per
          mode, so switching In-Person/Online swaps both sections together instead
          of only the list above while a separate card underneath stays put. */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="p-5">
        <h2 className="text-sm font-semibold text-foreground mb-4">Upcoming {mode === "online" ? "Online" : "In-Person"} Sessions</h2>
        {upcomingRows.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">No upcoming {mode === "online" ? "online" : "in-person"} sessions this week or next.</p>
        ) : (
          <div className="divide-y divide-border">
            {upcomingRows.map((row) => {
              if (row.kind === "projected") {
                const isThisWeek = row.date <= thisWeekEndISO;
                return (
                  <div key={`${row.slot.id}-${row.date}`} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 xl:grid xl:grid-cols-[2.25rem_1fr_10.5rem_3.5rem_6.5rem_9rem] xl:gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <School className="w-4 h-4 text-primary" />
                    </div>
                    <p className="flex-1 min-w-0 text-sm font-medium text-foreground truncate">{gradesSummary(row.slot.grades)} Group</p>
                    <div className="order-last basis-full pl-12 xl:order-none xl:basis-auto xl:pl-0 flex items-center gap-1.5 text-xs font-mono whitespace-nowrap">
                      <Clock className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                      <span className="font-semibold text-foreground">{weekdayName(row.date)}, {shortDate(row.date)}</span>
                      <span className="text-muted-foreground">· {row.clock}</span>
                    </div>
                    <span className="hidden xl:block" />
                    <SessionStatusPill status={isThisWeek ? "scheduled" : "upcoming"} />
                    <button
                      onClick={() => skipOccurrence(row.slot.id, row.date)}
                      className="justify-self-start px-3 py-1.5 rounded-lg text-xs font-semibold text-red-700 border border-red-300 hover:bg-red-100 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                );
              }

              const s = row.session;
              return (
                <div key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 xl:grid xl:grid-cols-[2.25rem_1fr_10.5rem_3.5rem_6.5rem_9rem] xl:gap-3 py-3 first:pt-0 last:pb-0">
                  <Avatar name={s.student} size={9} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{s.student}</p>
                    <CourseTag course={s.course} />
                  </div>
                  {/* Below xl the date drops under the name, with the length on it */}
                  <div className="order-last basis-full pl-12 xl:order-none xl:basis-auto xl:pl-0 flex items-center gap-1.5 text-xs font-mono whitespace-nowrap">
                    <Clock className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                    <span className="font-semibold text-foreground">{weekdayName(row.date)}, {shortDate(row.date)}</span>
                    <span className="text-muted-foreground">· {s.clock}</span>
                    <span className="text-muted-foreground xl:hidden">· {s.duration}m</span>
                  </div>
                  <span className="hidden xl:block text-[11px] font-mono text-muted-foreground">{s.duration}m</span>
                  {/* A student's request shows as Requested until the tutor confirms it */}
                  {s.requested
                    ? <span className="justify-self-start text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">Requested</span>
                    : <SessionStatusPill status={s.status} />}
                  <div className="justify-self-start flex items-center gap-1.5">
                    {s.requested && (
                      <button
                        onClick={() => updateSession({ ...s, requested: false })}
                        className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors"
                      >
                        Confirm
                      </button>
                    )}
                    {s.status === "in-progress" && s.meetingId && (
                      <button
                        onClick={() => setActiveSession(s)}
                        className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors"
                      >
                        Start
                      </button>
                    )}
                    {s.status !== "in-progress" && s.status !== "completed" && (
                      <button
                        data-session-action={s.id}
                        onClick={() => setConfirming({ session: s, mode: s.requested ? "decline" : "cancel" })}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-700 border border-red-300 hover:bg-red-100 transition-colors"
                      >
                        {s.requested ? "Decline" : "Cancel"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Session History — muted relative to Upcoming Sessions above so the
          part a tutor actually needs to act on keeps visual priority; this is
          reference material, not a call to action. */}
      <div className="p-5 border-t border-border bg-muted/30">
        <h2 className="text-sm font-semibold text-muted-foreground mb-4">Session History</h2>
        {mode === "in-person" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] font-mono text-muted-foreground uppercase tracking-wide">
                  <th className="text-left pb-3 pr-4">Grade Group</th>
                  <th className="text-left pb-3 pr-4">Session</th>
                  <th className="text-left pb-3 pr-4">Duration</th>
                  <th className="text-left pb-3 pr-4">Status</th>
                  <th className="text-left pb-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {inPersonHistoryGroups.map((group) => {
                  const expanded = expandedInPersonGroups.has(group.key);
                  return (
                    <Fragment key={group.key}>
                      <tr
                        onClick={() => toggleInPersonGroup(group.key)}
                        className="cursor-pointer hover:bg-muted/30 transition-colors"
                      >
                        <td colSpan={5} className="py-2.5">
                          <div className="flex items-center gap-2">
                            <ChevronRight className={`w-3.5 h-3.5 text-muted-foreground transition-transform flex-shrink-0 ${expanded ? "rotate-90" : ""}`} />
                            <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                              <GroupIcon className="w-3.5 h-3.5 text-primary" />
                            </div>
                            <span className="font-medium text-foreground text-xs">{group.label}</span>
                            <span className="text-[11px] font-mono text-muted-foreground">
                              {group.sessions.length} session{group.sessions.length === 1 ? "" : "s"}
                            </span>
                          </div>
                        </td>
                      </tr>
                      {expanded && group.sessions.map((s) => {
                        const attendance = attendanceForSession(s, sessions, attendanceSessions);
                        const notes = noteEntries(attendance, students);
                        return (
                          <tr key={s.id} className="bg-muted/10 hover:bg-muted/20 transition-colors">
                            <td className="py-2 pl-11 pr-4 align-top">
                              <CourseTag course={s.course} />
                            </td>
                            <td className="py-2 pr-4 font-mono text-xs text-muted-foreground whitespace-nowrap align-top">{s.date} · {s.clock}</td>
                            <td className="py-2 pr-4 font-mono text-xs text-muted-foreground align-top">{s.duration}m</td>
                            <td className="py-2 pr-4 align-top">
                              <SessionStatusPill status={s.status} />
                            </td>
                            <td className="py-2 max-w-xs align-top">
                              {!attendance ? (
                                <span className="text-xs text-muted-foreground">Not logged yet</span>
                              ) : notes.length === 0 ? (
                                <span className="text-xs text-muted-foreground">No notes</span>
                              ) : (
                                <div className="space-y-1">
                                  {notes.slice(0, 2).map((n) => (
                                    <p key={n.studentId} className="text-xs text-muted-foreground truncate">
                                      <span className="font-medium text-foreground">{n.studentName}:</span> {n.note}
                                    </p>
                                  ))}
                                  <button type="button" onClick={() => setNotesModalSession(s)}
                                    className="text-[11px] font-semibold text-primary hover:underline">
                                    {notes.length > 2 ? `+${notes.length - 2} more · View all` : "View all"}
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            {inPersonHistoryGroups.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-6">No past in-person sessions yet.</p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] font-mono text-muted-foreground uppercase tracking-wide">
                  <th className="text-left pb-3 pr-4">Student</th>
                  <th className="text-left pb-3 pr-4">Course</th>
                  <th className="text-left pb-3 pr-4">Date</th>
                  <th className="text-left pb-3 pr-4">Duration</th>
                  <th className="text-left pb-3">Materials</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {onlineHistoryGroups.map(({ student, records }) => {
                  const expanded = expandedOnlineGroups.has(student.id);
                  return (
                    <Fragment key={student.id}>
                      <tr
                        onClick={() => toggleOnlineGroup(student.id)}
                        className="cursor-pointer hover:bg-muted/30 transition-colors"
                      >
                        <td colSpan={5} className="py-2.5">
                          <div className="flex items-center gap-2">
                            <ChevronRight className={`w-3.5 h-3.5 text-muted-foreground transition-transform flex-shrink-0 ${expanded ? "rotate-90" : ""}`} />
                            <Avatar name={student.name} size={7} />
                            <span className="font-medium text-foreground text-xs">{student.name}</span>
                            <span className="text-[11px] font-mono text-muted-foreground">
                              {records.length} session{records.length === 1 ? "" : "s"}
                            </span>
                          </div>
                        </td>
                      </tr>
                      {expanded && records.map((h, i) => (
                        <tr key={i} className="bg-muted/10 hover:bg-muted/20 transition-colors">
                          <td className="py-2 pl-11"></td>
                          <td className="py-2 pr-4">
                            <CourseTag course={h.course} />
                          </td>
                          <td className="py-2 pr-4 font-mono text-xs text-muted-foreground">{h.date}</td>
                          <td className="py-2 pr-4 font-mono text-xs text-muted-foreground">{h.duration}m</td>
                          <td className="py-2">
                            <SessionArtifacts artifacts={h.artifacts} />
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            {onlineHistoryGroups.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-6">No past online sessions yet.</p>
            )}
          </div>
        )}
      </div>
      </div>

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
