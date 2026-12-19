import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { ChevronDown, ChevronUp, ClipboardCheck, ClipboardPlus, MessageSquareText } from "lucide-react";
import CourseTag from "../../components/CourseTag";
import { useAuth } from "../../context/AuthContext";
import { useSessions } from "../../context/SessionsContext";
import { useStudents } from "../../context/StudentsContext";
import { useTutors } from "../../context/TutorsContext";
import { useAttendance } from "../../context/AttendanceContext";
import { useRecurringSlots } from "../../context/RecurringSlotsContext";
import SessionTopicLinks from "../../components/tutor/SessionTopicLinks";
import { checkedInTime } from "../../components/KioskWelcome";
import { useSessionTopics, type SessionTopic } from "../../hooks/useSessionTopics";
import { attendanceRate, getTutorById, CURRENT_TUTOR_ID } from "../../data";
import {
  parseGroupLabel, gradesSummary, attendanceForSession, rosterForSession, sessionGroupLabel, sameGrades,
  sessionFieldsForSlot, formatTime12h, shortDate, weekdayName, rateCls,
} from "../../lib/constants";
import type { Session, AttendanceMark, AttendanceEntry, AttendanceSession, Student, Tutor } from "../../types";
import { clockMinutes, sessionDayISO } from "../../lib/sessionOrder";

// In-person and Online are separate pages (/tutor/attendance/in-person and
// /online), picked from the Attendance menu in the top bar.
type Mode = "in-person" | "online";

// Marks and notes being edited for one session. Kept on the page (not in the
// card), so they survive closing the card and switching tabs until saved.
type Draft = { marks: Record<number, AttendanceMark>; notes: Record<number, string> };

// "Mon, Nov 30" from a yyyy-mm-dd date.
const fmtDay = (iso: string) => `${weekdayName(iso)}, ${shortDate(iso)}`;

// The draft a session starts from: what was saved, else everyone present
// (or absent, for an online session that ended with no one joining).
function savedDraft(roster: Student[], existing?: AttendanceSession, fallback: AttendanceMark = "present"): Draft {
  const marks: Record<number, AttendanceMark> = {};
  const notes: Record<number, string> = {};
  roster.forEach((s) => {
    const e = existing?.entries.find((x) => x.studentId === s.id);
    marks[s.id] = e?.status ?? fallback;
    notes[s.id] = e?.notes ?? "";
  });
  return { marks, notes };
}

const sameDraft = (a: Draft, b: Draft) =>
  Object.keys(a.marks).every((id) => a.marks[+id] === b.marks[+id] && (a.notes[+id] ?? "").trim() === (b.notes[+id] ?? "").trim());

const pill = "text-[11px] px-2 py-0.5 rounded-full font-semibold whitespace-nowrap";

interface SessionRowProps {
  session: Session;
  dayISO: string | null;
  roster: Student[];
  existing?: AttendanceSession;
  loggedByTutor?: Tutor;
  draft?: Draft;
  onDraftChange: (draft: Draft) => void;
  onSave: (entries: AttendanceEntry[]) => void;
  defaultExpanded?: boolean;
  // Online sessions only: whether the session has ended. Online attendance is
  // automatic (see useAutoAttendance), so these rows are for review.
  online?: { ended: boolean };
  // Library topics put into this session from Curriculum.
  topics?: SessionTopic[];
}

