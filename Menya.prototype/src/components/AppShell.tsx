import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, Navigate, useNavigate, useLocation } from "react-router";
import {
  LayoutDashboard, Users, BookOpen, Calendar, House,
  Bell, Plus, Menu, X, Trophy,
  LogOut, Moon, Sun,
  Award, AlertTriangle, UserCog, CalendarRange, ExternalLink, Settings2, UserRound, ClipboardCheck, ChevronDown,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useTutors } from "../context/TutorsContext";
import { useScheduleNotices } from "../context/ScheduleNoticesContext";
import { getAtRiskAlertsForTutor, CURRENT_TUTOR_ID } from "../data";
import { statusMeta } from "../lib/constants";
import Avatar from "./Avatar";
import ScheduleModal from "./ScheduleModal";
import { PageHeaderContext } from "../context/PageHeaderContext";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../app/components/ui/dropdown-menu";
import type { Role } from "../types";

// `children`: a link that opens a small menu of sub-pages instead (in the top
// bar a dropdown, in the phone drawer indented links), e.g. tutor Attendance.
type NavItem = { to: string; label: string; short?: string; Icon: React.ElementType; badge?: number; children?: { to: string; label: string }[] };

const NAV: Record<Role, NavItem[]> = {
  program: [
    { to: "/program/dashboard",  label: "Dashboard",  Icon: LayoutDashboard },
    { to: "/program/students",   label: "Students",   Icon: Users,
      children: [
        { to: "/program/students",            label: "Roster"     },
        { to: "/program/students/attendance", label: "Attendance" },
      ] },
    { to: "/program/curriculum", label: "Curriculum", Icon: BookOpen        },
    { to: "/program/schedule",   label: "Schedule",   Icon: CalendarRange   },
    { to: "/program/tutors",     label: "Tutors",     Icon: UserCog,
      children: [
        { to: "/program/tutors",            label: "Directory"  },
        { to: "/program/tutors/attendance", label: "Attendance" },
      ] },
    { to: "/program/alumni",     label: "Alumni",     Icon: Award,
      children: [
        { to: "/program/alumni/insights",  label: "Insights"  },
        { to: "/program/alumni/directory", label: "Directory" },
      ],
    },
  ],
  tutor: [
    // `short` is the label in the top bar on wide screens, where five links
    // share the row with the logo and the header buttons.
    { to: "/tutor/home",        label: "My Home",     short: "Home",     Icon: House           },
    { to: "/tutor/students",    label: "My Students", short: "Students", Icon: Users           },
    { to: "/tutor/schedule",    label: "Schedule",    Icon: Calendar        },
    { to: "/tutor/attendance",  label: "Attendance",  Icon: ClipboardCheck,
      children: [
        { to: "/tutor/attendance/in-person", label: "In-person" },
        { to: "/tutor/attendance/online",    label: "Online"    },
      ] },
    { to: "/tutor/search",      label: "Curriculum", Icon: BookOpen },
  ],
  student: [
    { to: "/student/home",     label: "Home",        Icon: House           },
    { to: "/student/learning", label: "My Courses", Icon: BookOpen        },
    { to: "/student/schedule", label: "My Schedule", Icon: Calendar        },
    { to: "/student/goals",    label: "Goals",       Icon: Trophy          },
  ],
};

const ROLE_META: Record<Role, { tagline: string }> = {
  program: { tagline: "Program Director" },
  tutor:   { tagline: "Tutor" },
  student: { tagline: "Student" },
};

