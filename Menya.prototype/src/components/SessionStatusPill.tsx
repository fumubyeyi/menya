export default function SessionStatusPill({ status }: { status: string }) {
  return (
    <span className={`text-[11px] px-2 py-0.5 rounded-full font-mono capitalize ${
      status === "in-progress" ? "bg-emerald-100 text-emerald-700 font-semibold dark:bg-emerald-900/40 dark:text-emerald-200" :
      status === "completed"   ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200" :
      status === "upcoming"    ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200" :
                                 "bg-muted text-muted-foreground"
    }`}>
      {status === "in-progress" ? "● Live" : status === "completed" ? "Completed" : status}
    </span>
  );
}