function SessionRow({ session, dayISO, roster, existing, loggedByTutor, draft, onDraftChange, onSave, defaultExpanded, online, topics = [] }: SessionRowProps) {
  const [expanded, setExpanded] = useState(defaultExpanded ?? false);
  // Online, no record: still running, or ended without the student joining.
  const inProgress = !!online && !existing && !online.ended;
  const autoAbsent = !!online && !existing && online.ended;
  const isAuto = autoAbsent || !!existing?.auto;
  // In-person, filled in only from the kiosks so far: the tutor still confirms it.
  const checkInOnly = !online && !!existing?.fromCheckIn;
  const checkedInCount = existing?.entries.filter((e) => e.checkedInAt).length ?? 0;
  const checkedInAtFor = (id: number) => existing?.entries.find((e) => e.studentId === id)?.checkedInAt;
  const saved = savedDraft(roster, existing, autoAbsent ? "absent" : "present");
  const current = draft ?? saved;
  const unsaved = !!draft && !sameDraft(draft, saved);
  const notedCount = existing?.entries.filter((e) => e.notes?.trim()).length ?? 0;
  const presentCount = roster.filter((s) => (current.marks[s.id] ?? "present") === "present").length;

  const setMark = (id: number, mark: AttendanceMark) => onDraftChange({ ...current, marks: { ...current.marks, [id]: mark } });
  const setNote = (id: number, note: string) => onDraftChange({ ...current, notes: { ...current.notes, [id]: note } });
  const markAllPresent = () => onDraftChange({ ...current, marks: Object.fromEntries(roster.map((s) => [s.id, "present"])) as Record<number, AttendanceMark> });

  const handleSave = () => {
    // Keep each student's kiosk check-in time on the saved record.
    onSave(roster.map((s) => ({ studentId: s.id, status: current.marks[s.id] ?? "present", notes: current.notes[s.id]?.trim() || undefined, checkedInAt: checkedInAtFor(s.id) })));
    setExpanded(false);
  };

  const presentPill = `${pill} text-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-200`;
  const absentPill = `${pill} text-red-700 bg-red-50 dark:bg-red-950/50 dark:text-red-200`;
  const status = (
    <div className="flex flex-wrap items-center gap-1.5">
      {online ? (
        // Online 1:1: Present / Absent, with "Auto" until a tutor reviews it
        inProgress ? <span className={`${pill} text-muted-foreground bg-muted`}>In progress</span>
        : autoAbsent ? <span className={absentPill} title="The student didn't join the video session">Absent</span>
        : existing!.entries.every((e) => e.status === "present") ? <span className={presentPill}>Present</span>
        : <span className={absentPill}>Absent</span>
      ) : checkInOnly
        ? <span className={`${pill} text-blue-700 bg-blue-50 dark:bg-blue-950/50 dark:text-blue-200`} title="From the classroom check-in; not confirmed yet">{checkedInCount}/{roster.length} checked in</span>
      : existing
        ? <span className={`${pill} ${rateCls(attendanceRate(existing.entries))}`}>{existing.entries.filter((e) => e.status === "present").length}/{existing.entries.length} present</span>
        : <span className={`${pill} text-amber-800 bg-amber-100 dark:bg-amber-900/40 dark:text-amber-200`}>Not logged</span>}
      {isAuto && (
        <span className="text-[11px] text-muted-foreground" title="Marked by Menya from who joined the video session">
          {autoAbsent ? "Auto · didn't join" : "Auto · joined"}
        </span>
      )}
      {notedCount > 0 && (
        <span title={`${notedCount} student note${notedCount === 1 ? "" : "s"}`} className={`${pill} flex items-center gap-1 text-muted-foreground bg-muted`}>
          <MessageSquareText className="w-3 h-3" /> {notedCount}
        </span>
      )}
      {unsaved && <span className={`${pill} text-blue-700 bg-blue-50 dark:bg-blue-950/50 dark:text-blue-200`}>Unsaved changes</span>}
    </div>
  );

  return (
    <>
      <tr id={`session-${session.id}`} className={`h-12 align-middle scroll-mt-4 ${expanded ? "bg-muted/30" : ""}`}>
        {/* On phones Course and Date fold under the name */}
        <td className="pl-5 pr-3 py-2">
          <p className="font-medium text-foreground">{sessionGroupLabel(session)}</p>
          <SessionTopicLinks topics={topics} className="mt-0.5" />
          <p className="sm:hidden text-[11px] text-muted-foreground font-mono mt-0.5">
            {session.course} · {dayISO ? fmtDay(dayISO) : session.time} · {session.clock}
          </p>
          <div className="sm:hidden mt-1.5">{status}</div>
        </td>
        <td className="hidden sm:table-cell px-3 py-2 whitespace-nowrap"><CourseTag course={session.course} /></td>
        <td className="hidden sm:table-cell px-3 py-2 text-xs font-mono text-muted-foreground whitespace-nowrap">
          <span className="text-foreground">{dayISO ? fmtDay(dayISO) : session.time}</span> · {session.clock}
        </td>
        <td className="hidden sm:table-cell px-3 py-2">{status}</td>
        <td className="pl-3 pr-5 py-2 text-right">
          {!inProgress && <button
            data-session-toggle={session.id}
            onClick={() => setExpanded((v) => !v)}
            disabled={roster.length === 0}
            aria-expanded={expanded}
            aria-controls={`rollcall-${session.id}`}
            title={roster.length === 0 ? "No students found for this session" : undefined}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-40 disabled:pointer-events-none ${
              expanded || (existing && !checkInOnly) || online ? "text-foreground border border-border hover:bg-muted" : "bg-primary text-primary-foreground hover:bg-primary/90"
            }`}
          >
            {expanded ? "Close" : online || checkInOnly ? "Review" : existing ? "Edit" : "Take attendance"}
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>}
        </td>
      </tr>

      {/* Roll call: a full-width row under the session */}
      {expanded && (
        <tr id={`rollcall-${session.id}`} className="bg-muted/30">
        <td colSpan={5} className="px-5 pt-1 pb-4">
        <div className="space-y-3">
          {existing && loggedByTutor && loggedByTutor.id !== session.tutorId && (
            <p className="text-xs text-muted-foreground bg-muted/50 rounded-lg px-3 py-2">
              Logged by {loggedByTutor.firstName} {loggedByTutor.lastName}, visible to every tutor on this session.
            </p>
          )}
          {checkInOnly && (
            <p className="text-xs text-muted-foreground">
              Filled in from the classroom check-in: {checkedInCount} of {roster.length} student{roster.length === 1 ? "" : "s"} checked themselves in
              {existing?.tutorCheckedInAt ? <>, and you checked in at {checkedInTime(existing.tutorCheckedInAt)}</> : null}.
              {" "}Mark anyone who came without checking in, then confirm.
            </p>
          )}
          {isAuto && (
            <p className="text-xs text-muted-foreground">
              {autoAbsent
                ? "Marked absent automatically: the student didn't join the video session. Change it if they joined another way."
                : "Marked present automatically: the student joined the video session. Saving keeps your changes instead."}
            </p>
          )}
          {roster.length > 1 && (
            <div className="flex justify-end">
              <button type="button" onClick={markAllPresent} className="text-xs font-semibold text-primary hover:underline">
                Mark all present
              </button>
            </div>
          )}
          {/* Roster: name, Present | Absent, note. A grid that stacks the
              note under the name on phones. */}
          <div className="border border-border rounded-lg divide-y divide-border bg-card">
            <div className="hidden sm:grid sm:grid-cols-[minmax(0,1fr)_9rem_minmax(0,1.5fr)] gap-3 px-3 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wide bg-muted/40 rounded-t-lg">
              <span>Student</span><span>Attendance</span><span>Note</span>
            </div>
            {roster.map((s) => {
              const mark = current.marks[s.id] ?? "present";
              return (
                <div key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_9rem_minmax(0,1.5fr)] items-center gap-x-3 gap-y-2 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{s.name}</p>
                    {checkedInAtFor(s.id) && (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Checked in at {checkedInTime(checkedInAtFor(s.id))}</p>
                    )}
                  </div>
                  {/* Two buttons, the chosen one filled: harder to mis-tap than a toggle */}
                  <div role="group" aria-label={`Attendance for ${s.name}`} className="inline-flex rounded-lg border border-border p-0.5">
                    {(["present", "absent"] as const).map((m) => (
                      <button key={m} type="button" aria-pressed={mark === m} onClick={() => setMark(s.id, m)}
                        className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                          mark === m
                            ? m === "present" ? "bg-emerald-600 text-white" : "bg-red-600 text-white"
                            : "text-muted-foreground hover:text-foreground"
                        }`}>
                        {m === "present" ? "Present" : "Absent"}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    aria-label={`Note for ${s.name}`}
                    value={current.notes[s.id] ?? ""}
                    onChange={(e) => setNote(s.id, e.target.value)}
                    placeholder="Add a note…"
                    className="col-span-2 sm:col-span-1 w-full px-2.5 py-1.5 bg-background border border-border rounded-md text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25"
                  />
                </div>
              );
            })}
          </div>
          {/* The count sits by Save, where the tutor looks before saving */}
          <div className="flex items-center justify-end gap-3">
            <span className="text-sm font-semibold text-foreground" aria-live="polite">{presentCount} of {roster.length} present</span>
            <button onClick={handleSave}
              className="flex items-center gap-1.5 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors">
              <ClipboardCheck className="w-3.5 h-3.5" /> {checkInOnly ? "Confirm attendance" : existing || isAuto ? "Save changes" : "Save attendance"}
            </button>
          </div>
        </div>
        </td>
        </tr>
      )}
    </>
  );
}

