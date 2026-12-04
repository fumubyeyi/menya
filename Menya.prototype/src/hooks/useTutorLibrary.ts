import { useCallback, useState } from "react";

// A tutor's own shelf in the Curriculum library (no backend): topics they've
// saved, and which topics they've put into which upcoming session. Topics are
// keyed "courseId:chapterId:moduleIndex"; drafts use "draft:<queryId>".
export interface LibraryUse {
  key: string;
  sessionId: number;
  sessionLabel: string;
  at: number;
}

interface Shelf {
  saved: string[];
  used: LibraryUse[];
}

const shelfKey = (tutorId: number) => `menya:library-shelf:${tutorId}`;

function readShelf(tutorId: number): Shelf {
  try {
    const saved = JSON.parse(localStorage.getItem(shelfKey(tutorId)) ?? "null");
    if (saved && Array.isArray(saved.saved) && Array.isArray(saved.used)) return saved;
  } catch {
    // fall through to an empty shelf
  }
  return { saved: [], used: [] };
}

export function useTutorLibrary(tutorId: number) {
  const [shelf, setShelf] = useState<Shelf>(() => readShelf(tutorId));

  const persist = useCallback((next: Shelf) => {
    setShelf(next);
    try { localStorage.setItem(shelfKey(tutorId), JSON.stringify(next)); } catch { /* demo only */ }
  }, [tutorId]);

  const toggleSaved = useCallback((key: string) => {
    persist({
      ...shelf,
      saved: shelf.saved.includes(key) ? shelf.saved.filter((k) => k !== key) : [key, ...shelf.saved],
    });
  }, [shelf, persist]);

  const markUsed = useCallback((use: Omit<LibraryUse, "at">) => {
    const rest = shelf.used.filter((u) => !(u.key === use.key && u.sessionId === use.sessionId));
    persist({ ...shelf, used: [{ ...use, at: Date.now() }, ...rest].slice(0, 20) });
  }, [shelf, persist]);

  return { saved: shelf.saved, used: shelf.used, toggleSaved, markUsed };
}
