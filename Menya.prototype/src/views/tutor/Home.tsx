import { useState } from "react";
import { useNavigate } from "react-router";
import { AlertTriangle, CalendarClock, CalendarPlus, ClipboardCheck, HelpCircle, Plus, ChevronRight, Pencil, BookOpen, BotMessageSquare, SendHorizonal } from "lucide-react";
import ZoomModal from "../../components/ZoomModal";
import type { Session } from "../../types";
import Avatar from "../../components/Avatar";
import CourseTag from "../../components/CourseTag";
import SessionStatusPill from "../../components/SessionStatusPill";
import ScheduleModal from "../../components/ScheduleModal";
import EditDayPreferenceModal from "../../components/EditDayPreferenceModal";
import TutorCancelSessionDialog from "../../components/tutor/CancelSessionDialog";
import EditSessionDialog from "../../components/tutor/EditSessionDialog";
import { useSessions } from "../../context/SessionsContext";
import { useHelpRequests } from "../../context/HelpRequestsContext";
import { useAuth } from "../../context/AuthContext";
import { useTutors } from "../../context/TutorsContext";
import { useAttendance } from "../../context/AttendanceContext";
import { useRecurringSlots } from "../../context/RecurringSlotsContext";
import SessionTopicLinks from "../../components/tutor/SessionTopicLinks";
import { useSessionTopics } from "../../hooks/useSessionTopics";
import { rosterNameInPrompt, STARTERS } from "../../components/tutor/LibraryChat";
import {
  getTutorStudents, CURRENT_TUTOR_ID, getTutorById,
} from "../../data";
import { statusMeta, formatTime12h, gradesSummary, attendanceForSession, weekdayName, shortDate, PREFERENCE_DAYS } from "../../lib/constants";
import { mondayOf, toISODate } from "../program/Schedule";
import { WEEKDAYS } from "../program/RecurringSlotModal";
import { bySessionStart } from "../../lib/sessionOrder";

