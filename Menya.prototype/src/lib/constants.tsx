import {
  Sigma, Variable, Divide, Compass, BarChart3, FunctionSquare, Infinity, BookOpen,
  CheckCircle2, AlertTriangle, XCircle, Flame, Trophy, Target, Star, BookMarked,
  GraduationCap, Briefcase, Shield, Clock, HelpCircle, BadgeCheck, MessageCircleMore,
} from "lucide-react";
import { studentsForAttendanceScope } from "../data";
import type { StudentStatus, Difficulty, CurriculumCourse, CurriculumChapter, CurriculumModule, AlumniOutcome, FollowUpStatus, ExitReason, VerificationSource, PracticeItem, DiagramSpec, Tutor, Session, AttendanceSession, MatchStrength, SearchDecision, LibrarySearchResult, StudentGoal, Student } from "../types";

// Math courses only, matching the Program > Curriculum library. Courses are
// distinguished by icon alone now — one shared neutral slate, no per-course hue.
const COURSE_COLOR = "#5E6B72";
export const courseColor: Record<string, string> = {
  Algebra: COURSE_COLOR, "Algebra II": COURSE_COLOR, "Pre-Alg": COURSE_COLOR,
  Geometry: COURSE_COLOR, Statistics: COURSE_COLOR, "Pre-Calculus": COURSE_COLOR, Calculus: COURSE_COLOR,
};

export const ALL_COURSES = Object.keys(courseColor);

// The Program staff accounts (the demo sign-ins on the login page). Also the
// "Program staff" choices for who follows up with an alumnus.
// The tutoring program running this Menya instance (shown on the kiosks).
// A demo placeholder: change it here.
export const PROGRAM_NAME = "Bright Futures Tutoring";

// Grades 9–12 are planned and checked in as one group, labelled "High School".
export const HIGH_SCHOOL = [9, 10, 11, 12];

export const PROGRAM_STAFF: Record<"staff" | "admin", { name: string; email: string }> = {
  staff: { name: "Taylor Reed",    email: "taylor.reed@menya.example.org" },
  admin: { name: "Jordan Alvarez", email: "jordan.alvarez@menya.example.org" },
};
export const TUTOR_GRADES = [6, 7, 8, 9, 10, 11, 12];
// The only two days the program runs recurring slots on (see
// RECURRING_DEFAULT_DAYS in RecurringSlotsContext, which reuses this same
// list) — also the only two days a tutor can set a tutoring-day preference
// for, whether entered by Program at registration (AddTutorModal) or
// self-service on the tutor's own Home page.
export const PREFERENCE_DAYS = ["Monday", "Wednesday"];

// In-person sessions are planned and rolled up by grade group — see the Recurring
// Slots table under Program > Schedule. Anything filtering or grouping
// session/attendance data by grade should use these same five groups: one per
// middle-school grade, then all of high school together.
export const GRADE_GROUPS: number[][] = [[5], [6], [7], [8], HIGH_SCHOOL];

// Maps an individual grade to its containing band, e.g. grade 10 -> [9, 10, 11, 12] —
// for anywhere that needs to go from a single student's grade to the band
// Program's Recurring Slots are actually scheduled against. Falls back to a
// single-grade band so callers never have to null-check.
export function gradeGroupFor(grade: number): number[] {
  return GRADE_GROUPS.find((band) => band.includes(grade)) ?? [grade];
}

// Stable per-band integer id for the app's fixed grade groups (just GRADE_GROUPS'
// own index, 1-based) — used in the student kiosk's URL instead of a raw grade
// list, so a room's bookmarked kiosk link is a plain id like "3" rather than a
// %2C-encoded ("10%2C11%2C12") or dash-joined ("10-11-12") restating of the grades.
export function gradeGroupId(grades: number[]): number {
  const index = GRADE_GROUPS.findIndex((g) => sameGrades(g, grades));
  return index === -1 ? -1 : index + 1;
}

// "Grade 6" / "High School": how a grade group reads on the kiosks and the
// Check-In menu (same as gradesSummary).
export function gradeGroupLabel(grades: number[]): string {
  return gradesSummary(grades);
}

