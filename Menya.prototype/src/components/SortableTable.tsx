import { Fragment, useId, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Pencil, Search, Trash2 } from "lucide-react";
import { flexRender, type Row, type Table } from "@tanstack/react-table";
import { Link } from "react-router";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../app/components/ui/select";

// A row's Actions cell: an Open link to the record's page, then Edit and
// Delete icon buttons. Clicks stop here so they don't also trigger the row's
// own click. `name` labels them for screen readers ("Edit Ada Lovelace").
export function RowActions({ name, openTo, onEdit, onDelete }: { name: string; openTo: string; onEdit: () => void; onDelete: () => void }) {
  const stop = (fn: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); fn(); };
  // Coloured so they stand out: Edit in the primary colour, Delete in red.
  const btn = "w-8 h-8 inline-flex items-center justify-center rounded-lg transition-colors";
  return (
    <div className="inline-flex items-center gap-1 -my-1" onKeyDown={(e) => e.stopPropagation()}>
      <Link to={openTo} onClick={(e) => e.stopPropagation()} aria-label={`Open ${name}`}
        className="mr-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-primary border border-primary/40 hover:bg-primary/5 transition-colors whitespace-nowrap">
        Open
      </Link>
      <button type="button" onClick={stop(onEdit)} aria-label={`Edit ${name}`} title="Edit"
        className={`${btn} text-primary hover:bg-primary/10`}>
        <Pencil className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={stop(onDelete)} aria-label={`Delete ${name}`} title="Delete"
        className={`${btn} text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50`}>
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

// The row above a table: search, filters, a count, and page buttons.
export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

// Name search box for a table toolbar.
export function SearchBox({ value, onChange, placeholder, label }: {
  value: string; onChange: (value: string) => void; placeholder: string; label: string;
}) {
  return (
    <label className="relative flex-1 min-w-[12rem] max-w-xs">
      <span className="sr-only">{label}</span>
      <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className="w-full appearance-none pl-9 pr-3 py-2 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25" />
    </label>
  );
}

// Draws a TanStack table the way tutor My Students does: outlined card, grey
// header row, click a heading to sort by it (again to reverse), first and
// last columns padded to the card edge. The caller owns the table instance
// (columns, sorting, filters); this only renders it.
// - onRowClick: the whole row opens something (e.g. a profile). Buttons and
//   links inside the row should stop propagation.
// - rowId / highlightId: give rows an id so a link can scroll to one, and tint it.
// - paged: show the pager under the table. The table needs
//   getPaginationRowModel and a pagination state; itemLabel names the rows
//   ("tutors") in "1–10 of 24 tutors".
// - renderExpanded: details shown in a full-width row under a row (e.g. a
//   student's courses). Return null when that row is closed; the caller keeps
//   which rows are open. rowExpanded tells screen readers whether a row whose
//   click toggles its details is open.
export default function SortableTable<T>({ table, minWidth = "48rem", empty, onRowClick, rowId, highlightId, rowLabel, paged, itemLabel = "rows", renderExpanded, rowExpanded }: {
  table: Table<T>;
  minWidth?: string;
  empty: ReactNode;
  onRowClick?: (row: Row<T>) => void;
  rowId?: (row: Row<T>) => string;
  highlightId?: string | null;
  // Screen-reader name for a clickable row, e.g. "Open Ada Lovelace".
  rowLabel?: (row: Row<T>) => string;
  paged?: boolean;
  itemLabel?: string;
  renderExpanded?: (row: Row<T>) => ReactNode | null;
  rowExpanded?: (row: Row<T>) => boolean;
}) {
  const rows = table.getRowModel().rows;
  const columnCount = table.getVisibleLeafColumns().length;
  return (
    <div className="border border-border rounded-xl overflow-hidden bg-card">
      <div className="overflow-x-auto">
      <table className="w-full text-sm" style={{ minWidth }}>
        <thead>
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id} className="text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wide border-b border-border bg-muted/40">
              {hg.headers.map((h, i) => {
                const sorted = h.column.getIsSorted();
                const edge = i === 0 ? "pl-5" : i === hg.headers.length - 1 ? "pr-5 text-right" : "";
                if (!h.column.getCanSort()) {
                  return <th key={h.id} scope="col" className={`px-3 py-2 font-semibold ${edge}`}>{flexRender(h.column.columnDef.header, h.getContext())}</th>;
                }
                const Icon = !sorted ? ArrowUpDown : sorted === "asc" ? ArrowUp : ArrowDown;
                return (
                  <th key={h.id} scope="col" aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : "none"} className={`px-3 py-2 font-semibold ${edge}`}>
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
        <tbody className="divide-y divide-border">
          {rows.length === 0 && (
            <tr>
              <td colSpan={columnCount} className="px-5 py-10 text-center text-sm text-muted-foreground">{empty}</td>
            </tr>
          )}
          {rows.map((row) => {
            const id = rowId?.(row);
            const details = renderExpanded?.(row) ?? null;
            return (
              <Fragment key={row.id}>
              <tr id={id}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onRowClick(row); } } : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                aria-label={onRowClick ? rowLabel?.(row) : undefined}
                aria-expanded={rowExpanded ? rowExpanded(row) : undefined}
                className={`align-top scroll-mt-4 transition-colors duration-500 ${details !== null ? "bg-muted/20" : ""} ${onRowClick ? "cursor-pointer hover:bg-muted/30 focus-visible:outline-none focus-visible:bg-muted/40" : ""} ${id && highlightId === id ? "bg-primary/10" : ""}`}>
                {row.getVisibleCells().map((cell, i, cells) => (
                  <td key={cell.id} className={`px-3 py-3 ${i === 0 ? "pl-5" : ""} ${i === cells.length - 1 ? "pr-5 text-right" : ""}`}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
              {details !== null && (
                <tr className="bg-muted/20">
                  <td colSpan={columnCount} className="px-5 pb-4 pt-1">{details}</td>
                </tr>
              )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      </div>
      {paged && <Pager table={table} itemLabel={itemLabel} />}
    </div>
  );
}

// "1–10 of 24 tutors", rows per page, and page buttons, in a bar along the
// bottom of the table. Same buttons as the tutor Curriculum library's pager.
function Pager<T>({ table, itemLabel }: { table: Table<T>; itemLabel: string }) {
  const labelId = useId();
  const total = table.getFilteredRowModel().rows.length;
  const { pageIndex, pageSize } = table.getState().pagination;
  const pageCount = Math.max(1, table.getPageCount());
  const from = total === 0 ? 0 : pageIndex * pageSize + 1;
  const to = Math.min(total, (pageIndex + 1) * pageSize);
  const arrow = "p-1.5 rounded-lg border border-border text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors";
  return (
    <nav aria-label="Table pages" className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 border-t border-border text-sm text-muted-foreground">
      <div className="flex items-center gap-3">
        <span aria-live="polite">{from}–{to} of {total} {itemLabel}</span>
        {/* Same dropdown as the table filters (FilterSelect), a size smaller. */}
        <div className="hidden sm:flex items-center gap-2">
          <span id={labelId}>Rows per page</span>
          <Select value={String(pageSize)} onValueChange={(v) => table.setPageSize(Number(v))}>
            <SelectTrigger aria-labelledby={labelId}
              className="w-auto min-w-[4.5rem] h-auto gap-2 py-1.5 pl-3 pr-2.5 bg-background dark:bg-background border-border rounded-lg text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary/25 focus-visible:border-border cursor-pointer">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-lg min-w-[4.5rem]">
              {[5, 10, 25, 50].map((n) => (
                <SelectItem key={n} value={String(n)} className="focus:bg-muted focus:text-foreground">{n}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Previous page" className={arrow}>
          <ChevronLeft className="w-4 h-4" />
        </button>
        {Array.from({ length: pageCount }, (_, i) => (
          <button key={i} type="button" onClick={() => table.setPageIndex(i)} aria-current={i === pageIndex ? "page" : undefined}
            aria-label={`Page ${i + 1}`}
            className={`hidden sm:inline-flex min-w-[2rem] justify-center px-2 py-1 rounded-lg text-sm font-medium transition-colors ${i === pageIndex ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted"}`}>
            {i + 1}
          </button>
        ))}
        <span className="sm:hidden px-2">Page {pageIndex + 1} of {pageCount}</span>
        <button type="button" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Next page" className={arrow}>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </nav>
  );
}
