import { createContext, useContext, useState, type ReactNode } from "react";
import { students, GROUP_SEED_STUDENT_IDS } from "../data";
import type { Student } from "../types";

const STUDENTS_KEY = "menya:students";
// Set once the grade-group seed students have been added to a saved roster, so
// one the program later removes doesn't come back on the next load.
const GROUP_SEED_KEY = "menya:students:groupSeed";

// Same Context+localStorage pattern as TutorsContext — see TutorsContext.tsx
// for why this needs to be a context rather than a plain hook.
function readStudents(): Student[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STUDENTS_KEY) ?? "null");
    if (Array.isArray(saved) && saved.length > 0 && typeof saved[0]?.name === "string") {
      return localStorage.getItem(GROUP_SEED_KEY) ? saved : addGroupSeed(saved);
    }
  } catch {
    // fall through to seed data
  }
  // The seed already includes the group students.
  try { localStorage.setItem(GROUP_SEED_KEY, "1"); } catch { /* storage unavailable */ }
  return students;
}

// Adds the grade-group seed students to a roster saved before they existed.
// Matched by name; one whose id is already taken (a student added by hand)
// gets the next free id.
function addGroupSeed(saved: Student[]): Student[] {
  const names = new Set(saved.map((s) => s.name));
  const ids = new Set(saved.map((s) => s.id));
  // Past every saved and seed id, so a moved student can't land on another's id.
  let nextId = Math.max(0, ...saved.map((s) => s.id), ...students.map((s) => s.id)) + 1;
  const additions = students
    .filter((s) => GROUP_SEED_STUDENT_IDS.includes(s.id) && !names.has(s.name))
    .map((s) => (ids.has(s.id) ? { ...s, id: nextId++ } : s));
  const next = [...saved, ...additions];
  try {
    localStorage.setItem(STUDENTS_KEY, JSON.stringify(next));
    localStorage.setItem(GROUP_SEED_KEY, "1");
  } catch {
    // storage unavailable: still show the full roster this session
  }
  return next;
}

type NewStudent = Omit<Student, "id" | "progress" | "sessions" | "streak">;

interface StudentsContextValue {
  students: Student[];
  addStudent: (student: NewStudent) => void;
  addStudents: (students: NewStudent[]) => void;
  updateStudent: (student: Student) => void;
  // Takes the student off the roster (Program > Students). Saved like any
  // other change, so it lasts after a reload.
  removeStudent: (id: number) => void;
}

const StudentsContext = createContext<StudentsContextValue | null>(null);

export function StudentsProvider({ children }: { children: ReactNode }) {
  const [records, setRecords] = useState<Student[]>(readStudents);

  const addStudent = (student: NewStudent) => addStudents([student]);

  // Bulk insert — assigns every id off one snapshot of `records` and commits with a
  // single setRecords call, so a loop of individual addStudent calls (each reading
  // the same stale `records` closure before a re-render lands) can't silently drop
  // all but the last one. Matters for the Excel-import flow, which can add dozens
  // of students at once — see SessionsContext.addSessions for the same fix.
  const addStudents = (newStudents: NewStudent[]) => {
    let nextId = records.length ? Math.max(...records.map((s) => s.id)) + 1 : 1;
    const additions = newStudents.map((student) => ({ ...student, id: nextId++, progress: 0, sessions: 0, streak: 0 }));
    const next = [...records, ...additions];
    localStorage.setItem(STUDENTS_KEY, JSON.stringify(next));
    setRecords(next);
  };

  const updateStudent = (updated: Student) => {
    const next = records.map((s) => (s.id === updated.id ? updated : s));
    localStorage.setItem(STUDENTS_KEY, JSON.stringify(next));
    setRecords(next);
  };

  const removeStudent = (id: number) => {
    const next = records.filter((s) => s.id !== id);
    localStorage.setItem(STUDENTS_KEY, JSON.stringify(next));
    setRecords(next);
  };

  return (
    <StudentsContext.Provider value={{ students: records, addStudent, addStudents, updateStudent, removeStudent }}>
      {children}
    </StudentsContext.Provider>
  );
}

export function useStudents() {
  const ctx = useContext(StudentsContext);
  if (!ctx) throw new Error("useStudents must be used inside StudentsProvider");
  return ctx;
}
