import { Link } from "react-router";
import { BookOpen, WandSparkles } from "lucide-react";
import type { SessionTopic } from "../../hooks/useSessionTopics";

// The topics attached to a session, as small links under the session's name.
export default function SessionTopicLinks({ topics, className = "" }: { topics: SessionTopic[]; className?: string }) {
  if (!topics.length) return null;
  return (
    <ul className={`flex flex-wrap gap-x-3 gap-y-0.5 ${className}`} aria-label="Topics for this session">
      {topics.map((t) => {
        const Icon = t.draft ? WandSparkles : BookOpen;
        return (
          <li key={t.key} className="min-w-0">
            <Link to={t.href} onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 max-w-[16rem] text-xs font-medium text-primary hover:underline">
              <Icon className={`w-3.5 h-3.5 flex-shrink-0 ${t.draft ? "text-fuchsia-500 dark:text-fuchsia-400" : ""}`} aria-hidden />
              <span className="truncate">{t.title}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