export default function TutorAttendance() {
  const { user } = useAuth();
  const tutorId = user?.tutorId ?? CURRENT_TUTOR_ID;
  const topicsFor = useSessionTopics(tutorId);
  const { sessions, addSession } = useSessions();
  const { students } = useStudents();
  const { tutors } = useTutors();
  const { attendanceSessions, addAttendanceSession, updateAttendanceSession } = useAttendance();
  const { recurringSlots } = useRecurringSlots();

  const params = useParams();
  const navigate = useNavigate();
  const mode: Mode = params.mode === "online" ? "online" : "in-person";
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [showLogged, setShowLogged] = useState(false);
  // Clock of a slot just turned into a real session, so its card can open already
  // expanded instead of making the tutor find and re-click it in the list.
  const [pendingExpandClock, setPendingExpandClock] = useState<string | null>(null);
  // Opened from a session elsewhere (Home's "Take Attendance" links to
  // /tutor/attendance/in-person?session=42): that card opens expanded and
  // scrolls into view, on the right page for its kind of session.
  const [searchParams] = useSearchParams();
  const focusId = Number(searchParams.get("session")) || null;
  useEffect(() => {
    if (!focusId) return;
    const focused = sessions.find((s) => s.id === focusId);
    const focusedMode = focused?.location === "in-person" ? "in-person" : "online";
    if (focused && focusedMode !== mode) navigate(`/tutor/attendance/${focusedMode}?session=${focusId}`, { replace: true });
    if (focused && attendanceForSession(focused, sessions, attendanceSessions)) setShowLogged(true);
    requestAnimationFrame(() =>
      document.getElementById(`session-${focusId}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
    );
    // Only when the link changes, not on every sessions update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId]);

  // Local calendar date and time (toISOString() is UTC, a day ahead in US evenings).
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const todayISO = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const todayWeekday = now.toLocaleDateString("en-US", { weekday: "long" });

  // In-person: today's sessions (roll call is taken on the day, at any
  // time). Online: only sessions that have already started; future ones
  // live on Schedule.
  const started = (s: Session, day: string | null) =>
    !!day && (day < todayISO || (day === todayISO && clockMinutes(s.clock) <= nowMinutes));
  const ended = (s: Session, day: string | null) =>
    !!day && (day < todayISO || (day === todayISO && clockMinutes(s.clock) + s.duration <= nowMinutes));
  const rows = sessions
    .filter((s) => s.tutorId === tutorId && (mode === "online" ? s.location !== "in-person" : s.location === "in-person"))
    .map((s) => ({ session: s, day: sessionDayISO(s) }))
    .filter(({ session, day }) => (mode === "in-person" ? day === todayISO : started(session, day)))
    // Newest day first; within a day, in time order (1:00 PM before 5:00 PM).
    .sort((a, b) => (b.day ?? "").localeCompare(a.day ?? "") || clockMinutes(a.session.clock) - clockMinutes(b.session.clock))
    .map((r) => ({ ...r, existing: attendanceForSession(r.session, sessions, attendanceSessions) }));
  // Check-in-only roll calls stay under "To log" until the tutor confirms them.
  const toLog = rows.filter((r) => !r.existing || r.existing.fromCheckIn);
  const logged = rows.filter((r) => r.existing && !r.existing.fromCheckIn);

  // Recurring slots that fall on today but don't yet have a session card above —
  // Program hasn't published a dated Session for this week's occurrence yet. Gives
  // the tutor a one-click way to take attendance for their grade today even when no
  // formal Session record exists for it yet.
  const todaysUncoveredSlots = mode === "in-person"
    ? recurringSlots.filter((slot) => {
        if (slot.day !== todayWeekday || !slot.tutorIds.includes(tutorId)) return false;
        return !rows.some(({ session: s }) => {
          const parsed = parseGroupLabel(s.student, s.course);
          return parsed.scope === "grade" && sameGrades(parsed.grades, slot.grades);
        });
      })
    : [];

  const saveForSession = (session: Session, entries: AttendanceEntry[]) => {
    const existing = attendanceForSession(session, sessions, attendanceSessions);
    const parsed = session.location === "in-person" ? parseGroupLabel(session.student, session.course) : undefined;
    if (existing) {
      updateAttendanceSession({ ...existing, entries, auto: false, fromCheckIn: false });
    } else {
      addAttendanceSession({
        tutorId,
        scope: parsed ? parsed.scope : "course",
        ...(parsed
          ? (parsed.scope === "grade" ? { grades: parsed.grades } : { course: parsed.courseValue })
          : { course: session.course }),
        date: session.date ?? todayISO,
        sessionId: session.id,
        entries,
      });
    }
    // Saved: the draft is no longer needed.
    setDrafts(({ [session.id]: _done, ...rest }) => rest);
  };

  // Turns today's occurrence of a recurring slot into a real, dated Session — the
  // same shape Program's "Notify Tutors" publishes — so it gets a normal session
  // card with its own roster instead of a special-cased, modal-only flow. Once
  // created, it's real: it shows up on Program's Sessions view and this tutor's
  // own Schedule too, not just here.
  const takeAttendanceForSlot = (slot: (typeof recurringSlots)[number]) => {
    const fields = sessionFieldsForSlot(slot, tutorId, todayISO);
    addSession(fields);
    setPendingExpandClock(fields.clock);
  };

  const row = ({ session, day, existing }: (typeof rows)[number]) => (
    <SessionRow
      key={session.id}
      session={session}
      dayISO={day}
      roster={rosterForSession(session, students)}
      existing={existing}
      loggedByTutor={existing ? getTutorById(tutors, existing.tutorId) : undefined}
      draft={drafts[session.id]}
      onDraftChange={(d) => setDrafts((all) => ({ ...all, [session.id]: d }))}
      onSave={(entries) => saveForSession(session, entries)}
      defaultExpanded={session.id === focusId || (day === todayISO && session.clock === pendingExpandClock)}
      online={session.location === "in-person" ? undefined : { ended: ended(session, day) }}
      topics={topicsFor(session.id)}
    />
  );

  // One table per list: To log (with today's unpublished slots) and Logged.
  const table = (children: React.ReactNode) => (
    <div className="border border-border rounded-xl overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wide border-b border-border bg-muted/40">
            <th scope="col" className="pl-5 pr-3 py-2 font-semibold">Name</th>
            <th scope="col" className="hidden sm:table-cell px-3 py-2 font-semibold">Course</th>
            <th scope="col" className="hidden sm:table-cell px-3 py-2 font-semibold">Date</th>
            <th scope="col" className="hidden sm:table-cell px-3 py-2 font-semibold">Status</th>
            <th scope="col" className="pl-3 pr-5 py-2 font-semibold"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  );

  // Sessions (either tab) whose draft differs from what's saved.
  const unsavedCount = sessions.filter((s) => {
    const d = drafts[s.id];
    const existing = attendanceForSession(s, sessions, attendanceSessions);
    const fallback = s.location !== "in-person" && !existing && ended(s, sessionDayISO(s)) ? "absent" : "present";
    return d && !sameDraft(d, savedDraft(rosterForSession(s, students), existing, fallback));
  }).length;

  return (
    <div className="p-6 space-y-4 max-w-screen-xl mx-auto">
      {/* Which page this is, and its summary (the top bar has no page title) */}
      <h2 className="text-lg font-display font-bold text-foreground">{mode === "in-person" ? "In-person attendance" : "Online attendance"}</h2>
      <p className="text-sm text-muted-foreground">
        {mode === "in-person"
          ? <><span className="font-semibold text-foreground">Today, {fmtDay(todayISO)}</span> · {rows.length + todaysUncoveredSlots.length} session{rows.length + todaysUncoveredSlots.length === 1 ? "" : "s"} · {logged.length} logged</>
          : <><span className="font-semibold text-foreground">{rows.length} session{rows.length === 1 ? "" : "s"}</span> · marked automatically from who joined · {rows.filter((r) => r.existing && !r.existing.auto).length} reviewed</>}
        {unsavedCount > 0 && <> · <span className="font-semibold text-blue-700 dark:text-blue-300">{unsavedCount} with unsaved changes</span></>}
      </p>

      {/* Online: one table, newest first. Marks are automatic; nothing to log. */}
      {mode === "online" ? (
        rows.length === 0
          ? <p className="text-sm text-muted-foreground text-center py-10 border border-dashed border-border rounded-xl">No online sessions yet. They show up here once they've started.</p>
          : table(rows.map(row))
      ) : toLog.length === 0 && todaysUncoveredSlots.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-10 border border-dashed border-border rounded-xl">
          {mode === "in-person"
            ? logged.length ? "Today's attendance is all logged." : "No in-person sessions today."
            : "Nothing to log. Online sessions show up here once they've started."}
        </p>
      ) : table(
        <>
          {toLog.map(row)}
          {/* Today's recurring commitments without a session yet — one click
              turns the slot into a real, dated session with its own roll call. */}
          {todaysUncoveredSlots.map((slot) => (
            <tr key={slot.id} className="h-12 align-middle">
              <td className="pl-5 pr-3 py-2">
                <p className="font-medium text-foreground">{gradesSummary(slot.grades)}</p>
                <p className="sm:hidden text-[11px] text-muted-foreground font-mono mt-0.5">{fmtDay(todayISO)} · {formatTime12h(slot.time)}</p>
              </td>
              <td className="hidden sm:table-cell px-3 py-2 whitespace-nowrap"><CourseTag course="All Courses" /></td>
              <td className="hidden sm:table-cell px-3 py-2 text-xs font-mono text-muted-foreground whitespace-nowrap">
                <span className="text-foreground">{fmtDay(todayISO)}</span> · {formatTime12h(slot.time)}
              </td>
              <td className="hidden sm:table-cell px-3 py-2"><span className={`${pill} text-amber-800 bg-amber-100 dark:bg-amber-900/40 dark:text-amber-200`}>Not logged</span></td>
              <td className="pl-3 pr-5 py-2 text-right">
                <button
                  onClick={() => takeAttendanceForSlot(slot)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors whitespace-nowrap"
                >
                  <ClipboardPlus className="w-3.5 h-3.5" /> Take attendance
                </button>
              </td>
            </tr>
          ))}
        </>
      )}

      {/* Logged sessions, collapsed by default so the list stays about what
          still needs doing. Opening one lets the tutor edit it. */}
      {mode === "in-person" && logged.length > 0 && (
        <section className="space-y-3">
          <button type="button" onClick={() => setShowLogged((v) => !v)} aria-expanded={showLogged}
            className="flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary transition-colors">
            {showLogged ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            Logged ({logged.length})
          </button>
          {showLogged && table(logged.map(row))}
        </section>
      )}
    </div>
  );
}
