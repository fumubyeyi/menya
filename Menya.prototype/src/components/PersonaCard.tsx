import type { ReactNode } from "react";
import Avatar from "./Avatar";

// A student's or tutor's record at the top of their profile page: who they
// are on the left (avatar, name, role, then actions such as Edit and
// Schedule), key facts on the right with an optional short bio underneath.
// Phones stack it: identity, then facts.
export default function PersonaCard({ name, role, facts, about, actions }: {
  name: string;
  role?: ReactNode;
  facts: { label: string; value: ReactNode }[];
  about?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section aria-labelledby="persona-name" className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="flex flex-col md:flex-row">
        {/* Identity */}
        <div className="p-5 md:w-80 md:flex-shrink-0 space-y-4 border-b md:border-b-0 md:border-r border-border">
          <div className="flex items-center gap-4">
            <Avatar name={name} size={14} />
            <div className="min-w-0">
              <h1 id="persona-name" className="text-lg font-display font-bold text-foreground leading-tight">{name}</h1>
              {role && <p className="text-sm text-muted-foreground mt-0.5">{role}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>

        {/* Facts, then the bio */}
        <div className="flex-1 min-w-0 p-5 space-y-4">
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-4 text-sm">
            {facts.map(({ label, value }) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-foreground mt-0.5">{value}</dd>
              </div>
            ))}
          </dl>
          {about && (
            <div className="pt-4 border-t border-border">
              <p className="text-xs text-muted-foreground">About</p>
              <p className="text-sm text-foreground mt-0.5 leading-relaxed max-w-prose">{about}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// The Edit button both profile pages put in the card's actions.
export const editBtn = "flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold text-primary border border-primary/40 hover:bg-primary/5 transition-colors";
