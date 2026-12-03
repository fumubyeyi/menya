import type { ReactNode } from "react";
import Avatar from "./Avatar";

// Profile header shared by the Student and Tutor detail pages: avatar and
// identity on the left, a caller-supplied actions slot on the right (status
// pill, Schedule button…). A plain card in theme colours, so it reads the
// same in light and dark mode.
interface ProfileBannerProps {
  name: string;
  subtitle?: ReactNode;
  // Small pills under the subtitle (status, grades…).
  badges?: ReactNode;
  actions?: ReactNode;
}

export default function ProfileBanner({ name, subtitle, badges, actions }: ProfileBannerProps) {
  return (
    <div className="bg-card border border-border rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
      <Avatar name={name} size={16} />
      <div className="flex-1 min-w-0">
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-foreground leading-tight">{name}</h1>
        {subtitle && <p className="text-sm sm:text-base text-muted-foreground mt-1">{subtitle}</p>}
        {badges && <div className="flex flex-wrap items-center gap-1.5 mt-2.5">{badges}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
