import { useEffect, useId, useRef, useState } from "react";
import { X, Save } from "lucide-react";
import Avatar from "./Avatar";
import StudentFormFields from "./StudentFormFields";
import { useStudents } from "../context/StudentsContext";
import { studentStatus } from "../lib/constants";
import type { Student } from "../types";

interface Props {
  onClose: () => void;
  // Pass a student to edit them; leave it out to add a new one.
  student?: Student;
}

// Add or edit a student (Program > Students and the student's profile).
export default function AddStudentModal({ onClose, student }: Props) {
  const { addStudent, updateStudent } = useStudents();
  const editing = !!student;
  const titleId = useId();
  const [name, setName] = useState(student?.name ?? "");
  const [grade, setGrade] = useState<number | "">(student?.grade ?? "");
  const [location, setLocation] = useState(student?.location ?? "");
  const [courses, setCourses] = useState<string[]>(student?.courses ?? []);

  // Focus starts in the first field; Escape closes, like the app's other dialogs.
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => { dialogRef.current?.querySelector<HTMLElement>("input, select, textarea")?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const toggleCourse = (c: string) => setCourses((cs) => (cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]));

  const canSubmit = name.trim() && grade !== "" && location.trim() && courses.length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const fields = { name: name.trim(), grade: grade as number, location: location.trim(), courses };
    // Status isn't user-set: it follows progress (see studentStatus). New
    // students start at 0 progress, so "at-risk" until they log sessions.
    if (student) updateStudent({ ...student, ...fields, status: studentStatus(student.progress) });
    else addStudent({ ...fields, status: studentStatus(0) });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className="relative bg-card rounded-2xl border border-border shadow-2xl w-full max-w-lg flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-6 py-5 border-b border-border flex-shrink-0">
          <div className="flex items-center gap-3">
            <Avatar name={name || "New Student"} size={9} />
            <div>
              <h2 id={titleId} className="font-display font-semibold text-foreground text-lg leading-none">{editing ? "Edit Student" : "Add Student"}</h2>
              <p className="text-xs text-muted-foreground mt-1">{editing ? `Update ${student.name}'s details` : "Add a student to the roster"}</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 scrollbar-hide">
            <StudentFormFields
              name={name} onNameChange={setName}
              grade={grade} onGradeChange={setGrade}
              location={location} onLocationChange={setLocation}
              courses={courses} onToggleCourse={toggleCourse}
            />
          </div>

          <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-border flex-shrink-0">
            <button type="button" onClick={onClose} className="px-4 py-2.5 border border-border rounded-lg text-sm text-foreground hover:bg-muted transition-colors font-medium">Cancel</button>
            <button type="submit" disabled={!canSubmit}
              className="px-5 py-2.5 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 active:scale-[0.98] transition-all flex items-center gap-2 disabled:opacity-40 disabled:pointer-events-none">
              <Save className="w-4 h-4" />{editing ? "Save Changes" : "Add Student"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
