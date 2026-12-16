"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { SplitText } from "gsap/SplitText";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useTranslations } from "next-intl";
import Avatar from "./Avatar";
import ScopeBar from "./ScopeBar";
import type { TeamCopy, TeamMember } from "./OurTeam";
import { RICH } from "./rich";

gsap.registerPlugin(useGSAP, SplitText, ScrollTrigger);

// The team section, told as the client's project rather than a roster: one
// scope line across the middle, four phases pinned to it, and a byline under
// each naming the one person who looks after that phase. It replaced the card
// grid in OurTeam, which is kept (unused) in case the roster comes back.
//
// The phases and their bylines live in messages/ (Process.phases.*) — they are
// copy, not content, until the Studio grows a field for them. Only the faces
// come from Sanity: a byline's `person` is matched against the first word of a
// Team member's name ("Linh" → "Linh Vy"), so renaming someone in the Studio
// keeps their face here as long as the first name holds. No match just drops
// the face and keeps the words.
const PHASES = ["research", "design", "build", "launch"] as const;

// Static strings so Tailwind can see every class. Phases alternate above and
// below the line, each starting at the left edge of its own quarter — the
// marker on the line sits under that same edge (MARKER_AT).
const COL = [
  "lg:col-start-1",
  "lg:col-start-2",
  "lg:col-start-3",
  "lg:col-start-4",
];
const MARKER_AT = PHASES.map((_, i) => i / PHASES.length);

/** How far past a marker the rail must be before its phase lights up. */
const REACH = 0.02;

