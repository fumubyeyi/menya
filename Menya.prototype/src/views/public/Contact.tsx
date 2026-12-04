import { useState } from "react";
import { Mail, Phone, Send, CheckCircle2 } from "lucide-react";
import PublicHeader from "../../components/PublicHeader";
import Eyebrow from "../../components/Eyebrow";

const CONTACT_NAME = "Françoise Umubyeyi";
const CONTACT_EMAIL = "contact@menya.example.org";

const field = "w-full px-3 py-2.5 bg-background border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25";
const label = "text-[11px] font-mono text-muted-foreground uppercase tracking-wider";
const reach = "flex items-center gap-3 bg-white border border-border rounded-xl px-4 py-3 hover:border-primary/40 transition-colors";

// Contact: why to get in touch and how to reach us on the left, a short form
// on the right. The prototype has no backend, so Send opens the visitor's
// mail app with the message filled in, then thanks them.
export default function Contact() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [program, setProgram] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const subject = `Menya pilot${program ? `: ${program}` : ""}`;
    const body = `${message}\n\n${name}${program ? `, ${program}` : ""}\n${email}`;
    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setSent(true);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <PublicHeader />

      <section className="flex-1">
        <div className="w-full max-w-6xl mx-auto px-6 sm:px-10 py-12 sm:py-16 grid lg:grid-cols-[1fr_0.9fr] gap-10 lg:gap-16 items-start">
          <div className="max-w-xl">
            <Eyebrow>Start with your workflow</Eyebrow>
            <h1 className="font-display font-bold text-foreground text-4xl sm:text-5xl leading-[1.05] mb-5">
              Keep the next student from being missed.
            </h1>
            <p className="text-foreground text-base sm:text-lg leading-relaxed mb-6">
              Tell us how your program tracks tutoring today. We can show you where Menya brings the work together.
            </p>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-md mb-8">
              We are especially interested in programs coordinating volunteer tutors, recurring sessions, and student progress across a team.
            </p>
            {/* Direct ways to reach us */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
              <a href={`mailto:${CONTACT_EMAIL}`} className={reach}>
                <span className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0"><Mail className="w-4 h-4 text-primary" aria-hidden /></span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground leading-tight">{CONTACT_NAME}</span>
                  <span className="block text-xs text-muted-foreground">{CONTACT_EMAIL}</span>
                </span>
              </a>
              <a href="tel:+10000000000" className={reach}>
                <span className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0"><Phone className="w-4 h-4 text-primary" aria-hidden /></span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground leading-tight">Phone</span>
                  <span className="block text-xs text-muted-foreground font-mono">(000) 000-0000</span>
                </span>
              </a>
            </div>
          </div>

          <div className="w-full max-w-md lg:justify-self-end bg-white border border-border rounded-2xl shadow-sm p-6 sm:p-8">
            {sent ? (
              <div className="flex flex-col items-center text-center gap-3 py-8" role="status">
                <CheckCircle2 className="w-10 h-10 text-primary" aria-hidden />
                <h2 className="font-display font-bold text-foreground text-xl">Thanks{name ? `, ${name.split(" ")[0]}` : ""}!</h2>
                <p className="text-sm text-muted-foreground max-w-xs">Your mail app should have opened with your message. Send it from there and we'll get back to you within two working days.</p>
                <button type="button" onClick={() => setSent(false)} className="mt-2 text-sm font-semibold text-primary hover:underline">Write another message</button>
              </div>
            ) : (
              <form onSubmit={send} className="space-y-4">
                <div>
                  <h2 className="font-display font-bold text-foreground text-2xl leading-none mb-1">Request a pilot</h2>
                  <p className="text-sm text-muted-foreground">No cost and little setup.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className={label}>Your name</span>
                    <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Jordan Rivera" autoComplete="name" className={field} />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className={label}>Email</span>
                    <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@program.org" autoComplete="email" className={field} />
                  </label>
                </div>
                <label className="flex flex-col gap-1.5">
                  <span className={label}>Program</span>
                  <input value={program} onChange={(e) => setProgram(e.target.value)} placeholder="Name of your tutoring program" autoComplete="organization" className={field} />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className={label}>How do you track tutoring today?</span>
                  <textarea required rows={4} value={message} onChange={(e) => setMessage(e.target.value)}
                    placeholder="Spreadsheets, a shared calendar, paper sign-in sheets…" className={`${field} resize-none`} />
                </label>
                <button type="submit"
                  className="w-full flex items-center justify-center gap-2 py-3 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:bg-primary/90 active:scale-[0.98] transition-all">
                  <Send className="w-4 h-4" aria-hidden /> Send
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
