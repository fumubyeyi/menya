import { useState } from "react";
import { useNavigate } from "react-router";
import { AlertTriangle, CalendarClock, CalendarPlus, ClipboardCheck, Clock, HelpCircle, Plus, ChevronRight, Sparkles, Pencil } from "lucide-react";
import ZoomModal from "../../components/ZoomModal";
import type { Session } from "../../types";
import Avatar from "../../components/Avatar";
import ProgressRing from "../../components/ProgressRing";
import CourseTag from "../../components/CourseTag";
import SessionStatusPill from "../../components/SessionStatusPill";
import ScheduleModal from "../../components/ScheduleModal";
import EditDayPreferenceModal from "../../components/EditDayPreferenceModal";
import TutorCancelSessionDialog from "../../components/tutor/CancelSessionDialog";
import { PageHeaderSubtitle } from "../../context/PageHeaderContext";
import { useSessions } from "../../context/SessionsContext";
import { useHelpRequests } from "../../context/HelpRequestsContext";
import { useAuth } from "../../context/AuthContext";
import { useTutors } from "../../context/TutorsContext";
import { useAttendance } from "../../context/AttendanceContext";
import { useRecurringSlots } from "../../context/RecurringSlotsContext";
import { useLibrarySearch } from "../../hooks/useLibrarySearch";
import {
  getTutorStudents, CURRENT_TUTOR_ID, getTutorById, libraryQueries,
} from "../../data";
import { statusMeta, formatTime12h, gradesSummary, attendanceForSession, matchStrengthMeta, weekdayName, shortDate, PREFERENCE_DAYS } from "../../lib/constants";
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
  const { queries: recentQueries } = useLibrarySearch(tutorId, libraryQueries);
  const tutorSessions = sessions.filter((s) => s.tutorId === tutorId);
  const todayISO = new Date().toISOString().slice(0, 10);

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

  const scheduleCheckIn = (studentName: string, requestId?: number) => {
    setCheckInStudent(studentName);
    if (requestId) resolveRequest(requestId);
  };

  return (
    <div className="p-6 space-y-6 max-w-screen-xl mx-auto">
      <PageHeaderSubtitle>
        {waitingCount > 0
          ? <span className="font-semibold text-foreground">{waitingCount} {waitingCount === 1 ? "student is" : "students are"} waiting on you</span>
          : "You're all caught up"}
      </PageHeaderSubtitle>

      {/* Asked for help: "I'm stuck" requests, longest-waiting first */}
      {helpRows.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <HelpCircle className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-foreground">Asked for help</h2>
            <span className="text-[11px] font-mono text-blue-700 bg-blue-50 dark:bg-blue-950/50 dark:text-blue-200 px-2 py-0.5 rounded-full ml-auto">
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
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <CalendarPlus className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Session requests</h2>
            <span className="text-[11px] font-mono text-amber-800 bg-amber-100 dark:bg-amber-900/40 dark:text-amber-200 px-2 py-0.5 rounded-full ml-auto">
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
        <div className="bg-red-50 border border-red-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <ClipboardCheck className="w-4 h-4 text-red-600" />
            <h2 className="text-sm font-semibold text-foreground">Pending Roll Calls</h2>
            <span className="text-[11px] font-mono text-red-700 bg-red-100 px-2 py-0.5 rounded-full ml-auto">
              {pendingRollCalls.length} session{pendingRollCalls.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="space-y-2">
            {pendingRollCalls.map((s) => (
              <div key={s.id} className="flex items-center gap-3 bg-card border border-border rounded-lg p-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{s.student}</p>
                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                    <CourseTag course={s.course} />
                    <span className="text-[11px] text-muted-foreground font-mono">{s.date}</span>
                  </div>
                </div>
                <button
                  onClick={() => navigate("/tutor/attendance")}
                  className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold hover:bg-red-700 transition-colors"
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
        <div className="bg-muted/40 border border-border rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-semibold text-foreground">Needs Attention</h2>
            <span className="text-[11px] font-mono text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full ml-auto">
              {attentionRows.length} student{attentionRows.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(showAllAttention ? attentionRows : attentionRows.slice(0, 2)).map((s) => {
              const meta = statusMeta[s.status];
              return (
                <div key={s.id} className="flex flex-col gap-2.5 bg-card border border-border rounded-lg p-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={s.name} size={9} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{s.name}</p>
                      <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${meta.cls}`}>{meta.label}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => scheduleCheckIn(s.name)}
                      className="flex-shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-700 border border-amber-300 hover:bg-amber-100 transition-colors"
                    >
                      Schedule Check-in
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {attentionRows.length > 2 && (
            <button
              onClick={() => setShowAllAttention((v) => !v)}
              className="w-full mt-3 flex items-center justify-center gap-0.5 text-xs text-primary hover:underline font-mono"
            >
              {showAllAttention ? "Show less" : `View more (${attentionRows.length - 2})`}
              <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showAllAttention ? "-rotate-90" : "rotate-90"}`} />
            </button>
          )}
        </div>
      )}


      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* This Week — whether this tutor is actually scheduled on each of the
            program's two recurring days, not just their stated preference. */}
        <div className="lg:col-span-2 bg-card border border-border rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-primary" /> This Week
            </h2>
            <button
              onClick={() => navigate("/tutor/schedule")}
              className="flex items-center gap-0.5 text-xs text-primary hover:underline font-mono"
            >
              Schedule <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {PREFERENCE_DAYS.map((day) => {
              const daySlots = mySlots.filter((s) => s.day === day);
              const scheduled = daySlots.length > 0;
              return (
                <div key={day} className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${scheduled ? "border-primary/30 bg-primary/5" : "border-border bg-muted/20"}`}>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{day}</p>
                    <p className="text-[11px] font-mono text-muted-foreground truncate">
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

        {/* Recurring Availability — the tutor's own standing weekly slots, with
            a shortcut to edit which days they're willing to be assigned (see
            EditDayPreferenceModal). Sits beside This Week since both describe
            the same weekly schedule, just preference vs. actual assignment. */}
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-primary" /> Recurring Availability
            </h2>
            <button
              onClick={() => setDayPrefModal(true)}
              className="flex items-center gap-1.5 text-xs text-primary hover:underline font-mono"
            >
              <Pencil className="w-3.5 h-3.5" /> Edit
            </button>
          </div>
          {mySlots.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {mySlots.map((slot) => (
                <span key={slot.id} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-medium bg-muted text-foreground border border-border">
                  {slot.day} · {formatTime12h(slot.time)}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Not currently assigned to a recurring slot.</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Upcoming Sessions — this week, not just today */}
        <div className="lg:col-span-2">
          <div className="bg-card border border-border rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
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
                  className="flex items-center gap-0.5 text-xs text-primary hover:underline font-mono"
                >
                  Schedule <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {upcomingQueue.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No upcoming sessions.</p>
            ) : (
              <div className="divide-y divide-border">
                {upcomingQueue.map((s) => {
                  const eff = effectiveDate(s);
                  return (
                  <div key={s.id} className="grid grid-cols-[2.25rem_1fr_10.5rem_6.5rem_5.5rem] items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <Avatar name={s.student} size={9} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{s.student}</p>
                      <CourseTag course={s.course} />
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono whitespace-nowrap">
                      <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                      {eff ? <><span className="font-semibold text-foreground">{weekdayName(eff)}, {shortDate(eff)}</span> · {s.clock}</> : <>{s.time} · {s.clock}</>}
                    </div>
                    <SessionStatusPill status={s.status} />
                    <div className="justify-self-start">
                      {s.status === "in-progress" && s.meetingId && (
                        <button
                          onClick={() => setActiveSession(s)}
                          className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors"
                        >
                          Start
                        </button>
                      )}
                      {s.status !== "in-progress" && (
                        <button
                          data-session-action={s.id}
                          onClick={() => setConfirming({ session: s, mode: "cancel" })}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-red-700 border border-red-300 hover:bg-red-100 transition-colors"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
        {/* Recent Searches — the tutor's own AI-assisted curriculum searches,
            one click closer than digging through Curriculum Search directly. */}
        {recentQueries.length > 0 && (
          <div className="bg-card border border-border rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" /> Recent Searches
              </h2>
              <button
                onClick={() => navigate("/tutor/search")}
                className="flex items-center gap-0.5 text-xs text-primary hover:underline font-mono"
              >
                Search <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1">
              {recentQueries.slice(0, 3).map((q) => (
                <button
                  key={q.id}
                  onClick={() => navigate("/tutor/search")}
                  className="w-full flex items-start gap-2 text-left p-2 -mx-2 rounded-lg hover:bg-muted/40 transition-colors"
                >
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono flex-shrink-0 mt-0.5 ${matchStrengthMeta[q.result.matchStrength].cls}`}>
                    {matchStrengthMeta[q.result.matchStrength].label}
                  </span>
                  <span className="text-xs text-foreground line-clamp-2 flex-1">{q.promptText}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* My Students */}
        <div className="bg-card border border-border rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-foreground">My Students</h2>
            <button
              onClick={() => navigate("/tutor/students")}
              className="flex items-center gap-0.5 text-xs text-primary hover:underline font-mono"
            >
              View all <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-3">
            {tutorStudents.map((s) => {
              const meta = statusMeta[s.status];
              return (
                <div
                  key={s.id}
                  onClick={() => navigate(`/tutor/students#student-${s.id}`)}
                  className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/40 cursor-pointer transition-colors"
                >
                  <ProgressRing value={s.progress} size={40} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{s.name}</p>
                    <p className="text-[11px] font-mono text-muted-foreground">Gr {s.grade} · {s.sessions} sessions</p>
                  </div>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${meta.cls}`}>{meta.label}</span>
                </div>
              );
            })}
          </div>
        </div>
        </div>
      </div>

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
