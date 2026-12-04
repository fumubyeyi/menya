import { useMemo } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Bookmark, CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import {
  createColumnHelper, flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type PaginationState, type SortingState,
} from "@tanstack/react-table";
import CourseTag from "../CourseTag";
import { diffCls } from "../../lib/constants";
import type { ChatTopic } from "./LibraryChat";

export interface LibraryRow {
  topic: ChatTopic;
  hits: string[];
}

const LEVEL_RANK = { Beginner: 0, Intermediate: 1, Advanced: 2 } as const;
const PAGE_SIZE = 10;
const col = createColumnHelper<LibraryRow>();

// The library as one table (TanStack Table, same look as My Students): click
// a heading to sort, a third click goes back to the default order (library
// order, or best match first while filtering by words). 10 topics a page.
export const LIBRARY_PAGE_SIZE = PAGE_SIZE;

// Sort and page are held by the page, so opening a topic and coming back
// lands on the same page.
export default function LibraryTable({ rows, ranked, saved, onOpen, onToggleSaved, sorting, setSorting, pagination, setPagination }: {
  sorting: SortingState;
  setSorting: (s: SortingState) => void;
  pagination: PaginationState;
  setPagination: (p: PaginationState) => void;
  rows: LibraryRow[];
  ranked: boolean;
  saved: string[];
  onOpen: (key: string) => void;
  onToggleSaved: (key: string) => void;
}) {
  const columns = useMemo(() => [
    col.accessor((r) => r.topic.module.title, { id: "topic", header: "Topic" }),
    col.accessor((r) => r.topic.course.id, { id: "course", header: "Course" }),
    col.accessor((r) => LEVEL_RANK[r.topic.chapter.difficulty], { id: "level", header: "Level" }),
    col.accessor((r) => (r.topic.ready ? 0 : 1), { id: "content", header: "Content" }),
    col.display({ id: "save", header: () => <span className="sr-only">Save</span>, enableSorting: false }),
  ], []);

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, pagination },
    onSortingChange: (u) => {
      setSorting(typeof u === "function" ? u(sorting) : u);
      setPagination({ ...pagination, pageIndex: 0 });
    },
    onPaginationChange: (u) => setPagination(typeof u === "function" ? u(pagination) : u),
    autoResetPageIndex: false,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    sortDescFirst: false,
  });

  const total = rows.length;
  const { pageIndex } = table.getState().pagination;
  const from = total === 0 ? 0 : pageIndex * PAGE_SIZE + 1;
  const to = Math.min(total, (pageIndex + 1) * PAGE_SIZE);
  // Which columns hide on narrow screens; their info folds under the title.
  const hide: Record<string, string> = { course: "hidden sm:table-cell", level: "hidden md:table-cell", content: "hidden sm:table-cell" };

  return (
    <div className="space-y-3">
      <div className="border border-border rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wide border-b border-border bg-muted/40">
                {hg.headers.map((h) => {
                  const cls = `px-4 py-2.5 font-semibold ${hide[h.id] ?? ""} ${h.id === "save" ? "w-10 px-2" : ""}`;
                  if (!h.column.getCanSort()) {
                    return <th key={h.id} scope="col" className={cls}>{flexRender(h.column.columnDef.header, h.getContext())}</th>;
                  }
                  const sorted = h.column.getIsSorted();
                  const Icon = !sorted ? ArrowUpDown : sorted === "asc" ? ArrowUp : ArrowDown;
                  return (
                    <th key={h.id} scope="col" className={cls} aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : "none"}>
                      <button type="button" onClick={h.column.getToggleSortingHandler()}
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide hover:text-foreground transition-colors ${sorted ? "text-foreground" : ""}`}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        <Icon className={`w-3 h-3 ${sorted ? "" : "opacity-40"}`} aria-hidden />
                      </button>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {total === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">No topics match.</td></tr>
            )}
            {table.getRowModel().rows.map((row) => {
              const { topic: t, hits } = row.original;
              const best = ranked && sorting.length === 0 && row.index === 0;
              return (
                <tr key={t.key} onClick={() => onOpen(t.key)}
                  className="h-12 align-middle border-b border-border last:border-0 hover:bg-muted/40 cursor-pointer transition-colors">
                  <td className="px-4 py-2">
                    <button onClick={(e) => { e.stopPropagation(); onOpen(t.key); }}
                      className="text-left text-sm font-medium text-foreground hover:text-primary">
                      {t.module.title}
                    </button>
                    {best && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded font-semibold bg-primary/10 text-primary align-middle">Best match</span>}
                    <p className="text-xs text-muted-foreground">
                      <span className="sm:hidden">{t.course.name} · </span>{t.chapter.title}
                      {hits.length > 0 && <> · matches {hits.join(", ")}</>}
                    </p>
                  </td>
                  <td className={`px-4 py-2 whitespace-nowrap ${hide.course}`}><CourseTag course={t.course.name} /></td>
                  <td className={`px-4 py-2 ${hide.level}`}>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${diffCls[t.chapter.difficulty]}`}>{t.chapter.difficulty}</span>
                  </td>
                  <td className={`px-4 py-2 whitespace-nowrap ${hide.content}`}>
                    {t.ready
                      ? <span className="flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="w-3.5 h-3.5" /> Ready</span>
                      : <span className="text-xs text-muted-foreground">Not written yet</span>}
                  </td>
                  <td className="px-2 py-2 text-right">
                    <button onClick={(e) => { e.stopPropagation(); onToggleSaved(t.key); }}
                      aria-label={saved.includes(t.key) ? `Unsave ${t.module.title}` : `Save ${t.module.title}`}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted transition-colors">
                      <Bookmark className={`w-4 h-4 ${saved.includes(t.key) ? "fill-primary text-primary" : ""}`} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Paging */}
      {total > PAGE_SIZE && (
        <nav aria-label="Library pages" className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
          <span>{from}–{to} of {total}</span>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Previous page"
              className="p-1.5 rounded-lg border border-border text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
              <ChevronLeft className="w-4 h-4" />
            </button>
            {Array.from({ length: table.getPageCount() }, (_, i) => (
              <button key={i} type="button" onClick={() => table.setPageIndex(i)} aria-current={i === pageIndex ? "page" : undefined}
                className={`hidden sm:inline-flex min-w-[2rem] justify-center px-2 py-1 rounded-lg text-sm font-medium transition-colors ${i === pageIndex ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted"}`}>
                {i + 1}
              </button>
            ))}
            <span className="sm:hidden px-2">Page {pageIndex + 1} of {table.getPageCount()}</span>
            <button type="button" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Next page"
              className="p-1.5 rounded-lg border border-border text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
