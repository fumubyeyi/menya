import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { LogIn, ChevronDown, UserCheck, GraduationCap, Menu, X } from "lucide-react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "../app/components/ui/dropdown-menu";
import { GRADE_GROUPS, gradeGroupLabel, classroomKioskPath } from "../lib/constants";

// One classroom (student) check-in kiosk per grade group.
const CLASSROOMS = GRADE_GROUPS.map((grades) => ({ label: gradeGroupLabel(grades), to: classroomKioskPath(grades) }));

// Shared header for every unauthenticated page (Login, About, Success Stories) —
// previously each one duplicated its own version of this, so editing one (like
// adding the About link) meant the others quietly drifted out of sync. The
// authenticated app (AppShell) has its own header for logged-in context
// (page title, notifications) — this one is specifically the public/marketing shell.
export default function PublicHeader() {
  const navigate = useNavigate();
  const location = useLocation();
  // Below md the links collapse behind a hamburger, mirroring AppShell's mobile
  // drawer — four inline items plus the Sign In button used to wrap onto a second
  // row and crowd the logo on a phone.
  const [mobileOpen, setMobileOpen] = useState(false);

  // Navigating away (including to the same route from a different link) should
  // always leave the menu closed.
  useEffect(() => setMobileOpen(false), [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobileOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const mobileLinkClass = "flex items-center gap-2.5 px-4 py-3 text-sm font-medium text-foreground hover:bg-muted transition-colors";

  return (
    // Same height, padding, logo size and white background as the signed-in top bar (AppShell).
    <header className="relative z-30 flex items-center justify-between gap-3 px-5 lg:px-6 py-2.5 min-h-[65px] bg-card border-b border-border">
      {/* Logo, then the page links on the left, as in the app's top bar */}
      <div className="flex items-center gap-6 min-w-0">
        <Link to="/about" className="flex items-center gap-2 flex-shrink-0">
          <img src="/logo.svg" alt="" className="w-9 h-9 flex-shrink-0" />
          <span className="font-brand font-bold text-foreground text-lg leading-none">Menya</span>
        </Link>
        <nav aria-label="Main" className="hidden md:flex items-center gap-1">
          {[["/about", "About"], ["/contact", "Contact"]].map(([to, label]) => (
            <NavLink key={to} to={to}
              className={({ isActive }) => `px-3.5 py-2 rounded-full text-sm font-medium transition-colors ${isActive ? "bg-primary/10 text-primary font-semibold" : "text-muted-foreground hover:text-foreground hover:bg-muted"}`}>
              {label}
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Desktop / tablet: Check-In and Sign In on the right */}
      <div className="hidden md:flex items-center gap-2">
        {/* Check-In: a menu of the two kiosks, styled like the app's Attendance menu */}
        <DropdownMenu>
          <DropdownMenuTrigger
            className="flex items-center gap-2 px-3.5 py-2 rounded-full text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40 data-[state=open]:bg-muted data-[state=open]:text-foreground">
            Check-In <ChevronDown className="w-3.5 h-3.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[12rem] rounded-lg">
            <DropdownMenuItem asChild className="cursor-pointer rounded-md px-3 py-2 text-sm text-foreground focus:bg-muted focus:text-foreground">
              <Link to="/kiosk/tutors"><UserCheck />Tutor check-in</Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="px-3 pt-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Student check-in</DropdownMenuLabel>
            {CLASSROOMS.map((room) => (
              <DropdownMenuItem key={room.to} asChild className="cursor-pointer rounded-md px-3 py-2 text-sm text-foreground focus:bg-muted focus:text-foreground">
                <Link to={room.to}><GraduationCap />{room.label}</Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {/* Sign In, next to Check-In (it's temporary) */}
        <button
          onClick={() => navigate("/login")}
          className="flex items-center gap-1.5 text-sm font-medium text-foreground border border-border px-3.5 py-1.5 rounded-full hover:bg-muted transition-colors"
        >
          <LogIn className="w-3.5 h-3.5" />Sign In
        </button>
      </div>

      {/* Phone nav */}
      <button
        onClick={() => setMobileOpen((open) => !open)}
        className="md:hidden flex-shrink-0 p-2 -mr-2 text-foreground hover:text-primary transition-colors"
        aria-label={mobileOpen ? "Close menu" : "Open menu"}
        aria-expanded={mobileOpen}
      >
        {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      {mobileOpen && (
        <>
          <div className="md:hidden fixed inset-0 z-20 bg-black/40" onClick={() => setMobileOpen(false)} />
          <nav className="md:hidden absolute top-full left-4 right-4 z-30 overflow-hidden rounded-xl border border-border bg-background shadow-lg">
            <Link to="/about" className={mobileLinkClass}>About</Link>
            <Link to="/contact" className={mobileLinkClass}>Contact</Link>
            <div className="px-4 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Check-In
            </div>
            <Link to="/kiosk/tutors" className={mobileLinkClass}>
              <UserCheck className="w-4 h-4 flex-shrink-0" />Tutor check-in
            </Link>
            <div className="px-4 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Student check-in</div>
            {CLASSROOMS.map((room) => (
              <Link key={room.to} to={room.to} className={mobileLinkClass}>
                <GraduationCap className="w-4 h-4 flex-shrink-0" />{room.label}
              </Link>
            ))}
            <div className="border-t border-border p-3">
              <button
                onClick={() => { setMobileOpen(false); navigate("/login"); }}
                className="w-full flex items-center justify-center gap-1.5 text-sm font-medium text-foreground border border-border px-4 py-2.5 rounded-lg hover:bg-muted transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />Sign In
              </button>
            </div>
          </nav>
        </>
      )}
    </header>
  );
}
