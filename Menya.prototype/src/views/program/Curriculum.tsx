import { useEffect, useMemo, useState } from "react";
import { PlusCircle, Plus, BookOpen, ChevronRight, Upload, Wand2, Search } from "lucide-react";
import AddCourseModal from "../../components/AddCourseModal";
import ImportCurriculumModal from "../../components/ImportCurriculumModal";
import BootstrapCurriculumModal from "../../components/BootstrapCurriculumModal";
import AddChapterModal from "../../components/AddChapterModal";
import AddModuleModal from "../../components/AddModuleModal";
import ChapterModulesModal from "../../components/ChapterModulesModal";
import EditModuleModal from "../../components/EditModuleModal";
import EditChapterTestModal from "../../components/EditChapterTestModal";
import { Carousel, CarouselContent, CarouselItem, CarouselPrevious, CarouselNext, type CarouselApi } from "../../app/components/ui/carousel";
import { useCurriculum } from "../../context/CurriculumContext";
import { useAuth } from "../../context/AuthContext";
import { diffCls, chapterContentGaps, courseContentGaps } from "../../lib/constants";
import type { CurriculumCourse, CurriculumChapter } from "../../types";
import FilterSelect from "../../components/FilterSelect";
import { SearchBox, Toolbar } from "../../components/SortableTable";

const VISIBLE_MODULES = 5;

const CONTENT_OPTIONS = [
  { value: "gaps",     label: "Needs content"  },
  { value: "complete", label: "Fully authored" },
];

const pill = "text-[11px] px-2 py-0.5 rounded-full font-semibold whitespace-nowrap";
const gapsCls = "text-amber-700 bg-amber-50 dark:text-amber-200 dark:bg-amber-900/40";
const doneCls = "text-emerald-700 bg-emerald-50 dark:text-emerald-200 dark:bg-emerald-900/40";

const ARROW_RESET = "!static !translate-x-0 !translate-y-0 !top-auto !bottom-auto !left-auto !right-auto";
// The outline button's dark style (bg/border from --input) all but vanishes
// on this page, so the arrows use the card and border tokens in both modes,
// and fill with the primary colour on hover.
const ARROW_LOOK = "bg-card border-border text-foreground hover:bg-primary hover:border-primary hover:text-primary-foreground dark:bg-card dark:border-border dark:hover:bg-primary dark:hover:border-primary";

