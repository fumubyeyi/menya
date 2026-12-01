import { useSearchParams } from "react-router";
import { useState, useEffect, useMemo } from "react";
import {
  Search as SearchIcon, AlertTriangle, ArrowLeft, Bookmark, CalendarPlus,
  ChevronDown, WandSparkles,
} from "lucide-react";
import CourseTag from "../../components/CourseTag";
import FilterSelect from "../../components/tutor/FilterSelect";
import LibraryChat, { answer, emptyChat, rosterNameInPrompt, type ChatState } from "../../components/tutor/LibraryChat";
import LibraryTable, { LIBRARY_PAGE_SIZE } from "../../components/tutor/LibraryTable";
import type { PaginationState, SortingState } from "@tanstack/react-table";
import { ModuleContentBody } from "../../components/ContentDrawer";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../app/components/ui/dropdown-menu";
import { useAuth } from "../../context/AuthContext";
import { useCurriculum } from "../../context/CurriculumContext";
import { useSessions } from "../../context/SessionsContext";
import { useLibrarySearch } from "../../hooks/useLibrarySearch";
import { useTutorLibrary } from "../../hooks/useTutorLibrary";
import { getTutorStudents, CURRENT_TUTOR_ID, libraryQueries } from "../../data";
import {
  diffCls, isModuleAuthored, searchCurriculumLibrary, draftPracticeItems, searchTokens, scoreAgainst, shortDate,
} from "../../lib/constants";
import { toISODate } from "../program/Schedule";
import type {
  CurriculumChapter, CurriculumCourse, CurriculumModule, LibrarySearchQuery, LibrarySearchResult, PracticeItem, Session,
} from "../../types";

// One library topic (a module), flattened out of course › chapter › module so
// the library can be one table. key = "courseId:chapterId:moduleIndex".
interface Topic {
  key: string;
  course: CurriculumCourse;
  chapter: CurriculumChapter;
  module: CurriculumModule;
  ready: boolean;
  grades: number[];
}

// "7–8" -> [7, 8]; "10" -> [10]
function courseGrades(grade: string): number[] {
  const [a, b] = grade.split(/[–-]/).map((n) => parseInt(n, 10));
  if (isNaN(a)) return [];
  const out: number[] = [];
  for (let g = a; g <= (isNaN(b) ? a : b); g++) out.push(g);
  return out;
}