// The classroom (student) check-in kiosk for a grade band.
export function classroomKioskPath(grades: number[]): string {
  return `/kiosk/students/grade/${gradeGroupId(grades)}`;
}

// Reverse of gradeGroupId — resolves a kiosk URL's id back to the grade band it
// names, or undefined if it doesn't match one of the app's defined groups.
export function gradesForGroupId(id: number): number[] | undefined {
  return GRADE_GROUPS[id - 1];
}

// Shared tutor-matching score used by both the booking flow and session
// reassignment, so "best match" means the same thing in both places:
// course + grade match (3) beats course-only (2) beats grade-only (1).
export function scoreTutorMatch(t: Tutor, course: string, grade?: number): number {
  const courseMatch = t.courses.includes(course);
  const gradeMatch = grade !== undefined && t.grades.includes(grade);
  return (courseMatch ? 2 : 0) + (gradeMatch ? 1 : 0);
}

export const courseIcon: Record<string, React.ReactNode> = {
  Algebra: <Sigma className="w-4 h-4" />, "Algebra II": <Variable className="w-4 h-4" />, "Pre-Alg": <Divide className="w-4 h-4" />,
  Geometry: <Compass className="w-4 h-4" />, Statistics: <BarChart3 className="w-4 h-4" />,
  "Pre-Calculus": <FunctionSquare className="w-4 h-4" />, Calculus: <Infinity className="w-4 h-4" />,
};

export function getCourseIcon(course: string) {
  return courseIcon[course] ?? <BookOpen className="w-4 h-4" />;
}

// A chapter's single next action: resume the in-progress module, start the next
// not-started one, or nothing left to do. moduleIndex points into chapter.modules
// so callers can link straight into that module's workspace.
export function chapterAction(chapter: CurriculumChapter): { label: "Resume" | "Start" | "Completed"; moduleTitle?: string; moduleIndex?: number } {
  const inProgressIndex = chapter.modules.findIndex((m) => m.status === "in-progress");
  if (inProgressIndex !== -1) return { label: "Resume", moduleTitle: chapter.modules[inProgressIndex].title, moduleIndex: inProgressIndex };
  const notStartedIndex = chapter.modules.findIndex((m) => m.status === "not-started");
  if (notStartedIndex !== -1) return { label: "Start", moduleTitle: chapter.modules[notStartedIndex].title, moduleIndex: notStartedIndex };
  return { label: "Completed" };
}

// Anchor id for a course's card on My Courses (Learning.tsx), e.g. "Algebra II"
// -> "algebra-ii" — lets other pages deep-link straight to that course's card.
export function courseSlug(course: string): string {
  return course.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

// Percentage of a course's modules (across every chapter) marked completed.
export function courseCompletion(courses: CurriculumCourse[], course: string): number {
  const modules = courses.find((c) => c.name === course)?.chapters.flatMap((ch) => ch.modules) ?? [];
  if (modules.length === 0) return 0;
  return Math.round((modules.filter((m) => m.status === "completed").length / modules.length) * 100);
}

export interface ModuleWorkspaceContent {
  description: string;
  content: string[];
  workedExample?: PracticeItem;
  exercises: PracticeItem[];
  diagram?: DiagramSpec;
  // False when the module hasn't been authored yet — the workspace should
  // flag this to the student rather than presenting fallback text as if it
  // were real content.
  isAuthored: boolean;
}

// A module counts as authored once it has real content and at least one
// exercise — anything less falls back to the "not yet available" state.
// Shared by the student-facing workspace and the staff-facing completeness
// badges so both agree on what "done" means.
export function isModuleAuthored(module: CurriculumModule): boolean {
  return !!module.content?.length && !!module.exercises?.length;
}

export function isChapterTestAuthored(chapter: CurriculumChapter): boolean {
  return !!chapter.test?.length;
}

// Returns a module's authored workspace content. Curriculum is meant to
// support fully self-directed learning, so when a module hasn't been
// authored yet this does NOT fabricate placeholder content — it reports
// `isAuthored: false` and lets the workspace show an honest "not available"
// state instead of text that assumes a tutor will fill the gap live.
export function getModuleContent(module: CurriculumModule, chapterTitle: string, course: string): ModuleWorkspaceContent {
  return {
    diagram: module.diagram,
    description: module.description ?? `Build a solid understanding of ${module.title.toLowerCase()}, part of ${chapterTitle} in ${course}.`,
    content: module.content ?? ["Content not yet available for this module."],
    workedExample: module.workedExample,
    exercises: module.exercises ?? [],
    isAuthored: isModuleAuthored(module),
  };
}

// Returns a chapter's single end-of-chapter test. When none has been
// authored yet, returns an empty question list rather than fabricating one.
export function getChapterTest(chapter: CurriculumChapter): { questions: PracticeItem[]; isAuthored: boolean } {
  return { questions: chapter.test ?? [], isAuthored: isChapterTestAuthored(chapter) };
}

// Total count of unauthored modules + unauthored chapter test (0 or 1) in a chapter.
export function chapterContentGaps(chapter: CurriculumChapter): number {
  return chapter.modules.filter((m) => !isModuleAuthored(m)).length + (isChapterTestAuthored(chapter) ? 0 : 1);
}

export function courseContentGaps(course: CurriculumCourse): number {
  return course.chapters.reduce((sum, ch) => sum + chapterContentGaps(ch), 0);
}

const SEARCH_STOPWORDS = new Set([
  "a", "an", "the", "for", "with", "and", "or", "of", "to", "in", "on", "is", "are",
  "needs", "need", "struggling", "struggle", "before", "we", "practice", "grader",
  "grade", "student", "help", "session", "class", "next", "some", "just",
]);

export function searchTokens(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g)?.filter((w) => w.length > 2 && !SEARCH_STOPWORDS.has(w)) ?? [];
}

