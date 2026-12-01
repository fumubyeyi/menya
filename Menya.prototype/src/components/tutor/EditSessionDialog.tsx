import { useEffect, useState } from "react";
import type { Session } from "../../types";
import { formatSessionTime } from "../../lib/constants";
import { clockMinutes } from "../../lib/sessionOrder";
import StudentDialog, { DialogActions } from "../student/StudentDialog";

const DURATIONS = [30, 45, 60, 90];

// "4:00 PM" -> "16:00", for the time input.
function clockToInput(clock: string): string {
  const mins = clockMinutes(clock);
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

// Tutor side: move an upcoming session to another date or time, or change
// its length. Student, course and tutor stay as booked (to change those,
// cancel and book a new session). Saves the real `date` plus the display
// labels, the same shape ScheduleModal books with.
export default function EditSessionDialog({ session, date, onOpenChange, onSave }: {
  session: Session | null;
  // The session's real date (yyyy-mm-dd), resolved by the caller, or "".
  date: string;
  onOpenChange: (open: boolean) => void;
  onSave: (session: Session) => void;
}) {
  const [form, setForm] = useState({ date: "", time: "", duration: 60 });
  useEffect(() => {
    if (session) setForm({ date, time: clockToInput(session.clock), duration: session.duration });
  }, [session, date]);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    const { time, clock } = formatSessionTime(form.date, form.time);
    onSave({ ...session, date: form.date, time, clock, duration: form.duration });
    onOpenChange(false);
  };

  const label = "text-[11px] font-semibold text-muted-foreground uppercase tracking-wider";
  const input = "px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25";

  return (
    <StudentDialog
      open={!!session}
      onOpenChange={onOpenChange}
      title="Edit session"
      description={session ? `${session.student} · ${session.course}` : undefined}
      returnFocus={session ? `[data-session-edit="${session.id}"]` : undefined}
    >
      <form onSubmit={save} className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5">
            <span className={label}>Date</span>
            <input required type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} className={input} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={label}>Time</span>
            <input required type="time" value={form.time} onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))} className={input} />
          </label>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className={label}>Length</span>
          <div className="flex gap-2">
            {DURATIONS.map((d) => (
              <button key={d} type="button" onClick={() => setForm((f) => ({ ...f, duration: d }))} aria-pressed={form.duration === d}
                className={`flex-1 py-2 rounded-lg text-sm font-mono font-medium border transition-colors ${form.duration === d ? "bg-primary text-primary-foreground border-primary" : "bg-background border-border text-foreground hover:bg-muted"}`}>
                {d}m
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">The new time shows on {session?.student ?? "the student"}'s schedule.</p>
        <DialogActions>
          <button type="submit" className="px-5 py-2 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
            Save changes
          </button>
        </DialogActions>
      </form>
    </StudentDialog>
  );
}
