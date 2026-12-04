import { useEffect, useRef, useState, type ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Search, X } from "lucide-react";

// How long a name stays searched after someone checks in, before the search
// clears for the next person.
const CLEAR_AFTER_CHECK_IN_MS = 4000;

// At most this many name tiles show at once, so the kiosk fits on one screen
// without scrolling. Typing narrows the list to your own name.
export const KIOSK_MAX_TILES = 3;

// Search state shared by both check-in kiosks: what's typed in "Search your
// name", cleared a few seconds after a check-in so the next person starts fresh.
export function useKioskSearch() {
  const [query, setQuery] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const afterCheckIn = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setQuery(""), CLEAR_AFTER_CHECK_IN_MS);
  };
  const onQuery = (q: string) => { window.clearTimeout(timer.current); setQuery(q); };
  // The QR code (in the kiosk footer) opens this same kiosk page on a phone.
  const qrUrl = `${window.location.origin}${window.location.pathname}`;
  return { query, setQuery: onQuery, afterCheckIn, qrUrl };
}

// "5:52 PM" for a check-in timestamp.
export const checkedInTime = (iso?: string) =>
  iso ? new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";

// Case-insensitive name match for the search box.
export const nameMatches = (name: string, query: string) =>
  !query.trim() || name.toLowerCase().includes(query.trim().toLowerCase());

// Top of a kiosk page: "Welcome Tutors" / "Welcome Grade 7", how to check in,
// then a wide search bar. The page lists a few names under it ("Tap your name",
// KioskTapLabel), then the QR code (KioskQR).
export default function KioskWelcome({ who, details, query, onQuery }: {
  who: string;
  details?: ReactNode;
  query: string;
  onQuery: (q: string) => void;
}) {
  return (
    <div className="max-w-5xl w-full flex flex-col items-center text-center">
      <h1 className="font-display font-bold text-3xl sm:text-4xl text-foreground leading-tight">Welcome {who}</h1>
      <p className="text-muted-foreground text-base sm:text-lg mt-1">Search your name or scan the code below.</p>
      {details && <div className="mt-1.5 flex items-center justify-center gap-2 flex-wrap text-base text-muted-foreground">{details}</div>}

      {/* Search your name: one wide row */}
      <div className="mt-3 w-full text-left">
        <span className="relative block">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-6 h-6 text-muted-foreground pointer-events-none" aria-hidden />
          <input type="search" value={query} onChange={(e) => onQuery(e.target.value)}
            aria-label="Search your name" autoComplete="off"
            className="w-full appearance-none pl-13 pr-14 py-3.5 bg-white shadow-sm border-2 border-border rounded-2xl text-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 [&::-webkit-search-cancel-button]:hidden" />
          {query && (
            <button type="button" onClick={() => onQuery("")} aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted">
              <X className="w-5 h-5" />
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

// Under the names: a divider reading "Or scan to check in on your phone", then
// the QR code centred below it. Not shown on a phone itself.
export function KioskQR({ qrUrl }: { qrUrl: string }) {
  return (
    <div className="hidden sm:flex max-w-5xl w-full mt-3 flex-col items-center gap-2">
      <div className="w-full flex items-center gap-4" role="separator" aria-label="Or scan to check in on your phone">
        <span className="flex-1 h-px bg-border" />
        <span className="text-base font-semibold text-muted-foreground">Or scan to check in on your phone</span>
        <span className="flex-1 h-px bg-border" />
      </div>
      <div className="p-2 bg-white rounded-xl border border-border shadow-sm">
        <QRCodeSVG value={qrUrl} size={116} fgColor="#0F7A6C" level="M" title="QR code: check in on your phone" />
      </div>
    </div>
  );
}

// "TAP YOUR NAME" above the name tiles, with an optional note on the right
// (the classroom kiosks show how many have checked in).
export function KioskTapLabel({ note }: { note?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 mb-2 px-1">
      <p className="font-mono uppercase tracking-[0.2em] text-sm font-semibold text-primary">Tap your name</p>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </div>
  );
}

// Shown in place of the tiles when the search finds nobody.
export function KioskNoMatch({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <div className="text-center py-8 border border-dashed border-border rounded-2xl bg-white/60">
      <p className="text-lg text-foreground">No one called “{query.trim()}” is on today's list.</p>
      <button type="button" onClick={onClear} className="mt-2 text-base font-semibold text-primary hover:underline">Clear search</button>
    </div>
  );
}
