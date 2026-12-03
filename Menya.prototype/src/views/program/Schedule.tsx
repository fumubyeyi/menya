import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Users, CalendarRange, ChevronDown, BellRing, Pencil, Trash2 } from "lucide-react";
import CourseTag from "../../components/CourseTag";
import SessionModal, { type PublishedGroup } from "./SessionModal";
import RecurringSlotModal, { WEEKDAYS } from "./RecurringSlotModal";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem } from "../../app/components/ui/dropdown-menu";
import { useSessions } from "../../context/SessionsContext";
import { useTutors } from "../../context/TutorsContext";
import { useScheduleNotices } from "../../context/ScheduleNoticesContext";
import { useRecurringSlots, type RecurringSlot } from "../../context/RecurringSlotsContext";
import { formatSessionTime, formatTime12h, gradesSummary, PREFERENCE_DAYS } from "../../lib/constants";
import type { Session } from "../../types";
import ConfirmDialog from "../../components/ConfirmDialog";
import { bySessionStart } from "../../lib/sessionOrder";

export type { RecurringSlot };

export function toISODate(d: Date): string {
  // The local calendar date, not toISOString()'s UTC one: in the evening in
  // the Americas, UTC is already tomorrow, which dropped today's sessions.
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// The Monday of the week containing `d` — so "this week" always means the week
// today falls in, however far into it we already are. Exported so other tutor-
// facing views (e.g. tutor Home's "In-Person This Week" stat) count published
// in-person sessions against the same week boundary Program uses to publish them.
export function mondayOf(d: Date): Date {
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() + diff);
  return monday;
}

type ModalState = { mode: "add"; prefill?: { date: string; grades: number[]; tutorIds: number[] } } | { mode: "edit"; group: PublishedGroup };

