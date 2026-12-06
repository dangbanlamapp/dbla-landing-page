"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { SplitText } from "gsap/SplitText";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useTranslations } from "next-intl";
import ProgressRing from "./ProgressRing";
import { FALL_REST, fallFromSeam, SEAM_SCALE } from "./circle-fall";
import ScopeBar from "./ScopeBar";
import { RICH, richHeading, type RichHeading } from "./rich";

gsap.registerPlugin(useGSAP, SplitText, ScrollTrigger);

// ── The ruler ────────────────────────────────────────────────────────────────
// Services ends on a beige circle on orange; Projects opens on an orange
// circle on beige. The two are exact inverses on the same crosshair, and this
// section is the hinge between them: one pinned scene that starts on
// Services' last frame and ends on Projects' first, with the scope ruler from
// Services on screen the whole way through. Nothing slides over anything —
// both hand-overs are swaps between identical images (see `afterServices` and
// `beforeProjects` below).
//
//   open     the orange parts along the ruler, the beige circle sinks into
//            the cross
//   read     the lead hangs above the ruler on the left, the promise below it
//            on the right, an orange dimension line measures the gap
//   close    the copy leaves through its masks, the dimension line gathers to
//            the centre as the Projects frame grows out of it, and the ruler
//            bends up into the frame's tick ring
//   hand     OUR PROJECTS rises into the frame — Projects' own first frame,
//            drawn here so the swap is invisible
//
// Every position below is in viewports of scroll: the pin is PIN viewports
// long and the timeline's unit of time is one of them, the same contract
// Services and Projects keep.
//
// The beats are chained off each other rather than placed by hand, so that
// something is always moving and there is no stretch of scroll where nothing
// happens. Retime one beat and everything after it moves with it.
const OPEN_AT = 0;
const OPEN = 0.65;
// The copy comes in once the sheets are halfway open, not after they finish.
// The sheets run on a symmetric in-out, so halfway is exactly OPEN / 2.
const COPY_AT = OPEN_AT + OPEN / 2;
const COPY = 0.8;
// The dimension line starts drawing while the copy is still settling.
const MEASURE_AT = COPY_AT + 0.6;
const MEASURE = 0.7;
// The only beat where nothing moves: a short read once the line has landed.
// Kept as short as reading allows.
const HOLD = 0.25;
const EXIT_AT = MEASURE_AT + MEASURE + HOLD;
const EXIT = 0.5;
const CURL_AT = EXIT_AT + 0.2;
const CURL = 1;
const FRAME_AT = EXIT_AT + 0.4;
const FRAME = 0.7;
const HANDOFF_AT = FRAME_AT + FRAME;
const HANDOFF = 0.45;
const HANDOFF_STAGGER = 0.12;
// The pin ends the moment the heading lands, with no idle scroll before
// Projects takes over. The heading is two lines ("our / projects"), so its
// last line starts one stagger after the first. A Studio heading that wraps to
// more lines would still be rising when the pin ends, and its last line would
// snap into place on the swap. Lengthen PIN if that ever happens.
const PIN = HANDOFF_AT + HANDOFF + HANDOFF_STAGGER;

// The curled ruler and the real dial cross-fade over this window at the end
// of the curl. They cannot simply be the same marks: the ruler has 157 ticks
// across the screen (79 below lg) and the dial has 288 round its
// circumference, so the ruler lands as a coarser ring on the dial's exact
// circle and the dial densifies it. ProgressRing then has to be the real one
// because it is what Projects shows on the other side of the swap.
const SWAP_AT = CURL_AT + CURL - 0.25;
const SWAP = 0.25;

// ProgressRing's geometry, restated: a tick reaches TICK_LENGTH percent of the
// diameter inward from the rim, and the ring is RING_SCALE frame diameters
// across (Projects hands it calc(var(--frame-d)*1.15)). Keep both in step with
// those two places — they are what make the curled ruler land on the dial.
const RING_SCALE = 1.15;
const RING_TICK = 0.015;

