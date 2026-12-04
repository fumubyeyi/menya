import { createContext, useContext, useState, type ReactNode } from "react";
import { GRADE_GROUPS, PREFERENCE_DAYS } from "../lib/constants";
import { CURRENT_TUTOR_ID } from "../data";

const RECURRING_SLOTS_KEY = "menya:recurringSlots";
const SKIPPED_OCCURRENCES_KEY = "menya:skippedOccurrences";
// Same two days PREFERENCE_DAYS is built from — one shared source so this
// template and the tutor-facing preference picker can't drift apart again.
const RECURRING_DEFAULT_DAYS = PREFERENCE_DAYS;
const RECURRING_DEFAULT_TIME = "18:00";
// Grade group assigned to the default tutor login for today's weekday (see below) —
// High School, which matches her seed `grades: [9,10,11,12]`.
const DEMO_GRADE_BAND = GRADE_GROUPS[GRADE_GROUPS.length - 1];

// Most in-person sessions land on the same recurring weekly slots by grade band.
// This is a standing template of those slots — assigning tutors here just sets
// who's expected; it becomes a real dated Session (and shows on a tutor's own
// Schedule/Roll Call) once Notify Tutors publishes the current week's occurrence.
export interface RecurringSlot {
  id: string;
  day: string;
  time: string;
  grades: number[];
  tutorIds: number[];
}

const todayWeekday = () => new Date().toLocaleDateString("en-US", { weekday: "long" });

// A slot for *today* (computed fresh, not a fixed day) with the default tutor
// pre-assigned, so a first-time visitor to Attendance always has something to
// demo "Take Attendance" with regardless of which day of the week it is —
// distinct from the fixed Monday/Wednesday template below, which stays empty
// until Program actually assigns someone.
function demoSlotForToday(): RecurringSlot {
  const day = todayWeekday();
  return { id: `${day}-${DEMO_GRADE_BAND.join(",")}`, day, time: RECURRING_DEFAULT_TIME, grades: DEMO_GRADE_BAND, tutorIds: [CURRENT_TUTOR_ID] };
}

function defaultRecurringSlots(): RecurringSlot[] {
  const template = RECURRING_DEFAULT_DAYS.flatMap((day) =>
    GRADE_GROUPS.map((grades) => ({ id: `${day}-${grades.join(",")}`, day, time: RECURRING_DEFAULT_TIME, grades, tutorIds: [] }))
  );
  const demo = demoSlotForToday();
  // Today might already be Monday/Wednesday: then the template already has
  // this slot (with no tutor), so assign the demo tutor to it rather than
  // dropping the demo, which left the tutor with no in-person slot on those days.
  return template.some((s) => s.id === demo.id)
    ? template.map((s) => (s.id === demo.id ? { ...s, tutorIds: demo.tutorIds } : s))
    : [...template, demo];
}

function readRecurringSlots(): RecurringSlot[] {
  try {
    const saved = JSON.parse(localStorage.getItem(RECURRING_SLOTS_KEY) ?? "null");
    // Slots saved before the per-slot "time" field existed only had day/grades/tutorIds —
    // backfill a default time so old localStorage data doesn't crash any time-based sort.
    // Slots saved before the grade groups changed (6–7, 8–9, 10–12) don't match
    // any current group: start over from the template rather than keep them.
    const current = (grades: number[]) => GRADE_GROUPS.some((g) => g.length === grades.length && g.every((x) => grades.includes(x)));
    if (Array.isArray(saved) && saved.length > 0 && saved.every((slot: RecurringSlot) => current(slot.grades ?? []))) {
      const withTime = saved.map((slot) => ({ time: RECURRING_DEFAULT_TIME, ...slot }));
      // Same idea as the fresh-load case above, but for a browser that already has
      // slots saved from a previous day — inject today's demo slot if this is the
      // first time landing on this particular weekday.
      const demo = demoSlotForToday();
      return withTime.some((s: RecurringSlot) => s.id === demo.id) ? withTime : [...withTime, demo];
    }
  } catch {
    // fall through to defaults
  }
  return defaultRecurringSlots();
}

// A single projected (not-yet-published) occurrence of a slot that a tutor has
// cancelled — e.g. "slot-Monday-9,10,11,12|2026-09-15". Distinct from deleteSlot,
// which removes the whole standing weekly commitment; this only skips one date.
function occurrenceKey(slotId: string, date: string): string {
  return `${slotId}|${date}`;
}

function readSkippedOccurrences(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(SKIPPED_OCCURRENCES_KEY) ?? "null");
    if (Array.isArray(saved)) return saved;
  } catch {
    // fall through
  }
  return [];
}

interface RecurringSlotsContextValue {
  recurringSlots: RecurringSlot[];
  toggleSlotTutor: (slotId: string, tutorId: number) => void;
  saveSlot: (fields: { day: string; time: string; grades: number[] }, editingId?: string) => void;
  deleteSlot: (slotId: string) => void;
  skippedOccurrences: string[];
  skipOccurrence: (slotId: string, date: string) => void;
  isOccurrenceSkipped: (slotId: string, date: string) => boolean;
}

const RecurringSlotsContext = createContext<RecurringSlotsContextValue | null>(null);

export function RecurringSlotsProvider({ children }: { children: ReactNode }) {
  const [recurringSlots, setRecurringSlots] = useState<RecurringSlot[]>(readRecurringSlots);
  const [skippedOccurrences, setSkippedOccurrences] = useState<string[]>(readSkippedOccurrences);

  const toggleSlotTutor = (slotId: string, tutorId: number) => {
    setRecurringSlots((prev) => {
      const next = prev.map((slot) =>
        slot.id === slotId
          ? { ...slot, tutorIds: slot.tutorIds.includes(tutorId) ? slot.tutorIds.filter((id) => id !== tutorId) : [...slot.tutorIds, tutorId] }
          : slot
      );
      localStorage.setItem(RECURRING_SLOTS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const saveSlot = (fields: { day: string; time: string; grades: number[] }, editingId?: string) => {
    setRecurringSlots((prev) => {
      const next = editingId
        ? prev.map((slot) => (slot.id === editingId ? { ...slot, ...fields } : slot))
        : [...prev, { id: `slot-${Date.now()}`, ...fields, tutorIds: [] }];
      localStorage.setItem(RECURRING_SLOTS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const deleteSlot = (slotId: string) => {
    setRecurringSlots((prev) => {
      const next = prev.filter((slot) => slot.id !== slotId);
      localStorage.setItem(RECURRING_SLOTS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const skipOccurrence = (slotId: string, date: string) => {
    setSkippedOccurrences((prev) => {
      const key = occurrenceKey(slotId, date);
      if (prev.includes(key)) return prev;
      const next = [...prev, key];
      localStorage.setItem(SKIPPED_OCCURRENCES_KEY, JSON.stringify(next));
      return next;
    });
  };

  const isOccurrenceSkipped = (slotId: string, date: string) => skippedOccurrences.includes(occurrenceKey(slotId, date));

  return (
    <RecurringSlotsContext.Provider value={{ recurringSlots, toggleSlotTutor, saveSlot, deleteSlot, skippedOccurrences, skipOccurrence, isOccurrenceSkipped }}>
      {children}
    </RecurringSlotsContext.Provider>
  );
}

export function useRecurringSlots() {
  const ctx = useContext(RecurringSlotsContext);
  if (!ctx) throw new Error("useRecurringSlots must be used inside RecurringSlotsProvider");
  return ctx;
}
