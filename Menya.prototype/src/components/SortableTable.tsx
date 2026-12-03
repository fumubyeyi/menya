import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { flexRender, type Row, type Table } from "@tanstack/react-table";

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
export default function SortableTable<T>({ table, minWidth = "48rem", empty, onRowClick, rowId, highlightId, rowLabel }: {
  table: Table<T>;
  minWidth?: string;
  empty: ReactNode;
  onRowClick?: (row: Row<T>) => void;
  rowId?: (row: Row<T>) => string;
  highlightId?: string | null;
  // Screen-reader name for a clickable row, e.g. "Open Ada Lovelace".
  rowLabel?: (row: Row<T>) => string;
}) {
  const rows = table.getRowModel().rows;
  const columnCount = table.getVisibleLeafColumns().length;
  return (
    <div className="border border-border rounded-xl overflow-x-auto bg-card">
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
            return (
              <tr key={row.id} id={id}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onRowClick(row); } } : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                aria-label={onRowClick ? rowLabel?.(row) : undefined}
                className={`align-top scroll-mt-4 transition-colors duration-500 ${onRowClick ? "cursor-pointer hover:bg-muted/30 focus-visible:outline-none focus-visible:bg-muted/40" : ""} ${id && highlightId === id ? "bg-primary/10" : ""}`}>
                {row.getVisibleCells().map((cell, i, cells) => (
                  <td key={cell.id} className={`px-3 py-3 ${i === 0 ? "pl-5" : ""} ${i === cells.length - 1 ? "pr-5 text-right" : ""}`}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