// The ruler's two tick tones, as ScopeBar paints them (foreground at 60% for
// the long graduations, 25% for the short ones). The dial's track is drawn at
// 25% too, so the long ticks fade by this ratio as they bend.
const MAJOR_TO_TRACK = 0.25 / 0.6;

/** The Studio's Homepage → Motto. Each field missing falls back to messages/. */
export type MottoCopy = { label?: string; lead?: string; title?: RichHeading };

export default function OurMotto({
  copy: words = {},
  projectsTitle,
  afterServices = true,
  beforeProjects = true,
}: {
  copy?: MottoCopy;
  /** Projects' heading, which this section draws in its last frame. */
  projectsTitle?: RichHeading;
  /**
   * Services is rendered directly above. The section then pulls itself up a
   * viewport so its pin starts exactly where Services' pin releases, and stays
   * hidden until it does — it would otherwise be seen sliding up over the
   * pinned Services. Without Services it is an ordinary section that scrolls
   * in.
   */
  afterServices?: boolean;
  /**
   * Projects is rendered directly below, tucked a viewport up under this pin
   * (see its mt-[-100vh]). The section then hides itself the moment its pin
   * releases, uncovering the identical frame Projects is pinned on. Without
   * Projects it stays and scrolls away like any other section.
   */
  beforeProjects?: boolean;
}) {
  const t = useTranslations("Motto");
  const tProjects = useTranslations("Projects");
  const container = useRef<HTMLElement>(null);
  const disc = useRef<HTMLDivElement>(null);
  const cross = useRef<HTMLDivElement>(null);
  const xLine = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const section = container.current;
      if (!section) return;

      const show = () => gsap.set(section, { visibility: "visible" });
      const hide = () => gsap.set(section, { visibility: "hidden" });

      // ── The curl ───────────────────────────────────────────────────────────
      // The ruler bends. Rather than tween each tick between two fixed poses —
      // which would send them flying straight across the chord — one number,
      // curl.p, is scrubbed from 0 to 1 and every tick is placed on the arc
      // that number describes:
      //
      //   p = 0   a straight line the width of the screen, ticks upright
      //   p = 1   a closed circle of radius R on the centre, ticks radial
      //
      // In between the ruler is an arc of constant curvature bending upward
      // about its middle tick, with its length easing from the screen width
      // down to the ring's circumference, while the whole thing sinks by p·R
      // so the circle it closes into is centred where the frame is. Each tick
      // keeps its arc-length position, so the graduations stay evenly spaced
      // all the way round — it reads as the same ruler, bent.
      //
      // Positions are measured off the layout (offsetLeft / offsetWidth ignore
      // the transforms this writes), once per refresh, so a resize re-derives
      // them; hidden ticks below lg have no offsetParent and are left out.
      type Tick = { el: HTMLElement; s: number; h: number; major: boolean };
      let ticks: Tick[] = [];
      let barWidth = 0;
      let radius = 0;
      let tickLen = 0;

      // Declared ahead of the pin: ScrollTrigger may refresh — and so call
      // onRefresh, which runs measure() and render() — while it is being
      // created.
      const ruler = section.querySelector<HTMLElement>("#motto-ruler");
      const curl = { p: 0 };

      function measure() {
        if (!ruler || !frame.current) return;
        barWidth = ruler.offsetWidth;
        const diameter = frame.current.offsetHeight * RING_SCALE;
        radius = diameter / 2;
        tickLen = diameter * RING_TICK;
        ticks = gsap.utils
          .toArray<HTMLElement>("[data-tick]", ruler)
          .filter((el) => el.offsetParent !== null)
          .map((el) => ({
            el,
            s: el.offsetLeft + el.offsetWidth / 2 - barWidth / 2,
            h: el.offsetHeight,
            major: el.hasAttribute("data-tick-major"),
          }));
      }

      function render(p: number) {
        const n = ticks.length;
        if (n < 2 || !barWidth) return;

        // Half the angle the ends finish apart from twelve o'clock: one tick
        // step short of a full turn, so the two ends land a step apart on
        // either side of the top rather than on top of each other.
        const span = (Math.PI * (n - 1)) / n;
        const shrinkTo = (radius * span) / (barWidth / 2);
        const k = 1 + (shrinkTo - 1) * p;
        const theta = 2 * span * p;

        for (const { el, s, h, major } of ticks) {
          const arc = s * k;
          let x = arc;
          let y = 0;
          let rotation = 0;

          // At p = 0 the radius is infinite; below this the arc is a line to
          // well under a pixel anyway.
          if (theta > 1e-4) {
            const r = (barWidth * k) / theta;
            const a = arc / r;
            // The ring's ticks hang inward from the rim, so their centres sit
            // half a tick inside it; the ruler's are centred on the line.
            const inner = r - (p * tickLen) / 2;
            x = inner * Math.sin(a);
            y = p * radius - r + inner * Math.cos(a);
            rotation = (-a * 180) / Math.PI;
          }

          gsap.set(el, {
            x: x - s,
            y,
            rotation,
            scaleY: 1 + (tickLen / h - 1) * p,
            opacity: major ? 1 + (MAJOR_TO_TRACK - 1) * p : 1,
          });
        }
      }

      // ── The pin ────────────────────────────────────────────────────────────
      // One trigger pins and scrubs, as in Services and Projects. Pin spacing
      // stays on: this section supplies its own PIN viewports of scroll, and
      // Projects' negative margin is measured against the end of that spacer.
      //
      // The four callbacks are the two hand-overs. Each fires exactly on a
      // boundary where this section and its neighbour draw the same image, so
      // flipping visibility there is the whole transition: entering (either
      // way) shows the scene, leaving hides it only on a side where a
      // neighbour is waiting underneath to take over.
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: () => "+=" + window.innerHeight * PIN,
          pin: true,
          scrub: true,
          invalidateOnRefresh: true,
          onEnter: show,
          onEnterBack: show,
          onLeave: () => {
            if (beforeProjects) hide();
          },
          onLeaveBack: () => {
            if (afterServices) hide();
          },
          onRefresh: () => {
            measure();
            render(curl.p);
          },
        },
      });

      // Nails the duration to PIN whatever is added below, so one unit of
      // time stays one viewport of scroll. Same spacer as Services.
      tl.to({}, { duration: PIN }, 0);

      // ── Open ───────────────────────────────────────────────────────────────
      // The orange Services left on screen is two half-screen sheets here, and
      // they part along the ruler — the top one up, the bottom one down. The
      // beige circle sinks into the cross at the same time. Its edge only
      // reads against the orange, so it is gone by the time the sheets are.
      //
      // The circle does not start its shrink here; it is already falling.
      // Services' last beat thumps it up and lets it fall straight back from
      // the peak. Services' final frame catches it at SEAM_SCALE, already below
      // its resting size. This fromTo picks it up at that scale, and
      // `fallFromSeam` at that speed, and carries it on to 0. That way the
      // pulse and the shrink read as one move. FALL_REST comes from that
      // curve and is not tuned here; circle-fall.ts has the maths.
      //
      // The sheets start at the very first frame of the pin, which is as early
      // as anything here can start. Before it, this section is hidden and the
      // orange still belongs to Services. They run on a gentler in-out than
      // the circle, over a shorter OPEN, so they get under way while the
      // circle is still visibly falling instead of waiting for it.
      tl.to(
        "[data-sheet='up']",
        { yPercent: -100, duration: OPEN, ease: "power2.inOut" },
        OPEN_AT,
      )
        .to(
          "[data-sheet='down']",
          { yPercent: 100, duration: OPEN, ease: "power2.inOut" },
          OPEN_AT,
        )
        .fromTo(
          disc.current,
          { scale: SEAM_SCALE },
          { scale: 0, duration: FALL_REST, ease: fallFromSeam },
          OPEN_AT,
        );

      // ── Copy ───────────────────────────────────────────────────────────────
      // Each heading passes THROUGH the ruler's band rather than bouncing
      // back: the lead rises in from below and leaves upward, the promise
      // drops in from above and leaves downward. That is why the exit's
      // yPercent is the entrance's sign flipped, not the Services mirror.
      //
      // Built inside onSplit and returned as one timeline, entrance and exit
      // together, so an autoSplit re-split kills both and the next onSplit
      // re-adds both at the same positions — the pattern Services spells out.
      const splitThrough = (el: HTMLElement) => {
        const from = el.dataset.split === "down" ? -150 : 150;

        SplitText.create(el, {
          type: "lines",
          mask: "lines",
          // leading-heading (0.75) stops the line box above the descenders,
          // so the mask would shave them; padding the line grows the mask.
          linesClass: "pb-[0.15em]",
          autoSplit: true,
          onSplit: (self) => {
            const lines = gsap.timeline();
            lines.fromTo(
              self.lines,
              { yPercent: from },
              {
                yPercent: 0,
                duration: COPY,
                ease: "power3.out",
                stagger: 0.08,
              },
              0,
            );
            lines.to(
              self.lines,
              {
                yPercent: -from,
                duration: EXIT,
                ease: "power3.in",
                stagger: 0.06,
              },
              EXIT_AT - COPY_AT,
            );
            tl.add(lines, COPY_AT);
            return lines;
          },
        });
      };

      gsap.utils
        .toArray<HTMLElement>("[data-copy] [data-split]", section)
        .forEach(splitThrough);

      tl.fromTo(
        "[data-copy] [data-fade]",
        { autoAlpha: 0, y: 12 },
        { autoAlpha: 1, y: 0, duration: COPY, ease: "power2.out" },
        COPY_AT,
      ).to(
        "[data-copy] [data-fade]",
        { autoAlpha: 0, y: -12, duration: EXIT * 0.6, ease: "power2.in" },
        EXIT_AT,
      );

      // ── Measure ────────────────────────────────────────────────────────────
      // The dimension line draws left to right along the ruler, from the lead
      // to the promise; its end caps stand up as it reaches them and the two
      // tags fade in on their ends. On the way out it shrinks to the centre —
      // the transform origin is swapped for that leg — which is exactly where
      // the Projects frame starts growing, so it reads as gathering into it.
      tl.fromTo(
        "[data-measure-line]",
        { scaleX: 0, transformOrigin: "0% 50%" },
        { scaleX: 1, duration: MEASURE, ease: "power2.inOut" },
        MEASURE_AT,
      )
        .fromTo(
          "[data-measure-cap='from']",
          { scaleY: 0 },
          { scaleY: 1, duration: MEASURE * 0.3, ease: "power2.out" },
          MEASURE_AT,
        )
        .fromTo(
          "[data-measure-cap='to']",
          { scaleY: 0 },
          { scaleY: 1, duration: MEASURE * 0.3, ease: "power2.out" },
          MEASURE_AT + MEASURE * 0.7,
        )
        .fromTo(
          "[data-measure-tag]",
          { autoAlpha: 0 },
          {
            autoAlpha: 1,
            duration: MEASURE * 0.4,
            ease: "power2.out",
            stagger: MEASURE * 0.5,
          },
          MEASURE_AT + MEASURE * 0.1,
        )
        .to(
          "[data-measure-tag], [data-measure-cap]",
          { autoAlpha: 0, duration: EXIT * 0.5, ease: "power2.in" },
          EXIT_AT,
        )
        .to(
          "[data-measure-line]",
          {
            scaleX: 0,
            transformOrigin: "50% 50%",
            duration: EXIT + 0.2,
            ease: "power3.inOut",
          },
          EXIT_AT,
        )
        .to(
          cross.current,
          { scale: 0, duration: EXIT * 0.6, ease: "power2.in" },
          EXIT_AT,
        );

      // ── The frame ──────────────────────────────────────────────────────────
      // Projects' orange circle, grown from the centre to exactly its own
      // size — the same var(--frame-d), declared on this section with the same
      // values — so at the end of the pin it sits pixel for pixel on the one
      // Projects is about to show. fromTo against the inline scale(0) it
      // ships with; a Tailwind scale-0 would compile to the CSS `scale`
      // property and multiply with GSAP's transform.
      tl.fromTo(
        frame.current,
        { scale: 0 },
        { scale: 1, duration: FRAME, ease: "power3.inOut" },
        FRAME_AT,
      );

      // The horizontal hairline of Projects' crosshair. The ruler has been
      // standing in for it; as the ruler leaves the axis to become the ring,
      // the hairline opens out from the centre behind it.
      tl.fromTo(
        xLine.current,
        { scaleX: 0 },
        { scaleX: 1, duration: CURL * 0.6, ease: "power2.inOut" },
        CURL_AT + CURL * 0.4,
      );

      // The curl itself is declared above the pin (see there); this is its
      // place on the timeline.
      measure();
      tl.fromTo(
        curl,
        { p: 0 },
        {
          p: 1,
          duration: CURL,
          ease: "power2.inOut",
          onUpdate: () => render(curl.p),
        },
        CURL_AT,
      );

      tl.to(ruler, { autoAlpha: 0, duration: SWAP, ease: "none" }, SWAP_AT);
      tl.fromTo(
        ring.current,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: SWAP, ease: "none" },
        SWAP_AT,
      );

      // ── The hand-over ──────────────────────────────────────────────────────
      // OUR PROJECTS rises into the frame with the same split, mask, padding
      // and direction as Projects' own heading, so the lines settle into
      // exactly the layout Projects has already settled into underneath.
      section.querySelectorAll<HTMLElement>("[data-handoff]").forEach((el) => {
        SplitText.create(el, {
          type: "lines",
          mask: "lines",
          linesClass: "pb-[0.15em]",
          autoSplit: true,
          onSplit: (self) => {
            const tween = gsap.fromTo(
              self.lines,
              { yPercent: 150 },
              {
                yPercent: 0,
                duration: HANDOFF,
                ease: "none",
                stagger: HANDOFF_STAGGER,
              },
            );
            tl.add(tween, HANDOFF_AT);
            return tween;
          },
        });
      });
    },
    { scope: container },
  );

  return (
    // mt-[-100vh] puts this section's top exactly where Services' pin
    // releases (that pin's spacer ends a viewport below it), so this pin
    // engages on the same scroll position, in the same place. It ships
    // `invisible` for the same reason: until then it is scrolling up over the
    // pinned Services, and the pin's onEnter is what shows it.
    //
    // z-10 keeps it above Projects, which is tucked under its last viewport
    // the same way (see there) and would otherwise paint on top, being later.
    //
    // --frame-d is Projects' declaration, verbatim: the circle this section
    // ends on has to be that section's circle to the pixel.
    <section
      ref={container}
      id="our-motto"
      className={`relative z-10 h-screen overflow-hidden bg-background [--frame-d:min(80vw,40vh)] lg:[--frame-d:min(60vh,45vw)] ${
        afterServices ? "invisible mt-[-100vh]" : ""
      }`}
    >
      {/*
        ── Services' last frame ──
        Everything in this group is drawn exactly as Services draws it at the
        end of its pin: the orange (there, a covering circle; here, two sheets
        so it can part), the 80vh beige circle, the y-line, the ruler and the
        cross. Change one there and it has to change here.
      */}
      <div
        data-sheet="up"
        className="absolute inset-x-0 top-0 h-1/2 bg-accent"
      ></div>
      <div
        data-sheet="down"
        className="absolute inset-x-0 bottom-0 h-1/2 bg-accent"
      ></div>
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          ref={disc}
          className="aspect-square h-[80vh] shrink-0 rounded-full bg-background"
        ></div>
      </div>

      {/* Projects' horizontal hairline, which opens out behind the curl. */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          ref={xLine}
          style={{ transform: "scaleX(0)" }}
          className="h-px w-full bg-black opacity-10"
        ></div>
      </div>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="h-full w-px bg-black opacity-10"></div>
      </div>

      <ScopeBar id="motto-ruler" mobileEvery={2} />

      {/*
        ── The dimension line ──
        Inset from the edges so it measures the gap between the two headings
        rather than the whole screen. The line and caps sit centred on the
        ruler; the tags hang off the ends, "from" above, "to" below, each on
        the side of its heading.
      */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-[12%] top-1/2 lg:inset-x-[20%]"
      >
        <div
          data-measure-line
          style={{ transform: "scaleX(0)" }}
          className="absolute inset-x-0 -top-[1.5px] h-[3px] bg-accent"
        ></div>
        <div
          data-measure-cap="from"
          style={{ transform: "scaleY(0)" }}
          className="absolute -top-3.5 left-0 h-7 w-0.5 bg-accent"
        ></div>
        <div
          data-measure-cap="to"
          style={{ transform: "scaleY(0)" }}
          className="absolute -top-3.5 right-0 h-7 w-0.5 bg-accent"
        ></div>
        <p
          data-measure-tag
          className="invisible absolute bottom-3 left-2.5 text-xs font-bold tracking-heading text-foreground uppercase"
        >
          {t("measureFrom")}
        </p>
        <p
          data-measure-tag
          className="invisible absolute top-3 right-2.5 text-xs font-bold tracking-heading text-accent uppercase"
        >
          {t("measureTo")}
        </p>
      </div>

      <div
        ref={cross}
        className="absolute inset-0 flex flex-col items-center justify-center"
      >
        <div className="relative flex h-5 w-5 items-center justify-center">
          <div className="absolute inset-0 flex items-center">
            <div className="h-px w-full bg-black"></div>
          </div>
          <div className="absolute inset-0 flex justify-center">
            <div className="h-full w-px bg-black"></div>
          </div>
        </div>
      </div>

      {/*
        ── The statement ──
        The lead hangs above the ruler on the left, the promise sits below it
        on the right — two ends of one measurement. Both are anchored to the
        centre line rather than placed in a flow, so the ruler always runs
        through the gap between them at any type size.
      */}
      <div data-copy className="pointer-events-none absolute inset-0">
        <div className="absolute bottom-1/2 left-space-base mb-space-3x lg:left-space-5x">
          <p
            data-fade
            className="invisible mb-space--2x text-sm text-foreground/75 uppercase"
          >
            {words.label ?? t("label")}
          </p>
          <p
            data-split="up"
            className="heading-style max-w-[8em] text-xl text-balance lg:text-4xl"
          >
            {words.lead ?? t("lead")}
          </p>
        </div>
        <div className="absolute top-1/2 right-space-base mt-space-3x text-right lg:right-space-5x">
          <h2 data-split="down" className="heading-style text-xl lg:text-4xl">
            {words.title ? richHeading(words.title) : t.rich("title", RICH)}
          </h2>
        </div>
      </div>

      {/*
        ── Projects' first frame ──
        The frame, its heading and its dial, in Projects' own markup and
        classes, centred on the same crosshair. Decorative here — the real
        heading is in Projects, which takes over on the next scroll position —
        so the copy is a <p> and the whole group is aria-hidden.
      */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div
          ref={frame}
          style={{ transform: "scale(0)" }}
          className="relative aspect-square h-[var(--frame-d)] shrink-0 rounded-full"
        >
          <div className="absolute inset-0 rounded-full bg-accent"></div>
          <div className="absolute inset-0 flex items-center justify-center p-space-base">
            <p
              data-handoff
              className="heading-style text-center text-2xl leading-heading text-white lg:text-4xl"
            >
              {projectsTitle
                ? richHeading(projectsTitle)
                : tProjects.rich("title", RICH)}
            </p>
          </div>
        </div>
      </div>
      <div ref={ring} aria-hidden className="invisible absolute inset-0">
        <ProgressRing
          size={`calc(var(--frame-d)*${RING_SCALE})`}
          trackClass="stroke-foreground/25"
        />
      </div>
    </section>
  );
}
