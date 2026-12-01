import { useCallback } from "react";
import { useCurriculum } from "../context/CurriculumContext";
import { useLibrarySearch } from "./useLibrarySearch";
import { useTutorLibrary } from "./useTutorLibrary";
import { libraryQueries } from "../data";

export interface SessionTopic {
  key: string;
  title: string;
  href: string;
  draft: boolean;
}

// Library topics a tutor has put into a session with "Use in session" on the
// Curriculum page, resolved to a title and a link back to the topic, so
// session rows (Home, Schedule, Attendance) can show and open them.
export function useSessionTopics(tutorId: number) {
  const { used } = useTutorLibrary(tutorId);
  const { courses } = useCurriculum();
  const { queries } = useLibrarySearch(tutorId, libraryQueries);

  const resolve = useCallback((key: string): SessionTopic | undefined => {
    if (key.startsWith("draft:")) {
      const q = queries.find((x) => `draft:${x.id}` === key);
      return q && { key, title: q.promptText, href: `/tutor/search?query=${q.id}`, draft: true };
    }
    const [courseId, chapterId, index] = key.split(":").map(Number);
    const module = courses.find((c) => c.id === courseId)?.chapters.find((ch) => ch.id === chapterId)?.modules[index];
    return module && { key, title: module.title, href: `/tutor/search?topic=${key}`, draft: false };
  }, [courses, queries]);

  return useCallback((sessionId: number): SessionTopic[] =>
    used.filter((u) => u.sessionId === sessionId)
      .map((u) => resolve(u.key))
      .filter((t): t is SessionTopic => !!t),
  [used, resolve]);
}
