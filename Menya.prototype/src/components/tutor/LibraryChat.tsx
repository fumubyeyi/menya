import { useEffect, useRef, useState } from "react";
import { AlertTriangle, BotMessageSquare, CheckCircle2, RotateCcw, SendHorizonal, WandSparkles } from "lucide-react";
import CourseTag from "../CourseTag";
import { diffCls, searchTokens, scoreAgainst } from "../../lib/constants";
import type { CurriculumChapter, CurriculumCourse, CurriculumModule, Difficulty } from "../../types";

export interface ChatTopic {
  key: string;
  course: CurriculumCourse;
  chapter: CurriculumChapter;
  module: CurriculumModule;
  ready: boolean;
  grades: number[];
}

export type ChatMsg =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; topicKeys: string[]; offerDraft?: string };

// What the conversation is about so far, so a follow-up like "easier" or
// "for grade 6" refines the last answer instead of starting over.
export interface ChatContext {
  tokens: string[];
  topicText: string;
  level?: Difficulty;
  grade?: number;
}

export interface ChatState {
  messages: ChatMsg[];
  context: ChatContext;
}

export const emptyChat: ChatState = { messages: [], context: { tokens: [], topicText: "" } };

// First/last name pieces of the tutor's own roster, to nudge a tutor away from
// typing a specific student's name into a search (no identifying data).
export function rosterNameInPrompt(prompt: string, rosterNames: string[]): string | undefined {
  const words = rosterNames.flatMap((n) => n.split(" ")).filter((w) => w.length > 2);
  return words.find((w) => new RegExp(`\\b${w}\\b`, "i").test(prompt));
}

export const STARTERS = [
  "Grade 6, struggling with exponents",
  "Warm-up on ratios for grade 6",
  "Harder practice on systems of equations",
];

const LEVELS: Difficulty[] = ["Beginner", "Intermediate", "Advanced"];
const EASIER = /\b(easier|simpler|basic|beginner|intro|warm[- ]?up|gentler)\b/i;
const HARDER = /\b(harder|challenge|challenging|advanced|extension|tougher)\b/i;
const MORE = /\b(more|extra)\s+(practice|questions|problems|exercises)\b/i;
const GRADE = /(\d{1,2})\s*(?:st|nd|rd|th)?[\s-]*grade|grade\s*(\d{1,2})/i;
// The grade phrase with its little connecting words, to cut from the topic.
const GRADE_PHRASE = /\b(?:(?:for|in|a|an)\s+)?(?:\d{1,2}\s*(?:st|nd|rd|th)?[\s-]*grade(?:rs?)?|grade\s*\d{1,2})\b/gi;

function topicLabel(text: string): string {
  return text.replace(GRADE_PHRASE, " ").replace(/\s+/g, " ").replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "").trim();
}
// Words that steer the answer rather than name a topic.
const STEER = new Set([
  "easier", "simpler", "basic", "beginner", "intro", "warm", "gentler", "harder", "challenge", "challenging",
  "advanced", "extension", "tougher", "more", "extra", "practice", "questions", "problems", "exercises",
  "grade", "grader", "graders", "level", "ones", "one", "something", "need", "needs", "student", "students",
  "show", "give", "find", "want", "please", "help", "struggling", "instead", "same", "topic",
]);

function topicWords(text: string): string[] {
  return searchTokens(text).filter((w) => !STEER.has(w) && !/^\d+(st|nd|rd|th)?$/.test(w));
}

function shift(level: Difficulty, by: number): Difficulty {
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, LEVELS.indexOf(level) + by))];
}