function timeAgo(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export default function TutorHome() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { tutors } = useTutors();
  const tutorId = user?.tutorId ?? CURRENT_TUTOR_ID;
  const { sessions, removeSession, updateSession } = useSessions();
  const { attendanceSessions } = useAttendance();
  const { recurringSlots } = useRecurringSlots();
  const { requests: helpRequests, resolveRequest } = useHelpRequests();
  // Library topics put into each session from Curriculum.
  const topicsFor = useSessionTopics(tutorId);
  const [ask, setAsk] = useState("");
  const tutorSessions = sessions.filter((s) => s.tutorId === tutorId);
  const todayISO = toISODate(new Date());

  // Real calendar date for a session row — its own `date` if scheduled with one,
  // else resolved from the "Today"/"Tomorrow" label the older mock sessions still
  // carry, so the row can show an actual "Wed, Sep 9" instead of just that label.
  // A handful of very old seed sessions only carry an arbitrary "Jun 22"-style
  // label with no year attached — those are parsed against the app's demo year
  // so their row can show a weekday too, not just the bare month/day, and so
  // "upcoming" below can tell they're actually long past.
  const tomorrowISO = toISODate(new Date(Date.now() + 86400000));
  const MONTH_DAY_RE = /^[A-Za-z]{3} \d{1,2}$/;
  const effectiveDate = (s: Session): string => {
    if (s.date) return s.date;
    if (s.time === "Today") return todayISO;
    if (s.time === "Tomorrow") return tomorrowISO;
    if (MONTH_DAY_RE.test(s.time)) {
      const parsed = new Date(`${s.time} 2026`);
      if (!isNaN(parsed.getTime())) return toISODate(parsed);
    }
    return "";
  };

  // Not just today — a tutor with nothing left today shouldn't hit a dead end;
  // this bridges to whatever's coming up next this week. Excludes sessions whose
  // resolved date has already passed — the pre-seeded in-person group sessions and
  // the handful of old "Jun 22"-style mock sessions are historical (seeded for demo
  // data elsewhere) despite still carrying a "scheduled"/"upcoming" status, so
  // status alone isn't enough to tell upcoming from past.
  const upcomingQueue = tutorSessions
    .filter((s) => {
      if (s.status === "completed" || s.requested) return false;
      const eff = effectiveDate(s);
      return eff === "" || eff >= todayISO;
    })
    .slice(0, 6);
  const nextSession = upcomingQueue[0];
  const askFlag = rosterNameInPrompt(ask, getTutorStudents(tutorId).map((st) => st.name));

  const mySlots = PREFERENCE_DAYS
    .flatMap((day) => recurringSlots.filter((s) => s.day === day && s.tutorIds.includes(tutorId)))
    .sort((a, b) => PREFERENCE_DAYS.indexOf(a.day) - PREFERENCE_DAYS.indexOf(b.day) || a.time.localeCompare(b.time));

  // This week's actual calendar date for each preference day, so the tutor sees
  // "Wed, Sep 9" rather than just the bare weekday name.
  const weekMonday = mondayOf(new Date());
  const dateForDay = (day: string) => {
    const d = new Date(weekMonday);
    d.setDate(d.getDate() + WEEKDAYS.indexOf(day));
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  };

  // Today's in-person sessions with no roll call logged yet — in-person attendance
  // only makes sense to take same-day, so a session from a prior day is just missed,
  // not something this card should keep nagging about. Same "shared across
  // co-tutors" lookup the Schedule/Attendance pages use.
  const pendingRollCalls = tutorSessions
    .filter((s) => s.location === "in-person" && s.date === todayISO)
    .filter((s) => !attendanceForSession(s, sessions, attendanceSessions))
    .sort(bySessionStart);

  const [modal, setModal] = useState(false);
  const [checkInStudent, setCheckInStudent] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<Session | null>(null);
  const [dayPrefModal, setDayPrefModal] = useState(false);
  const [showAllAttention, setShowAllAttention] = useState(false);
  const currentTutor = getTutorById(tutors, tutorId);
  const tutorStudents = getTutorStudents(tutorId);

  // Students waiting on the tutor come first on Home:
  // - "I'm stuck" help requests from this tutor's students, longest-waiting
  //   first, all shown (they're time-sensitive).
  // - Sessions a student requested, waiting for Confirm or Decline.
  const helpRows = helpRequests
    .filter((r) => r.status === "open")
    .map((r) => ({ request: r, student: tutorStudents.find((s) => s.id === r.studentId) }))
    .filter((row): row is { request: typeof row.request; student: NonNullable<typeof row.student> } => !!row.student)
    .sort((a, b) => a.request.createdAt.localeCompare(b.request.createdAt));
  const sessionRequests = tutorSessions
    .filter((s) => s.requested && s.status !== "completed")
    .filter((s) => { const eff = effectiveDate(s); return eff === "" || eff >= todayISO; })
    .sort(bySessionStart);
  const waitingCount = helpRows.length + sessionRequests.length;

  // At-risk / needs-support students. Anyone already in "Asked for help"
  // shows there instead, so a student isn't listed twice.
  const attentionRows = tutorStudents.filter(
    (s) => (s.status === "at-risk" || s.status === "needs-support") && !helpRows.some((h) => h.student.id === s.id)
  );

  // Cancel / Decline go through a confirm dialog first.
  const [confirming, setConfirming] = useState<{ session: Session; mode: "cancel" | "decline" } | null>(null);
  // Upcoming session being edited (date, time, length).
  const [editing, setEditing] = useState<Session | null>(null);

  const scheduleCheckIn = (studentName: string, requestId?: number) => {
    setCheckInStudent(studentName);
    if (requestId) resolveRequest(requestId);
  };

  return (
    // Same layout and widths as the student Home: on wide screens the page
    // breaks out of <main>'s padding (px-6 py-5) and sets its own, with the
    // tutor's work on the left (people waiting, this week, upcoming) and
    // Recent Searches in a card on the right. Phones stack them.
    <div className="p-6 lg:p-0 lg:-mx-6 lg:-my-5 lg:flex lg:min-h-[calc(100%+2.5rem)]">
      <div className="flex-1 min-w-0 space-y-4 lg:px-12 lg:py-11">
      {/* Greeting, with how many students are waiting on the tutor (help
          and session requests below). On the page itself: the top bar has
          no title or subtitle line. */}
      <div>
        <h2 className="font-display font-bold text-foreground text-2xl leading-tight">
          Hi{currentTutor ? `, ${currentTutor.firstName}` : ""}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          {waitingCount > 0
            ? <><span className="font-semibold text-foreground">{waitingCount} {waitingCount === 1 ? "student is" : "students are"} waiting on you</span>. Start with the requests below.</>
            : "You're all caught up."}
        </p>
      </div>

      {/* Asked for help: "I'm stuck" requests, longest-waiting first */}
      {helpRows.length > 0 && (
        <div className="border border-border rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <HelpCircle className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-foreground">Asked for help</h2>
            <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 dark:bg-blue-950/50 dark:text-blue-200 px-2 py-0.5 rounded-full ml-auto">
              {helpRows.length} waiting
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {helpRows.map(({ student: s, request }) => (
              <div key={request.id} className="flex flex-col gap-2.5 border border-border rounded-lg p-3">
                <div className="flex items-center gap-3">
                  <Avatar name={s.name} size={9} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{s.name}</p>
                    <p className="text-[11px] text-muted-foreground">Asked {timeAgo(request.createdAt)}</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground bg-muted/40 rounded-lg px-2.5 py-2">
                  {request.course} · {request.moduleTitle}
                  {request.note && <span className="block mt-0.5 text-foreground">"{request.note}"</span>}
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    onClick={() => resolveRequest(request.id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-muted-foreground border border-border hover:bg-muted transition-colors"
                  >
                    Mark resolved
                  </button>
                  <button
                    onClick={() => scheduleCheckIn(s.name, request.id)}
                    className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors"
                  >
                    Schedule check-in
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Session requests: a student asked for a session; Confirm or Decline */}
      {sessionRequests.length > 0 && (
        <div className="border border-border rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <CalendarPlus className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Session requests</h2>
            <span className="text-[11px] font-semibold text-amber-800 bg-amber-100 dark:bg-amber-900/40 dark:text-amber-200 px-2 py-0.5 rounded-full ml-auto">
              {sessionRequests.length} to confirm
            </span>
          </div>
          <div className="divide-y divide-border">
            {sessionRequests.map((s) => {
              const eff = effectiveDate(s);
              return (
                <div key={s.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <Avatar name={s.student} size={9} />
                  <div className="flex-1 min-w-[10rem]">
                    <p className="text-sm font-medium text-foreground truncate">{s.student}</p>
                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                      <CourseTag course={s.course} />
                      <span className="text-[11px] font-mono text-muted-foreground">
                        {eff ? `${weekdayName(eff)}, ${shortDate(eff)}` : s.time} · {s.clock} · {s.duration}m
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      data-session-action={s.id}
                      onClick={() => setConfirming({ session: s, mode: "decline" })}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-muted-foreground border border-border hover:bg-muted transition-colors"
                    >
                      Decline
                    </button>
                    <button
                      onClick={() => updateSession({ ...s, requested: false })}
                      className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors"
                    >
                      Confirm
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Pending Roll Calls */}
      {pendingRollCalls.length > 0 && (
        <div className="border border-border border-l-4 border-l-red-500 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <ClipboardCheck className="w-4 h-4 text-red-600" />
            <h2 className="text-sm font-semibold text-foreground">Pending Roll Calls</h2>
            <span className="text-[11px] font-semibold text-red-700 bg-red-50 dark:bg-red-950/50 dark:text-red-200 px-2 py-0.5 rounded-full ml-auto">
              {pendingRollCalls.length} session{pendingRollCalls.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="space-y-2">
            {pendingRollCalls.map((s) => (
              <div key={s.id} className="flex items-center gap-3 border border-border rounded-lg p-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{s.student}</p>
                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                    <CourseTag course={s.course} />
                    <span className="text-[11px] text-muted-foreground font-mono">{s.date}</span>
                  </div>
                </div>
                <button
                  onClick={() => navigate(`/tutor/attendance/in-person?session=${s.id}`)}
                  className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" /> Take Attendance
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Needs Attention */}
      {attentionRows.length > 0 && (
        <div className="border border-border border-l-4 border-l-amber-500 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-semibold text-foreground">Needs Attention</h2>
            <span className="text-[11px] font-semibold text-amber-800 bg-amber-100 dark:bg-amber-900/40 dark:text-amber-200 px-2 py-0.5 rounded-full ml-auto">
              {attentionRows.length} student{attentionRows.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(showAllAttention ? attentionRows : attentionRows.slice(0, 2)).map((s) => {
              const meta = statusMeta[s.status];
              return (
                <div key={s.id} className="flex flex-col gap-2.5 border border-border rounded-lg p-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={s.name} size={9} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{s.name}</p>
                      <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${meta.cls}`}>{meta.label}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => scheduleCheckIn(s.name)}
                      className="flex-shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-primary border border-primary/40 hover:bg-primary/5 transition-colors"
                    >
                      Schedule check-in
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {attentionRows.length > 2 && (
            <button
              onClick={() => setShowAllAttention((v) => !v)}
              className="w-full mt-3 flex items-center justify-center gap-0.5 text-xs font-semibold text-primary hover:underline"
            >
              {showAllAttention ? "Show less" : `View more (${attentionRows.length - 2})`}
              <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showAllAttention ? "-rotate-90" : "rotate-90"}`} />
            </button>
          )}
        </div>
      )}


      {/* This Week: whether this tutor is scheduled on each of the program's
          two recurring days, with the times. Edit sets which days they're
          willing to be assigned (EditDayPreferenceModal). One card instead of
          a separate Recurring Availability card listing the same slots. */}
      <div className="border border-border rounded-xl p-4">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-primary" /> This Week
          </h2>
          <div className="flex items-center gap-4">
            <button
              onClick={() => setDayPrefModal(true)}
              className="flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              <Pencil className="w-3.5 h-3.5" /> Edit days
            </button>
            <button
              onClick={() => navigate("/tutor/schedule")}
              className="flex items-center gap-0.5 text-xs font-semibold text-primary hover:underline"
            >
              Schedule <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {PREFERENCE_DAYS.map((day) => {
            const daySlots = mySlots.filter((s) => s.day === day);
            const scheduled = daySlots.length > 0;
            return (
              <div key={day} className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${scheduled ? "border-primary/30 bg-primary/5" : "border-border bg-muted/20"}`}>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">{day}</p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {scheduled ? daySlots.map((s) => gradesSummary(s.grades)).join(", ") : "Not scheduled"}
                  </p>
                </div>
                <p className="text-[11px] font-mono text-muted-foreground flex-shrink-0 text-right">
                  {dateForDay(day)}
                  {scheduled && <> · {daySlots.map((s) => formatTime12h(s.time)).join(", ")}</>}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Upcoming Sessions — this week, not just today */}
        <div>
          <div className="border border-border rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-sm font-semibold text-foreground">Upcoming Sessions</h2>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Session
                </button>
                <button
                  onClick={() => navigate("/tutor/schedule")}
                  className="flex items-center gap-0.5 text-xs font-semibold text-primary hover:underline"
                >
                  Schedule <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {upcomingQueue.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No upcoming sessions.</p>
            ) : (
              // A plain table: student, course, date, actions. Scrolls sideways
              // on narrow phones rather than squeezing the columns.
              <div className="-mx-5 overflow-x-auto">
                <table className="w-full min-w-[34rem] text-sm">
                  <thead>
                    <tr className="text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wide border-y border-border bg-muted/40">
                      <th scope="col" className="px-5 py-2 font-semibold">Name</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Course</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Date</th>
                      <th scope="col" className="px-5 py-2 font-semibold text-right"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {upcomingQueue.map((s) => {
                      const eff = effectiveDate(s);
                      const live = s.status === "in-progress";
                      return (
                        <tr key={s.id}>
                          <td className="px-5 py-3">
                            <p className="font-medium text-foreground">{s.student}</p>
                            <SessionTopicLinks topics={topicsFor(s.id)} className="mt-0.5" />
                          </td>
                          <td className="px-3 py-3"><CourseTag course={s.course} /></td>
                          <td className="px-3 py-3 text-xs font-mono text-muted-foreground whitespace-nowrap">
                            {eff
                              ? <><span className="font-semibold text-foreground">{weekdayName(eff)}, {shortDate(eff)}</span> · {s.clock}</>
                              : <>{s.time} · {s.clock}</>}
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex items-center justify-end gap-2">
                              {live && <SessionStatusPill status={s.status} />}
                              {live && s.meetingId && (
                                <button
                                  onClick={() => setActiveSession(s)}
                                  className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors"
                                >
                                  Start
                                </button>
                              )}
                              {!live && (
                                <button
                                  data-session-edit={s.id}
                                  onClick={() => setEditing(s)}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-foreground border border-border hover:bg-muted transition-colors"
                                >
                                  Edit
                                </button>
                              )}
                              {!live && (
                                <button
                                  data-session-action={s.id}
                                  onClick={() => setConfirming({ session: s, mode: "cancel" })}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-700 border border-red-300 hover:bg-red-100 transition-colors"
                                >
                                  Cancel
                                </button>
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
          </div>
        </div>

      </div>

      {/* Right column: Library. What's planned for the next session (the
          topics put into it from Curriculum), and a quick way to ask the
          library. Same width and spacing as the student Home's side cards. */}
      <aside className="mt-4 lg:mt-0 lg:w-80 xl:w-96 flex-shrink-0 space-y-4 lg:py-11 lg:pr-8">
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-primary" /> Library
            </h2>
            <button onClick={() => navigate("/tutor/search")}
              className="flex items-center gap-0.5 text-xs font-semibold text-primary hover:underline">
              Open <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Next session and its topics */}
          {nextSession && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">Next session</p>
              <p className="text-sm font-medium text-foreground">{nextSession.student}</p>
              <p className="text-xs text-muted-foreground">
                {nextSession.course} · {effectiveDate(nextSession) ? `${weekdayName(effectiveDate(nextSession))}, ${shortDate(effectiveDate(nextSession))}` : nextSession.time} · {nextSession.clock}
              </p>
              {topicsFor(nextSession.id).length > 0 ? (
                <SessionTopicLinks topics={topicsFor(nextSession.id)} className="flex-col pt-1" />
              ) : (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <p className="text-xs text-muted-foreground">No topic planned yet.</p>
                  <button
                    onClick={() => navigate(nextSession.course && nextSession.course !== "All Courses"
                      ? `/tutor/search?course=${encodeURIComponent(nextSession.course)}` : "/tutor/search")}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-foreground border border-border hover:bg-muted transition-colors">
                    Find a topic
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Ask the library: opens Curriculum with the question asked */}
          <div className="space-y-2 pt-4 border-t border-border">
            <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <BotMessageSquare className="w-4 h-4 text-fuchsia-500 dark:text-fuchsia-400" /> Ask the library
            </p>
            <form className="flex items-center gap-2"
              onSubmit={(e) => { e.preventDefault(); if (ask.trim() && !askFlag) navigate(`/tutor/search?ask=${encodeURIComponent(ask.trim())}`); }}>
              <label htmlFor="home-ask" className="sr-only">Ask the library</label>
              <input id="home-ask" value={ask} onChange={(e) => setAsk(e.target.value)} autoComplete="off"
                placeholder="e.g. grade 7, negative exponents"
                className="flex-1 min-w-0 px-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
              <button type="submit" disabled={!ask.trim() || !!askFlag} aria-label="Ask"
                className="p-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed transition-colors">
                <SendHorizonal className="w-4 h-4" />
              </button>
            </form>
            {askFlag ? (
              <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                That looks like a student's name ("{askFlag}"). Describe the grade and topic instead.
              </p>
            ) : (
              <div className="flex flex-col gap-1">
                {STARTERS.slice(0, 2).map((q) => (
                  <button key={q} onClick={() => navigate(`/tutor/search?ask=${encodeURIComponent(q)}`)}
                    className="text-left text-xs text-muted-foreground hover:text-foreground hover:underline">
                    "{q}"
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>

      <EditSessionDialog
        session={editing}
        date={editing ? effectiveDate(editing) : ""}
        onOpenChange={(open) => { if (!open) setEditing(null); }}
        onSave={updateSession}
      />
      <TutorCancelSessionDialog
        session={confirming?.session ?? null}
        mode={confirming?.mode ?? "cancel"}
        onOpenChange={(open) => { if (!open) setConfirming(null); }}
        onConfirm={(sess) => removeSession(sess.id)}
      />
      {modal && <ScheduleModal onClose={() => setModal(false)} />}
      {checkInStudent && (
        <ScheduleModal defaultStudent={checkInStudent} defaultType="check-in" onClose={() => setCheckInStudent(null)} />
      )}
      {activeSession?.meetingId && (
        <ZoomModal
          meetingId={activeSession.meetingId}
          password={activeSession.password ?? ""}
          userName={currentTutor ? `${currentTutor.firstName} ${currentTutor.lastName}` : undefined}
          course={activeSession.course}
          onClose={() => setActiveSession(null)}
        />
      )}
      {dayPrefModal && currentTutor && (
        <EditDayPreferenceModal tutor={currentTutor} onClose={() => setDayPrefModal(false)} />
      )}
    </div>
  );
}
