import { useState, useEffect } from "react";
import { X, Calendar, CheckCircle2, ChevronLeft, ChevronRight, MapPin, Video } from "lucide-react";
import { students, getTutorStudents, getTutorSessionCount } from "../data";
import { ALL_COURSES, courseColor, formatSessionTime, scoreTutorMatch } from "../lib/constants";
import { useSessions } from "../context/SessionsContext";
import { useTutors } from "../context/TutorsContext";
import Avatar from "./Avatar";
import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from "../app/components/ui/carousel";
import type { SessionType } from "../types";

interface Props {
  onClose: () => void;
  defaultStudent?: string;
  defaultType?: SessionType;
}

export default function ScheduleModal({ onClose, defaultStudent, defaultType }: Props) {
  const { addSession } = useSessions();
  const { tutors } = useTutors();
  const isCheckIn = defaultType === "check-in";
  const [form, setForm] = useState({ student: defaultStudent ?? "", tutor: "", course: "", date: "", time: "", duration: "60", notes: "", location: "virtual" as "virtual" | "in-person" });
  const [submitted, setSubmitted] = useState(false);

  const studentRecord = students.find((s) => s.name === form.student);
  const studentCourses = studentRecord?.courses ?? [];
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const matchScore = (t: typeof tutors[0]) => scoreTutorMatch(t, form.course, studentRecord?.grade);
  const sortedTutors = [...tutors].sort((a, b) => matchScore(b) - matchScore(a));
  const selectedTutor = form.tutor ? tutors.find((t) => t.id === Number(form.tutor)) : undefined;
  const selectedTutorName = selectedTutor ? `${selectedTutor.firstName} ${selectedTutor.lastName}` : "";

  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(0);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);

  useEffect(() => {
    if (!api) return;
    const onSelect = () => {
      setCurrent(api.selectedScrollSnap());
      setCanScrollPrev(api.canScrollPrev());
      setCanScrollNext(api.canScrollNext());
    };
    onSelect();
    api.on("select", onSelect);
    api.on("reInit", onSelect);
    return () => {
      api.off("select", onSelect);
      api.off("reInit", onSelect);
    };
  }, [api]);

  useEffect(() => {
    api?.scrollTo(0);
  }, [form.course, api]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const { time, clock } = formatSessionTime(form.date, form.time);
    addSession({
      student: form.student,
      tutorId: Number(form.tutor),
      course: form.course,
      time,
      clock,
      // The real date, so Schedule can place it in the right week (the
      // time/clock labels above are for display only).
      date: form.date,
      duration: Number(form.duration),
      status: "scheduled",
      type: defaultType ?? "tutoring",
      location: form.location,
      ...(form.location === "virtual" ? { meetingId: "add_real_meeting_id", password: "add_real_passcode" } : {}),
    });
    setSubmitted(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative bg-card rounded-2xl border border-border shadow-2xl w-full max-w-lg flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-6 py-5 border-b border-border flex-shrink-0">
          <div>
            <h2 className="font-display font-semibold text-foreground text-lg leading-none">{isCheckIn ? "Schedule Check-in" : "Schedule Session"}</h2>
            <p className="text-[11px] font-mono text-muted-foreground mt-1">
              {defaultStudent
                ? isCheckIn ? `Check-in for ${defaultStudent}` : `Booking for ${defaultStudent}`
                : "Book a new tutoring session"}
            </p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 py-12 px-6 text-center">
            <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold text-foreground text-base">Session Scheduled</h3>
              <p className="text-sm text-muted-foreground mt-1">{form.student} · {form.course} · {form.date} at {form.time}</p>
              <p className="text-xs font-mono text-muted-foreground mt-0.5">{selectedTutorName} · {form.duration}m</p>
            </div>
            <div className="flex gap-3 mt-2">
              <button onClick={() => setSubmitted(false)} className="px-4 py-2 border border-border rounded-lg text-sm text-foreground hover:bg-muted transition-colors">Add Another</button>
              <button onClick={onClose} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 transition-colors">Done</button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 scrollbar-hide">
              {defaultStudent ? (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Student</span>
                  <div className="flex items-center gap-3 px-3 py-2.5 bg-muted/40 border border-border rounded-lg">
                    <Avatar name={defaultStudent} size={7} />
                    <span className="text-sm font-medium text-foreground">{defaultStudent}</span>
                    {studentRecord && <span className="ml-auto text-[10px] font-mono text-muted-foreground">Grade {studentRecord.grade}</span>}
                  </div>
                </div>
              ) : (
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Student *</span>
                  <select required value={form.student} onChange={(e) => set("student", e.target.value)}
                    className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 cursor-pointer">
                    <option value="">Select student</option>
                    {students.map((s) => <option key={s.id}>{s.name}</option>)}
                  </select>
                </label>
              )}

              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Course *</span>
                {studentCourses.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      {studentCourses.map((s) => (
                        <button key={s} type="button" onClick={() => set("course", s)}
                          className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${form.course === s ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-foreground hover:bg-muted"}`}>
                          {s}
                        </button>
                      ))}
                    </div>
                    <select value={form.course} onChange={(e) => set("course", e.target.value)}
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 cursor-pointer">
                      <option value="">Or pick another course…</option>
                      {ALL_COURSES.filter((s) => !studentCourses.includes(s)).map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                ) : (
                  <select required value={form.course} onChange={(e) => set("course", e.target.value)}
                    className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 cursor-pointer">
                    <option value="">Select course</option>
                    {ALL_COURSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Select Tutor *</span>
                  <div className="flex items-center gap-2">
                    {form.course && <span className="text-[10px] font-mono text-primary">Sorted by best match</span>}
                    <span className="text-[10px] font-mono text-muted-foreground">{current + 1} / {sortedTutors.length}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => api?.scrollPrev()} disabled={!canScrollPrev} aria-label="Previous tutor"
                    className="w-8 h-8 flex-shrink-0 rounded-full border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30 disabled:pointer-events-none transition-colors">
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <Carousel setApi={setApi} className="flex-1 min-w-0">
                    <CarouselContent>
                      {sortedTutors.map((t) => {
                        const score = matchScore(t);
                        const sel = form.tutor === String(t.id);
                        return (
                          <CarouselItem key={t.id}>
                            <button type="button" onClick={() => set("tutor", String(t.id))}
                              className={`w-full flex flex-col gap-3 px-4 py-4 rounded-xl border text-left transition-all ${sel ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "border-border bg-background hover:border-primary/30 hover:bg-muted/30"}`}>
                              <div className="flex items-center gap-3">
                                <Avatar name={`${t.firstName} ${t.lastName}`} size={10} />
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-semibold text-foreground">{t.firstName} {t.lastName}</p>
                                  <div className="flex flex-wrap gap-1 mt-0.5">
                                    {t.courses.map((s) => (
                                      <span key={s} className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${s === form.course ? "bg-primary/15 text-primary font-semibold" : studentCourses.includes(s) ? "bg-emerald-50 text-emerald-700" : "bg-muted text-muted-foreground"}`}>{s}</span>
                                    ))}
                                  </div>
                                </div>
                                {sel && <CheckCircle2 className="w-5 h-5 text-primary flex-shrink-0" />}
                              </div>
                              <p className="text-xs text-muted-foreground leading-snug">{t.description}</p>
                              <div className="flex items-center gap-2 flex-wrap">
                                {score === 3 && <span className="text-[10px] font-mono text-primary bg-primary/10 px-1.5 py-0.5 rounded">Best match · course + grade</span>}
                                {score === 2 && <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">Course match</span>}
                                {score === 1 && <span className="text-[10px] font-mono text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">Grade match</span>}
                                <span className="text-[10px] font-mono text-muted-foreground ml-auto">{getTutorStudents(t.id).length} students · {getTutorSessionCount(t.id)} sessions</span>
                              </div>
                            </button>
                          </CarouselItem>
                        );
                      })}
                    </CarouselContent>
                  </Carousel>

                  <button type="button" onClick={() => api?.scrollNext()} disabled={!canScrollNext} aria-label="Next tutor"
                    className="w-8 h-8 flex-shrink-0 rounded-full border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-30 disabled:pointer-events-none transition-colors">
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-center gap-1.5 pt-1">
                  {sortedTutors.map((t, i) => (
                    <button key={t.id} type="button" onClick={() => api?.scrollTo(i)} aria-label={`Go to ${t.firstName} ${t.lastName}`}
                      className={`h-1.5 rounded-full transition-all ${i === current ? "w-5 bg-primary" : "w-1.5 bg-border hover:bg-muted-foreground/40"}`} />
                  ))}
                </div>

                {!form.tutor && <input type="text" required value={form.tutor} className="sr-only" readOnly tabIndex={-1} />}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Date *</span>
                  <input required type="date" value={form.date} onChange={(e) => set("date", e.target.value)}
                    className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Time *</span>
                  <input required type="time" value={form.time} onChange={(e) => set("time", e.target.value)}
                    className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
                </label>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Location</span>
                <div className="flex gap-2">
                  {([["virtual", "Virtual", Video], ["in-person", "In-Person", MapPin]] as const).map(([value, label, Icon]) => (
                    <button key={value} type="button" onClick={() => set("location", value)}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-mono font-medium border transition-colors ${form.location === value ? "bg-primary text-primary-foreground border-primary" : "bg-background border-border text-foreground hover:bg-muted"}`}>
                      <Icon className="w-3.5 h-3.5" />{label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Duration</span>
                <div className="flex gap-2">
                  {["30","45","60","90"].map((d) => (
                    <button key={d} type="button" onClick={() => set("duration", d)}
                      className={`flex-1 py-2 rounded-lg text-sm font-mono font-medium border transition-colors ${form.duration === d ? "bg-primary text-primary-foreground border-primary" : "bg-background border-border text-foreground hover:bg-muted"}`}>
                      {d}m
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">Notes</span>
                <textarea value={form.notes} onChange={(e) => set("notes", e.target.value)}
                  placeholder="Focus areas, materials needed, special instructions…" rows={2}
                  className="px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 resize-none" />
              </label>
            </div>
            <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-border flex-shrink-0">
              <button type="button" onClick={onClose} className="px-4 py-2.5 border border-border rounded-lg text-sm text-foreground hover:bg-muted transition-colors font-medium">Cancel</button>
              <button type="submit" className="px-5 py-2.5 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 active:scale-[0.98] transition-all flex items-center gap-2">
                <Calendar className="w-4 h-4" />Confirm Session
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