export function scoreAgainst(tokens: string[], text: string): number {
  const lower = text.toLowerCase();
  return tokens.reduce((sum, t) => sum + (lower.includes(t) ? 1 : 0), 0);
}

// Placeholder practice questions built straight from the tutor's own prompt —
// stands in for the doc's "LLM drafts new practice questions" step when nothing
// close enough exists in the library yet (weak/no match).
export function draftPracticeItems(topic: string): PracticeItem[] {
  const t = topic.trim() || "this topic";
  const answer = "Model answer: no vetted content exists in the library yet — tutor to work through this live with the student.";
  return [
    { prompt: `Warm-up: explain the key idea behind ${t} in your own words.`, answer },
    { prompt: `Apply ${t} to a short practice problem.`, answer },
    { prompt: `Challenge: extend ${t} one level further and check understanding.`, answer },
  ];
}

// Mock retrieval standing in for the doc's RAG pipeline (Curriculum Library Tutor
// Search Feature.md, Section 2) — no real embeddings/model in this prototype, just
// keyword overlap against the existing library structure. Reuses `isModuleAuthored`
// (the same signal Program > Curriculum surfaces as "content gaps") to decide
// whether a match is real library content or a gap that needs drafted content.
export function searchCurriculumLibrary(courses: CurriculumCourse[], promptText: string): LibrarySearchResult {
  const tokens = searchTokens(promptText);
  const gradeHint = promptText.match(/(\d{1,2})\s*(?:st|nd|rd|th)?\s*grade/i)?.[1] ?? promptText.match(/grade\s*(\d{1,2})/i)?.[1];
  const diffHint: Difficulty | null =
    /\b(beginner|basic|intro|warm[- ]?up|easy)\b/i.test(promptText) ? "Beginner" :
    /\b(advanced|challenge|hard|extension)\b/i.test(promptText) ? "Advanced" : null;

  let best: { course: CurriculumCourse; chapter: CurriculumChapter; module: CurriculumModule; score: number } | null = null;
  for (const course of courses) {
    for (const chapter of course.chapters) {
      for (const module of chapter.modules) {
        let score = scoreAgainst(tokens, course.name) + scoreAgainst(tokens, chapter.title) + scoreAgainst(tokens, module.title) +
          scoreAgainst(tokens, module.description ?? "") + scoreAgainst(tokens, (module.content ?? []).join(" "));
        if (gradeHint && course.grade.includes(gradeHint)) score += 2;
        if (diffHint && chapter.difficulty === diffHint) score += 1;
        if (!best || score > best.score) best = { course, chapter, module, score };
      }
    }
  }

  // Require at least two independent signals before trusting a match — a single
  // incidental word overlap (e.g. one common word coincidentally appearing in some
  // module's notes) isn't real topic evidence, even if the score is nonzero.
  if (!best || best.score < 2) {
    return {
      matchStrength: "none",
      aiNote: "No close match found in the library for this prompt. Drafted general practice questions from what you typed — consider flagging this as a content gap for program staff.",
      description: "Drafted content — no matching library topic found.",
      content: [],
      exercises: draftPracticeItems(promptText),
    };
  }

  const { course, chapter, module } = best;
  if (isModuleAuthored(module)) {
    return {
      matchStrength: "strong",
      course: course.name,
      chapterTitle: chapter.title,
      moduleTitle: module.title,
      difficulty: chapter.difficulty,
      aiNote: `Found a close match in the library: ${course.name} › ${chapter.title} › ${module.title}. Surfacing the existing notes, worked example, and practice questions.`,
      description: module.description ?? `Build a solid understanding of ${module.title.toLowerCase()}, part of ${chapter.title} in ${course.name}.`,
      content: module.content ?? [],
      workedExample: module.workedExample,
      exercises: module.exercises ?? [],
    };
  }

  return {
    matchStrength: "weak",
    course: course.name,
    chapterTitle: chapter.title,
    moduleTitle: module.title,
    difficulty: chapter.difficulty,
    aiNote: `"${module.title}" (${course.name} › ${chapter.title}) covers this topic but has no authored content yet — drafted new practice questions to fill the gap. Flagging this as a library gap for program review.`,
    description: module.description ?? `${module.title} hasn't been authored yet in the library.`,
    content: module.content ?? [],
    exercises: draftPracticeItems(promptText),
  };
}