export default function Schedule() {
  const { sessions, addSessions, removeSessions } = useSessions();
  const { tutors } = useTutors();
  const { addScheduleNotices } = useScheduleNotices();
  const { recurringSlots, toggleSlotTutor, saveSlot: saveSlotToContext, deleteSlot } = useRecurringSlots();

  const [weekStart, setWeekStart] = useState<Date>(() => mondayOf(new Date()));
  const [modalState, setModalState] = useState<ModalState | null>(null);
  const [slotModal, setSlotModal] = useState<{ mode: "add" } | { mode: "edit"; slot: RecurringSlot } | null>(null);
  const [toast, setToast] = useState("");
  const [confirmRemove, setConfirmRemove] = useState<{ kind: "slot"; slot: RecurringSlot } | { kind: "group"; group: PublishedGroup } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const saveSlot = (fields: { day: string; time: string; grades: number[] }) => {
    saveSlotToContext(fields, slotModal?.mode === "edit" ? slotModal.slot.id : undefined);
    setSlotModal(null);
  };

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return {
      date: toISODate(d),
      label: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
    };
  }), [weekStart]);
  const weekLabel = useMemo(() => {
    const end = new Date(weekStart);
    end.setDate(end.getDate() + 4);
    const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return `${fmt(weekStart)} – ${fmt(end)}`;
  }, [weekStart]);
  const isCurrentWeek = toISODate(weekStart) === toISODate(mondayOf(new Date()));

  const slotsByDay = PREFERENCE_DAYS
    .map((day) => ({ day, slots: recurringSlots.filter((s) => s.day === day).sort((a, b) => a.time.localeCompare(b.time)) }))
    .filter((g) => g.slots.length > 0);

  const weekStartISO = weekDays[0].date;
  const weekEndISO = weekDays[6].date;
  const weekStartBound = parseISODate(weekStartISO);
  const weekEndBound = parseISODate(weekEndISO);

  // On-demand sessions — anything published via "Add Session" for the viewed week,
  // as opposed to the standing Recurring Slots above. In-person group bookings create
  // one Session per assigned tutor, so merge those back into a single row.
  const publishedSessions = sessions
    .filter((s) => s.date && s.date >= weekStartISO && s.date <= weekEndISO)
    .sort(bySessionStart);

  const publishedGroups: PublishedGroup[] = (() => {
    const map = new Map<string, PublishedGroup>();
    publishedSessions.forEach((s) => {
      const isGroup = s.location === "in-person";
      const key = isGroup ? `${s.student}|${s.course}|${s.date}|${s.time}` : `single-${s.id}`;
      const existing = map.get(key);
      if (existing) existing.sessionsInGroup.push(s);
      else map.set(key, { key, student: s.student, course: s.course, date: s.date, time: s.time, clock: s.clock, location: s.location, sessionsInGroup: [s] });
    });
    return Array.from(map.values());
  })();

  const publishedGroupsByDay = (() => {
    const map = new Map<string, PublishedGroup[]>();
    publishedGroups.forEach((g) => {
      const key = g.date ?? "unknown";
      const existing = map.get(key);
      if (existing) existing.push(g);
      else map.set(key, [g]);
    });
    return Array.from(map.entries());
  })();

  const dayLabel = (date: string) => weekDays.find((d) => d.date === date)?.label ?? date;

  const goToPrevWeek = () => setWeekStart((d) => { const nd = new Date(d); nd.setDate(nd.getDate() - 7); return nd; });
  const goToNextWeek = () => setWeekStart((d) => { const nd = new Date(d); nd.setDate(nd.getDate() + 7); return nd; });
  const goToThisWeek = () => setWeekStart(mondayOf(new Date()));

  // Recurring slots have no date of their own, so a tutor assigned to one has nothing
  // to see on their own Schedule page until it becomes a real, dated Session. Notifying
  // is what makes that happen: publish this week's occurrence of every assigned slot
  // (skipping ones already published, e.g. from a previous Notify or a manual Add
  // Session), then send the notice for everything — newly published and on-demand alike.
  const notifyTutors = () => {
    const toPublish: Omit<Session, "id">[] = [];
    recurringSlots.forEach((slot) => {
      const date = weekDays[WEEKDAYS.indexOf(slot.day)]?.date;
      if (!date || slot.tutorIds.length === 0) return;
      const { time: timeLabel, clock } = formatSessionTime(date, slot.time);
      const groupLabel = `${gradesSummary(slot.grades)} Group`;
      slot.tutorIds.forEach((tid) => {
        const alreadyPublished = sessions.some((s) => s.tutorId === tid && s.date === date && s.clock === clock);
        if (!alreadyPublished) {
          toPublish.push({
            student: groupLabel, tutorId: tid, course: "All Courses", date, time: timeLabel, clock,
            duration: 120, status: "scheduled", type: "tutoring", location: "in-person",
          });
        }
      });
    });
    if (toPublish.length > 0) addSessions(toPublish);

    const tutorCounts = new Map<number, number>();
    recurringSlots.forEach((slot) => {
      slot.tutorIds.forEach((tid) => tutorCounts.set(tid, (tutorCounts.get(tid) ?? 0) + 1));
    });
    publishedSessions.forEach((s) => tutorCounts.set(s.tutorId, (tutorCounts.get(s.tutorId) ?? 0) + 1));
    if (tutorCounts.size === 0) {
      setToast("Nothing scheduled for this week yet.");
      return;
    }
    addScheduleNotices(Array.from(tutorCounts.entries()).map(([tid, sessionCount]) => ({ tutorId: tid, weekLabel, weekStart: weekStartISO, sessionCount })));
    setToast(`Notified ${tutorCounts.size} tutor${tutorCounts.size === 1 ? "" : "s"} about this week's schedule.`);
  };

  // Removals ask first (they can't be undone, and tutors may already have been told).
  const describeSlot = (slot: RecurringSlot) => `${slot.day} · ${formatTime12h(slot.time)} · ${gradesSummary(slot.grades)}`;
  const describeGroup = (g: PublishedGroup) => `${g.student} · ${g.date ? dayLabel(g.date) : "Unscheduled"} · ${g.clock}`;

  // A small outlined button for a section's add action, like tutor Schedule's.
  const addBtn = "flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded-lg text-xs font-semibold text-primary border border-primary/40 hover:bg-primary/5 transition-colors";
  const iconBtn = "w-8 h-8 flex-shrink-0 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors";
  // Edit and Delete are coloured so they stand out (as in the Students and Tutors tables).
  const editBtn = "w-8 h-8 flex-shrink-0 inline-flex items-center justify-center rounded-lg text-primary hover:bg-primary/10 transition-colors";
  const deleteBtn = "w-8 h-8 flex-shrink-0 inline-flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50 transition-colors";
  const tutorName = (id: number) => { const t = tutors.find((tu) => tu.id === id); return t ? `${t.firstName} ${t.lastName}` : "Unassigned"; };

  return (
    <div className="p-6 space-y-6 max-w-screen-xl mx-auto">
      {/* Week navigation, with Notify tutors (publishing the week) beside it */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button onClick={goToPrevWeek} aria-label="Previous week" className={iconBtn}>
            <ChevronLeft className="w-4 h-4" />
          </button>
          <h2 className="flex items-center gap-2 px-1 text-sm font-semibold text-foreground">
            <CalendarRange className="w-4 h-4 text-primary" /> Week of {weekLabel}
          </h2>
          <button onClick={goToNextWeek} aria-label="Next week" className={iconBtn}>
            <ChevronRight className="w-4 h-4" />
          </button>
          {!isCurrentWeek && (
            <button onClick={goToThisWeek} className="ml-1 text-xs font-semibold text-primary hover:underline">This week</button>
          )}
        </div>
        <button onClick={notifyTutors}
          className="flex items-center gap-2 bg-primary text-primary-foreground text-sm font-semibold px-3.5 py-2 rounded-lg hover:bg-primary/90 transition-colors">
          <BellRing className="w-4 h-4" /> Notify tutors
        </button>
      </div>

      {/* Recurring slots: the standing weekly groups. Assign tutors here;
          Notify tutors publishes this week's occurrence of each. One row per
          slot under its day, wrapping on phones. */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Recurring slots</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Every week, by grade group. Pick the tutors for each.</p>
          </div>
          <button onClick={() => setSlotModal({ mode: "add" })} className={addBtn}>
            <Plus className="w-3.5 h-3.5" /> Add slot
          </button>
        </div>
        <div className="border border-border rounded-xl overflow-hidden bg-card divide-y divide-border">
          {slotsByDay.length === 0 && (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">No recurring slots yet. Add one to get started.</p>
          )}
          {slotsByDay.map(({ day, slots }) => (
            <div key={day}>
              <h3 className="px-5 py-2 bg-muted/40 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{day}</h3>
              <ul className="divide-y divide-border">
                {slots.map((slot) => (
                  <li key={slot.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                    <span className="w-20 font-mono text-sm text-foreground">{formatTime12h(slot.time)}</span>
                    <span className="w-28 text-sm font-medium text-foreground">{gradesSummary(slot.grades)}</span>
                    <div className="flex flex-1 min-w-[14rem] flex-wrap items-center gap-1.5">
                      {slot.tutorIds.length === 0 && <span className="text-xs text-amber-700 dark:text-amber-300">No tutor yet</span>}
                      {slot.tutorIds.map((tid) => (
                        <span key={tid} className="px-2.5 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary whitespace-nowrap">{tutorName(tid)}</span>
                      ))}
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <button type="button"
                            className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-dashed border-border text-xs font-medium text-muted-foreground hover:text-foreground hover:border-foreground/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/25">
                            {slot.tutorIds.length === 0 ? "Pick tutors" : "Change"} <ChevronDown className="w-3 h-3" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start">
                          {tutors.length === 0 && <p className="text-xs text-muted-foreground px-2 py-1.5">No tutors available.</p>}
                          {tutors.map((t) => (
                            <DropdownMenuCheckboxItem key={t.id} checked={slot.tutorIds.includes(t.id)}
                              onSelect={(e) => e.preventDefault()}
                              onCheckedChange={() => toggleSlotTutor(slot.id, t.id)}>
                              {t.firstName} {t.lastName}
                            </DropdownMenuCheckboxItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <div className="flex items-center gap-1 ml-auto">
                      <button type="button" onClick={() => setSlotModal({ mode: "edit", slot })} aria-label={`Edit ${describeSlot(slot)}`} title="Edit slot" className={editBtn}>
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => setConfirmRemove({ kind: "slot", slot })} aria-label={`Delete ${describeSlot(slot)}`} title="Delete slot" className={deleteBtn}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* One-off sessions added for the viewed week, as distinct from the
          standing recurring slots above. */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">This week's sessions <span className="font-mono text-muted-foreground font-normal">({publishedGroups.length})</span></h2>
            <p className="text-xs text-muted-foreground mt-0.5">One-off and published sessions for the week shown.</p>
          </div>
          <button onClick={() => setModalState({ mode: "add" })} className={addBtn}>
            <Plus className="w-3.5 h-3.5" /> Add session
          </button>
        </div>
        {publishedGroups.length === 0 ? (
          <p className="text-sm text-muted-foreground py-10 text-center border border-dashed border-border rounded-xl">
            No sessions for this week yet.
          </p>
        ) : (
          <div className="border border-border rounded-xl overflow-hidden bg-card divide-y divide-border">
            {publishedGroupsByDay.map(([date, groups]) => (
              <div key={date}>
                <h3 className="px-5 py-2 bg-muted/40 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {date !== "unknown" ? dayLabel(date) : "Unscheduled"}
                </h3>
                <ul className="divide-y divide-border">
                  {groups.map((g) => {
                    const isGroup = g.location === "in-person";
                    return (
                      <li key={g.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                        <span className="w-20 font-mono text-sm text-foreground">{g.clock}</span>
                        <div className="flex-1 min-w-[12rem]">
                          <p className="text-sm font-medium text-foreground flex items-center gap-2 flex-wrap">
                            {isGroup && <Users className="w-3.5 h-3.5 text-muted-foreground" aria-hidden />}
                            {g.student}
                            <CourseTag course={g.course} />
                            <span className="text-xs font-normal text-muted-foreground">{isGroup ? "In person" : "Online"}</span>
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {g.sessionsInGroup.map((s) => tutorName(s.tutorId)).join(", ")}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 ml-auto">
                          <button type="button" onClick={() => setModalState({ mode: "edit", group: g })} aria-label={`Edit ${describeGroup(g)}`} title="Edit session" className={editBtn}>
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => setConfirmRemove({ kind: "group", group: g })} aria-label={`Remove ${describeGroup(g)}`} title="Remove" className={deleteBtn}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={!!confirmRemove}
        onOpenChange={(open) => { if (!open) setConfirmRemove(null); }}
        title={confirmRemove?.kind === "slot" ? "Delete this recurring slot?" : "Remove this session?"}
        description={confirmRemove ? (confirmRemove.kind === "slot" ? describeSlot(confirmRemove.slot) : describeGroup(confirmRemove.group)) : undefined}
        body={confirmRemove?.kind === "slot"
          ? "It stops repeating every week. Sessions already published for it stay on tutors' schedules."
          : "It comes off the tutors' and students' schedules. This can't be undone."}
        confirmLabel={confirmRemove?.kind === "slot" ? "Delete slot" : "Remove session"}
        onConfirm={() => {
          if (!confirmRemove) return;
          if (confirmRemove.kind === "slot") deleteSlot(confirmRemove.slot.id);
          else removeSessions(confirmRemove.group.sessionsInGroup.map((s) => s.id));
        }}
      />

      {slotModal && (
        <RecurringSlotModal
          editing={slotModal.mode === "edit" ? slotModal.slot : undefined}
          onSave={saveSlot}
          onClose={() => setSlotModal(null)}
        />
      )}

      {modalState && (
        <SessionModal
          weekDays={weekDays}
          weekStartBound={weekStartBound}
          weekEndBound={weekEndBound}
          weekLabel={weekLabel}
          weekStartISO={weekStartISO}
          editing={modalState.mode === "edit" ? modalState.group : undefined}
          prefill={modalState.mode === "add" ? modalState.prefill : undefined}
          onClose={() => setModalState(null)}
        />
      )}

      {toast && (
        <div role="status" className="fixed bottom-4 right-4 z-50 bg-foreground text-background text-sm font-medium px-4 py-2.5 rounded-xl shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
