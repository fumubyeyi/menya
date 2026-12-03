import { useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, Pencil } from "lucide-react";
import CourseTag from "../../components/CourseTag";
import ProfileBanner from "../../components/ProfileBanner";
import AddTutorModal from "../../components/AddTutorModal";
import SessionStatusPill from "../../components/SessionStatusPill";
import DetailSection, { FactList, detailTable as t } from "../../components/DetailSection";
import { useTutors } from "../../context/TutorsContext";
import { useSessions } from "../../context/SessionsContext";
import { useRecurringSlots } from "../../context/RecurringSlotsContext";
import { formatTime12h, gradesSummary, shortDate, weekdayName } from "../../lib/constants";
import { bySessionStart, bySessionStartDesc, sessionDayISO } from "../../lib/sessionOrder";
import type { Session } from "../../types";

const WEEKDAY_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const PAST_SHOWN = 5;

// Local calendar date (toISOString() is UTC, a day ahead in US evenings).
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// A tutor's profile for Program: what they have coming up, the weekly slots
// they're on, and recent sessions up front; a read-only details card on the
// right whose Edit opens the tutor dialog.
export default function TutorDetail() {
  const { id } = useParams<{ id: string }>();
  const { tutors } = useTutors();
  const { sessions } = useSessions();
  const { recurringSlots } = useRecurringSlots();
  const [editing, setEditing] = useState(false);
  const [showAllPast, setShowAllPast] = useState(false);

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
  const gradeRange = tutor.grades.length ? `Grades ${Math.min(...tutor.grades)}–${Math.max(...tutor.grades)}` : "No grades set";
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

  // Past sessions leave out Status: seed data keeps them "scheduled".
  const sessionTable = (rows: { s: Session; day: string | null }[], showStatus = true) => (
    <div className="overflow-x-auto">
      <table className={`${t.table} min-w-[36rem]`}>
        <thead><tr className={t.headRow}>
          <th scope="col" className={t.th}>When</th>
          <th scope="col" className={t.th}>Student or group</th>
          <th scope="col" className={t.th}>Course</th>
          <th scope="col" className={t.th}>Where</th>
          {showStatus && <th scope="col" className={`${t.th} text-right`}>Status</th>}
        </tr></thead>
        <tbody className="divide-y divide-border">
          {rows.map(({ s, day }) => (
            <tr key={s.id}>
              <td className={`${t.td} whitespace-nowrap`}>{when(s, day)}</td>
              <td className={`${t.td} text-foreground`}>{s.student}</td>
              <td className={t.td}><CourseTag course={s.course} /></td>
              <td className={`${t.td} text-muted-foreground whitespace-nowrap`}>{s.location === "in-person" ? "In person" : "Online"}</td>
              {showStatus && <td className={`${t.td} text-right`}><SessionStatusPill status={s.status} /></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="p-6 space-y-5 max-w-screen-xl mx-auto">
      {back}

      <ProfileBanner
        name={name}
        subtitle={tutor.profession ?? "No title set"}
        badges={
          <>
            <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold bg-muted text-foreground">{gradeRange}</span>
            {tutor.courses.map((c) => <CourseTag key={c} course={c} />)}
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Main: coming up, weekly slots, past sessions */}
        <div className="lg:col-span-2 space-y-5 min-w-0">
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

          <DetailSection id="past" title="Past sessions" flush
            note={past.length === 0 ? undefined : `${past.length} session${past.length === 1 ? "" : "s"}, newest first`}>
            {past.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted-foreground">No past sessions.</p>
            ) : (
              <>
                {sessionTable(pastShown, false)}
                {past.length > PAST_SHOWN && (
                  <div className="px-5 py-2.5 border-t border-border">
                    <button onClick={() => setShowAllPast((v) => !v)} className="text-xs font-semibold text-primary hover:underline">
                      {showAllPast ? "Show fewer" : `Show all ${past.length}`}
                    </button>
                  </div>
                )}
              </>
            )}
          </DetailSection>
        </div>

        {/* Side: details (Edit opens the tutor dialog) */}
        <div className="space-y-5 min-w-0">
          <DetailSection id="details" title="Details"
            action={
              <button onClick={() => setEditing(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-primary border border-primary/40 hover:bg-primary/5 transition-colors">
                <Pencil className="w-3.5 h-3.5" /> Edit
              </button>
            }>
            <FactList facts={[
              { label: "Title", value: tutor.profession ?? <span className="text-muted-foreground">Not set</span> },
              { label: "Grades", value: tutor.grades.join(", ") || "None" },
              { label: "Courses", value: tutor.courses.join(", ") || "None" },
              // The tutor's own saved preference (the Recurring slots card
              // shows the days they're actually assigned).
              { label: "Preferred days", value: tutor.preferredDays?.length ? tutor.preferredDays.join(", ") : <span className="text-muted-foreground">Not set</span> },
            ]} />
            {tutor.description && (
              <div className="mt-4 pt-4 border-t border-border">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">About</h3>
                <p className="text-sm text-foreground leading-relaxed">{tutor.description}</p>
              </div>
            )}
          </DetailSection>
        </div>
      </div>
      {editing && <AddTutorModal tutor={tutor} onClose={() => setEditing(false)} />}
    </div>
  );
}
