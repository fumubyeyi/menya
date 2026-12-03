import { useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, Pencil, Mail, Phone, Linkedin, ExternalLink, Sparkles, HeartHandshake, TrendingUp, Flame, BookOpen } from "lucide-react";
import Avatar from "../../components/Avatar";
import EditAlumniModal from "../../components/EditAlumniModal";
import DetailSection, { FactList, detailTable as t } from "../../components/DetailSection";
import { students } from "../../data";
import { useAlumni } from "../../context/AlumniContext";
import { alumniOutcomeMeta, followUpStatusMeta, exitReasonMeta, verificationMeta } from "../../lib/constants";
import type { AlumniRecord, ExitReason } from "../../types";

export default function AlumniDetail() {
  const { id } = useParams<{ id: string }>();
  const { alumni, updateAlumnus } = useAlumni();
  const [editing, setEditing] = useState(false);

  const back = (
    <Link to="/program/alumni/directory" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
      <ArrowLeft className="w-4 h-4" /> Alumni
    </Link>
  );

  const alumnus = alumni.find((a) => a.id === Number(id));
  if (!alumnus) return (
    <div className="p-6 max-w-screen-xl mx-auto space-y-3">
      {back}
      <p className="text-muted-foreground">Alumni record not found.</p>
    </div>
  );

  const outcomeMeta   = alumniOutcomeMeta[alumnus.outcome];
  const exitMeta      = exitReasonMeta[alumnus.exitReason as ExitReason];
  const vMeta         = verificationMeta[alumnus.verification];
  const followUpMeta  = followUpStatusMeta[alumnus.followUpStatus];
  const student       = alumnus.studentId ? students.find((s) => s.id === alumnus.studentId) : undefined;
  const isCollege     = alumnus.outcome.includes("college");

  const handleSave = (updated: AlumniRecord) => {
    updateAlumnus(updated);
    setEditing(false);
  };

  return (
    <div className="p-6 space-y-5 max-w-screen-xl mx-auto">
      {back}

      {/* Hero banner: deep teal (the program primary, darkened) so white text reads in light and dark */}
      <div className="rounded-xl overflow-hidden border border-border" style={{ background: "linear-gradient(135deg, #0F5F55 0%, #0B2A26 100%)" }}>
        <div className="p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <Avatar name={alumnus.name} size={16} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-display font-bold text-white">{alumnus.name}</h1>
              {alumnus.isSuccessStory && (
                <span className="text-[11px] px-2 py-0.5 rounded-full font-mono bg-amber-400/20 text-amber-100 inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />Success Story
                </span>
              )}
            </div>
            <p className="text-sm text-white/60 mt-0.5">Grade {alumnus.lastGrade} (final) · {alumnus.location}</p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              <span className={`text-[11px] px-2.5 py-1 rounded-full font-mono ${exitMeta.cls}`}>{exitMeta.label} · {alumnus.exitYear}</span>
              <span className={`text-[11px] px-2.5 py-1 rounded-full font-mono inline-flex items-center gap-1 ${outcomeMeta.cls}`}>
                <outcomeMeta.Icon className="w-3 h-3" />{outcomeMeta.label}
              </span>
              <span className={`text-[11px] px-2.5 py-1 rounded-full font-mono inline-flex items-center gap-1 ${vMeta.cls}`}>
                <vMeta.Icon className="w-3 h-3" />{vMeta.label}
              </span>
              {alumnus.openToMentoring && (
                <span className="text-[11px] px-2.5 py-1 rounded-full font-mono bg-white/15 text-white inline-flex items-center gap-1">
                  <HeartHandshake className="w-3 h-3" />Open to Mentor
                </span>
              )}
            </div>
          </div>
          <button onClick={() => setEditing(true)} className="flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-lg bg-white text-[#0B2A26] hover:bg-white/90 transition-colors">
            <Pencil className="w-4 h-4" /> Edit Record
          </button>
        </div>

        {(alumnus.email || alumnus.phone || alumnus.linkedIn) && (
          <div className="flex flex-wrap gap-4 px-6 py-3 border-t border-white/10">
            {alumnus.email && (
              <a href={`mailto:${alumnus.email}`} className="flex items-center gap-1.5 text-sm text-white/80 hover:text-white transition-colors">
                <Mail className="w-3.5 h-3.5" />{alumnus.email}
              </a>
            )}
            {alumnus.phone && (
              <a href={`tel:${alumnus.phone}`} className="flex items-center gap-1.5 text-sm text-white/80 hover:text-white transition-colors">
                <Phone className="w-3.5 h-3.5" />{alumnus.phone}
              </a>
            )}
            {alumnus.linkedIn && (
              <a href={`https://${alumnus.linkedIn.replace(/^https?:\/\//, "")}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm text-white/80 hover:text-white transition-colors">
                <Linkedin className="w-3.5 h-3.5" />{alumnus.linkedIn}
              </a>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Main: their words, check-ins (table), notes */}
        <div className="lg:col-span-2 space-y-5 min-w-0">
          {alumnus.isSuccessStory && alumnus.testimonial && (
            // A white card with an amber edge, like the attention boxes elsewhere.
            <figure className="bg-card border border-border border-l-4 border-l-amber-500 rounded-xl p-5">
              <figcaption className="text-sm font-semibold text-foreground mb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" aria-hidden />In their words
              </figcaption>
              <blockquote className="text-sm text-foreground italic leading-relaxed">&ldquo;{alumnus.testimonial}&rdquo;</blockquote>
            </figure>
          )}

          <DetailSection id="check-ins" title="Check-ins" flush
            note={alumnus.checkIns.length ? `${alumnus.checkIns.length} since leaving the program, oldest first` : undefined}>
            {alumnus.checkIns.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted-foreground">No check-ins logged yet. Add one with Edit Record.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className={`${t.table} min-w-[36rem]`}>
                  <thead><tr className={t.headRow}>
                    <th scope="col" className={t.th}>When</th>
                    <th scope="col" className={t.th}>Date</th>
                    <th scope="col" className={t.th}>Outcome</th>
                    <th scope="col" className={t.th}>Note</th>
                  </tr></thead>
                  <tbody className="divide-y divide-border">
                    {alumnus.checkIns.map((c, i) => {
                      const cMeta  = alumniOutcomeMeta[c.outcome];
                      return (
                        <tr key={i} className="align-top">
                          <td className={`${t.td} whitespace-nowrap font-medium text-foreground`}>{c.timeframe}</td>
                          <td className={`${t.td} whitespace-nowrap font-mono text-foreground`}>{c.date}</td>
                          <td className={t.td}>
                            <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold inline-flex items-center gap-1 whitespace-nowrap ${cMeta.cls}`}>
                              {cMeta.label}
                            </span>
                          </td>
                          <td className={`${t.td} text-muted-foreground`}>{c.note ?? ""}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </DetailSection>

          <DetailSection id="notes" title="Follow-up notes">
            {alumnus.notes
              ? <p className="text-sm text-foreground leading-relaxed">{alumnus.notes}</p>
              : <p className="text-sm text-muted-foreground">No notes yet.</p>}
          </DetailSection>
        </div>

        {/* Side: follow-up details, then how they did in the program */}
        <div className="space-y-5 min-w-0">
          <DetailSection id="details" title="Details">
            <FactList facts={[
              { label: "Follow-up", value: (
                <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold inline-flex items-center gap-1 ${followUpMeta.cls}`}>
                  <followUpMeta.Icon className="w-3 h-3" aria-hidden />{followUpMeta.label}
                </span>
              ) },
              { label: "Last contact", value: <span className="font-mono">{alumnus.lastContact}</span> },
              { label: "Follow-up by", value: alumnus.assignedStaff },
              ...(alumnus.institution ? [{ label: isCollege ? "Institution" : "Employer", value: alumnus.institution }] : []),
              ...(alumnus.fieldOfStudy ? [{ label: isCollege ? "Major" : "Field", value: alumnus.fieldOfStudy }] : []),
              { label: "High school", value: alumnus.hsGraduated ? "Graduated" : "Not yet" },
            ]} />
          </DetailSection>

          {student && (
            <DetailSection id="program" title="In the program"
              action={<Link to={`/program/students/${student.id}`} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline whitespace-nowrap"><ExternalLink className="w-3 h-3" aria-hidden />Student profile</Link>}>
              <FactList facts={[
                { label: "Final progress", value: <span className="inline-flex items-center gap-1 font-mono"><TrendingUp className="w-3.5 h-3.5 text-muted-foreground" aria-hidden />{student.progress}%</span> },
                { label: "Sessions", value: <span className="inline-flex items-center gap-1 font-mono"><BookOpen className="w-3.5 h-3.5 text-muted-foreground" aria-hidden />{student.sessions}</span> },
                { label: "Streak", value: <span className="inline-flex items-center gap-1 font-mono"><Flame className="w-3.5 h-3.5 text-brand-amber" aria-hidden />{student.streak} day{student.streak === 1 ? "" : "s"}</span> },
                { label: "Courses", value: student.courses.join(", ") },
              ]} />
            </DetailSection>
          )}
        </div>
      </div>

      {editing && (
        <EditAlumniModal alumnus={alumnus} onClose={() => setEditing(false)} onSave={handleSave} />
      )}
    </div>
  );
}