export const matchStrengthMeta: Record<MatchStrength, { label: string; cls: string }> = {
  strong: { label: "Matched from library", cls: "text-emerald-700 bg-emerald-50" },
  weak:   { label: "Drafted — library gap", cls: "text-amber-700 bg-amber-50" },
  none:   { label: "Drafted — no match", cls: "text-amber-700 bg-amber-50" },
};

export const searchDecisionCls: Record<SearchDecision, string> = {
  pending:  "bg-amber-100 text-amber-700",
  approved: "bg-emerald-100 text-emerald-700",
  rejected: "bg-red-100 text-red-700",
};

export const searchDecisionLabel: Record<SearchDecision, string> = {
  pending:  "Needs review",
  approved: "Approved",
  rejected: "Rejected",
};

// Grades a numeric-entry answer: compares as numbers when both sides parse
// (so "5" matches "5.0"), otherwise falls back to a case-insensitive string
// match (so answers like "1/2" or "x = 5" still work).
export function isNumericAnswerCorrect(input: string, expected: string): boolean {
  const a = input.trim(), b = expected.trim();
  const na = parseFloat(a), nb = parseFloat(b);
  if (!isNaN(na) && !isNaN(nb)) return Math.abs(na - nb) < 1e-9;
  return a.toLowerCase() === b.toLowerCase();
}

// "Grade 7" / "Grades 6, 8" — shared by the Add Session modal, Recurring Slots, and
// a tutor's Attendance page so a grade band reads identically everywhere it's shown.
export function gradesSummary(grades: number[]): string {
  if (grades.length === 0) return "";
  if (sameGrades(grades, HIGH_SCHOOL)) return "High School";
  if (grades.length === 1) return `Grade ${grades[0]}`;
  return `Grades ${[...grades].sort((a, b) => a - b).join(", ")}`;
}

// Reverses the "Grade 7 Group" / "High School Group" / "Grades 6, 8 Group" / "<Course> Group" label an
// in-person Session's student/course fields get set to when published — so editing
// an existing group, or taking attendance for one, can re-derive which grades or
// course it was originally planned by.
export function parseGroupLabel(student: string, course: string): { scope: "grade" | "course"; grades: number[]; courseValue: string } {
  if (course === "All Courses") {
    const inner = student.replace(/ Group$/, "").replace(/^Grades? /, "");
    if (inner === "High School") return { scope: "grade", grades: [...HIGH_SCHOOL], courseValue: "" };
    const grades = inner.split(",").map((s) => parseInt(s.trim(), 10)).filter((n) => !Number.isNaN(n));
    return { scope: "grade", grades, courseValue: "" };
  }
  return { scope: "course", grades: [], courseValue: course };
}

