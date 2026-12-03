import { useEffect, useId, useRef, useState } from "react";
import { X, Save, TrendingUp, BookOpen, Flame, Mail, Phone, Linkedin, Sparkles, HeartHandshake } from "lucide-react";
import Avatar from "./Avatar";
import { students } from "../data";
import { alumniOutcomeMeta, followUpStatusMeta, verificationMeta, PROGRAM_STAFF } from "../lib/constants";
import { useTutors } from "../context/TutorsContext";
import type { AlumniRecord, AlumniOutcome, ExitReason, FollowUpStatus, VerificationSource, AlumniCheckIn } from "../types";

const OUTCOME_OPTIONS = Object.keys(alumniOutcomeMeta) as AlumniOutcome[];
const FOLLOWUP_OPTIONS = Object.keys(followUpStatusMeta) as FollowUpStatus[];
const VERIFICATION_OPTIONS = Object.keys(verificationMeta) as VerificationSource[];

interface Props {
  alumnus: AlumniRecord;
  onClose: () => void;
  onSave: (updated: AlumniRecord) => void;
}

export default function EditAlumniModal({ alumnus, onClose, onSave }: Props) {
  const [form, setForm] = useState<AlumniRecord>(alumnus);
  // Who follows up: a Program staff member or a tutor. A name saved before
  // this was a pick list, and on neither list, is kept as its own choice.
  const { tutors } = useTutors();
  const staffNames = Object.values(PROGRAM_STAFF).map((p) => p.name);
  const tutorNames = tutors.map((t) => `${t.firstName} ${t.lastName}`).sort((a, b) => a.localeCompare(b));
  const unlisted = form.assignedStaff && !staffNames.includes(form.assignedStaff) && !tutorNames.includes(form.assignedStaff) ? form.assignedStaff : null;
  const [checkInTimeframe, setCheckInTimeframe] = useState("");
  const [checkInNote, setCheckInNote] = useState("");
  // Focus starts in the first field; Escape closes, like the app's other dialogs.
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => { dialogRef.current?.querySelector<HTMLElement>("input, select, textarea")?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const set = <K extends keyof AlumniRecord>(k: K, v: AlumniRecord[K]) => setForm((f) => ({ ...f, [k]: v }));

  const isCollegeOrCareer = form.outcome !== "gap-year" && form.outcome !== "unknown" && form.outcome !== "military";
  const linkedStudent = form.studentId ? students.find((s) => s.id === form.studentId) : undefined;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkInTimeframe.trim()) {
      onSave(form);
      return;
    }
    const newCheckIn: AlumniCheckIn = {
      timeframe: checkInTimeframe.trim(),
      date: form.lastContact,
      outcome: form.outcome,
      verification: form.verification,
      note: checkInNote.trim() || undefined,
    };
    onSave({ ...form, checkIns: [...form.checkIns, newCheckIn] });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className="relative bg-card rounded-2xl border border-border shadow-2xl w-full max-w-lg flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-6 py-5 border-b border-border flex-shrink-0">
          <div className="flex items-center gap-3">
            <Avatar name={form.name} size={9} />
            <div>
              <h2 id={titleId} className="font-display font-semibold text-foreground text-lg leading-none">Edit {form.name}</h2>
              <p className="text-xs text-muted-foreground mt-1">Update their outcome and follow-up</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 scrollbar-hide">
            {linkedStudent && (
              <div className="bg-muted/40 border border-border rounded-lg px-4 py-3">
                <p className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Program Snapshot (from student roster)</p>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-1.5 text-sm text-foreground">
                    <TrendingUp className="w-3.5 h-3.5 text-muted-foreground" />{linkedStudent.progress}% final progress
                  </div>
                  <div className="flex items-center gap-1.5 text-sm text-foreground">
                    <BookOpen className="w-3.5 h-3.5 text-muted-foreground" />{linkedStudent.sessions} sessions
                  </div>
                  <div className="flex items-center gap-1.5 text-sm text-foreground">
                    <Flame className="w-3.5 h-3.5 text-brand-amber" />{linkedStudent.streak}d streak
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">{linkedStudent.courses.join(", ")}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Program Exit</span>
                <select value={form.exitReason} onChange={(e) => set("exitReason", e.target.value as ExitReason)}
                  className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 cursor-pointer">
                  <option value="graduated">Completed Program</option>
                  <option value="left-program">Left Program</option>
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Exit Year</span>
                <input type="number" value={form.exitYear} onChange={(e) => set("exitYear", Number(e.target.value))}
                  className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
              </label>
            </div>

            <label className="flex items-center gap-2.5">
              <input type="checkbox" checked={form.hsGraduated} onChange={(e) => set("hsGraduated", e.target.checked)}
                className="w-4 h-4 rounded border-border text-primary focus:ring-primary/25 cursor-pointer" />
              <span className="text-sm text-foreground">Graduated high school</span>
            </label>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Post-Program Outcome</span>
              <div className="flex flex-wrap gap-2">
                {OUTCOME_OPTIONS.map((o) => {
                  const meta = alumniOutcomeMeta[o];
                  const sel = form.outcome === o;
                  return (
                    <button key={o} type="button" onClick={() => set("outcome", o)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${sel ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-foreground hover:bg-muted"}`}>
                      <meta.Icon className="w-3.5 h-3.5" />
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">How was this confirmed?</span>
              <div className="flex gap-2">
                {VERIFICATION_OPTIONS.map((v) => {
                  const meta = verificationMeta[v];
                  const sel = form.verification === v;
                  return (
                    <button key={v} type="button" onClick={() => set("verification", v)}
                      className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${sel ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-foreground hover:bg-muted"}`}>
                      <meta.Icon className="w-3.5 h-3.5" />
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {isCollegeOrCareer && (
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">
                    {form.outcome.includes("college") ? "Institution" : "Employer"}
                  </span>
                  <input value={form.institution ?? ""} onChange={(e) => set("institution", e.target.value)}
                    placeholder={form.outcome.includes("college") ? "e.g. UC Davis" : "e.g. HEB Digital"}
                    className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">
                    {form.outcome.includes("college") ? "Major" : "Field"}
                  </span>
                  <input value={form.fieldOfStudy ?? ""} onChange={(e) => set("fieldOfStudy", e.target.value)}
                    placeholder="e.g. Computer Science"
                    className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
                </label>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1"><Mail className="w-3 h-3" />Email</span>
                <input type="email" value={form.email ?? ""} onChange={(e) => set("email", e.target.value)}
                  placeholder="name@example.com"
                  className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1"><Phone className="w-3 h-3" />Phone</span>
                <input value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value)}
                  placeholder="(555) 555-0100"
                  className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1"><Linkedin className="w-3 h-3" />LinkedIn</span>
              <input value={form.linkedIn ?? ""} onChange={(e) => set("linkedIn", e.target.value)}
                placeholder="linkedin.com/in/username"
                className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Last Contact</span>
                <input value={form.lastContact} onChange={(e) => set("lastContact", e.target.value)}
                  placeholder="e.g. Jun 18, 2026"
                  className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Follow-up Status</span>
                <select value={form.followUpStatus} onChange={(e) => set("followUpStatus", e.target.value as FollowUpStatus)}
                  className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 cursor-pointer">
                  {FOLLOWUP_OPTIONS.map((f) => <option key={f} value={f}>{followUpStatusMeta[f].label}</option>)}
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Follow-up by</span>
              <select value={form.assignedStaff} onChange={(e) => set("assignedStaff", e.target.value)}
                className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 cursor-pointer">
                {!form.assignedStaff && <option value="">Choose who follows up</option>}
                {unlisted && <option value={unlisted}>{unlisted} (not on the list)</option>}
                <optgroup label="Program staff">
                  {staffNames.map((n) => <option key={n} value={n}>{n}</option>)}
                </optgroup>
                <optgroup label="Tutors">
                  {tutorNames.map((n) => <option key={n} value={n}>{n}</option>)}
                </optgroup>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Follow-up Notes</span>
              <textarea value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)}
                placeholder="General notes about this alumnus…" rows={2}
                className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 resize-none" />
            </label>

            <div className="flex flex-col gap-2.5">
              <label className="flex items-center gap-2.5">
                <input type="checkbox" checked={form.isSuccessStory ?? false} onChange={(e) => set("isSuccessStory", e.target.checked)}
                  className="w-4 h-4 rounded border-border text-primary focus:ring-primary/25 cursor-pointer" />
                <span className="text-sm text-foreground flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 text-amber-500" />Flag as a success story</span>
              </label>
              {form.isSuccessStory && (
                <textarea value={form.testimonial ?? ""} onChange={(e) => set("testimonial", e.target.value)}
                  placeholder="Short quote from the alumnus, in their own words…" rows={2}
                  className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 resize-none" />
              )}
              <label className="flex items-center gap-2.5">
                <input type="checkbox" checked={form.openToMentoring ?? false} onChange={(e) => set("openToMentoring", e.target.checked)}
                  className="w-4 h-4 rounded border-border text-primary focus:ring-primary/25 cursor-pointer" />
                <span className="text-sm text-foreground flex items-center gap-1.5"><HeartHandshake className="w-3.5 h-3.5 text-primary" />Open to mentoring current students</span>
              </label>
            </div>

            {/* Check-in history */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Check-In History</span>
              {form.checkIns.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">No dated check-ins logged yet.</p>
              ) : (
                <div className="space-y-2">
                  {form.checkIns.map((c, i) => {
                    const meta = alumniOutcomeMeta[c.outcome];
                    const vMeta = verificationMeta[c.verification];
                    return (
                      <div key={i} className="border border-border rounded-lg px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">{c.timeframe} · {c.date}</span>
                          <div className="flex items-center gap-1.5">
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono inline-flex items-center gap-1 ${meta.cls}`}>
                              <meta.Icon className="w-2.5 h-2.5" />{meta.label}
                            </span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono inline-flex items-center gap-1 ${vMeta.cls}`}>
                              <vMeta.Icon className="w-2.5 h-2.5" />{vMeta.label}
                            </span>
                          </div>
                        </div>
                        {c.note && <p className="text-xs text-muted-foreground mt-1">{c.note}</p>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Log a new check-in */}
            <div className="border border-dashed border-border rounded-lg px-3 py-3 space-y-2.5">
              <p className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Log This Update As a Dated Check-In (optional)</p>
              <p className="text-xs text-muted-foreground">Saves the outcome & verification above as a permanent snapshot at this timeframe, so it can be compared over time. Leave blank to just edit details without adding to the history.</p>
              <div className="grid grid-cols-2 gap-3">
                <input value={checkInTimeframe} onChange={(e) => setCheckInTimeframe(e.target.value)}
                  placeholder="e.g. 6 months, 1 year"
                  className="px-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
                <input value={checkInNote} onChange={(e) => setCheckInNote(e.target.value)}
                  placeholder="Check-in note (optional)"
                  className="px-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-border flex-shrink-0">
            <button type="button" onClick={onClose} className="px-4 py-2.5 border border-border rounded-lg text-sm text-foreground hover:bg-muted transition-colors font-medium">Cancel</button>
            <button type="submit" className="px-5 py-2.5 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 active:scale-[0.98] transition-all flex items-center gap-2">
              <Save className="w-4 h-4" />Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
