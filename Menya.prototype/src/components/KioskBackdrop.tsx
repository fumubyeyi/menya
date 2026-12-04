import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

// The app's teal primary plus the brand amber (guidelines/menya-logo-colors.md),
// a handful of large shapes rather than scattered small ones. Note this
// deliberately runs past the doc's "one small amber spark" rule: a kiosk read
// from across a room needs warmth the marketing pages don't.
const TEAL = "#0F7A6C";
const AMBER = "#F0981E";
const WEDGE_RIGHT = "polygon(100% 0, 100% 100%, 0 100%)";
const WEDGE_LEFT = "polygon(0 0, 0 100%, 100% 100%)";

// Flat, hard-edged brand shapes scattered down both gutters — gives the kiosk's
// centered card something to sit against, in the same graphic register as the
// app's type rather than a soft blur or a repeating texture. Kept as a
// list so the composition is easy to re-tune in one place.
//
// Opacities stay in the 0.08–0.14 band on purpose: from a step or two away these
// should register as a tint on the wall behind the cards, never as something a
// tutor's eye stops on before it finds their own name. On phones only the
// corner shapes show ("hidden sm:block" on the rest), so nothing sits behind the cards.
const SHAPES: { className: string; style: CSSProperties }[] = [
  // Left: a big teal anchor bleeding off the edge, then rings and accents down the gutter.
  { className: "top-16 -left-28 w-80 h-80 rounded-full", style: { backgroundColor: TEAL, opacity: 0.08 } },
  { className: "hidden sm:block top-[34%] left-24 w-40 h-40 rounded-full border-[14px]", style: { borderColor: AMBER, opacity: 0.14 } },
  { className: "hidden sm:block bottom-36 left-24 w-28 h-28 rounded-full", style: { backgroundColor: AMBER, opacity: 0.11 } },
  { className: "-bottom-6 -left-10 w-64 h-64", style: { backgroundColor: TEAL, opacity: 0.08, clipPath: WEDGE_LEFT } },
  // Right: mirrored rhythm, with the big ring and wedge running off the edge.
  { className: "hidden sm:block top-28 right-16 w-32 h-32 rounded-full border-[10px]", style: { borderColor: TEAL, opacity: 0.12 } },
  { className: "hidden sm:block top-[38%] -right-24 w-96 h-96 rounded-full border-[22px]", style: { borderColor: TEAL, opacity: 0.09 } },
  { className: "-bottom-6 -right-10 w-72 h-72", style: { backgroundColor: AMBER, opacity: 0.1, clipPath: WEDGE_RIGHT } },
];

// The time and date, refreshed every 15 seconds, so the screen reads as live.
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

// Shared by both check-in kiosks so their backgrounds can't drift apart. The
// footer is one centred row: the time and date, which kiosk this is, and the
// Menya mark.
export default function KioskBackdrop({ place, children }: { place?: string; children: ReactNode }) {
  const now = useNow();
  return (
    <div className="min-h-screen relative overflow-hidden bg-background flex flex-col items-center px-6 pt-5 sm:pt-6 pb-4">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {SHAPES.map((shape, i) => (
          <div key={i} className={`absolute ${shape.className}`} style={shape.style} />
        ))}
      </div>

      <main className="relative z-10 w-full flex-1 flex flex-col items-center">
        {children}
      </main>

      {/* Time, date, which kiosk this is and the Menya mark, together in one centred row */}
      <footer className="relative z-10 w-full max-w-5xl mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-base text-muted-foreground">
        <span className="font-display font-bold text-foreground text-2xl tabular-nums">
          {now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
        </span>
        <span aria-hidden>·</span>
        <span>{now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</span>
        {place && <><span aria-hidden>·</span><span>{place}</span></>}
        <span aria-hidden>·</span>
        <span className="flex items-center gap-2">
          <img src="/logo.svg" alt="" className="w-9 h-9" />
          <span className="font-brand font-bold text-foreground text-xl">Menya</span>
        </span>
      </footer>
    </div>
  );
}