export default function Curriculum() {
  const { user } = useAuth();
  const isAdmin = !!user?.isAdmin;
  const { courses, addCourse, importChapters, addChapter, addModule, updateModule, updateChapterTest } = useCurriculum();
  const [query, setQuery] = useState("");
  // "" = all, as FilterSelect uses.
  const [gradeFilter, setGradeFilter] = useState("");
  const [contentFilter, setContentFilter] = useState("");
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(0);
  const [showAddCourse, setShowAddCourse] = useState(false);
  const [showImportCourse, setShowImportCourse] = useState(false);
  const [showBootstrapCourse, setShowBootstrapCourse] = useState(false);
  const [importChaptersFor, setImportChaptersFor] = useState<CurriculumCourse | null>(null);
  const [addChapterFor, setAddChapterFor] = useState<CurriculumCourse | null>(null);
  const [addModuleFor, setAddModuleFor] = useState<{ course: CurriculumCourse; chapter: CurriculumChapter } | null>(null);
  const [viewModulesFor, setViewModulesFor] = useState<{ course: CurriculumCourse; chapter: CurriculumChapter } | null>(null);
  const [editModuleFor, setEditModuleFor] = useState<{ course: CurriculumCourse; chapter: CurriculumChapter; moduleIndex: number } | null>(null);
  const [editTestFor, setEditTestFor] = useState<{ course: CurriculumCourse; chapter: CurriculumChapter } | null>(null);

  const gradeOptions = useMemo(
    () => Array.from(new Set(courses.map((c) => c.grade))).sort(),
    [courses]
  );

  // Search spans course names, chapter titles, and module titles — a course
  // stays in the carousel if the query hits anywhere inside it.
  const q = query.trim().toLowerCase();
  const courseMatchesQuery = (course: CurriculumCourse) => {
    if (!q) return true;
    if (course.name.toLowerCase().includes(q)) return true;
    return course.chapters.some(
      (ch) => ch.title.toLowerCase().includes(q) || ch.modules.some((m) => m.title.toLowerCase().includes(q))
    );
  };

  const filteredCourses = courses.filter((course) => {
    if (gradeFilter && course.grade !== gradeFilter) return false;
    const gaps = courseContentGaps(course);
    if (contentFilter === "gaps" && gaps === 0) return false;
    if (contentFilter === "complete" && gaps > 0) return false;
    return courseMatchesQuery(course);
  });

  const filtersActive = q !== "" || gradeFilter !== "" || contentFilter !== "";
  // Remount the carousel whenever the visible set changes so embla re-inits cleanly.
  const carouselKey = filteredCourses.map((c) => c.id).join(",");

  useEffect(() => {
    if (!api) return;
    setCurrent(api.selectedScrollSnap());
    const onSelect = () => setCurrent(api.selectedScrollSnap());
    api.on("select", onSelect);
    api.on("reInit", onSelect);
    return () => { api.off("select", onSelect); };
  }, [api]);

  // Keep the "see all" modal's chapter data in sync as modules get added/edited.
  const liveViewModulesFor = viewModulesFor
    ? { course: viewModulesFor.course, chapter: courses.find((c) => c.id === viewModulesFor.course.id)?.chapters.find((ch) => ch.id === viewModulesFor.chapter.id) ?? viewModulesFor.chapter }
    : null;

  const liveEditModuleFor = editModuleFor
    ? {
        course: editModuleFor.course,
        chapter: courses.find((c) => c.id === editModuleFor.course.id)?.chapters.find((ch) => ch.id === editModuleFor.chapter.id) ?? editModuleFor.chapter,
        moduleIndex: editModuleFor.moduleIndex,
      }
    : null;

  const liveEditTestFor = editTestFor
    ? { course: editTestFor.course, chapter: courses.find((c) => c.id === editTestFor.course.id)?.chapters.find((ch) => ch.id === editTestFor.chapter.id) ?? editTestFor.chapter }
    : null;

  return (
    <div className="p-6 space-y-5 max-w-screen-xl mx-auto">
      {/* Search, filters and (for admins) the add buttons */}
      <Toolbar>
        <SearchBox label="Search curriculum" placeholder="Search courses, chapters, modules" value={query} onChange={setQuery} />
        <FilterSelect label="Grade" value={gradeFilter} onChange={setGradeFilter} allLabel="All grades"
          options={gradeOptions.map((g) => ({ value: String(g), label: `Grade ${g}` }))} />
        <FilterSelect label="Content" value={contentFilter} onChange={setContentFilter} allLabel="All content" options={CONTENT_OPTIONS} />
        {isAdmin && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button onClick={() => setShowImportCourse(true)} className="flex items-center gap-1.5 border border-border text-foreground text-sm font-medium px-3.5 py-2 rounded-lg hover:bg-muted transition-colors">
              <Upload className="w-4 h-4" /> Import
            </button>
            <button onClick={() => setShowBootstrapCourse(true)} className="flex items-center gap-1.5 border border-border text-foreground text-sm font-medium px-3.5 py-2 rounded-lg hover:bg-muted transition-colors">
              <Wand2 className="w-4 h-4" /> Bootstrap with AI
            </button>
            <button onClick={() => setShowAddCourse(true)} className="flex items-center gap-2 bg-primary text-primary-foreground text-sm font-semibold px-3.5 py-2 rounded-lg hover:bg-primary/90 transition-colors">
              <PlusCircle className="w-4 h-4" /> Add course
            </button>
          </div>
        )}
      </Toolbar>

      {/* Course carousel */}
      {courses.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground gap-2">
          <BookOpen className="w-8 h-8 opacity-40" />
          <p className="text-sm">No courses yet.</p>
        </div>
      ) : filteredCourses.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground gap-2">
          <Search className="w-8 h-8 opacity-40" />
          <p className="text-sm">No courses match your search or filters.</p>
        </div>
      ) : (
        <Carousel key={carouselKey} setApi={setApi} opts={{ align: "start" }} className="space-y-3">
          {/* Carousel nav */}
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              {filtersActive && `${filteredCourses.length} of ${courses.length} courses · `}
              Course {Math.min(current, filteredCourses.length - 1) + 1} / {filteredCourses.length}
            </p>
            <div className="flex items-center gap-1.5">
              <CarouselPrevious className={`${ARROW_RESET} ${ARROW_LOOK} size-8`} />
              <CarouselNext className={`${ARROW_RESET} ${ARROW_LOOK} size-8`} />
            </div>
          </div>

          <CarouselContent>
            {filteredCourses.map((course) => {
              const courseGaps = courseContentGaps(course);
              const moduleCount = course.chapters.reduce((s, ch) => s + ch.modules.length, 0);
              return (
                <CarouselItem key={course.id} className="basis-full">
                  <div className="bg-card border border-border rounded-xl p-4 space-y-4">
                    {/* Course header */}
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-base font-semibold text-foreground truncate">{course.name}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-md font-mono bg-muted text-muted-foreground flex-shrink-0">Grade {course.grade}</span>
                        <span className="hidden sm:inline text-xs text-muted-foreground flex-shrink-0">
                          {course.chapters.length} chapters · {moduleCount} modules
                        </span>
                        {courseGaps > 0 && (
                          <span className={`${pill} ${gapsCls} flex-shrink-0`}>{courseGaps} incomplete</span>
                        )}
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <button onClick={() => setImportChaptersFor(course)} className="flex items-center gap-1.5 border border-border text-foreground text-xs font-medium px-3 py-1.5 rounded-lg hover:bg-muted transition-colors">
                            <Upload className="w-3.5 h-3.5" />
                            <span className="hidden lg:inline">Import Curriculum</span>
                          </button>
                          <button onClick={() => setAddChapterFor(course)} className="flex items-center gap-1.5 border border-border text-foreground text-xs font-medium px-3 py-1.5 rounded-lg hover:bg-muted transition-colors">
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span className="hidden lg:inline">Add Chapter</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Chapters */}
                    {course.chapters.length === 0 ? (
                      <div className="text-sm text-muted-foreground py-6 px-4 border border-dashed border-border rounded-xl text-center">
                        No chapters yet — add the first one.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                        {course.chapters.map((chapter) => {
                          const visibleModules = chapter.modules.slice(0, VISIBLE_MODULES);
                          const remaining = chapter.modules.length - visibleModules.length;
                          const gaps = chapterContentGaps(chapter);
                          return (
                            <div key={chapter.id} className="bg-background border border-border rounded-xl flex flex-col hover:border-primary/30 transition-colors">
                              {/* Title, then difficulty and what's left to author */}
                              <div className="px-4 pt-4 pb-3 space-y-2">
                                <h3 className="text-sm font-semibold text-foreground leading-snug">{chapter.title}</h3>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className={`${pill} ${diffCls[chapter.difficulty]}`}>{chapter.difficulty}</span>
                                  <span className={`${pill} ${gaps > 0 ? gapsCls : doneCls}`}>{gaps > 0 ? `${gaps} incomplete` : "Complete"}</span>
                                </div>
                              </div>

                              {/* The first few modules */}
                              <div className="flex-1 px-4 pb-3">
                                {chapter.modules.length === 0 ? (
                                  <p className="text-xs text-muted-foreground">No modules yet.</p>
                                ) : (
                                  <ol className="space-y-1.5 border-t border-border pt-3">
                                    {visibleModules.map((m, i) => (
                                      <li key={i} className="flex items-baseline gap-2 text-xs text-foreground">
                                        <span className="w-4 flex-shrink-0 font-mono text-muted-foreground">{i + 1}</span>
                                        <span className="truncate">{m.title}</span>
                                      </li>
                                    ))}
                                    {remaining > 0 && <li className="pl-6 text-xs text-muted-foreground">+{remaining} more</li>}
                                  </ol>
                                )}
                              </div>

                              {/* The chapter's actions (the numbered list shows the count) */}
                              <div className="flex items-center justify-end gap-2 px-4 py-2.5 border-t border-border">
                                <div className="flex items-center gap-3">
                                  {isAdmin && (
                                    <button onClick={() => setAddModuleFor({ course, chapter })}
                                      className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline whitespace-nowrap">
                                      <Plus className="w-3 h-3" aria-hidden />Add module
                                    </button>
                                  )}
                                  {chapter.modules.length > 0 && (
                                    <button onClick={() => setViewModulesFor({ course, chapter })}
                                      aria-label={`${isAdmin ? "Manage" : "View"} ${chapter.title} modules`}
                                      className="flex items-center gap-0.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-primary border border-primary/40 hover:bg-primary/5 transition-colors">
                                      {isAdmin ? "Manage" : "View"} <ChevronRight className="w-3 h-3" aria-hidden />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </CarouselItem>
              );
            })}
          </CarouselContent>
        </Carousel>
      )}

      {showAddCourse && <AddCourseModal onClose={() => setShowAddCourse(false)} onAdd={addCourse} />}
      {showImportCourse && <ImportCurriculumModal onClose={() => setShowImportCourse(false)} onAdd={addCourse} onImportChapters={importChapters} />}
      {showBootstrapCourse && <BootstrapCurriculumModal onClose={() => setShowBootstrapCourse(false)} onAdd={addCourse} />}
      {importChaptersFor && (
        <ImportCurriculumModal course={importChaptersFor} onClose={() => setImportChaptersFor(null)} onAdd={addCourse} onImportChapters={importChapters} />
      )}
      {addChapterFor && (
        <AddChapterModal course={addChapterFor} onClose={() => setAddChapterFor(null)}
          onAdd={(title, difficulty) => addChapter(addChapterFor.id, title, difficulty)} />
      )}
      {addModuleFor && (
        <AddModuleModal chapter={addModuleFor.chapter} onClose={() => setAddModuleFor(null)}
          onAdd={(title) => addModule(addModuleFor.course.id, addModuleFor.chapter.id, title)} />
      )}
      {liveViewModulesFor && (
        <ChapterModulesModal course={liveViewModulesFor.course.name} chapter={liveViewModulesFor.chapter}
          isAdmin={isAdmin}
          onClose={() => setViewModulesFor(null)}
          onAddModule={(title) => addModule(liveViewModulesFor.course.id, liveViewModulesFor.chapter.id, title)}
          onEditModule={(moduleIndex) => setEditModuleFor({ course: liveViewModulesFor.course, chapter: liveViewModulesFor.chapter, moduleIndex })}
          onEditTest={() => setEditTestFor({ course: liveViewModulesFor.course, chapter: liveViewModulesFor.chapter })} />
      )}
      {liveEditModuleFor && liveEditModuleFor.chapter.modules[liveEditModuleFor.moduleIndex] && (
        <EditModuleModal
          course={liveEditModuleFor.course.name}
          chapter={liveEditModuleFor.chapter}
          module={liveEditModuleFor.chapter.modules[liveEditModuleFor.moduleIndex]}
          onClose={() => setEditModuleFor(null)}
          onSave={(patch) => updateModule(liveEditModuleFor.course.id, liveEditModuleFor.chapter.id, liveEditModuleFor.moduleIndex, patch)}
        />
      )}
      {liveEditTestFor && (
        <EditChapterTestModal
          course={liveEditTestFor.course.name}
          chapter={liveEditTestFor.chapter}
          onClose={() => setEditTestFor(null)}
          onSave={(test) => updateChapterTest(liveEditTestFor.course.id, liveEditTestFor.chapter.id, test)}
        />
      )}
    </div>
  );
}