export default function TeamProcess({
  team = [],
  copy: words = {},
}: {
  team?: TeamMember[];
  copy?: TeamCopy;
}) {
  const t = useTranslations("Process");
  const container = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const timeline = useRef<HTMLDivElement>(null);

  const faceOf = (person: string) =>
    team.find(
      (m) =>
        m.name.split(/\s+/)[0].toLowerCase() === person.trim().toLowerCase(),
    )?.avatar;

  useGSAP(
    () => {
      // ── Heading ────────────────────────────────────────────────────────────
      // The same scrubbed line-by-line rise as OurTeam and WhyUs, on the same
      // data-split contract. fromTo for the reason given in WhyUs.
      gsap.utils
        .toArray<HTMLElement>("[data-split]", head.current)
        .forEach((block) => {
          const yPercent = block.dataset.split === "down" ? -150 : 150;
          SplitText.create(block, {
            type: "lines",
            mask: "lines",
            linesClass: "pb-[0.1em]",
            autoSplit: true,
            onSplit: (self) =>
              gsap.fromTo(
                self.lines,
                { yPercent },
                {
                  yPercent: 0,
                  ease: "power3.out",
                  stagger: 0.12,
                  scrollTrigger: {
                    trigger: head.current,
                    start: "top bottom",
                    end: "center center",
                    scrub: true,
                  },
                },
              ),
          });
        });

      gsap.from(gsap.utils.toArray("[data-fade]", head.current), {
        opacity: 0,
        duration: 0.8,
        ease: "power2.out",
        scrollTrigger: {
          trigger: head.current,
          start: "top 75%",
          toggleActions: "play none none reverse",
        },
      });

      const phases = gsap.utils.toArray<HTMLElement>(
        "[data-phase]",
        timeline.current,
      );

      // The reached / current state is two data attributes, styled in the
      // markup (`lg:data-reached:` / `group-data-current:`) with a CSS
      // transition — not tweens. It flips at discrete points on a scrubbed
      // rail, and a class-free attribute toggle is both cheaper per frame and
      // reversible for free when the reader scrolls back.
      const mark = (progress: number) => {
        let current = 0;
        MARKER_AT.forEach((at, i) => {
          if (progress + REACH >= at) current = i;
        });
        phases.forEach((el, i) => {
          el.toggleAttribute("data-reached", i <= current);
          el.toggleAttribute("data-current", i === current);
        });
        markers.forEach((el, i) =>
          el.toggleAttribute("data-reached", i <= current),
        );
      };

      const markers = gsap.utils.toArray<HTMLElement>(
        "[data-marker]",
        timeline.current,
      );

      // ── Breathing ──────────────────────────────────────────────────────────
      // The scope line swells around the rail's head as it travels: each tick
      // stretches by a bell curve of its distance from the head, so a crest
      // rides along with the orange tip and the line settles back behind it.
      // Milestones take the same crest, more gently, and stay a little taller
      // once reached — the passed phases read as opened.
      //
      // Positions are index arithmetic, never measured: ScopeBar spreads its
      // ticks with justify-between, so tick i sits at i / (n - 1) of the rail,
      // the same unit as the scroll progress. quickSetter because this runs on
      // every scrub update for ~120 elements.
      const SWELL = { tick: 2.4, marker: 0.7, reached: 0.25, width: 0.035 };
      const bell = (d: number) => Math.exp(-((d / SWELL.width) ** 2));
      const breathe = (progress: number) => {
        // Faded in over the first and last 3% of the run, so nothing is left
        // swollen at either end of the pin (where the tick entrance owns
        // scaleY).
        const envelope = Math.min(1, progress / 0.03, (1 - progress) / 0.03);
        ticks.forEach((set, i) =>
          set(
            1 + SWELL.tick * envelope * bell(i / (ticks.length - 1) - progress),
          ),
        );
        markerSetters.forEach((set, i) =>
          set(
            1 +
              (progress + REACH >= MARKER_AT[i] ? SWELL.reached : 0) +
              SWELL.marker * envelope * bell(MARKER_AT[i] - progress),
          ),
        );
      };
      const ticks = gsap.utils
        .toArray<HTMLElement>("[data-tick]", timeline.current)
        .map((el) => gsap.quickSetter(el, "scaleY") as (v: number) => void);
      const markerSetters = markers.map(
        (el) => gsap.quickSetter(el, "scaleY") as (v: number) => void,
      );

      const mm = gsap.matchMedia();

      // ── Desktop: pinned, scrubbed rail ──────────────────────────────────────
      // The stage pins for a viewport and a half while the orange rail runs
      // the length of the scope line, its head riding the tip. Each phase
      // lights as the head passes its marker; the newest one takes the accent.
      mm.add(
        "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
        () => {
          mark(0);

          // The graduations draw left to right as the line comes into view,
          // so the scope reads as a timeline before the rail starts moving.
          // fromTo: the markup ships collapsed (ScopeBar's `collapsed`).
          gsap.fromTo(
            "[data-tick]",
            { scaleY: 0 },
            {
              scaleY: 1,
              duration: 0.5,
              ease: "power4.out",
              stagger: { amount: 0.6, from: "start" },
              // Both this and the swell write scaleY. Normally the entrance is
              // long finished before the pin starts, but a jump straight into
              // the pin (an anchor link, a reload) runs them together and the
              // entrance lands last — so hand the ticks back to the swell.
              onComplete: () => breathe(tl.scrollTrigger?.progress ?? 0),
              scrollTrigger: {
                trigger: timeline.current,
                start: "top 80%",
                toggleActions: "play none none reverse",
              },
            },
          );

          const rail =
            timeline.current!.querySelector<HTMLElement>("[data-rail]")!;

          const tl = gsap.timeline({
            defaults: { ease: "none" },
            scrollTrigger: {
              trigger: stage.current,
              start: "top top",
              // A function so it survives resize — see CLAUDE.md.
              end: () => "+=" + window.innerHeight * 1.5,
              pin: true,
              scrub: true,
              invalidateOnRefresh: true,
              onUpdate: (self) => {
                mark(self.progress);
                breathe(self.progress);
              },
            },
          });

          // scaleX for the fill and x for the head: both compositor-only. The
          // head's travel is read off the rail's width, hence the function
          // value and invalidateOnRefresh above.
          tl.fromTo("[data-fill]", { scaleX: 0 }, { scaleX: 1 }, 0).fromTo(
            "[data-head]",
            { x: 0 },
            { x: () => rail.offsetWidth },
            0,
          );
        },
      );

      // ── Mobile and reduced motion: a plain list ────────────────────────────
      // No pin: the phases stack, every one is shown as reached, and each
      // fades up on its own as it scrolls in.
      mm.add("(max-width: 1023px), (prefers-reduced-motion: reduce)", () => {
        phases.forEach((el) => el.setAttribute("data-reached", ""));
        gsap.set("[data-tick]", { scaleY: 1 });
        gsap.set("[data-fill]", { scaleX: 1 });

        phases.forEach((el) =>
          gsap.from(el, {
            opacity: 0,
            y: 24,
            duration: 0.8,
            ease: "power3.out",
            scrollTrigger: {
              trigger: el,
              start: "top 85%",
              toggleActions: "play none none reverse",
            },
          }),
        );
      });
    },
    { scope: container },
  );

  return (
    <section ref={container} id="our-team" className="relative">
      <div
        ref={stage}
        className="mx-auto flex w-full flex-col gap-space-4x px-space-base py-[15vh] lg:h-svh lg:w-[92vw] lg:justify-center lg:gap-space-3x lg:px-[1vw] lg:py-space-3x"
      >
        {/* ── Heading ── */}
        <div
          ref={head}
          className="flex flex-col gap-space-base lg:flex-row lg:items-end lg:justify-between"
        >
          <div className="flex flex-col">
            <p
              data-split="up"
              className="text-xs text-foreground/75 uppercase lg:text-sm"
            >
              {words.label ?? t("label")}
            </p>
            <h2
              data-split="up"
              className="heading-style text-2xl leading-heading lg:text-4xl"
            >
              {t.rich("title", RICH)}
            </h2>
          </div>
          <p data-fade className="max-w-[32ch] text-sm leading-body lg:text-md">
            {t("body")}
          </p>
        </div>

        {/* ── Timeline ──
            lg: four columns × three rows — phases above the line in row 1,
            the scope line in row 2, phases below it in row 3. Below lg the
            line is hidden and the phases stack, each hung on a dashed rule. */}
        <div
          ref={timeline}
          className="flex flex-col gap-space-2x lg:grid lg:grid-cols-4 lg:grid-rows-[1fr_auto_1fr] lg:gap-0"
        >
          {PHASES.map((id, i) => {
            const above = i % 2 === 0;
            const person = t(`phases.${id}.person`);
            const face = faceOf(person);
            return (
              <article
                key={id}
                data-phase
                className={`group flex border-l border-dashed border-foreground/30 pl-space-base transition-opacity duration-500 lg:border-0 lg:pl-0 lg:opacity-35 lg:data-reached:opacity-100 ${COL[i]} ${
                  above
                    ? "lg:row-start-1 lg:flex-col-reverse lg:self-end"
                    : "lg:row-start-3 lg:flex-col lg:self-start"
                } flex-col`}
              >
                {/* The dashed pin from the line to the phase. Hidden below lg,
                    where the article's own left border does that job.

                    It lines up with its milestone because both sit on the
                    same x: the grid has no column gap (the gutter is the
                    content's right padding instead), so a column's left edge
                    IS the marker's `left: i / 4`. Same 2px weight, same -1px
                    pull, so the dashes continue the milestone rather than
                    sitting beside it. */}
                <span
                  aria-hidden
                  className="-ml-px hidden h-space-2x w-0.5 border-l-2 border-dashed border-foreground/50 transition-colors duration-500 group-data-current:border-accent lg:block"
                />
                <div
                  className={`flex flex-col gap-space--1x lg:pr-space-base ${above ? "lg:pb-space--1x" : "lg:pt-space--1x"}`}
                >
                  <span className="text-xs font-semibold text-foreground/60 transition-colors duration-500 group-data-current:text-accent lg:text-sm">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className="heading-style text-2xl leading-heading transition-colors duration-500 group-data-current:text-accent lg:text-3xl">
                    {t(`phases.${id}.name`)}
                  </h3>
                  <p className="max-w-[30ch] text-sm leading-body lg:text-base">
                    {t(`phases.${id}.body`)}
                  </p>
                  {/* The byline — a small face and a name, like the author
                      line of a post. The phase name is the headline; the
                      person is who signed it. */}
                  <p className="mt-space--2x flex items-center gap-space--1x text-sm font-semibold">
                    {face && (
                      <Avatar
                        {...face}
                        className="w-8 shrink-0 rounded-full lg:w-9"
                      />
                    )}
                    <span>
                      {person}
                      <span className="font-normal text-foreground/60">
                        , {t(`phases.${id}.role`)}
                      </span>
                    </span>
                  </p>
                </div>
              </article>
            );
          })}

          {/* ── The scope line ── row 2, full width. The ticks are ScopeBar's
              ruler; on top of it a faint base rule, the orange fill that the
              scroll scrubs, its head, and a tall marker at each phase. */}
          <div
            aria-hidden
            data-rail
            className="relative hidden h-space-3x lg:col-span-4 lg:row-start-2 lg:block"
          >
            <ScopeBar collapsed count={121} major={10} />
            <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-foreground/30" />
            {/* Centred with calc/margins rather than translate utilities on
                the two tweened layers: Tailwind v4 writes those as the CSS
                `translate` property, which GSAP folds into its own x/y the
                first time it touches the element (see OurTeam's tiles). */}
            <div
              data-fill
              className="absolute inset-x-0 top-[calc(50%-1px)] h-0.5 origin-left scale-x-0 bg-accent"
            />
            {/* The milestones. Full rail height so they meet the pins above
                and below; top-0 rather than translate-centred, since GSAP
                scales them (see the fill's note above). */}
            {MARKER_AT.map((at, i) => (
              <span
                key={i}
                data-marker
                className="absolute top-0 -ml-px h-full w-0.5 bg-foreground transition-colors duration-500 data-reached:bg-accent"
                style={{ left: `${at * 100}%` }}
              />
            ))}
            <div
              data-head
              className="absolute top-1/2 left-0 -mt-1.75 -ml-1.75 size-3.5 rounded-full border-2 border-background bg-accent"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
