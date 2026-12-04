import { Link } from "react-router";
import { TrendingUp, Mail } from "lucide-react";
import Avatar from "../../components/Avatar";
import PublicHeader from "../../components/PublicHeader";
import Eyebrow from "../../components/Eyebrow";
import { Carousel, CarouselContent, CarouselItem, CarouselPrevious, CarouselNext } from "../../app/components/ui/carousel";
import { useAlumni } from "../../context/AlumniContext";
import { alumniOutcomeMeta } from "../../lib/constants";

// The carousel arrows fill with the primary colour on hover, as on Curriculum.
const ARROW_LOOK = "bg-white border-border text-foreground hover:bg-primary hover:border-primary hover:text-primary-foreground";

export default function SuccessStories() {
  const { alumni } = useAlumni();

  const stories = alumni.filter((a) => a.isSuccessStory && a.testimonial);
  const stemCount = alumni.filter((a) => alumniOutcomeMeta[a.outcome].isStem).length;
  const stemRate = alumni.length ? Math.round((stemCount / alumni.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader />

      {/* Stories hero */}
      <section className="border-b border-border bg-background">
        <div className="max-w-6xl mx-auto px-6 sm:px-10 py-12 sm:py-16 grid lg:grid-cols-[1fr_0.8fr] gap-10 lg:gap-16 items-center">
          <div className="max-w-xl">
            <Eyebrow>Outcomes worth following</Eyebrow>
            <h1 className="font-display font-bold text-foreground text-4xl sm:text-5xl leading-[1.05] mb-5">
              Support that stays with students.
            </h1>
            <p className="text-foreground text-base sm:text-lg leading-relaxed mb-7">
              When sessions, notes, and follow-up stay visible, tutoring programs can help more students keep moving forward.
            </p>
            <Link
              to="/contact"
              className="inline-flex items-center gap-1.5 text-sm font-medium bg-primary text-primary-foreground px-5 py-2.5 rounded-lg hover:bg-primary/90 transition-colors">
              <Mail className="w-3.5 h-3.5" />Talk about your program
            </Link>
          </div>
          <div className="bg-white border border-border rounded-2xl p-6 shadow-sm">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-primary/70 mb-5">What Menya helps programs see</p>
            <div className="grid grid-cols-3 gap-4">
              {[
                [String(alumni.length), "Alumni tracked"],
                [`${stemRate}%`, "STEM outcome rate"],
                [String(stories.length), "Featured stories"],
              ].map(([value, label]) => (
                <div key={label}>
                  <p className="font-display font-bold text-foreground text-2xl leading-none">{value}</p>
                  <p className="text-muted-foreground text-xs mt-2 leading-snug">{label}</p>
                </div>
              ))}
            </div>
            <div className="border-t border-border mt-6 pt-5 flex items-center gap-2 text-xs text-muted-foreground">
              <TrendingUp className="w-4 h-4 text-muted-foreground" />
              <span>Progress is easier to understand when the record stays connected.</span>
            </div>
          </div>
        </div>
      </section>

      {/* Stories */}
      <div className="max-w-5xl mx-auto px-6 sm:px-16 py-14">
        {stories.length === 0 ? (
          <p className="text-center text-muted-foreground text-sm">No success stories flagged yet — check back soon.</p>
        ) : (
          <Carousel opts={{ align: "start" }}>
            <CarouselContent>
              {stories.map((a) => {
                const meta = alumniOutcomeMeta[a.outcome];
                return (
                  <CarouselItem key={a.id} className="sm:basis-1/2">
                    <div className="bg-white border border-border rounded-2xl p-6 flex flex-col gap-4 shadow-sm h-full">
                      <div className="flex items-center gap-3">
                        <Avatar name={a.name} size={11} />
                        <div>
                          <p className="font-display font-semibold text-foreground leading-tight">{a.name}</p>
                          <p className="text-xs text-muted-foreground">{a.location}</p>
                        </div>
                        <span className={`ml-auto text-[11px] px-2.5 py-1 rounded-full font-semibold whitespace-nowrap ${meta.cls}`}>{meta.label}</span>
                      </div>
                      <p className="text-sm text-foreground/80 italic leading-relaxed flex-1">&ldquo;{a.testimonial}&rdquo;</p>
                      {(a.institution || a.fieldOfStudy) && (
                        <p className="text-xs text-muted-foreground border-t border-border pt-3">
                          {a.institution}{a.institution && a.fieldOfStudy ? " · " : ""}{a.fieldOfStudy}
                        </p>
                      )}
                    </div>
                  </CarouselItem>
                );
              })}
            </CarouselContent>
            <CarouselPrevious className={`hidden sm:flex ${ARROW_LOOK}`} />
            <CarouselNext className={`hidden sm:flex ${ARROW_LOOK}`} />
          </Carousel>
        )}
      </div>

      {/* Footer callout */}
      <div className="border-t border-border">
        <div className="max-w-3xl mx-auto px-6 py-10 text-center flex flex-col items-center gap-3">
          <div className="flex items-center gap-1.5 text-primary text-sm font-medium">
            Want to support students like these?
          </div>
          <Link
            to="/contact"
            className="flex items-center gap-1.5 text-sm font-medium bg-primary text-primary-foreground px-5 py-2.5 rounded-lg hover:bg-primary/90 transition-colors"
          >
            <Mail className="w-3.5 h-3.5" />Contact Us
          </Link>
        </div>
      </div>
    </div>
  );
}