const draftStatus: Record<LibrarySearchQuery["decision"], { label: string; cls: string }> = {
  pending:  { label: "Needs review", cls: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-200" },
  approved: { label: "Used",         cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200" },
  rejected: { label: "Not a fit",    cls: "bg-muted text-muted-foreground" },
};

function sessionWhen(s: Session): string {
  const day = s.date ? new Date(`${s.date}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : s.time;
  return `${day} · ${s.clock}`;
}

// Curriculum: the library first. Search and filters narrow one table of
// topics; opening a topic shows its notes and practice questions, with "Use
// in session" as the main action. Drafting new questions with AI is the
// fallback when the library has no good fit. Right panel: Saved, Used in
// sessions and Drafts.
export default function Search() {
  const { user } = useAuth();
  const tutorId = user?.tutorId ?? CURRENT_TUTOR_ID;
  const rosterNames = getTutorStudents(tutorId).map((s) => s.name);
  const { courses } = useCurriculum();
  const { sessions } = useSessions();
  const { queries, addQuery, decideQuery } = useLibrarySearch(tutorId, libraryQueries);
  const { saved, used, toggleSaved, markUsed } = useTutorLibrary(tutorId);

  const [text, setText] = useState("");
  const [grade, setGrade] = useState("");
  const [course, setCourse] = useState("");
  const [toast, setToast] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [rejectNote, setRejectNote] = useState("");
  // The chat thread lives here so it survives opening a topic and coming back.
  const [chat, setChat] = useState<ChatState>(emptyChat);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: LIBRARY_PAGE_SIZE });
  // New words or filters start again from page 1.
  useEffect(() => setPagination((p) => ({ ...p, pageIndex: 0 })), [text, grade, course]);

  // What's open lives in the URL, so Back works and Home can link straight in:
  // ?topic=1:101:0 for a library topic, ?query=12 for a draft.
  const [params, setParams] = useSearchParams();

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const topics: Topic[] = useMemo(() => courses.flatMap((c) =>
    c.chapters.flatMap((ch) => ch.modules.map((m, i) => ({
      key: `${c.id}:${ch.id}:${i}`, course: c, chapter: ch, module: m,
      ready: isModuleAuthored(m), grades: courseGrades(c.grade),
    })))
  ), [courses]);
  const topicByKey = (key: string) => topics.find((t) => t.key === key);
  const topicByNames = (r: LibrarySearchResult) =>
    topics.find((t) => t.course.name === r.course && t.chapter.title === r.chapterTitle && t.module.title === r.moduleTitle);

  // Search ranks topics by how many words they share with what was typed
  // (title counts double); without words it's the whole library, in order.
  const tokens = searchTokens(text);
  const flaggedName = rosterNameInPrompt(text, rosterNames);
  const results = useMemo(() => {
    const inFilters = topics.filter((t) =>
      (!course || t.course.name === course) && (!grade || t.grades.includes(Number(grade))));
    if (!tokens.length) return inFilters.map((t) => ({ topic: t, hits: [] as string[] }));
    return inFilters
      .map((t) => {
        const body = `${t.course.name} ${t.chapter.title} ${t.module.description ?? ""} ${(t.module.content ?? []).join(" ")}`;
        const score = 2 * scoreAgainst(tokens, t.module.title) + scoreAgainst(tokens, body);
        const hits = tokens.filter((w) => `${t.module.title} ${body}`.toLowerCase().includes(w));
        return { topic: t, hits, score };
      })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topics, text, grade, course]);

  const gradeOptions = [...new Set(topics.flatMap((t) => t.grades))].sort((a, b) => a - b)
    .map((g) => ({ value: String(g), label: `Grade ${g}` }));
  const courseOptions = courses.map((c) => ({ value: c.name, label: c.name }));

  // Upcoming sessions a topic can be put into.
  const todayISO = toISODate(new Date());
  const upcoming = sessions
    .filter((s) => s.tutorId === tutorId && s.status !== "completed" && !s.requested &&
      (s.date ? s.date >= todayISO : s.time === "Today" || s.time === "Tomorrow"))
    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""))
    .slice(0, 8);

  // What's open: a library topic, or a draft. A linked search that matched
  // the library opens that topic.
  const linkedQuery = queries.find((q) => q.id === Number(params.get("query")));
  const openTopic = topicByKey(params.get("topic") ?? "") ??
    (linkedQuery?.result.matchStrength === "strong" ? topicByNames(linkedQuery.result) : undefined);
  const openDraft = !openTopic ? linkedQuery : undefined;
  const drafts = queries.filter((q) => q.result.matchStrength !== "strong" && q.decision !== "rejected");

  function open(next: { topic?: string; query?: number }) {
    setRejecting(false);
    setRejectNote("");
    setParams(next.topic ? { topic: next.topic } : next.query ? { query: String(next.query) } : {});
    window.scrollTo({ top: 0 });
  }

  // Links from Home: ?ask=… starts the chat with that question, ?course=…
  // filters the library to a course. Both are used once, then dropped.
  useEffect(() => {
    const ask = params.get("ask")?.trim();
    const linkedCourse = params.get("course");
    if (!ask && !linkedCourse) return;
    if (ask && !rosterNameInPrompt(ask, rosterNames)) setChat(answer(emptyChat, ask, topics));
    if (linkedCourse && courses.some((c) => c.name === linkedCourse)) setCourse(linkedCourse);
    const next = new URLSearchParams(params);
    next.delete("ask");
    next.delete("course");
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  // AI fallback: draft practice questions for what was typed (or for a topic
  // that has no content yet). The draft waits for the tutor's review.
  function draft(prompt: string) {
    if (!prompt.trim() || rosterNameInPrompt(prompt, rosterNames)) return;
    let result = searchCurriculumLibrary(courses, prompt.trim());
    if (result.matchStrength === "strong") {
      result = {
        ...result, matchStrength: "weak", content: [], workedExample: undefined,
        aiNote: `Drafted new practice questions. The closest library topic is ${result.moduleTitle} (${result.course}).`,
        exercises: draftPracticeItems(prompt.trim()),
      };
    }
    const query: LibrarySearchQuery = {
      id: Date.now(), tutorId, promptText: prompt.trim(), decision: "pending", result,
      createdAt: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    };
    addQuery(query);
    open({ query: query.id });
  }

  function addToSession(s: Session) {
    const key = openTopic ? openTopic.key : `draft:${openDraft!.id}`;
    markUsed({ key, sessionId: s.id, sessionLabel: `${s.student} · ${sessionWhen(s)}` });
    if (openDraft && openDraft.decision === "pending") decideQuery(openDraft.id, "approved");
    setToast(`Added to ${s.student}'s session, ${sessionWhen(s)}.`);
  }

  // "Not a good fit": logged for program staff as a possible library gap.
  function notAFit() {
    if (openDraft) {
      decideQuery(openDraft.id, "rejected", rejectNote.trim() || undefined);
    } else if (openTopic) {
      const { course: c, chapter: ch, module: m } = openTopic;
      addQuery({
        id: Date.now(), tutorId, decision: "rejected", rejectNote: rejectNote.trim() || undefined,
        promptText: text.trim() || m.title,
        createdAt: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        result: {
          matchStrength: "strong", course: c.name, chapterTitle: ch.title, moduleTitle: m.title, difficulty: ch.difficulty,
          aiNote: "", description: m.description ?? "", content: m.content ?? [], exercises: m.exercises ?? [],
        },
      });
    }
    setRejecting(false);
    setRejectNote("");
    setToast("Thanks. Sent to program staff as a possible library gap.");
    if (openDraft) open({});
  }

  const panelCard = "bg-card border border-border rounded-xl p-4";

  return (
    // Same widths as Home: main column, with the panel on the right on wide
    // screens; phones stack them, main first.
    <div className="p-6 lg:p-0 lg:-mx-6 lg:-my-5 flex flex-col lg:flex-row lg:min-h-[calc(100%+2.5rem)]">

      {/* Right panel: the tutor's own shelf, then Ask the library at the
          bottom. The chat stays put while topics open in the main column. */}
      {/* Sticky on wide screens: the panel is exactly the visible height of
          the page area (screen minus the 65px top bar) and stays put while
          the main column scrolls, so the chat's message box is always on
          screen. If the cards ever outgrow it, the panel scrolls itself. */}
      <aside className="order-last mt-6 lg:mt-0 lg:w-80 xl:w-96 flex-shrink-0 flex flex-col gap-4 lg:pt-11 lg:pb-6 lg:pr-8 lg:sticky lg:top-0 lg:self-start lg:h-[calc(100dvh-65px)] lg:overflow-y-auto scrollbar-hide">
        <section className={panelCard}>
          <h2 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-2">
            <Bookmark className="w-4 h-4 text-primary" /> Saved
          </h2>
          {saved.length === 0 ? (
            <p className="text-xs text-muted-foreground py-1">Save topics you come back to and they'll be here.</p>
          ) : (
            <ul className="-mx-2">
              {saved.map((key) => topicByKey(key)).filter((t): t is Topic => !!t).map((t) => (
                <li key={t.key}>
                  <button onClick={() => open({ topic: t.key })}
                    className={`w-full text-left px-2 py-1.5 rounded-lg hover:bg-muted transition-colors ${openTopic?.key === t.key ? "bg-muted" : ""}`}>
                    <p className="text-sm font-medium text-foreground truncate">{t.module.title}</p>
                    <p className="text-xs text-muted-foreground truncate">{t.course.name} · {t.chapter.title}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={panelCard}>
          <h2 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-2">
            <CalendarPlus className="w-4 h-4 text-primary" /> Used in sessions
          </h2>
          {used.length === 0 ? (
            <p className="text-xs text-muted-foreground py-1">Open a topic and choose "Use in session".</p>
          ) : (
            <ul className="-mx-2">
              {used.slice(0, 6).map((u) => {
                const t = topicByKey(u.key);
                const d = u.key.startsWith("draft:") ? queries.find((q) => `draft:${q.id}` === u.key) : undefined;
                if (!t && !d) return null;
                return (
                  <li key={`${u.key}-${u.sessionId}`}>
                    <button onClick={() => open(t ? { topic: t.key } : { query: d!.id })}
                      className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-muted transition-colors">
                      <p className="text-sm font-medium text-foreground truncate">{t ? t.module.title : d!.promptText}</p>
                      <p className="text-xs text-muted-foreground truncate">{u.sessionLabel}</p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={panelCard}>
          <h2 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-2">
            <WandSparkles className="w-4 h-4 text-fuchsia-500 dark:text-fuchsia-400" /> Drafts
          </h2>
          {drafts.length === 0 ? (
            <p className="text-xs text-muted-foreground py-1">When the library has no good fit, you can draft practice questions.</p>
          ) : (
            <ul className="-mx-2">
              {drafts.slice(0, 6).map((q) => (
                <li key={q.id}>
                  <button onClick={() => open({ query: q.id })}
                    className={`w-full text-left px-2 py-1.5 rounded-lg hover:bg-muted transition-colors ${openDraft?.id === q.id ? "bg-muted" : ""}`}>
                    <p className="text-sm font-medium text-foreground line-clamp-1">{q.promptText}</p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                      <span className={`px-1.5 py-px rounded font-semibold text-[10px] ${draftStatus[q.decision].cls}`}>{draftStatus[q.decision].label}</span>
                      {q.createdAt}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <LibraryChat compact state={chat} setState={setChat} topics={topics}
          onOpen={(key) => open({ topic: key })} onDraft={draft}
          nameIn={(t) => rosterNameInPrompt(t, rosterNames)} />
      </aside>

      {/* Main column */}
      <div className="flex-1 min-w-0 flex flex-col gap-4 lg:px-12 lg:py-11">
        {openTopic || openDraft ? (
          <>
            <button onClick={() => open({})} className="self-start flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="w-4 h-4" /> Back to library
            </button>

            <article className="border border-border rounded-xl p-5 space-y-5">
              {/* Title, where it sits, and the actions */}
              <header className="flex items-start justify-between gap-4 flex-wrap">
                <div className="min-w-0 space-y-1.5">
                  {openTopic ? (
                    <>
                      <div className="flex items-center gap-1.5 flex-wrap text-sm text-muted-foreground">
                        <CourseTag course={openTopic.course.name} /> › {openTopic.chapter.title}
                      </div>
                      <h1 className="text-lg font-display font-bold text-foreground">{openTopic.module.title}</h1>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${diffCls[openTopic.chapter.difficulty]}`}>{openTopic.chapter.difficulty}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold bg-muted text-muted-foreground">Grade {openTopic.course.grade}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-muted-foreground flex items-center gap-1.5"><WandSparkles className="w-4 h-4 text-fuchsia-500 dark:text-fuchsia-400" /> Drafted practice questions</p>
                      <h1 className="text-lg font-display font-bold text-foreground">{openDraft!.promptText}</h1>
                      <span className={`inline-block text-[11px] px-2 py-0.5 rounded-full font-semibold ${draftStatus[openDraft!.decision].cls}`}>{draftStatus[openDraft!.decision].label}</span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {openTopic && (
                    <button onClick={() => toggleSaved(openTopic.key)} aria-pressed={saved.includes(openTopic.key)}
                      className="flex items-center gap-1.5 px-3 py-2 border border-border rounded-lg text-sm font-medium text-foreground hover:bg-muted transition-colors">
                      <Bookmark className={`w-4 h-4 ${saved.includes(openTopic.key) ? "fill-primary text-primary" : ""}`} />
                      {saved.includes(openTopic.key) ? "Saved" : "Save"}
                    </button>
                  )}
                  {(openTopic?.ready || openDraft) && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="flex items-center gap-1.5 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 transition-colors">
                          <CalendarPlus className="w-4 h-4" /> Use in session <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-72">
                        {upcoming.length === 0 && <p className="px-2 py-2 text-sm text-muted-foreground">No upcoming sessions.</p>}
                        {upcoming.map((s) => (
                          <DropdownMenuItem key={s.id} onSelect={() => addToSession(s)} className="flex-col items-start gap-0 focus:bg-muted focus:text-foreground cursor-pointer">
                            <span className="text-sm font-medium">{s.student}</span>
                            <span className="text-xs text-muted-foreground">{s.course} · {sessionWhen(s)}</span>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </header>

              {/* Draft: say plainly what it is and that it needs a look */}
              {openDraft && (
                <p className="flex items-start gap-2 text-sm text-muted-foreground border-l-2 border-fuchsia-400 dark:border-fuchsia-500 pl-3">
                  {openDraft.result.aiNote} Check the questions before using them live.
                </p>
              )}

              {openTopic && !openTopic.ready && (
                <div className="flex items-start justify-between gap-3 flex-wrap p-4 rounded-xl border border-dashed border-border">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-foreground">This topic hasn't been written yet. Program staff can see it's missing.</p>
                  </div>
                  <button onClick={() => draft(`${openTopic.module.title} (grade ${openTopic.course.grade})`)}
                    className="flex items-center gap-1.5 px-3 py-1.5 border border-border rounded-lg text-sm font-medium text-foreground hover:bg-muted transition-colors">
                    <WandSparkles className="w-4 h-4 text-fuchsia-500 dark:text-fuchsia-400" /> Draft practice questions
                  </button>
                </div>
              )}

              {openTopic?.module.description && (
                <p className="text-sm text-muted-foreground">{openTopic.module.description}</p>
              )}

              {openTopic?.ready && (
                <ModuleContentBody workspace={{
                  description: openTopic.module.description ?? "",
                  content: openTopic.module.content ?? [],
                  workedExample: openTopic.module.workedExample,
                  exercises: [],
                  diagram: openTopic.module.diagram,
                  isAuthored: true,
                }} />
              )}

              <PracticeList items={openTopic ? openTopic.module.exercises ?? [] : openDraft!.result.exercises} />

              {/* Secondary: tell program staff it didn't fit */}
              {openDraft?.decision !== "rejected" && (
                <footer className="border-t border-border pt-4">
                  {!rejecting ? (
                    <button onClick={() => setRejecting(true)} className="text-sm text-muted-foreground hover:text-foreground underline underline-offset-2">
                      Not a good fit?
                    </button>
                  ) : (
                    <div className="space-y-3">
                      <label htmlFor="fit-note" className="text-sm font-medium text-foreground">What was missing? <span className="text-muted-foreground font-normal">(optional)</span></label>
                      <textarea id="fit-note" value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} rows={2}
                        placeholder="e.g. too advanced for grade 6, needs more word problems"
                        className="w-full px-3 py-2 border border-border rounded-lg text-sm bg-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 resize-none" />
                      <div className="flex gap-2">
                        <button onClick={notAFit} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 transition-colors">Send</button>
                        <button onClick={() => setRejecting(false)} className="px-4 py-2 border border-border rounded-lg text-sm text-foreground hover:bg-muted transition-colors">Cancel</button>
                      </div>
                    </div>
                  )}
                </footer>
              )}
            </article>
          </>
        ) : (
          <>
            <div>
              <h1 className="text-lg font-display font-bold text-foreground">Curriculum library</h1>
              <p className="text-sm text-muted-foreground">{topics.length} topics across {courses.length} courses</p>
            </div>


            {/* Search and filters */}
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative flex-1 min-w-[14rem]">
                <span className="sr-only">Filter topics</span>
                <SearchIcon className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input type="search" value={text} onChange={(e) => setText(e.target.value)}
                  placeholder="Filter topics, e.g. exponents"
                  className="w-full appearance-none pl-9 pr-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
              </label>
              <FilterSelect label="Grade" value={grade} onChange={setGrade} allLabel="All grades" options={gradeOptions} />
              <FilterSelect label="Course" value={course} onChange={setCourse} allLabel="All courses" options={courseOptions} />
            </div>
            {flaggedName && (
              <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300 -mt-2">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                This looks like a student's name ("{flaggedName}"). Search by topic or grade instead.
              </p>
            )}

            {/* Topics, sortable and paged */}
            <LibraryTable rows={results} ranked={tokens.length > 0} saved={saved}
              onOpen={(key) => open({ topic: key })} onToggleSaved={toggleSaved}
              sorting={sorting} setSorting={setSorting} pagination={pagination} setPagination={setPagination} />
          </>
        )}
      </div>

      {toast && (
        <div role="status" className="fixed top-4 right-4 z-50 bg-foreground text-background text-sm font-medium px-4 py-2.5 rounded-xl shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

function PracticeList({ items }: { items: PracticeItem[] }) {
  if (!items.length) return null;
  return (
    <section>
      <h2 className="text-sm font-semibold text-foreground mb-3">Practice questions ({items.length})</h2>
      <ol className="space-y-3">
        {items.map((ex, i) => (
          <li key={i} className="flex gap-3 text-sm text-foreground">
            <span className="text-muted-foreground flex-shrink-0 w-5">{i + 1}.</span>
            <div className="flex-1 space-y-1.5">
              <p>{ex.prompt}</p>
              <details className="rounded-lg border border-border px-3 py-2">
                <summary className="text-xs font-medium text-muted-foreground cursor-pointer">Answer</summary>
                <p className="text-sm text-foreground leading-relaxed mt-1">{ex.answer}</p>
              </details>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
