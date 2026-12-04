import { useEffect, useState, type ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";

// The app's slate (the same #2F4F4F as --sidebar-primary in theme.css), used
// for the band along the bottom of both kiosks.
const SLATE = "#2F4F4F";

// The time and date, refreshed every 15 seconds, so the screen reads as live.
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

// Shared by both check-in kiosks so they can't drift apart: a plain page with a
// slate band along the bottom, its top edge curving up at the sides. An "Or
// scan…" divider sits right above the band, which holds the QR code to check in
// on your own phone (neither shown on a phone itself), then the time and date,
// which kiosk this is, and the Menya mark in one centred row.
export default function KioskBackdrop({ place, qrUrl, children }: { place?: string; qrUrl?: string; children: ReactNode }) {
  const now = useNow();
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <main className="w-full flex-1 flex flex-col items-center px-6 pt-5 sm:pt-6 pb-4">
        {children}
      </main>

      {/* "Or scan…" divider, right on top of the band (not shown on a phone, where there's no QR) */}
      {qrUrl && (
        <div className="hidden sm:flex w-full max-w-5xl mx-auto px-6 items-center gap-4 mb-1" role="separator" aria-label="Or">
          <span className="flex-1 h-px bg-border" />
          <span className="text-base font-semibold uppercase tracking-wide text-muted-foreground">or</span>
          <span className="flex-1 h-px bg-border" />
        </div>
      )}
      {/* The band's top edge curves up at the sides: high at both edges, dipping in the middle. */}
      <svg aria-hidden viewBox="0 0 100 32" preserveAspectRatio="none" className="block w-full h-8 -mb-px">
        <path d="M0 0 Q50 64 100 0 V32 H0 Z" fill={SLATE} />
      </svg>
      <footer style={{ backgroundColor: SLATE }} className="w-full px-6 pt-4 pb-3 flex flex-col items-center gap-3">
        {qrUrl && (
          <div className="hidden sm:flex w-full max-w-5xl flex-col items-center gap-2.5">
            <div className="p-2 bg-white rounded-xl">
              <QRCodeSVG value={qrUrl} size={116} fgColor={SLATE} level="M" title="QR code: check in on your phone" />
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-base text-white/75">
        <span className="font-display font-bold text-white text-2xl tabular-nums">
          {now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
        </span>
        <span aria-hidden>·</span>
        <span>{now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</span>
        {place && <><span aria-hidden>·</span><span>{place}</span></>}
        <span aria-hidden>·</span>
        <span className="flex items-center gap-2">
          <img src="/logo.svg" alt="" className="w-9 h-9" />
          <span className="font-brand font-bold text-white text-xl">Menya</span>
        </span>
        </div>
      </footer>
    </div>
  );
}
