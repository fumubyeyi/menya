import type { ReactNode } from "react";
import StudentDialog, { DialogActions } from "./student/StudentDialog";

// "Delete this slot?"-style confirmation for actions that can't be undone
// (Program > Schedule removals). Same shell as the tutor Cancel dialog:
// centred, a bottom sheet on phones, Radix for focus and Escape.
export default function ConfirmDialog({ open, onOpenChange, title, description, body, confirmLabel, cancelLabel, onConfirm }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  body: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
}) {
  return (
    <StudentDialog open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <p className="text-sm text-foreground">{body}</p>
      <DialogActions cancelLabel={cancelLabel ?? "Keep it"}>
        <button
          type="button"
          onClick={() => { onConfirm(); onOpenChange(false); }}
          className="px-5 py-2 rounded-lg text-sm font-semibold bg-red-600 text-white hover:bg-red-700 transition-colors"
        >
          {confirmLabel}
        </button>
      </DialogActions>
    </StudentDialog>
  );
}
