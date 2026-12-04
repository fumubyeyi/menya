import { useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, Pencil } from "lucide-react";
import CourseTag from "../../components/CourseTag";
import SessionStatusPill from "../../components/SessionStatusPill";
import AddTutorModal from "../../components/AddTutorModal";
import PersonaCard, { editBtn } from "../../components/PersonaCard";
import DetailSection, { detailTable as t } from "../../components/DetailSection";
import { useTutors } from "../../context/TutorsContext";
import { useSessions } from "../../context/SessionsContext";
import { useRecurringSlots } from "../../context/RecurringSlotsContext";
import { formatTime12h, getCourseIcon, gradesSummary, shortDate, weekdayName } from "../../lib/constants";
import { subjectColor, subjectTint } from "../../lib/subject";
import { bySessionStart, bySessionStartDesc, sessionDayISO } from "../../lib/sessionOrder";
import type { Session } from "../../types";

const WEEKDAY_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const PAST_SHOWN = 5;

// Local calendar date (toISOString() is UTC, a day ahead in US evenings).
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// A tutor's profile for Program: their persona card (Edit opens the tutor dialog),
// then what they have coming up, the weekly slots they're on and recent
// sessions.
export default function TutorDetail() {
  const { id } = useParams<{ id: string }>();
  const { tutors } = useTutors();
  const { sessions } = useSessions();
  const { recurringSlots } = useRecurringSlots();
  const [showAllPast, setShowAllPast] = useState(false);
  const [editing, setEditing] = useState(false);

  const back = (
    <Link to="/program/tutors" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
      <ArrowLeft className="w-4 h-4" /> Tutors
    </Link>
  );

  const tutor = tutors.find((tu) => tu.id === Number(id));
  if (!tutor) return (
    <div className="p-6 max-w-screen-xl mx-auto space-y-3">
      {back}
      <p className="text-muted-foreground">Tutor not found.</p>
    </div>
  );

  const name = `${tutor.firstName} ${tutor.lastName}`;
  const today = todayISO();
  const withDay = sessions
    .filter((s) => s.tutorId === tutor.id)
    .map((s) => ({ s, day: sessionDayISO(s) }));
  // Coming up: from today on and not finished. Past: before today, or done.
  const upcoming = withDay.filter(({ s, day }) => day && day >= today && s.status !== "completed")
    .sort((a, b) => bySessionStart(a.s, b.s));
  const past = withDay.filter(({ s, day }) => !day || day < today || s.status === "completed")
    .sort((a, b) => bySessionStartDesc(a.s, b.s));
  const pastShown = showAllPast ? past : past.slice(0, PAST_SHOWN);
  const slots = recurringSlots.filter((slot) => slot.tutorIds.includes(tutor.id))
    .sort((a, b) => WEEKDAY_ORDER.indexOf(a.day) - WEEKDAY_ORDER.indexOf(b.day) || a.time.localeCompare(b.time));

  const when = (s: Session, day: string | null) => (
    <>
      <span className="font-mono text-foreground">{day === today ? "Today" : day ? `${weekdayName(day)}, ${shortDate(day)}` : s.time}</span>
      <span className="font-mono text-muted-foreground"> · {s.clock}</span>
    </>
  );

  const sessionTable = (rows: { s: Session; day: string | null }[]) => (
    <div className="overflow-x-auto">
      <table className={`${t.table} min-w-[36rem]`}>
        <thead><tr className={t.headRow}>
          <th scope="col" className={t.th}>When</th>
          <th scope="col" className={t.th}>Student or group</th>
          <th scope="col" className={t.th}>Course</th>
          <th scope="col" className={t.th}>Where</th>
          <th scope="col" className={`${t.th} text-right`}>Status</th>
        </tr></thead>
        <tbody className="divide-y divide-border">
          {rows.map(({ s, day }) => (
            <tr key={s.id}>
              <td className={`${t.td} whitespace-nowrap`}>{when(s, day)}</td>
              <td className={`${t.td} text-foreground`}>{s.student}</td>
              <td className={t.td}><CourseTag course={s.course} /></td>
              <td className={`${t.td} text-muted-foreground whitespace-nowrap`}>{s.location === "in-person" ? "In person" : "Online"}</td>
              <td className={`${t.td} text-right`}><SessionStatusPill status={s.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    // Like My Schedule: on wide screens the page breaks out of <main>'s
    // padding and sets its own, with Past sessions as a card on the right.
    // Phones keep the stacked cards.
    <div className="p-6 lg:p-0 lg:-mx-6 lg:-my-5 lg:flex lg:min-h-[calc(100%+2.5rem)]">
      <div className="flex-1 min-w-0 space-y-5 lg:px-12 lg:py-11">
        {back}

        <PersonaCard
          name={name}
          role={tutor.profession}
          facts={[
            { label: "Grades", value: tutor.grades.join(", ") },
            { label: "Courses", value: tutor.courses.join(", ") },
            // Their saved preference (Recurring slots shows the days they're on).
            { label: "Preferred days", value: tutor.preferredDays?.join(", ") },
          ]}
          about={tutor.description}
          actions={<button onClick={() => setEditing(true)} className={editBtn}><Pencil className="w-3.5 h-3.5" /> Edit</button>}
        />

        <DetailSection id="upcoming" title="Coming up" flush
          note={upcoming.length === 0 ? undefined : `${upcoming.length} session${upcoming.length === 1 ? "" : "s"} from today on`}>
          {upcoming.length === 0
            ? <p className="px-5 pb-5 text-sm text-muted-foreground">Nothing booked yet.</p>
            : sessionTable(upcoming)}
        </DetailSection>

        <DetailSection id="slots" title="Recurring slots" flush
          note="The weekly in-person groups this tutor is on."
          action={<Link to="/program/schedule" className="text-xs font-semibold text-primary hover:underline whitespace-nowrap">Manage on Schedule</Link>}>
          {slots.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-muted-foreground">Not on any recurring slot.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className={`${t.table} min-w-[24rem]`}>
                <thead><tr className={t.headRow}>
                  <th scope="col" className={t.th}>Day</th>
                  <th scope="col" className={t.th}>Time</th>
                  <th scope="col" className={t.th}>Group</th>
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {slots.map((slot) => (
                    <tr key={slot.id}>
                      <td className={`${t.td} text-foreground`}>{slot.day}</td>
                      <td className={`${t.td} font-mono text-foreground whitespace-nowrap`}>{formatTime12h(slot.time)}</td>
                      <td className={`${t.td} text-foreground`}>{gradesSummary(slot.grades)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DetailSection>
      </div>

      {/* Past sessions, newest first: a card on the right, the same as the
          student's Past sessions on My Schedule. */}
      <section id="past" className="mt-5 lg:mt-11 lg:mr-8 lg:mb-11 lg:self-start lg:w-80 xl:w-96 flex-shrink-0 bg-card border border-border rounded-xl p-5">
        <h2 className="text-lg font-display font-bold text-foreground mb-3">Past sessions</h2>
        {past.length === 0 ? (
          <p className="text-sm text-muted-foreground">No past sessions.</p>
        ) : (
          <div className="divide-y divide-border">
            {pastShown.map(({ s, day }) => (
              <div key={s.id} className="py-3 first:pt-0 last:pb-0 flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: subjectTint(s.course) }}>
                  <span style={{ color: subjectColor(s.course) }}>{getCourseIcon(s.course)}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{s.student}</p>
                  <p className="text-[11px] font-mono text-muted-foreground">{s.course} · {s.location === "in-person" ? "In person" : "Online"}</p>
                </div>
                <p className="text-[11px] font-mono text-muted-foreground self-start mt-0.5 whitespace-nowrap">{day ? shortDate(day) : s.time}</p>
              </div>
            ))}
          </div>
        )}
        {past.length > PAST_SHOWN && (
          <button onClick={() => setShowAllPast((v) => !v)} className="mt-3 text-sm font-semibold text-primary hover:underline">
            {showAllPast ? "Show less" : `Show all ${past.length}`}
          </button>
        )}
      </section>

      {editing && <AddTutorModal tutor={tutor} onClose={() => setEditing(false)} />}
    </div>
  );
}
