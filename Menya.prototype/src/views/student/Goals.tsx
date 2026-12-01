import { useEffect, useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { achievements, goalLabel, goalProgress } from "../../lib/constants";
import AchievementShelf from "../../components/student/AchievementShelf";
import { useStudentAchievements } from "../../hooks/useStudentAchievements";
import { useStudentGoals } from "../../hooks/useStudentGoals";
import { useStudentActivity } from "../../context/StudentActivityContext";
import GoalDialog from "../../components/student/GoalDialog";
import { PageHeaderSubtitle } from "../../context/PageHeaderContext";
import type { NewStudentGoal, StudentGoal } from "../../types";

// One-tap starter goals for the empty state (same shapes the Set a Goal
// dialog saves).
const STARTER_GOALS: NewStudentGoal[] = [
  { type: "study-time", minutesPerSession: 30, timesPerWeek: 3 },
  { type: "session-attendance", targetPerWeek: 1 },
];

export default function Goals() {
  const [addOpen, setAddOpen] = useState(false);
  const { goals, addGoal, removeGoal, restoreGoal } = useStudentGoals();
  // The goal just removed, so it can be brought back for a few seconds.
  const [removed, setRemoved] = useState<{ goal: StudentGoal; index: number } | null>(null);
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), 6000);
    return () => clearTimeout(t);
  }, [removed]);
  const remove = (g: StudentGoal) => {
    setRemoved({ goal: g, index: goals.indexOf(g) });
    removeGoal(g.id);
  };
  const { studyDaysThisWeek, sessionsThisWeek } = useStudentActivity();
  // Shared with Home, so both pages agree on what's earned.
  const badges = useStudentAchievements();

  return (
    // Same width and padding as My Courses.
    <div className="p-6 max-w-screen-xl mx-auto space-y-10">
      <PageHeaderSubtitle>Set a goal, follow through, and it feeds your streak below</PageHeaderSubtitle>

      {/* This week's goals: a heading with Set a Goal on the right (like
          Request Session on My Schedule), goals as outlined rows. */}
      <section>
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="text-lg font-display font-bold text-foreground">This week's goals</h2>
          <button onClick={() => setAddOpen(true)} data-goal-trigger aria-haspopup="dialog"
            className="flex items-center gap-1.5 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 transition-colors">
            <Plus className="w-4 h-4" /> Set a Goal
          </button>
        </div>
        {goals.length === 0 ? (
          // Empty: one-tap starter goals, so a student is a click away from one.
          <div className="border border-border rounded-xl px-5 py-4">
            <p className="text-sm text-foreground">No goals yet. A weekly goal keeps your streak going. Pick one to start:</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {STARTER_GOALS.map((g, i) => (
                <button key={i} onClick={() => addGoal(g)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-primary/40 text-sm font-semibold text-primary hover:bg-primary/10 transition-colors">
                  <Plus className="w-4 h-4" /> {g.type === "study-time"
                    ? `Study ${g.minutesPerSession} min, ${g.timesPerWeek} days a week`
                    : `Attend ${g.targetPerWeek === 1 ? "one live session" : `${g.targetPerWeek} live sessions`} a week`}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="border border-border rounded-xl divide-y divide-border">
            {goals.map((g) => {
              const { current, target, pct } = goalProgress(g, { studyDaysThisWeek, sessionsThisWeek });
              // Met for this week: a tick, "Done this week" and a green bar.
              const done = pct >= 100;
              return (
                <li key={g.id} className="flex items-center gap-4 px-5 py-3.5">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <p className="text-sm font-medium text-foreground truncate">{goalLabel(g)}</p>
                      {done ? (
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex-shrink-0">
                          <Check className="w-3.5 h-3.5" strokeWidth={3} /> Done this week
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono text-muted-foreground flex-shrink-0">{current}/{target} this week</span>
                      )}
                    </div>
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${done ? "bg-emerald-500" : "bg-brand-amber"}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  {done ? (
                    <span className="w-12 flex justify-end flex-shrink-0" aria-label="Goal met">
                      <span className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                        <Check className="w-4 h-4" strokeWidth={3} />
                      </span>
                    </span>
                  ) : (
                    <p className="text-lg font-display font-bold text-primary w-12 text-right flex-shrink-0">{pct}%</p>
                  )}
                  <button onClick={() => remove(g)} aria-label="Remove goal"
                    className="text-muted-foreground hover:text-red-600 transition-colors flex-shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {/* Undo for a removed goal, for a few seconds */}
        {removed && (
          <div role="status" className="mt-3 flex items-center gap-3 w-fit rounded-lg bg-foreground text-background text-sm px-4 py-2.5 shadow-lg">
            Goal removed
            <button onClick={() => { restoreGoal(removed.goal, removed.index); setRemoved(null); }}
              className="font-semibold underline underline-offset-2 hover:no-underline">
              Undo
            </button>
          </div>
        )}
      </section>

      {/* Set a Goal: a small modal */}
      <GoalDialog open={addOpen} onOpenChange={setAddOpen} onSave={addGoal} />

      {/* Achievements: earned badges, then locked ones with how to earn them. */}
      <section>
        <h2 className="text-lg font-display font-bold text-foreground mb-5">
          Achievements
          <span className="ml-2 text-sm font-normal text-muted-foreground">{badges.earned.length} of {achievements.length} earned</span>
        </h2>
        <AchievementShelf data={badges} variant="full" />
      </section>

    </div>
  );
}
