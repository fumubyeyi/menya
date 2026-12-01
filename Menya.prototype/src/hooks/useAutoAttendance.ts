import { useCallback } from "react";
import { useAttendance } from "../context/AttendanceContext";
import { useSessions } from "../context/SessionsContext";
import { attendanceForSession } from "../lib/constants";
import type { Session } from "../types";

// Online attendance is automatic: when a student leaves a video session in
// Menya, they're marked present for it (auto: true). A student who never
// joins has no record, and the tutor's Attendance page shows them absent
// once the session has ended. Tutors can still review and correct either.
export function useMarkJoined() {
  const { sessions } = useSessions();
  const { attendanceSessions, addAttendanceSession } = useAttendance();
  return useCallback((session: Session, studentId: number) => {
    if (session.location === "in-person") return;
    // Already marked (automatically or by the tutor): leave it alone.
    if (attendanceForSession(session, sessions, attendanceSessions)) return;
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    addAttendanceSession({
      tutorId: session.tutorId,
      scope: "course",
      course: session.course,
      date: session.date ?? today,
      sessionId: session.id,
      auto: true,
      entries: [{ studentId, status: "present" }],
    });
  }, [sessions, attendanceSessions, addAttendanceSession]);
}
