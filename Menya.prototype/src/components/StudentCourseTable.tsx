import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import type { CourseDetail, TrendDirection } from "../types";

// One enrolled course; `detail` is missing for a course with no recorded
// work yet (e.g. a student just added or imported).
export type StudentCourse = { course: string; detail?: CourseDetail };

const TREND: Record<TrendDirection, { label: string; Icon: React.ElementType; cls: string }> = {
  up:   { label: "Improving", Icon: TrendingUp,   cls: "text-emerald-700 dark:text-emerald-300" },
  flat: { label: "Steady",    Icon: Minus,        cls: "text-muted-foreground" },
  down: { label: "Slipping",  Icon: TrendingDown, cls: "text-red-700 dark:text-red-300" },
};

// A student's courses: score, sessions, last session and trend per course.
// Opened under a row on Program > Students, and on the student's profile.
// `indent` lines it up under the row's name in the Students list.
export default function StudentCourseTable({ studentName, courses, indent = false }: { studentName: string; courses: StudentCourse[]; indent?: boolean }) {
  if (courses.length === 0) return <p className="py-2 text-sm text-muted-foreground">Not enrolled in any courses yet.</p>;
  const th = "px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground";
  return (
    <div className={`${indent ? "ml-6" : ""} border border-border rounded-lg bg-card overflow-x-auto`}>
      {/* Fixed widths so every student's course table lines up with the others. */}
      <table className="w-full min-w-[32rem] text-sm table-fixed">
        <caption className="sr-only">{studentName}'s courses</caption>
        <colgroup>
          <col className="w-[24%]" /><col className="w-[24%]" /><col className="w-[14%]" /><col className="w-[18%]" /><col />
        </colgroup>
        <thead className="bg-muted/40 border-b border-border">
          <tr>
            <th scope="col" className={`${th} pl-4`}>Course</th>
            <th scope="col" className={th}>Score</th>
            <th scope="col" className={th}>Sessions</th>
            <th scope="col" className={th}>Last session</th>
            <th scope="col" className={`${th} pr-4`}>Trend</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {courses.map(({ course, detail }) => {
            const trend = detail ? TREND[detail.trend] : null;
            return (
              <tr key={course}>
                <th scope="row" className="pl-4 pr-3 py-2 text-left font-medium text-foreground whitespace-nowrap">{course}</th>
                {detail ? (
                  <>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-brand-amber" style={{ width: `${detail.score}%` }} />
                        </div>
                        <span className="text-xs font-mono text-foreground">{detail.score}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs font-mono text-foreground">{detail.sessions}</td>
                    <td className="px-3 py-2 text-xs font-mono text-foreground whitespace-nowrap">{detail.lastSession}</td>
                    <td className="pl-3 pr-4 py-2">
                      {trend && (
                        <span className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap ${trend.cls}`}>
                          <trend.Icon className="w-3.5 h-3.5" aria-hidden /> {trend.label}
                        </span>
                      )}
                    </td>
                  </>
                ) : (
                  <td colSpan={4} className="px-3 py-2 text-xs text-muted-foreground">No work recorded yet</td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
