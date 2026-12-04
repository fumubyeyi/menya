// A neutral course label. On student pages the course's own colour is kept
// for its icon only; tags, buttons and highlights stay neutral/primary.
// Theme colours (not a fixed slate) so it stays readable in dark mode.
export default function CourseTag({ course }: { course: string }) {
  return (
    <span className="text-[11px] px-2 py-0.5 rounded-md font-mono bg-muted text-muted-foreground whitespace-nowrap">
      {course}
    </span>
  );
}
