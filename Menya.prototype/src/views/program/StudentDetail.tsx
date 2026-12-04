import { useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { ArrowLeft, CalendarPlus, Flame, Pencil } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import ScheduleModal from "../../components/ScheduleModal";
import StudentCourseTable from "../../components/StudentCourseTable";
import AddStudentModal from "../../components/AddStudentModal";
import PersonaCard, { editBtn } from "../../components/PersonaCard";
import DetailSection, { detailTable as t } from "../../components/DetailSection";
import { studentCourseDetail, studentSessionHistory, tutorNameById } from "../../data";
import { statusMeta, achievements, getCourseIcon, nextDateForWeekday, formatTime12h, shortDate, weekdayName } from "../../lib/constants";
import { subjectColor, subjectTint } from "../../lib/subject";
import { getEnrolledCourses } from "../../hooks/useEnrollment";
import { useRecurringSlots } from "../../context/RecurringSlotsContext";
import { useStudents } from "../../context/StudentsContext";
import { useSessions } from "../../context/SessionsContext";
import type { SessionRecord } from "../../types";
import { byRecordDateDesc, bySessionStart, clockMinutes, sessionDayISO } from "../../lib/sessionOrder";

// Past sessions shown before "Show all", as on My Schedule.
const PAST_SHOWN = 5;
const DAY_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// Minutes logged per weekday, from this student's own session history.
function weekdayActivity(history: SessionRecord[]) {
  const totals = Object.fromEntries(DAY_ORDER.map((d) => [d, 0])) as Record<string, number>;
  for (const h of history) {
    const day = new Date(`${h.date}, 2026`).toLocaleDateString("en-US", { weekday: "short" });
    if (day in totals) totals[day] += h.duration;
  }
  return DAY_ORDER.map((day) => ({ day, mins: totals[day] }));
}

// Local calendar date (toISOString() is UTC, a day ahead in US evenings).
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const fmtDay = (iso: string) => `${weekdayName(iso)}, ${shortDate(iso)}`;

type Upcoming = { key: string; day: string; clock: string; course: string; tutorId: number; mode: "In person" | "Online" };

// A student's profile, for Program (and tutors, from My Students). What staff
// come for is up front: their persona card, then courses
// and what's coming up, with past sessions in a card on the right. Edit
// on the persona card opens the student dialog.
export default function StudentDetail() {
  const { id } = useParams<{ id: string }>();
  const { pathname } = useLocation();
  const asTutor = pathname.startsWith("/tutor");
  const [modal, setModal] = useState(false);
  const [showAllPast, setShowAllPast] = useState(false);
  const [editing, setEditing] = useState(false);
  const { recurringSlots } = useRecurringSlots();
  const { students } = useStudents();
  const { sessions } = useSessions();

  const back = asTutor
    ? <Link to="/tutor/students" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"><ArrowLeft className="w-4 h-4" /> My Students</Link>
    : <Link to="/program/students" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"><ArrowLeft className="w-4 h-4" /> Students</Link>;

  const student = students.find((s) => s.id === Number(id));
  if (!student) return (
    <div className="p-6 max-w-screen-xl mx-auto space-y-3">
      {back}
      <p className="text-muted-foreground">Student not found.</p>
    </div>
  );

  const meta = statusMeta[student.status];
  const needsAttention = student.status === "at-risk" || student.status === "needs-support";
  const enrolled = getEnrolledCourses(student.id, student.courses);
  const scores = studentCourseDetail[student.id] ?? [];
  const courses = enrolled.map((course) => ({ course, detail: scores.find((d) => d.course === course) }));
  const history = [...(studentSessionHistory[student.id] ?? [])].sort(byRecordDateDesc);
  const historyShown = showAllPast ? history : history.slice(0, PAST_SHOWN);
  const weekActivity = weekdayActivity(history);
  // Staff view reads the roster's hand-set fields: progress as "of 100
  // modules" keeps the progress badges' meaning (80% Done = progress ≥ 80).
  const badgeInput = { streak: student.streak, sessions: student.sessions, modulesDone: student.progress, modulesTotal: 100 };
  const earned = achievements.filter((a) => a.condition(badgeInput));

  // Coming up: this student's own booked sessions from today on, plus the next
  // in-person group session for their grade (Mon/Wed recurring slots), unless
  // that one is already booked as a dated session.
  const today = todayISO();
  const booked: Upcoming[] = sessions
    .filter((s) => s.student === student.name && s.status !== "completed")
    .map((s) => ({ s, day: sessionDayISO(s) }))
    .filter(({ day }) => !!day && day >= today)
    .sort((a, b) => bySessionStart(a.s, b.s))
    .map(({ s, day }) => ({ key: `s-${s.id}`, day: day!, clock: s.clock, course: s.course, tutorId: s.tutorId, mode: s.location === "in-person" ? "In person" : "Online" }));
  const groups: Upcoming[] = recurringSlots
    .filter((slot) => slot.grades.includes(student.grade) && slot.tutorIds.length > 0)
    .map((slot) => ({ key: `slot-${slot.id}`, day: nextDateForWeekday(slot.day), clock: formatTime12h(slot.time), course: "Group session", tutorId: slot.tutorIds[0], mode: "In person" as const }))
    .filter((g) => !booked.some((b) => b.day === g.day && b.clock === g.clock));
  const upcoming = [...booked, ...groups].sort((a, b) => a.day.localeCompare(b.day) || clockMinutes(a.clock) - clockMinutes(b.clock));

  return (
    // Like My Schedule: on wide screens the page breaks out of <main>'s
    // padding and sets its own, with Past sessions as a card on the right.
    // Phones keep the stacked cards.
    <div className="p-6 lg:p-0 lg:-mx-6 lg:-my-5 lg:flex lg:min-h-[calc(100%+2.5rem)]">
      <div className="flex-1 min-w-0 space-y-5 lg:px-12 lg:py-11">
        {back}

        <PersonaCard
          name={student.name}
          role={`Grade ${student.grade} · ${student.location}`}
          facts={[
            { label: "Status", value: <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold inline-flex items-center gap-1 whitespace-nowrap ${meta.cls}`}><meta.Icon className="w-3 h-3" aria-hidden />{meta.label}</span> },
            { label: "Progress", value: <span className="font-mono">{student.progress}%</span> },
            { label: "Streak", value: <span className="inline-flex items-center gap-1 font-mono"><Flame className={`w-3.5 h-3.5 ${student.streak > 0 ? "text-brand-amber" : "text-muted-foreground"}`} aria-hidden />{student.streak} day{student.streak === 1 ? "" : "s"}</span> },
            { label: "Sessions", value: <span className="font-mono">{student.sessions}</span> },
          ]}
          actions={
            <>
              <button onClick={() => setEditing(true)} className={editBtn}><Pencil className="w-3.5 h-3.5" /> Edit</button>
              <button onClick={() => setModal(true)}
                className="flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors whitespace-nowrap">
                <CalendarPlus className="w-4 h-4" /> {needsAttention ? "Schedule check-in" : "Schedule session"}
              </button>
            </>
          }
        />

        <DetailSection id="courses" title="Courses" note="Score, sessions and trend in each course.">
          <StudentCourseTable studentName={student.name} courses={courses} />
        </DetailSection>

        <DetailSection id="upcoming" title="Coming up" flush
          note={upcoming.length === 0 ? undefined : `${upcoming.length} session${upcoming.length === 1 ? "" : "s"} booked or recurring`}>
          {upcoming.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-muted-foreground">Nothing booked yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className={`${t.table} min-w-[32rem]`}>
                <thead><tr className={t.headRow}>
                  <th scope="col" className={t.th}>When</th>
                  <th scope="col" className={t.th}>Course</th>
                  <th scope="col" className={t.th}>Tutor</th>
                  <th scope="col" className={t.th}>Where</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {upcoming.map((u) => (
                    <tr key={u.key}>
                      <td className={`${t.td} whitespace-nowrap`}>
                        <span className="font-mono text-foreground">{u.day === today ? "Today" : fmtDay(u.day)}</span>
                        <span className="font-mono text-muted-foreground"> · {u.clock}</span>
                      </td>
                      <td className={`${t.td} text-foreground`}>{u.course}</td>
                      <td className={`${t.td} text-foreground whitespace-nowrap`}>{tutorNameById(u.tutorId)}</td>
                      <td className={`${t.td} text-muted-foreground`}>{u.mode}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DetailSection>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <DetailSection id="weekly" title="Weekly pattern" note="Minutes in sessions, by weekday.">
            <ResponsiveContainer width="100%" height={140}>
              <BarChart data={weekActivity} margin={{ top: 0, right: 0, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "var(--muted)" }} formatter={(v: number) => [`${v} min`, "In sessions"]}
                  contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid var(--border)", background: "var(--card)", color: "var(--foreground)" }} />
                <Bar dataKey="mins" className="[&_path]:fill-primary" radius={[3, 3, 0, 0]} name="mins" />
              </BarChart>
            </ResponsiveContainer>
          </DetailSection>

          <DetailSection id="achievements" title="Achievements" note={`${earned.length} of ${achievements.length} earned`}>
            <ul className="grid grid-cols-3 gap-2">
              {achievements.map((ach) => {
                const unlocked = ach.condition(badgeInput);
                return (
                  <li key={ach.id} title={ach.label}
                    className={`flex flex-col items-center gap-1 p-2 rounded-lg border ${unlocked ? "border-border bg-card" : "border-transparent bg-muted opacity-50"}`}>
                    <ach.Icon className="w-5 h-5" style={{ color: unlocked ? ach.color : "var(--muted-foreground)" }} aria-hidden />
                    <span className="text-[10px] text-center text-muted-foreground leading-tight">{ach.label}</span>
                    <span className="sr-only">{unlocked ? "earned" : "not earned yet"}</span>
                  </li>
                );
              })}
            </ul>
          </DetailSection>
        </div>
      </div>

      {/* Past sessions, newest first: a card on the right, the same as the
          student's own Past sessions on My Schedule. */}
      <section id="history" className="mt-5 lg:mt-11 lg:mr-8 lg:mb-11 lg:self-start lg:w-80 xl:w-96 flex-shrink-0 bg-card border border-border rounded-xl p-5">
        <h2 className="text-lg font-display font-bold text-foreground mb-3">Past sessions</h2>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">No sessions yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {historyShown.map((h, i) => (
              <div key={`${h.date}-${h.course}-${i}`} className="py-3 first:pt-0 last:pb-0 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: subjectTint(h.course) }}>
                  <span style={{ color: subjectColor(h.course) }}>{getCourseIcon(h.course)}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">{h.course}</p>
                  <p className="text-[11px] font-mono text-muted-foreground">{tutorNameById(h.tutorId)} · {h.duration}m · {h.score}%</p>
                </div>
                <p className="text-[11px] font-mono text-muted-foreground self-start mt-0.5 whitespace-nowrap">{h.date}</p>
              </div>
            ))}
          </div>
        )}
        {history.length > PAST_SHOWN && (
          <button onClick={() => setShowAllPast((v) => !v)} className="mt-3 text-sm font-semibold text-primary hover:underline">
            {showAllPast ? "Show less" : `Show all ${history.length}`}
          </button>
        )}
      </section>

      {editing && <AddStudentModal student={student} onClose={() => setEditing(false)} />}
      {modal && (
        <ScheduleModal onClose={() => setModal(false)} defaultStudent={student.name} defaultType={needsAttention ? "check-in" : undefined} />
      )}
    </div>
  );
}
