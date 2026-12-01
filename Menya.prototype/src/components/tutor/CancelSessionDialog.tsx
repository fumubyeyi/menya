import type { Session } from "../../types";
import { weekdayName, shortDate } from "../../lib/constants";
import StudentDialog, { DialogActions } from "../student/StudentDialog";

// Tutor side: "Cancel this session?" or "Decline this request?". Both remove
// the session from the student's schedule and can't be undone, so the tutor
// confirms first. (Reuses the student dialog shell: centred, a bottom sheet
// on phones, Radix for focus and Escape.)
export default function TutorCancelSessionDialog({ session, mode, onOpenChange, onConfirm }: {
  session: Session | null;
  mode: "cancel" | "decline";
  onOpenChange: (open: boolean) => void;
  onConfirm: (session: Session) => void;
}) {
  const decline = mode === "decline";
  const when = session
    ? `${session.date ? `${weekdayName(session.date)}, ${shortDate(session.date)}` : session.time} · ${session.clock}`
    : "";
  return (
    <StudentDialog
      open={!!session}
      onOpenChange={onOpenChange}
      title={decline ? "Decline this request?" : "Cancel this session?"}
      description={session ? `${session.student} · ${session.course} · ${when}` : undefined}
      returnFocus={session ? `[data-session-action="${session.id}"]` : undefined}
    >
      <p className="text-sm text-foreground">
        {decline
          ? `It will be removed from ${session?.student ?? "the student"}'s schedule. They can request another time.`
          : `It will be removed from ${session?.student ?? "the student"}'s schedule. This can't be undone.`}
      </p>
      <DialogActions cancelLabel={decline ? "Keep request" : "Keep session"}>
        <button
          type="button"
          onClick={() => { if (session) onConfirm(session); onOpenChange(false); }}
          className="px-5 py-2 rounded-lg text-sm font-semibold bg-red-600 text-white hover:bg-red-700 transition-colors"
        >
          {decline ? "Decline request" : "Cancel session"}
        </button>
      </DialogActions>
    </StudentDialog>
  );
}