// Mock "assistant": keyword ranking over the library (no model in the
// prototype), steered by level and grade from the conversation.
export function answer(state: ChatState, text: string, topics: ChatTopic[]): ChatState {
  const words = topicWords(text);
  let ctx: ChatContext = { ...state.context };
  const easier = EASIER.test(text), harder = HARDER.test(text);
  const steered = easier || harder || MORE.test(text);
  // A new topic resets the level; steering words in it ("warm-up on…",
  // "harder practice on…") set it directly instead of shifting it.
  if (words.length) {
    ctx = {
      tokens: words, grade: ctx.grade,
      topicText: (steered ? words.join(" ") : topicLabel(text)) || words.join(" "),
      level: easier ? "Beginner" : harder ? "Advanced" : undefined,
    };
  }
  const g = text.match(GRADE);
  if (g) ctx.grade = Number(g[1] ?? g[2]);

  const rank = (c: ChatContext, byGrade = true) => topics
    .filter((t) => !byGrade || !c.grade || t.grades.includes(c.grade))
    .map((t) => ({
      t,
      score: 2 * scoreAgainst(c.tokens, t.module.title) +
        scoreAgainst(c.tokens, `${t.course.name} ${t.chapter.title} ${t.module.description ?? ""} ${(t.module.content ?? []).join(" ")}`),
    }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || Number(b.t.ready) - Number(a.t.ready))
    // Only topics close to the best one, so a stray shared word doesn't count.
    .filter((r, _i, arr) => r.score >= Math.max(2, arr[0].score * 0.5))
    .map((r) => r.t);

  const messages: ChatMsg[] = [...state.messages, { role: "user", text }];
  const reply = (r: Omit<Extract<ChatMsg, { role: "assistant" }>, "role">): ChatState =>
    ({ messages: [...messages, { role: "assistant", ...r }], context: ctx });

  if (!ctx.tokens.length) {
    return reply({ text: "What topic or learning gap are you planning for? For example: \"negative exponents, grade 7\".", topicKeys: [] });
  }

  const all = rank(ctx);
  const lastShown = [...state.messages].reverse().find((m): m is Extract<ChatMsg, { role: "assistant" }> => m.role === "assistant" && m.topicKeys.length > 0);
  const lastTop = topics.find((t) => t.key === lastShown?.topicKeys[0]);

  if (MORE.test(text)) {
    const top = lastTop ?? all[0];
    if (top) {
      const n = top.module.exercises?.length ?? 0;
      return reply({
        text: n
          ? `${top.module.title} already has ${n} practice question${n === 1 ? "" : "s"} in the library. Want extra ones? I can draft some for you to review.`
          : `${top.module.title} has no practice questions yet. I can draft some for you to review.`,
        topicKeys: [top.key], offerDraft: `${top.module.title}, extra practice`,
      });
    }
  }

  if ((easier || harder) && !words.length) {
    const from = ctx.level ?? lastTop?.chapter.difficulty ?? all[0]?.chapter.difficulty ?? "Intermediate";
    ctx.level = shift(from, easier ? -1 : 1);
    if (ctx.level === from) {
      return reply({ text: `These are already the ${easier ? "easiest" : "hardest"} topics on ${ctx.topicText}.`, topicKeys: all.filter((t) => t.chapter.difficulty === from).slice(0, 3).map((t) => t.key) });
    }
  }

  let found = ctx.level ? all.filter((t) => t.chapter.difficulty === ctx.level) : all;
  let levelNote = "";
  if (ctx.level && !found.length && all.length) {
    levelNote = ` There's nothing at ${ctx.level.toLowerCase()} level, so here's the closest.`;
    found = all;
  }
  const shown = found.slice(0, 3);
  const about = `"${ctx.topicText}"${ctx.level && !levelNote ? `, ${ctx.level.toLowerCase()} level` : ""}${ctx.grade ? `, grade ${ctx.grade}` : ""}`;

  if (!shown.length && ctx.grade) {
    const other = rank(ctx, false).slice(0, 3);
    if (other.length) {
      return reply({
        text: `Nothing on "${ctx.topicText}" for grade ${ctx.grade}, but the library has it for other grades. These might work, or I can draft questions for grade ${ctx.grade}.`,
        topicKeys: other.map((t) => t.key), offerDraft: `${ctx.topicText} (grade ${ctx.grade})`,
      });
    }
  }
  if (!shown.length) {
    return reply({
      text: `I couldn't find anything in the library on ${about}. I can draft practice questions for you to review, and program staff will see it's a gap.`,
      topicKeys: [], offerDraft: `${ctx.topicText}${ctx.grade ? ` (grade ${ctx.grade})` : ""}`,
    });
  }
  const unwritten = shown.filter((t) => !t.ready).length;
  return reply({
    text: `Here ${shown.length === 1 ? "is 1 topic" : `are ${shown.length} topics`} on ${about}.${levelNote}${unwritten ? ` ${unwritten === 1 ? "One isn't" : "Some aren't"} written yet.` : ""}`,
    topicKeys: shown.map((t) => t.key),
    offerDraft: unwritten === shown.length ? ctx.topicText : undefined,
  });
}

// The chat card: thread, quick follow-ups, and the composer.
export default function LibraryChat({ state, setState, topics, onOpen, onDraft, nameIn, compact = false }: {
  compact?: boolean;
  state: ChatState;
  setState: (s: ChatState) => void;
  topics: ChatTopic[];
  onOpen: (key: string) => void;
  onDraft: (prompt: string) => void;
  nameIn: (text: string) => string | undefined;
}) {
  const [text, setText] = useState("");
  const [thinking, setThinking] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);
  const flagged = nameIn(text);
  const { messages } = state;
  const last = messages[messages.length - 1];

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, thinking]);

  function send(msg: string) {
    if (!msg.trim() || nameIn(msg) || thinking) return;
    setText("");
    setState({ ...state, messages: [...messages, { role: "user", text: msg.trim() }] });
    setThinking(true);
    // A short pause so the answer reads as a reply, not an instant filter.
    setTimeout(() => { setState(answer(state, msg.trim(), topics)); setThinking(false); }, 450);
  }

  return (
    // In the side panel (compact) the card fills the panel's remaining height on
    // wide screens: the thread scrolls and the message box sits at the bottom.
    <section aria-label="Ask the library"
      className={`border border-border rounded-xl bg-card flex flex-col ${compact ? "lg:flex-1 lg:min-h-[20rem]" : ""}`}>
      <header className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2">
        <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <BotMessageSquare className="w-4 h-4 text-fuchsia-500 dark:text-fuchsia-400" /> Ask the library
        </h2>
        {messages.length > 0 && (
          <button onClick={() => setState(emptyChat)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <RotateCcw className="w-3.5 h-3.5" /> New chat
          </button>
        )}
      </header>

      {messages.length === 0 && (
        // Starter questions, filling the space until the first message.
        <div className="flex-1 flex flex-col justify-end gap-1.5 px-4 pb-2">
          <p className="text-xs text-muted-foreground mb-1">Try asking:</p>
          {STARTERS.map((q) => (
            <button key={q} onClick={() => send(q)}
              className="text-left px-3 py-2 rounded-lg border border-border text-sm text-foreground hover:bg-muted transition-colors">
              {q}
            </button>
          ))}
        </div>
      )}

      {messages.length > 0 && (
        <div ref={threadRef} aria-live="polite"
          className={`px-4 pb-2 space-y-3 overflow-y-auto ${compact ? "max-h-[26rem] lg:max-h-none lg:flex-1 lg:min-h-0 lg:basis-0" : "max-h-[26rem]"}`}>
          {messages.map((m, i) => m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <p className="max-w-[85%] px-3 py-2 rounded-2xl rounded-br-md bg-primary/10 text-sm text-foreground">{m.text}</p>
            </div>
          ) : (
            <div key={i} className="space-y-2 max-w-[95%]">
              <p className="text-sm text-foreground">{m.text}</p>
              {m.topicKeys.length > 0 && (
                <ul className="border border-border rounded-lg divide-y divide-border overflow-hidden">
                  {m.topicKeys.map((key) => topics.find((t) => t.key === key)).filter((t): t is ChatTopic => !!t).map((t) => (
                    <li key={t.key}>
                      <button onClick={() => onOpen(t.key)} className="w-full text-left px-3 py-2 hover:bg-muted/50 transition-colors flex items-center gap-3">
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-medium text-foreground truncate">{t.module.title}</span>
                          <span className="block text-xs text-muted-foreground truncate">{compact ? `${t.course.name} · ${t.chapter.difficulty}` : `${t.chapter.title} · Grade ${t.course.grade}`}</span>
                        </span>
                        <span className={compact ? "hidden" : "hidden sm:inline"}><CourseTag course={t.course.name} /></span>
                        <span className={`${compact ? "hidden" : "hidden sm:inline"} text-[11px] px-2 py-0.5 rounded-full font-semibold ${diffCls[t.chapter.difficulty]}`}>{t.chapter.difficulty}</span>
                        {t.ready
                          ? <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" aria-label="Ready" />
                          : <span className="text-[11px] text-muted-foreground whitespace-nowrap">Not written</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {m.offerDraft && (
                <button onClick={() => onDraft(m.offerDraft!)}
                  className="flex items-center gap-1.5 px-3 py-1.5 border border-border rounded-lg text-sm font-medium text-foreground hover:bg-muted transition-colors">
                  <WandSparkles className="w-4 h-4 text-fuchsia-500 dark:text-fuchsia-400" /> Draft practice questions
                </button>
              )}
            </div>
          ))}
          {thinking && <p className="text-sm text-muted-foreground animate-pulse">Searching the library…</p>}
        </div>
      )}

      {/* Quick follow-ups once there's an answer to refine */}
      {last?.role === "assistant" && last.topicKeys.length > 0 && !thinking && (
        <div className="flex flex-wrap gap-1.5 px-4 pb-2">
          {["Easier", "Harder", "More practice"].map((f) => (
            <button key={f} onClick={() => send(f)}
              className="px-2.5 py-1 rounded-full border border-border text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
              {f}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="px-4 pb-4 pt-1 space-y-2">
        <div className="flex items-center gap-2">
          <label htmlFor="library-chat" className="sr-only">Ask the library</label>
          <input id="library-chat" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off"
            aria-describedby="library-chat-help"
            placeholder={messages.length ? "Follow up, e.g. \"for grade 6\" or \"harder\"" : compact ? "e.g. grade 7, negative exponents" : "e.g. 7th grader mixing up signs with negative exponents"}
            className="flex-1 min-w-0 px-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
          <button type="submit" disabled={!text.trim() || !!flagged || thinking} aria-label="Send"
            className="p-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed transition-colors">
            <SendHorizonal className="w-4 h-4" />
          </button>
        </div>
        {flagged ? (
          <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
            This looks like a student's name ("{flagged}"). Describe the grade and topic instead.
          </p>
        ) : messages.length === 0 && (
          <p id="library-chat-help" className="text-xs text-muted-foreground">Describe the grade and the topic or gap, not the student's name.</p>
        )}
      </form>
    </section>
  );
}