export default function AppShell({ onSchedule }: { onSchedule?: (student?: string) => void }) {
  const { user, logout } = useAuth();
  const { theme, toggle: toggleTheme } = useTheme();
  const { tutors } = useTutors();
  const { scheduleNotices, markScheduleNoticeSeen } = useScheduleNotices();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profilePanel, setProfilePanel] = useState<"account" | "preferences" | null>(null);
  const [checkInStudent, setCheckInStudent] = useState<string | null>(null);
  // Slots the shared page header exposes to the active view (subtitle + actions).
  const [subtitleEl, setSubtitleEl] = useState<HTMLElement | null>(null);
  const [actionsEl, setActionsEl] = useState<HTMLElement | null>(null);
  const pageHeaderSlots = useMemo(() => ({ subtitleEl, actionsEl }), [subtitleEl, actionsEl]);

  // Radix dialogs, selects, tooltips, etc. portal to the end of <body>, outside
  // this shell's wrapper, so mirror the role theme onto <body> too — that way
  // anything opened from a page picks up the role's colours.
  const roleTheme = user ? `${user.role}-theme` : null;
  useEffect(() => {
    if (!roleTheme) return;
    document.body.classList.add(roleTheme);
    return () => document.body.classList.remove(roleTheme);
  }, [roleTheme]);

  // Moving to another page closes any open header menu.
  useEffect(() => {
    setProfileMenuOpen(false);
    setNotifOpen(false);
  }, [location.pathname]);

  if (!user) return <Navigate to="/login" replace />;

  const role = user.role;
  const nav = NAV[role];
  const meta = ROLE_META[role];
  const isAdmin = !!user.isAdmin;
  const tagline = role === "program" ? (isAdmin ? "Program Admin" : "Program Staff") : meta.tagline;

  // At-risk students whose grade + course this tutor covers — broader than a tutor's
  // own roster, which only reflects students they've already had a session with.
  const tutorId = user.tutorId ?? CURRENT_TUTOR_ID;
  const atRiskAlerts = role === "tutor" ? getAtRiskAlertsForTutor(tutors, tutorId) : [];
  const alertRows: { student: (typeof atRiskAlerts)[number]["student"]; courses: string[] }[] = [];
  atRiskAlerts.forEach(({ student, course }) => {
    const row = alertRows.find((r) => r.student.id === student.id);
    if (row) row.courses.push(course);
    else alertRows.push({ student, courses: [course] });
  });

  // Weekly schedules program staff publish for this tutor — surfaced here so they
  // notice new sessions without having to stumble onto them in their schedule.
  const myScheduleNotices = role === "tutor" ? scheduleNotices.filter((n) => n.tutorId === tutorId && !n.seen) : [];
  const notificationCount = alertRows.length + myScheduleNotices.length;

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const titleMap: Record<string, string> = {
    "/program/dashboard":  "Program Overview",
    "/program/students":   "Student Roster",
    "/program/curriculum": "Curriculum Library",
    "/program/schedule":   "Schedule",
    "/program/tutors":     "Tutors",
    "/program/students/attendance": "Student Attendance",
    "/program/tutors/attendance":   "Tutor Attendance",
    "/program/alumni":     "Alumni Tracking",
    "/tutor/home":         "My Home",
    "/tutor/students":     "My Students",
    "/tutor/schedule":     "Schedule",
    "/tutor/attendance":   "Attendance",
    "/tutor/search":       "Curriculum",
    "/student/home":       "Home",
    "/student/learning":   "My Courses",
    "/student/schedule":   "My Schedule",
    "/student/goals":      "Goals",
    "/student/module":     "Module Workspace",
  };

  // A sub-page link is highlighted when the address is it or below it, unless a
  // sibling with a longer address matches better (Tutors > Directory is
  // /program/tutors, but /program/tutors/attendance belongs to Attendance).
  const under = (path: string, to: string) => path === to || path.startsWith(to + "/");
  const childActive = (to: string, siblings: { to: string }[]) =>
    under(location.pathname, to) && !siblings.some((o) => o.to.length > to.length && under(location.pathname, o.to));

  const basePath = "/" + location.pathname.split("/").slice(1, 3).join("/");
  // Sub-pages such as /program/tutors/attendance have their own title.
  const subPath = "/" + location.pathname.split("/").slice(1, 4).join("/");
  const pageTitle = titleMap[subPath] ?? titleMap[basePath] ?? "Dashboard";
  // Everyone navigates from a top bar on wide screens (see the sidebar note).
  // Program has six links, so between lg and xl they show as icons only
  // (the name is still read out, and shown on hover).
  const iconOnly = role === "program";
  // My Courses stays highlighted while inside a module.
  const inModule = basePath === "/student/module";
  const navActive = (to: string, isActive: boolean) => isActive || (inModule && to === "/student/learning");

  return (
    <div className={`flex h-screen bg-background overflow-hidden ${theme === "dark" ? "dark" : ""} ${roleTheme ?? ""}`} style={{ colorScheme: theme }}>
      {mobileOpen && <div className="fixed inset-0 bg-black/40 z-20 lg:hidden" onClick={() => setMobileOpen(false)} />}

      {/* Sidebar: only the phone drawer now. On wide screens every role
          navigates from the top bar, so pages get the full width. */}
      <aside
        className={`fixed lg:relative z-30 inset-y-0 left-0 flex flex-col w-60 lg:hidden flex-shrink-0 bg-sidebar text-sidebar-foreground border-r border-sidebar-border transition-transform duration-300 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        {/* Logo */}
        <div className="px-5 py-2.5 border-b border-sidebar-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src="/logo.svg" alt="" className="w-11 h-11 flex-shrink-0" />
            <div className="leading-none">
              <span className="font-brand font-bold text-sidebar-foreground text-lg block">Menya</span>
            </div>
          </div>
          <button onClick={() => setMobileOpen(false)} className="lg:hidden text-sidebar-foreground/50 hover:text-sidebar-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
          {nav.map(({ to, label, Icon, badge, children }) => children ? (
            // A section with sub-pages: its name, then a link per page
            <div key={to}>
              <p className={`flex items-center gap-3 px-3 py-2.5 text-sm font-medium ${location.pathname.startsWith(to) ? "text-sidebar-accent-foreground font-semibold" : "text-sidebar-foreground"}`}>
                <Icon className={`w-4 h-4 flex-shrink-0 ${location.pathname.startsWith(to) ? "text-primary" : ""}`} /> {label}
              </p>
              {children.map((c) => (
                <NavLink key={c.to} to={c.to} onClick={() => setMobileOpen(false)}
                  className={() => `w-full flex items-center pl-10 pr-3 py-2 rounded-lg text-sm transition-all ${childActive(c.to, children) ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold" : "text-sidebar-foreground hover:bg-sidebar-accent/60"}`}>
                  {c.label}
                </NavLink>
              ))}
            </div>
          ) : (
            <NavLink key={to} to={to} onClick={() => setMobileOpen(false)}
              className={({ isActive: routeActive }) => { const isActive = navActive(to, routeActive); return (
                `w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${isActive ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold" : "text-sidebar-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent/60"}`); }
              }>
              {({ isActive: routeActive }) => { const isActive = navActive(to, routeActive); return (
                <>
                  <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? "text-primary" : ""}`} />
                  <span>{label}</span>
                  {badge && badge > 0 && !isActive
                    ? <span className="ml-auto bg-accent text-white text-[10px] font-mono font-bold w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0">{badge}</span>
                    : isActive ? <div className="ml-auto w-1 h-1 rounded-full bg-primary" /> : null}
                </>
              ); }}
            </NavLink>
          ))}
        </nav>

      </aside>

      {/* Main */}
      <PageHeaderContext.Provider value={pageHeaderSlots}>
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Page header */}
        <header className="flex items-center justify-between gap-4 px-5 lg:px-6 py-2.5 min-h-[65px] bg-card flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setMobileOpen(true)} className="lg:hidden text-muted-foreground hover:text-foreground transition-colors flex-shrink-0">
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden lg:flex items-center gap-2 mr-4 flex-shrink-0">
              <img src="/logo.svg" alt="" className="w-9 h-9" />
              <span className="font-brand font-bold text-foreground text-lg">Menya</span>
            </div>
            {/* On wide screens the highlighted link names the page, so the
                title is kept for screen readers only. */}
            <div className="min-w-0 lg:sr-only">
              <h1 className="font-display font-semibold text-foreground text-xl leading-tight truncate">{pageTitle}</h1>
            </div>
            <nav className="hidden lg:flex items-center gap-1" aria-label="Main">
                {nav.map(({ to, label, short, Icon, children }) => children ? (
                  // Opens a menu of its sub-pages (e.g. Attendance: In-person, Online)
                  <DropdownMenu key={to}>
                    <DropdownMenuTrigger title={iconOnly ? label : undefined}
                      className={`flex items-center gap-2 ${iconOnly ? "px-2.5 xl:px-3.5" : "px-3.5"} py-2 rounded-full text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${location.pathname.startsWith(to) ? "bg-primary/10 text-primary font-semibold" : "text-muted-foreground hover:text-foreground hover:bg-muted"}`}
                    >
                      <Icon className="w-4 h-4" /> <span className={iconOnly ? "sr-only xl:not-sr-only" : ""}>{short ?? label}</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="min-w-[10rem] rounded-lg">
                      {children.map((c) => (
                        <DropdownMenuItem key={c.to} asChild
                          className={`cursor-pointer rounded-md px-3 py-2 text-sm focus:bg-muted ${childActive(c.to, children) ? "text-primary font-semibold focus:text-primary" : "text-foreground focus:text-foreground"}`}>
                          <NavLink to={c.to}>{c.label}</NavLink>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <NavLink key={to} to={to} title={iconOnly ? label : undefined}
                    className={({ isActive: routeActive }) => `flex items-center gap-2 ${iconOnly ? "px-2.5 xl:px-3.5" : "px-3.5"} py-2 rounded-full text-sm font-medium transition-colors ${navActive(to, routeActive) ? "bg-primary/10 text-primary font-semibold" : "text-muted-foreground hover:text-foreground hover:bg-muted"}`}
                  >
                    <Icon className="w-4 h-4" /> <span className={iconOnly ? "sr-only xl:not-sr-only" : ""}>{short ?? label}</span>
                  </NavLink>
                ))}
            </nav>
          </div>
          <div className="flex items-center gap-2 relative flex-shrink-0">
            <div ref={setActionsEl} className="flex items-center gap-2 flex-wrap justify-end empty:hidden" />
            <button
              onClick={() => setNotifOpen((o) => !o)}
              className="relative p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <Bell className="w-5 h-5" />
              {notificationCount > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-accent text-white text-[10px] font-mono font-bold flex items-center justify-center">
                  {notificationCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                <div className="absolute right-0 top-full mt-2 w-80 bg-card border border-border rounded-xl shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-border">
                    <h2 className="text-sm font-semibold text-foreground">Notifications</h2>
                  </div>
                  {notificationCount === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8 px-4">No new notifications.</p>
                  ) : (
                    <div className="max-h-96 overflow-y-auto divide-y divide-border">
                      {myScheduleNotices.map((notice) => (
                        <div key={notice.id} className="p-3.5 flex flex-col gap-2.5">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                              <CalendarRange className="w-4 h-4 text-primary" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-foreground">
                                {notice.sessionCount} new session{notice.sessionCount === 1 ? "" : "s"} scheduled
                              </p>
                              <p className="text-[11px] font-mono text-muted-foreground">Week of {notice.weekLabel} · from Program</p>
                            </div>
                          </div>
                          <button
                            onClick={() => { markScheduleNoticeSeen(notice.id); setNotifOpen(false); navigate("/tutor/schedule"); }}
                            className="w-full flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-primary border border-primary/30 hover:bg-primary/10 transition-colors"
                          >
                            View Schedule
                          </button>
                        </div>
                      ))}
                      {alertRows.map(({ student, courses }) => {
                        const atRiskMeta = statusMeta["at-risk"];
                        return (
                          <div key={student.id} className="p-3.5 flex flex-col gap-2.5">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={student.name} size={8} />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{student.name}</p>
                                <p className="text-[11px] font-mono text-muted-foreground">Grade {student.grade} · {courses.join(", ")}</p>
                              </div>
                              <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono inline-flex items-center gap-1 flex-shrink-0 ${atRiskMeta.cls}`}>
                                <AlertTriangle className="w-2.5 h-2.5" />{atRiskMeta.label}
                              </span>
                            </div>
                            <button
                              onClick={() => { setCheckInStudent(student.name); setNotifOpen(false); }}
                              className="w-full flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-700 border border-amber-300 hover:bg-amber-100 transition-colors"
                            >
                              Schedule Check-in
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="relative">
              <button
                onClick={() => setProfileMenuOpen((open) => !open)}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-muted transition-colors"
                aria-expanded={profileMenuOpen}
                aria-label="Open profile menu"
              >
                <Avatar name={user.name} size={9} />
              </button>
              {/* Click-away layer, like the notifications menu */}
              {profileMenuOpen && <div className="fixed inset-0 z-40" onClick={() => setProfileMenuOpen(false)} />}
              {profileMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-52 rounded-xl border border-border bg-card p-1.5 shadow-lg z-50">
                  <button
                    onClick={() => { setProfilePanel("account"); setProfileMenuOpen(false); }}
                    className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-foreground hover:bg-muted transition-colors text-left"
                  >
                    <UserRound className="w-4 h-4 text-muted-foreground" /> Account
                  </button>
                  <button
                    onClick={() => { setProfilePanel("preferences"); setProfileMenuOpen(false); }}
                    className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-foreground hover:bg-muted transition-colors text-left"
                  >
                    <Settings2 className="w-4 h-4 text-muted-foreground" /> Preferences
                  </button>
                  <button
                    onClick={toggleTheme}
                    className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-foreground hover:bg-muted transition-colors text-left"
                  >
                    {theme === "dark" ? <Sun className="w-4 h-4 text-muted-foreground" /> : <Moon className="w-4 h-4 text-muted-foreground" />}
                    {theme === "dark" ? "Light mode" : "Dark mode"}
                  </button>
                  {role !== "student" && (
                    <a
                      href="/about"
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setProfileMenuOpen(false)}
                      className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-foreground hover:bg-muted transition-colors text-left"
                    >
                      <ExternalLink className="w-4 h-4 text-muted-foreground" /> View public page
                    </a>
                  )}
                  <div className="my-1 border-t border-border" />
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-foreground hover:bg-muted transition-colors text-left"
                  >
                    <LogOut className="w-4 h-4 text-muted-foreground" /> Sign out
                  </button>
                </div>
              )}
            </div>

            {role === "program" && onSchedule && (
              <button onClick={() => onSchedule()}
                className="hidden sm:flex items-center gap-2 px-3 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-semibold hover:bg-primary/90 transition-colors">
                <Plus className="w-3.5 h-3.5" />
                Quick Add
              </button>
            )}
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto px-5 lg:px-6 py-5 scrollbar-hide">
          <Outlet />
        </main>
      </div>
      </PageHeaderContext.Provider>

      {checkInStudent && (
        <ScheduleModal defaultStudent={checkInStudent} defaultType="check-in" onClose={() => setCheckInStudent(null)} />
      )}

      {profilePanel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setProfilePanel(null)}>
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">
                  {profilePanel === "account" ? "Account" : "Preferences"}
                </p>
                <h2 className="font-display font-semibold text-foreground text-xl">
                  {profilePanel === "account" ? user.name : "Workspace preferences"}
                </h2>
              </div>
              <button onClick={() => setProfilePanel(null)} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors" aria-label="Close">
                <X className="w-4 h-4" />
              </button>
            </div>

            {profilePanel === "account" ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3 rounded-xl bg-muted/50 p-4">
                  <Avatar name={user.name} size={12} />
                  <div>
                    <p className="font-semibold text-foreground">{user.name}</p>
                    <p className="text-sm text-muted-foreground">{tagline}</p>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">Your account details and role determine which tutoring workflows and records you can access.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-4">
                  <div>
                    <p className="text-sm font-medium text-foreground">Appearance</p>
                    <p className="text-xs text-muted-foreground mt-1">Choose how Menya looks for you.</p>
                  </div>
                  <button onClick={toggleTheme} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted transition-colors">
                    {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                    {theme === "dark" ? "Light" : "Dark"}
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">More notification and profile controls can be added here as the account model grows.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
