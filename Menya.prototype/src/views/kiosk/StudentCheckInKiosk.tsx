import { useParams, Link } from "react-router";
import { ArrowRight, CheckCircle2, ArrowLeft } from "lucide-react";
import Avatar from "../../components/Avatar";
import KioskBackdrop from "../../components/KioskBackdrop";
import KioskWelcome, { KIOSK_MAX_TILES, KioskNoMatch, KioskQR, KioskTapLabel, checkedInTime, nameMatches, useKioskSearch } from "../../components/KioskWelcome";
import { useSessions } from "../../context/SessionsContext";
import { useStudents } from "../../context/StudentsContext";
import { useTutors } from "../../context/TutorsContext";
import { useKioskCheckIn } from "../../hooks/useKioskCheckIn";
import { getTutorById } from "../../data";
import { rosterForSession, sessionGroupLabel, parseGroupLabel, sameGrades, gradesForGroupId, localISODate } from "../../lib/constants";
import type { Session } from "../../types";

type GroupScope = "grade" | "course";

// A grade band or course, not a room number — a group's kiosk stays keyed to this
// identity even if the room it meets in changes, and even as its underlying Session
// record is re-minted under a new id each day when the week's slots publish.
function matchesGroup(session: Session, scope: GroupScope, value: string): boolean {
  if (session.location !== "in-person") return false;
  const parsed = parseGroupLabel(session.student, session.course);
  if (parsed.scope !== scope) return false;
  if (scope === "course") return parsed.courseValue === value;
  const groupId = Number(value);
  const target = Number.isNaN(groupId) ? undefined : gradesForGroupId(groupId);
  return !!target && sameGrades(parsed.grades, target);
}

// One kiosk per group (grade band or course) — students tap their own name to self
// check-in. Students can check in whether or not their tutor has checked in at
// the front desk yet (TutorCheckInKiosk). Same screen as the front desk: the
// welcome message, a "Search your name" bar, then up to three of the group's
// students as wide tiles, with the QR code under them.
export default function StudentCheckInKiosk() {
  const { scope, value } = useParams<{ scope: string; value: string }>();
  const { sessions } = useSessions();
  const { students } = useStudents();
  const { tutors } = useTutors();
  const { recordFor, studentCheckIn } = useKioskCheckIn();
  const search = useKioskSearch();

  const normalizedScope: GroupScope | null = scope === "grade" || scope === "course" ? scope : null;
  const decodedValue = value ? decodeURIComponent(value) : "";
  const todayISO = localISODate();

  const session = normalizedScope
    ? sessions.find((s) => s.date === todayISO && matchesGroup(s, normalizedScope, decodedValue))
    : undefined;

  if (!normalizedScope || !session) {
    return (
      <KioskBackdrop place="Classroom check-in">
        <div className="max-w-xl w-full text-center mt-16">
          <p className="text-foreground font-display font-bold text-2xl mb-2">No session today</p>
          <p className="text-muted-foreground text-base mb-5">
            {normalizedScope ? "This group has no in-person session scheduled today." : "This kiosk isn't pointed at a valid group."}
          </p>
          <Link to="/kiosk/tutors" className="text-base font-semibold text-primary hover:underline inline-flex items-center gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" />Back to front desk
          </Link>
        </div>
      </KioskBackdrop>
    );
  }

  // Every tutor on this group's sessions today, e.g. "Tutors: Maria Rodriguez".
  const tutorNames = [...new Set(
    sessions
      .filter((s) => s.date === todayISO && matchesGroup(s, normalizedScope, decodedValue))
      .map((s) => getTutorById(tutors, s.tutorId))
      .filter((t) => !!t)
      .map((t) => `${t!.firstName} ${t!.lastName}`),
  )];
  const roster = rosterForSession(session, students);
  const record = recordFor(session);
  const checkedInCount = record?.entries.filter((e) => e.checkedInAt).length ?? 0;

  const isIn = (id: number) => !!record?.entries.find((e) => e.studentId === id)?.checkedInAt;
  const matches = roster
    .filter((st) => nameMatches(st.name, search.query))
    .sort((a, b) => Number(isIn(a.id)) - Number(isIn(b.id)));
  const shown = matches.slice(0, KIOSK_MAX_TILES);
  const groupDetails = tutorNames.length > 0 && (
    <span><span className="font-semibold text-foreground">Tutors:</span> {tutorNames.join(", ")}</span>
  );

  return (
    <KioskBackdrop place={`${sessionGroupLabel(session)} classroom`}>
      <KioskWelcome who={sessionGroupLabel(session)} details={groupDetails}
        query={search.query} onQuery={search.setQuery} />

      <div className="max-w-5xl w-full mt-4">
        {roster.length === 0 ? (
          <p className="text-center text-lg text-muted-foreground py-10 border border-dashed border-border rounded-2xl bg-white/60">
            No students in this group yet.
          </p>
        ) : shown.length === 0 ? (
          <KioskNoMatch query={search.query} onClear={() => search.setQuery("")} />
        ) : (
          <>
            <KioskTapLabel note={`${checkedInCount} of ${roster.length} checked in`} />
            {/* Wide, short tiles; the whole tile is the button. */}
            <div className="flex flex-col gap-2.5">
              {shown.map((student) => {
                const entry = record?.entries.find((e) => e.studentId === student.id);
                const checkedIn = !!entry?.checkedInAt;
                return (
                  <button
                    key={student.id}
                    type="button"
                    onClick={() => { studentCheckIn(session, student.id); search.afterCheckIn(); }}
                    disabled={checkedIn}
                    aria-label={checkedIn ? `${student.name}, checked in` : `Check in ${student.name}`}
                    className={`group text-left rounded-2xl border-2 px-5 py-2.5 flex items-center gap-4 transition-all ${
                      checkedIn
                        ? "bg-emerald-50 border-emerald-300 cursor-default"
                        : "bg-white border-border shadow-sm hover:border-primary hover:shadow-md active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30"
                    }`}
                  >
                    <Avatar name={student.name} size={12} />
                    <div className="flex-1 min-w-0">
                      <p className="font-display font-bold text-lg text-foreground truncate">{student.name}</p>
                      {checkedIn && (
                        <p className="flex items-center gap-1.5 text-base font-semibold text-emerald-700 mt-1">
                          <CheckCircle2 className="w-4 h-4" aria-hidden /> Checked in at {checkedInTime(entry?.checkedInAt)}
                        </p>
                      )}
                    </div>
                    {!checkedIn && (
                      <span className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-base font-semibold group-hover:bg-primary/90 flex-shrink-0">
                        Check in <ArrowRight className="w-4 h-4" aria-hidden />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
      <KioskQR qrUrl={search.qrUrl} />
    </KioskBackdrop>
  );
}
