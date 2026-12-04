import type { ReactNode } from "react";

// One section of a Student or Tutor profile page: an outlined card with a
// heading, an optional note under it and an optional action on the right
// (it drops below the heading when there isn't room).
// `flush` drops the body padding so a table can run edge to edge.
export default function DetailSection({ title, note, action, flush = false, children, id }: {
  title: string;
  note?: ReactNode;
  action?: ReactNode;
  flush?: boolean;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined} className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div className="min-w-0">
          <h2 id={id ? `${id}-title` : undefined} className="text-sm font-semibold text-foreground">{title}</h2>
          {note && <p className="text-xs text-muted-foreground mt-0.5">{note}</p>}
        </div>
        {action}
      </div>
      <div className={flush ? "" : "px-5 pb-5"}>{children}</div>
    </section>
  );
}

// Label / value rows for a Details card.
export function FactList({ facts }: { facts: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="divide-y divide-border">
      {facts.map(({ label, value }) => (
        <div key={label} className="flex items-start justify-between gap-4 py-2 first:pt-0 last:pb-0 text-sm">
          <dt className="text-muted-foreground flex-shrink-0">{label}</dt>
          <dd className="text-foreground text-right min-w-0">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// Grey header row and cell padding for the plain tables on profile pages,
// matching SortableTable.
export const detailTable = {
  table: "w-full text-sm",
  headRow: "text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wide border-y border-border bg-muted/40",
  th: "px-3 py-2 font-semibold first:pl-5 last:pr-5",
  td: "px-3 py-2.5 first:pl-5 last:pr-5",
};