// "18:00" -> "6:00 PM" — shared by the Recurring Slots table and Roll Call so a
// slot's time reads identically wherever it's shown.
export function formatTime12h(time: string): string {
  const [hStr, mStr] = time.split(":");
  let h = parseInt(hStr, 10);
  const period = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${mStr} ${period}`;
}

const WEEKDAY_INDEX: Record<string, number> = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };

// The next calendar date (today counts) landing on the given weekday, as
// YYYY-MM-DD — turns a standing Recurring Slot's day name (in-person sessions
// always recur on Monday/Wednesday, see RecurringSlotsContext) into a real
// upcoming session date, e.g. for Program's per-student "Upcoming Sessions".
export function nextDateForWeekday(day: string, from: Date = new Date()): string {
  const target = WEEKDAY_INDEX[day] ?? from.getDay();
  const d = new Date(from);
  d.setDate(d.getDate() + ((target - d.getDay() + 7) % 7));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// "2026-09-15" -> "Mon" — the actual weekday for a session's date, distinct from
// formatSessionTime's "Today"/"Tomorrow"/"Sep 15" label, so a list spanning more
// than a few days (e.g. this week + next week) still reads unambiguously.
export function weekdayName(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString("en-US", { weekday: "short" });
}

// "2026-09-09" -> "Sep 9" — the calendar date to pair with weekdayName above,
// so a session row can read "Wed, Sep 9" instead of a bare weekday that repeats
// every week.
export function shortDate(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// Builds the Session fields for a recurring slot's occurrence on a given date —
// shared by "Take Attendance" (a tutor turning today's uncovered slot into a real
// session) and the demo seed data below, so a slot always publishes into the same
// shape of Session regardless of which of those two places does the publishing.
export function sessionFieldsForSlot(slot: { grades: number[]; time: string }, tutorId: number, date: string): Omit<Session, "id"> {
  const { time, clock } = formatSessionTime(date, slot.time);
  return {
    student: `${gradesSummary(slot.grades)} Group`,
    tutorId,
    course: "All Courses",
    date,
    time,
    clock,
    duration: 120,
    status: "scheduled",
    type: "tutoring",
    location: "in-person",
  };
}

export function formatSessionTime(dateStr: string, timeStr: string): { time: string; clock: string } {
  const target = new Date(`${dateStr}T${timeStr}`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const targetDay = new Date(target);
  targetDay.setHours(0, 0, 0, 0);

  const time =
    targetDay.getTime() === today.getTime() ? "Today" :
    targetDay.getTime() === tomorrow.getTime() ? "Tomorrow" :
    target.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const clock = target.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

  return { time, clock };
}


// An in-person group booking publishes one Session record per assigned tutor —
// same student/course/date/time, different tutorId. This key identifies "the same
// booked occurrence" across those sibling records, so attendance (and its notes)
// taken by any one of the co-tutors is visible to all of them, not just whoever
// happened to log it first.
export function sessionGroupKey(session: Session): string {
  return `${session.student}|${session.course}|${session.date ?? ""}|${session.time}|${session.clock}`;
}

// Finds the roll call already logged for a session, checking every sibling Session
// that shares its group key (see sessionGroupKey) — not just this exact session id —
// so co-tutors on the same in-person group see one shared record instead of each
// needing to log (and separately see notes for) their own copy.
export function attendanceForSession(session: Session, sessions: Session[], attendanceSessions: AttendanceSession[]): AttendanceSession | undefined {
  const key = sessionGroupKey(session);
  const siblingIds = new Set(sessions.filter((s) => sessionGroupKey(s) === key).map((s) => s.id));
  return attendanceSessions.find((a) => a.sessionId !== undefined && siblingIds.has(a.sessionId));
}

// A session's expected attendees — the one named student for an online 1:1, or the
// whole grade band / course roster for an in-person group (reversed from the label
// "Add Session" gave it, same as editing a group re-derives its original target).
// Shared by the tutor's Attendance page and the classroom kiosk, which both need to
// derive the same roster from a Session record.
export function rosterForSession(session: Session, students: Student[]): Student[] {
  if (session.location !== "in-person") {
    const s = students.find((st) => st.name === session.student);
    return s ? [s] : [];
  }
  const parsed = parseGroupLabel(session.student, session.course);
  return parsed.scope === "grade"
    ? studentsForAttendanceScope(students, "grade", parsed.grades.join(","))
    : studentsForAttendanceScope(students, "course", parsed.courseValue);
}

export function sessionGroupLabel(session: Session): string {
  if (session.location !== "in-person") return session.student;
  const parsed = parseGroupLabel(session.student, session.course);
  return parsed.scope === "grade" ? gradesSummary(parsed.grades) : parsed.courseValue;
}

// Local calendar date as YYYY-MM-DD — not toISOString()'s UTC one, which can roll
// over a day early/late depending on the viewer's timezone.
export function localISODate(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Grade bands are stored as-authored, not sorted, so two lists naming the same
// band (e.g. a slot's [9,10,11,12] vs a URL param's [10,9,11,12]) need order-independent
// comparison — shared by the tutor's Attendance page and the student kiosk, which
// both need to match a grade band against one already on hand.
export function sameGrades(a: number[], b: number[]): boolean {
  return a.length === b.length && [...a].sort().every((g, i) => g === [...b].sort()[i]);
}

// Status is derived from progress rather than hand-picked, so the two can't
// drift apart the way a manually-set status field could.
export function studentStatus(progress: number): StudentStatus {
  if (progress >= 85) return "exceeding";
  if (progress >= 70) return "on-track";
  if (progress >= 60) return "needs-support";
  return "at-risk";
}

export const statusMeta: Record<StudentStatus, { label: string; cls: string; Icon: React.ElementType }> = {
  exceeding:      { label: "Exceeding",     cls: "text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-500/15", Icon: CheckCircle2  },
  "on-track":     { label: "On Track",      cls: "text-blue-700 bg-blue-50 dark:text-blue-300 dark:bg-blue-500/15",             Icon: CheckCircle2  },
  "needs-support":{ label: "Needs Support", cls: "text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-500/15",         Icon: AlertTriangle },
  "at-risk":      { label: "At Risk",       cls: "text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-500/15",                 Icon: XCircle       },
};

// Attendance-rate pill colour (tutor and Program Attendance, Dashboard): 90%+ green,
// 75%+ amber, below that red. Readable in dark mode too.
export function rateCls(rate: number) {
  if (rate >= 90) return "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-200";
  if (rate >= 75) return "text-amber-800 bg-amber-100 dark:bg-amber-900/40 dark:text-amber-200";
  return "text-red-700 bg-red-50 dark:bg-red-950/50 dark:text-red-200";
}

// Present / Absent pill for one student's roll-call entry.
export const presenceCls = {
  present: "text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-500/15",
  absent:  "text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-500/15",
};

export const diffCls: Record<Difficulty, string> = {
  Beginner:     "text-emerald-700 bg-emerald-50 dark:text-emerald-200 dark:bg-emerald-900/40",
  Intermediate: "text-amber-700 bg-amber-50 dark:text-amber-200 dark:bg-amber-900/40",
  Advanced:     "text-red-700 bg-red-50 dark:text-red-200 dark:bg-red-900/40",
};

export const alumniOutcomeMeta: Record<AlumniOutcome, { label: string; cls: string; Icon: React.ElementType; isStem: boolean }> = {
  "stem-college":     { label: "STEM Major",     cls: "text-emerald-700 bg-emerald-50 dark:text-emerald-200 dark:bg-emerald-900/40", Icon: GraduationCap, isStem: true  },
  "non-stem-college": { label: "Non-STEM Major", cls: "text-blue-700 bg-blue-50 dark:text-blue-200 dark:bg-blue-900/40",       Icon: GraduationCap, isStem: false },
  "stem-career":      { label: "STEM Career",    cls: "text-emerald-700 bg-emerald-50 dark:text-emerald-200 dark:bg-emerald-900/40", Icon: Briefcase,     isStem: true  },
  "non-stem-career":  { label: "Non-STEM Career",cls: "text-blue-700 bg-blue-50 dark:text-blue-200 dark:bg-blue-900/40",       Icon: Briefcase,     isStem: false },
  military:           { label: "Military",       cls: "text-purple-700 bg-purple-50 dark:text-purple-200 dark:bg-purple-900/40",   Icon: Shield,        isStem: false },
  "gap-year":         { label: "Gap Year",       cls: "text-amber-700 bg-amber-50 dark:text-amber-200 dark:bg-amber-900/40",     Icon: Clock,         isStem: false },
  unknown:            { label: "Unknown",        cls: "text-gray-600 bg-gray-100 dark:text-gray-300 dark:bg-gray-800",      Icon: HelpCircle,    isStem: false },
};

export const followUpStatusMeta: Record<FollowUpStatus, { label: string; cls: string; Icon: React.ElementType }> = {
  "up-to-date": { label: "Up to Date", cls: "text-emerald-700 bg-emerald-50 dark:text-emerald-200 dark:bg-emerald-900/40", Icon: CheckCircle2  },
  "due-soon":   { label: "Due Soon",   cls: "text-amber-700 bg-amber-50 dark:text-amber-200 dark:bg-amber-900/40",     Icon: Clock         },
  overdue:      { label: "Overdue",    cls: "text-red-700 bg-red-50 dark:text-red-200 dark:bg-red-900/40",         Icon: AlertTriangle },
};

export const exitReasonMeta: Record<ExitReason, { label: string; cls: string }> = {
  graduated:      { label: "Completed Program", cls: "text-emerald-700 bg-emerald-50 dark:text-emerald-200 dark:bg-emerald-900/40" },
  "left-program": { label: "Left Program",      cls: "text-amber-700 bg-amber-50 dark:text-amber-200 dark:bg-amber-900/40"     },
};

export const verificationMeta: Record<VerificationSource, { label: string; cls: string; Icon: React.ElementType }> = {
  verified:        { label: "Verified",       cls: "text-emerald-700 bg-emerald-50 dark:text-emerald-200 dark:bg-emerald-900/40", Icon: BadgeCheck        },
  "self-reported": { label: "Self-Reported",  cls: "text-gray-600 bg-gray-100 dark:text-gray-300 dark:bg-gray-800",      Icon: MessageCircleMore },
};

export type AchievementInput = {
  streak: number;
  sessions: number;
  sessionsAttended?: number;
  // Modules finished, out of all modules in the student's enrolled courses.
  modulesDone: number;
  modulesTotal: number;
};
type AchievementMetric = "streak" | "sessions" | "sessionsAttended" | "modules";

// Each badge is "reach a target on a metric", stated as data so the student
// pages can say how close the next one is ("2 more sessions to Dedicated
// Learner"). Most targets are fixed; the two progress badges use `share`, a
// fraction of the student's own modules, so they read as a count students
// can picture ("Finish 29 of your 36 modules") rather than an average
// percentage that matches none of their course bars.
const ACHIEVEMENT_DEFS: { id: string; label: string; Icon: React.ElementType; color: string; metric: AchievementMetric; target?: number; share?: number }[] = [
  { id: "streak-5",    label: "5-Day Streak",      Icon: Flame,        color: "#F0981E", metric: "streak",           target: 5   },
  { id: "streak-7",    label: "Week Warrior",      Icon: Trophy,       color: "#C9922E", metric: "streak",           target: 7   },
  { id: "score-80",    label: "80% Done",          Icon: Target,       color: "#708090", metric: "modules",          share: 0.8  },
  { id: "score-90",    label: "90% Done",          Icon: Star,         color: "#059669", metric: "modules",          share: 0.9  },
  { id: "sessions-10", label: "10 Sessions",       Icon: CheckCircle2, color: "#3B82F6", metric: "sessions",         target: 10  },
  { id: "sessions-15", label: "Dedicated Learner", Icon: BookMarked,   color: "#8B5CF6", metric: "sessions",         target: 15  },
  { id: "showed-up",   label: "Showed Up",         Icon: BadgeCheck,   color: "#708090", metric: "sessionsAttended", target: 1   },
];

type AchievementDef = (typeof ACHIEVEMENT_DEFS)[number];

// The number a badge needs for this student (a share resolves against their
// module count; at least 1 so an empty enrollment can't award it).
export function achievementTarget(a: AchievementDef, s: AchievementInput): number {
  return a.share !== undefined ? Math.max(1, Math.ceil(a.share * s.modulesTotal)) : a.target ?? 0;
}

// Where the student is on a badge's metric right now, capped at its target.
export function achievementValue(a: AchievementDef, s: AchievementInput): number {
  const v = a.metric === "modules" ? s.modulesDone : s[a.metric] ?? 0;
  return Math.min(v, achievementTarget(a, s));
}

export const achievements = ACHIEVEMENT_DEFS.map((a) => ({
  ...a,
  condition: (s: AchievementInput) =>
    (a.metric === "modules" ? s.modulesDone : s[a.metric] ?? 0) >= achievementTarget(a, s),
}));

export type Achievement = (typeof achievements)[number];

// The locked badge the student is closest to (by fraction of its target),
// with how many more units it needs — or null once every badge is earned.
export function nextAchievement(s: AchievementInput): { achievement: Achievement; current: number; target: number; remaining: number; pct: number } | null {
  const ranked = achievements
    .filter((a) => !a.condition(s))
    .map((a) => {
      const current = achievementValue(a, s);
      const target = achievementTarget(a, s);
      return { achievement: a, current, target, remaining: target - current, pct: Math.round((current / target) * 100) };
    })
    .sort((x, y) => y.pct - x.pct || x.remaining - y.remaining);
  return ranked[0] ?? null;
}

// What a locked badge asks for, in the student's words — shown under the
// mystery silhouette so they know how to earn it.
export function achievementHint(a: Achievement, s: AchievementInput): string {
  const n = achievementTarget(a, s);
  switch (a.metric) {
    case "streak": return `Practice ${n} days in a row`;
    case "modules": return `Finish ${n} of your ${s.modulesTotal} modules`;
    case "sessions": return `Complete ${n} sessions`;
    case "sessionsAttended": return n === 1 ? "Attend a live session" : `Attend ${n} live sessions`;
  }
}

// "2 more sessions", "1 more day in a row", "3 more modules" — the unit a
// badge's remaining gap is counted in.
export function achievementGapLabel(metric: AchievementMetric, remaining: number): string {
  const plural = remaining === 1 ? "" : "s";
  switch (metric) {
    case "streak": return `${remaining} more day${plural} in a row`;
    case "modules": return `${remaining} more module${plural}`;
    case "sessions": return `${remaining} more session${plural}`;
    case "sessionsAttended": return `attend ${remaining} session${plural}`;
  }
}

// Human-readable label + live progress for a student-created goal (see
// useStudentGoals/useStudentActivity) — shared by the Home snapshot and the
// Goals page so both render goal cards identically.
export function goalLabel(goal: StudentGoal): string {
  if (goal.type === "study-time") {
    return `Study ${goal.minutesPerSession} min, ${goal.timesPerWeek}x/week`;
  }
  return `Attend ${goal.targetPerWeek} live session${goal.targetPerWeek === 1 ? "" : "s"}/week`;
}

export function goalProgress(
  goal: StudentGoal,
  activity: { studyDaysThisWeek: number; sessionsThisWeek: number }
): { current: number; target: number; pct: number } {
  const [current, target] = goal.type === "study-time"
    ? [Math.min(activity.studyDaysThisWeek, goal.timesPerWeek), goal.timesPerWeek]
    : [Math.min(activity.sessionsThisWeek, goal.targetPerWeek), goal.targetPerWeek];
  return { current, target, pct: Math.min(100, Math.round((current / target) * 100)) };
}

// Where weekly in-person sessions happen, shown on the student's My Schedule
// and in calendar files. Empty hides it. (Set by the program; placeholder
// until the real place and room are known.)
export const IN_PERSON_LOCATION = "";
