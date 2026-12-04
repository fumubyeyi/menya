import { ArrowRight, CheckCircle2 } from "lucide-react";
import Avatar from "../../components/Avatar";
import CourseTag from "../../components/CourseTag";
import KioskBackdrop from "../../components/KioskBackdrop";
import KioskWelcome, { KIOSK_MAX_TILES, KioskNoMatch, KioskQR, KioskTapLabel, checkedInTime, nameMatches, useKioskSearch } from "../../components/KioskWelcome";
import { useSessions } from "../../context/SessionsContext";
import { useTutors } from "../../context/TutorsContext";
import { useKioskCheckIn } from "../../hooks/useKioskCheckIn";
import { getTutorById } from "../../data";
import { sessionGroupLabel, localISODate } from "../../lib/constants";
import { bySessionStart } from "../../lib/sessionOrder";
import type { Session } from "../../types";

// Shared front-desk kiosk — one per site, not per group. Tutors tap in here when
// they arrive on site; each group then has its own kiosk (StudentCheckInKiosk) for
// students to self check-in once their tutor is confirmed present.
//
// One screen, no scrolling: the welcome message, a "Search your name" bar, then
// up to three of today's tutors as wide tiles (filtered by the search, those
// still to check in first). The QR code sits under them. The search clears a
// few seconds after a check-in, ready for the next person.
export default function TutorCheckInKiosk() {
  const { sessions } = useSessions();
  const { tutors } = useTutors();
  const { recordFor, tutorCheckIn } = useKioskCheckIn();
  const search = useKioskSearch();

  const todayISO = localISODate();
  const rows = sessions
    .filter((s) => s.location === "in-person" && s.date === todayISO)
    .sort(bySessionStart)
    .map((session) => {
      const tutor = getTutorById(tutors, session.tutorId);
      return { session, tutor, name: tutor ? `${tutor.firstName} ${tutor.lastName}` : "Unassigned tutor" };
    });
  const matches = rows
    .filter((r) => nameMatches(r.name, search.query))
    .sort((a, b) => Number(!!recordFor(a.session)?.tutorCheckedInAt) - Number(!!recordFor(b.session)?.tutorCheckedInAt));
  const shown = matches.slice(0, KIOSK_MAX_TILES);

  const checkIn = (session: Session) => {
    tutorCheckIn(session);
    search.afterCheckIn();
  };

  return (
    <KioskBackdrop place="Front desk">
      <KioskWelcome who="Tutors" query={search.query} onQuery={search.setQuery} />

      <div className="max-w-5xl w-full mt-4">
        {rows.length === 0 ? (
          <p className="text-center text-lg text-muted-foreground py-10 border border-dashed border-border rounded-2xl bg-white/60">
            No in-person sessions scheduled today.
          </p>
        ) : shown.length === 0 ? (
          <KioskNoMatch query={search.query} onClear={() => search.setQuery("")} />
        ) : (
          <>
            <KioskTapLabel />
            {/* Wide, short tiles; the whole tile is the button: easy to hit on a tablet. */}
            <div className="flex flex-col gap-2.5">
              {shown.map(({ session, tutor, name }) => {
                const record = recordFor(session);
                const checkedIn = !!record?.tutorCheckedInAt;
                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => checkIn(session)}
                    disabled={checkedIn}
                    aria-label={checkedIn ? `${name}, checked in` : `Check in ${name}`}
                    className={`group text-left rounded-2xl border-2 px-5 py-2.5 flex items-center gap-4 transition-all ${
                      checkedIn
                        ? "bg-emerald-50 border-emerald-300 cursor-default"
                        : "bg-white border-border shadow-sm hover:border-primary hover:shadow-md active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30"
                    }`}
                  >
                    <Avatar name={tutor ? name : "?"} size={12} />
                    <div className="flex-1 min-w-0">
                      <p className="font-display font-bold text-lg sm:text-xl text-foreground truncate">{name}</p>
                      <p className="text-base text-muted-foreground truncate">
                        <span className="font-mono text-foreground">{session.clock}</span> · {sessionGroupLabel(session)}
                      </p>
                    </div>
                    <span className="hidden md:block flex-shrink-0"><CourseTag course={session.course} large /></span>
                    {checkedIn ? (
                      <span className="flex items-center gap-2 text-base font-semibold text-emerald-700 flex-shrink-0">
                        <CheckCircle2 className="w-5 h-5" aria-hidden /> Checked in at {checkedInTime(record?.tutorCheckedInAt)}
                      </span>
                    ) : (
                      <span className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-base font-semibold group-hover:bg-primary/90 flex-shrink-0">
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
