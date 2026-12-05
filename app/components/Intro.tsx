"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { SplitText } from "gsap/SplitText";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useTranslations } from "next-intl";
import DashedCircle from "./DashedCircle";

gsap.registerPlugin(useGSAP, SplitText, ScrollTrigger);

/** The Studio's Homepage → Mission. Each field missing falls back to messages/. */
export type IntroCopy = { label?: string; statement?: string; gap?: string };

/*
  The dial — Figcraft "Mission — Close the gap", Variant 2 "Every business",
  reworked to grow out of the hero's backdrop.

  The dial has no ring of its own design. Its rim is HeaderBg's `seed-circle`:
  the last ring of the backdrop's scroll wave, opening from nothing to 80vmin
  over the first viewport while the statement rises inside it. When this
  section pins, the seed ring hands over to an identical DashedCircle here (see
  the hand-off below), and the pieces gather on it. Read as a clock face: ink
  from twelve round to ten o'clock is the businesses that already have a tech
  team; the last two hours are everybody else. Every piece drops in from a
  bigger ring outside the dial and shrinks onto its slot, like a zoom out —
  first the ink, one by one, then the orange together with the closing line.

  The drawing's units are the design's, read off the 1440×900 frame: its rim
  was 776 across, so the viewBox is that box centred on the origin and the
  whole drawing scales with the box it sits in, which is the rim's own size.
  Every stroke is `non-scaling-stroke`, so the hairlines and their 2/3 dash
  stay in screen pixels at any size — the same trade DashedRing explains.
*/
const SIZE = 776;
const PIECES = 24;
const STEP = 360 / PIECES; // 15°
const HALF = 6.3; // half a piece's arc; the other 1.2° each side is the gap
const R_IN = 307;
const R_OUT = 373;

/**
 * The rim's diameter. MUST match `growTo` on HeaderBg's seed-circle — the two
 * rings trade places at the hand-off, and any difference shows as a jump.
 */
const RIM = "80vmin";

// Clockwise from twelve o'clock, two pieces to the hour: 0–19 ink (0h–10h),
// 20–23 orange (10h–12h).
const TECH = 20;

// How much bigger the ring the pieces come from is. Scaled about the dial's
// centre, so a piece at 2.4× sits ~900 units out — off-screen at desktop sizes
// — and travels in along its own radius as it shrinks, which is what makes it
// read as a zoom rather than a slide.
const ZOOM_FROM = 2.4;

const rad = (deg: number) => (deg * Math.PI) / 180;
// Angles run clockwise from twelve o'clock, y down — screen space, not maths.
const at = (r: number, deg: number) =>
  [r * Math.sin(rad(deg)), -r * Math.cos(rad(deg))].map((n) => +n.toFixed(2));

/**
 * Half a piece's arc once the gaps have closed: half a STEP, plus a hair of
 * overlap so neighbours fuse instead of leaving an anti-aliased seam between
 * them — a 0.1° overlap is invisible, a 0° join shows as a faint spoke.
 */
const HALF_CLOSED = STEP / 2 + 0.1;

/**
 * Annular sector for slot `i`: outer arc clockwise, inner arc back. `half` is
 * half its angular width — HALF at rest, HALF_CLOSED once the gaps close.
 */
const piece = (i: number, half = HALF) => {
  const mid = i * STEP + STEP / 2;
  const [a, b] = [mid - half, mid + half];
  const [ox1, oy1] = at(R_OUT, a);
  const [ox2, oy2] = at(R_OUT, b);
  const [ix2, iy2] = at(R_IN, b);
  const [ix1, iy1] = at(R_IN, a);
  return `M${ox1} ${oy1}A${R_OUT} ${R_OUT} 0 0 1 ${ox2} ${oy2}L${ix2} ${iy2}A${R_IN} ${R_IN} 0 0 0 ${ix1} ${iy1}Z`;
};

const SLOTS = Array.from({ length: PIECES }, (_, i) => ({ d: piece(i), i }));

// 120 ticks on a 295 radius, one every 3°: 10 long on every fifth, 5.5
// otherwise. Read off the design's tick vector rather than eyeballed.
const TICKS = Array.from({ length: 120 }, (_, k) => {
  const deg = k * 3;
  const [x1, y1] = at(295 - (k % 5 === 0 ? 10 : 5.5), deg);
  const [x2, y2] = at(295, deg);
  return `M${x1} ${y1}L${x2} ${y2}`;
}).join("");

// Shared props for every hairline in the drawing.
const HAIRLINE = {
  fill: "none",
  strokeWidth: 1,
  vectorEffect: "non-scaling-stroke",
} as const;

export default function Intro({ copy: words = {} }: { copy?: IntroCopy }) {
  const t = useTranslations("Intro");
  const container = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      const q = gsap.utils.selector(container);
      const ink = q("[data-ink]");
      const orange = q("[data-orange]");
      const closing = q("[data-closing]");
      const face = q("[data-face]");
      const rim = q("#mission-rim");
      const axisRight = q("[data-axis-right]");
      const axisLeft = q("[data-axis-left]");

      // Reduced motion gets the finished picture and no pin. Everything the
      // timeline below would reveal is hidden in the markup (so nobody else
      // sees an SSR flash of the finished dial), so this branch un-hides it.
      // No hand-off either: nothing pins, so the seed ring stays HeaderBg's.
      mm.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set([...ink, ...orange, ...closing, ...face, ...rim], {
          opacity: 1,
        });
        gsap.set([...axisRight, ...axisLeft], { scaleX: 1 });
      });

      mm.add(
        {
          desktop:
            "(min-width: 64rem) and (prefers-reduced-motion: no-preference)",
          mobile:
            "(max-width: 63.999rem) and (prefers-reduced-motion: no-preference)",
        },
        (ctx) => {
          const { desktop } = ctx.conditions as { desktop: boolean };

          /*
            The hand-off. HeaderBg pins its backdrop to the viewport with the
            seed ring dead centre; this section pins at top top with the rim
            dead centre too, same component, same size. So the moment the pin
            engages, the two rings sit on the same pixels and can trade places
            without a visible seam: the backdrop's ring goes, ours takes over
            and stays with the dial for the rest of the section — including
            its exit, which the backdrop's ring could not follow.

            Why not keep using the backdrop's ring outright: HeaderBg's own
            pin ends one viewport into this one, after which it shrinks to a
            crosshair and scrolls away. The dial needs its rim for the whole
            pin, and coupling the two pins together would make either section
            impossible to retime without the other.

            Callbacks rather than tl.set at time 0, because a zero-duration
            tween at a scrubbed timeline's very start is ambiguous about which
            side of progress 0 it fires on. onEnter also fires on a load that
            lands mid-pin, and onLeaveBack hands the ring back on the way up.
            It is plain opacity on the seed ring's layer, which HeaderBg never
            animates, so the two components never write the same property.

            The one place this can show: the backdrop scrubs with a 1s lag
            (`scrub: 1`), so a reader flicking straight past the hero can reach
            the pin before the seed ring has finished opening, and see it jump
            the last few percent.
          */
          const seed = document.getElementById("seed-circle");
          const handOff = (ours: boolean) => {
            gsap.set(rim, { opacity: ours ? 1 : 0 });
            if (seed) gsap.set(seed, { opacity: ours ? 0 : 1 });
          };

          /*
            Two triggers, because the pieces start moving BEFORE the pin.

            The timeline runs from LEAD viewports ahead of the pin — while the
            statement is still rising into place — so the first ink pieces are
            already on their way in when the section locks. The pin itself is a
            separate trigger at top top, and it carries the hand-off, since the
            rim can only take over the seed ring once both sit dead centre.

            Every timeline position below is in UNITs, one unit being UNIT
            viewports of scroll, so the timeline's length and both triggers'
            ranges are all derived from the same numbers and stay in step:
            the timeline spans LEAD + the pin, and PIN_AT is where the pin
            engages on it.

            The pin is created first so the timeline's trigger, measured after
            it, already accounts for the pin spacer.
          */
          const UNIT = 0.5;
          const LEAD = 0.25;
          const PIN_AT = LEAD / UNIT;

          const tl = gsap.timeline();
          const span = () => window.innerHeight * UNIT * tl.duration();

          // The rest of the face fades in on the rim once it has taken over:
          // ticks, empty slots and the right-hand axis drawing out from the
          // ring. Held for the pin because before it the section is still
          // sliding up, and a second set of circles travelling through the
          // fixed seed ring would read as two dials.
          tl.fromTo(
            face,
            { opacity: 0 },
            { opacity: 1, duration: 0.4, ease: "none" },
            PIN_AT,
          );
          tl.fromTo(
            axisRight,
            { scaleX: 0 },
            { scaleX: 1, duration: 0.6, ease: "power2.out" },
            PIN_AT,
          );

          // …while the rest of the backdrop bows out. Once its seed ring has
          // become the rim, what is left of HeaderBg (the bigger rings, the
          // crosshair) would play its old ending right through the dial —
          // turning and shrinking to a cross behind the statement, then
          // scrolling off mid-pin. The dial's own axes replace its crosshair.
          // Opacity on the section, a property HeaderBg never writes; being
          // on the scrubbed timeline, scrolling back brings it all back.
          const backdrop = document.getElementById("header-bg");
          if (backdrop) {
            tl.fromTo(
              backdrop,
              { opacity: 1 },
              { opacity: 0, duration: 0.4, ease: "none" },
              PIN_AT,
            );
          }

          // Each piece shrinks from the bigger ring onto its slot. svgOrigin
          // "0 0" is the dial's centre — the viewBox is centred on the origin
          // — so the scale pulls the piece in along its radius instead of
          // shrinking it in place. power3.out on a scrub brakes it into the
          // slot; the fade runs over the first stretch only, so it is solid
          // well before it lands rather than ghosting in.
          const ARRIVE = 1;
          const arrive = (els: Element[], start: number, gap: number) =>
            els.forEach((el, i) => {
              const from = start + i * gap;
              tl.fromTo(
                el,
                { scale: ZOOM_FROM, svgOrigin: "0 0" },
                { scale: 1, duration: ARRIVE, ease: "power3.out" },
                from,
              );
              tl.fromTo(
                el,
                { opacity: 0 },
                { opacity: 1, duration: ARRIVE * 0.35, ease: "none" },
                from,
              );
            });

          // The ones with a tech team, one by one clockwise from twelve —
          // from the very start of the timeline, LEAD ahead of the pin. Until
          // the pin they travel with the rising section, so a piece that lands
          // early sits off the seed ring by however far the section still has
          // to go; at 2.4× they spend that stretch mostly off-screen, and the
          // two line up the moment the pin engages.
          const INK_AT = 0;
          const INK_GAP = 0.08;
          arrive(ink, INK_AT, INK_GAP);

          // Then everybody else, all four together with the closing line —
          // the gap and its answer land as one. The line zooms down from a
          // touch larger to echo the pieces, over the same span and curve.
          const ORANGE_AT = INK_AT + (ink.length - 1) * INK_GAP + ARRIVE * 0.8;
          arrive(orange, ORANGE_AT, 0.05);
          tl.fromTo(
            closing,
            { opacity: 0, scale: 1.25 },
            { opacity: 1, scale: 1, duration: ARRIVE, ease: "power3.out" },
            ORANGE_AT,
          );

          // The left-hand axis draws out as the gap closes.
          tl.fromTo(
            axisLeft,
            { scaleX: 0 },
            { scaleX: 1, duration: 0.6, ease: "power2.out" },
            ORANGE_AT + ARRIVE * 0.6,
          );

          /*
            The payoff, where the dial used to sit idle: the gap closes for
            real. First the 1.2° gaps between pieces narrow to nothing and the
            twenty-four fuse into one solid ring, then the orange runs on
            clockwise from ten o'clock over the ink until the whole ring is
            orange — every business, not just the ones with a tech team.
          */
          const LANDED = ORANGE_AT + (orange.length - 1) * 0.05 + ARRIVE;
          const pieces = [...ink, ...orange]; // slot order: 0–19, then 20–23

          // No transform or attribute tween can widen an arc, so the path is
          // rebuilt from a tweened half-angle. Reversible like any scrubbed
          // tween; the markup is already at HALF, so nothing is drawn before
          // the first update.
          const arc = { half: HALF };
          tl.fromTo(
            arc,
            { half: HALF },
            {
              half: HALF_CLOSED,
              duration: 0.7,
              ease: "power2.inOut",
              onUpdate: () =>
                pieces.forEach((el, i) =>
                  el.setAttribute("d", piece(i, arc.half)),
                ),
            },
            LANDED - 0.1,
          );

          // The wash. Colours read off the rendered pieces rather than
          // written out, so they stay whatever the tokens say. Starts as the
          // ring fuses, so the two read as one move.
          const accent = getComputedStyle(orange[0]).fill;
          const WASH_AT = LANDED + 0.3;
          const WASH_GAP = 0.05;
          tl.to(
            ink,
            {
              fill: accent,
              duration: 0.35,
              ease: "none",
              stagger: WASH_GAP,
            },
            WASH_AT,
          );
          const WASHED = WASH_AT + (ink.length - 1) * WASH_GAP + 0.35;

          /*
            The exit: the section's original shrink-and-blur, timed against
            Services' orange disc. On desktop Services carries
            `lg:mt-[-150vh]`, so it slides up over the last 1.5 viewports of
            this pin and pins itself half a viewport before this one ends,
            then opens its disc over its first viewport. The exit fills
            exactly that final half viewport — EXIT units at the very end of
            the timeline — so the dial goes down into the disc as the disc
            comes up, as one move.

            No hold before it: the exit starts halfway through the wash, so
            the orange is still running round the ring as it starts to
            shrink and the pin never sits idle. Services' approach runs under
            the wash, but nothing of Services shows until its disc opens
            (everything there starts at scale 0).

            Phones have no negative margin on Services, so there the disc
            follows the exit rather than overlapping it — as it always has.
          */
          const EXIT = 0.5 / UNIT; // half a viewport, in timeline units
          // Halfway through the wash: the ring is half orange as it starts to go.
          const EXIT_AT = (WASH_AT + WASHED) / 2;
          tl.fromTo(
            content.current,
            { scale: 1, opacity: 1, filter: "blur(0px)" },
            {
              scale: 0,
              opacity: 0,
              filter: "blur(12px)",
              duration: EXIT,
              ease: "power4.in",
            },
            EXIT_AT,
          );

          // Both triggers are attached once the timeline is complete, so
          // span() — its length — is final before either first measures it.
          // The pin goes first (see above).
          ScrollTrigger.create({
            trigger: container.current,
            start: "top top",
            end: () => "+=" + (span() - window.innerHeight * LEAD),
            // Pinned on both layouts: the arrivals are the story and need the
            // screen to hold still while they happen.
            pin: true,
            invalidateOnRefresh: true,
            onEnter: () => handOff(true),
            onLeaveBack: () => handOff(false),
          });
          ScrollTrigger.create({
            animation: tl,
            trigger: container.current,
            start: () => "top " + window.innerHeight * LEAD,
            end: () => "+=" + span(),
            scrub: true,
            invalidateOnRefresh: true,
          });

          // Same contract as Hero: data-split declares which way the lines
          // travel. Only the label and statement now — the closing line
          // belongs to the timeline above.
          const blocks = gsap.utils.toArray<HTMLElement>(
            "[data-split]",
            container.current,
          );

          // Seconds the lines take to catch up with the scrollbar. Not the
          // range (that sets *where* they land, which is right) but the
          // follow: with scrub: true they were locked to every pixel and
          // stopped dead the moment the wheel did. A number makes ScrollTrigger
          // chase the scroll position with a power3.out tween instead, so a
          // line jumps most of the way at once and then settles slowly — the
          // ease-out feel, without putting a curve on the scroll mapping
          // itself (see the note on `ease` below).
          const SCRUB_LAG = 1.5;

          blocks.forEach((block) => {
            const yPercent = block.dataset.split === "down" ? -150 : 150;

            SplitText.create(block, {
              type: "lines",
              mask: "lines",
              // Keeps the mask off the caps at leading-heading (0.75).
              linesClass: "pb-[0.1em]",
              autoSplit: true,
              // fromTo rather than from, so both ends are written out and
              // nothing is ever read back off a half-travelled line.
              //
              // Deliberately NO invalidateOnRefresh. With a stagger, every
              // ScrollTrigger.refresh() (ScrollLock and HeaderBg both fire
              // one after load) invalidates the tween and re-renders it at
              // progress 0 — and only the first line's slot starts at 0, so
              // every later line kept its resting yPercent: 0 and sat fully
              // visible until the scrub reached it, then dropped behind the
              // mask and rose again. The yPercent values never depend on
              // layout, so there is nothing for invalidation to re-measure;
              // the scroll positions are refreshed regardless.
              onSplit: (self) =>
                gsap.fromTo(
                  self.lines,
                  { yPercent },
                  {
                    yPercent: 0,
                    // Linear, not power3.out. On a scrub the ease maps scroll
                    // to travel, and a strong ease-out front-loads it: with
                    // power3.out the lines covered half their distance in the
                    // first ~50px past the start, so they popped into place
                    // rather than rising. Linear keeps every pixel of scroll
                    // worth the same movement; Lenis already softens the edges.
                    ease: "none",
                    stagger: 0.12,
                    // Off the section's approach, since its own position stops
                    // moving once it pins. The seed ring is opening over the
                    // same stretch of scroll, so the statement rises into the
                    // ring as it grows round it, and has landed by the time
                    // the pin hands the ring over.
                    scrollTrigger: {
                      trigger: container.current,
                      start: desktop ? "top 60%" : "top 80%",
                      end: () => "+=" + window.innerHeight * 0.6,
                      scrub: SCRUB_LAG,
                    },
                  },
                ),
            });
          });

          // Matchmedia reverts what it recorded; the hand-off's sets ran
          // later, from ScrollTrigger callbacks, so undo the backdrop's half
          // by hand — a breakpoint flip must not strand the seed ring hidden.
          return () => {
            if (seed) gsap.set(seed, { clearProps: "opacity" });
            // Likewise the arcs: they were rebuilt from a tween's onUpdate,
            // which a revert does not replay, so put them back at rest.
            pieces.forEach((el, i) => el.setAttribute("d", piece(i)));
          };
        },
      );
    },
    { scope: container },
  );

  const ink = SLOTS.slice(0, TECH);
  const orange = SLOTS.slice(TECH);

  return (
    // lg:mt-[10vh] is scroll distance, not layout: it pushes the section's
    // arrival — and so every trigger keyed off it — further down the page,
    // so the entrance starts later. A margin rather than padding because the
    // section pins at top top: padding would sit inside the pinned frame and
    // shift the dial off its resting place, while ScrollTrigger moves a
    // pinned element's margin onto its pin-spacer.
    //
    // h-screen, not svh: it has to centre the rim on exactly the point
    // HeaderBg's h-screen backdrop centres the seed ring on.
    <section
      id="intro"
      ref={container}
      className="relative h-screen overflow-hidden lg:mt-[10vh]"
    >
      <div
        // --dial is the one size everything here is measured from: the rim.
        ref={content}
        style={{ "--dial": RIM } as React.CSSProperties}
        className="relative flex h-full w-full items-center justify-center"
      >
        {/*
          The axes: a hairline from the rim (plus the design's 12px) out to
          each side of the screen, on the dial's horizontal centre. Both draw
          out from the ring — the right as the face appears, the left as the
          gap closes. Desktop only — on a phone the dial nearly fills the
          width and there is nothing left to draw. scale-x-0 in the markup
          matches the tweens' start, so neither flashes.
        */}
        <div className="pointer-events-none absolute inset-x-0 top-1/2 max-lg:hidden">
          <div
            data-axis-right
            className="absolute right-0 left-[calc(50%+var(--dial)/2+12px)] h-px origin-left scale-x-0 bg-foreground/25"
          />
          <div
            data-axis-left
            className="absolute right-[calc(50%+var(--dial)/2+12px)] left-0 h-px origin-right scale-x-0 bg-foreground/25"
          />
        </div>

        <div className="relative aspect-square w-(--dial)">
          {/*
            The rim: the same component, size and dots as HeaderBg's seed
            ring, so the hand-off is pixel for pixel. Hidden until the pin
            engages and it takes over.
          */}
          <DashedCircle
            id="mission-rim"
            dots="vertical"
            size={RIM}
            className="opacity-0"
          />

          <svg
            aria-hidden
            viewBox={`${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`}
            // Visible overflow: the pieces start on a ring far bigger than
            // the dial's box. The section clips them.
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            {/* The face: ticks, and a dashed outline for every slot so the
                empty dial shows where everything belongs. */}
            <g data-face opacity={0}>
              <path
                d={TICKS}
                stroke="currentColor"
                className="text-foreground/40"
                {...HAIRLINE}
              />
              {SLOTS.map(({ d, i }) => (
                <path
                  key={i}
                  d={d}
                  stroke="currentColor"
                  strokeDasharray="2 3"
                  className="text-foreground/60"
                  {...HAIRLINE}
                />
              ))}
            </g>

            {/* Hidden in the markup so the server never paints the finished
                dial before the timeline has put the pieces on their big ring. */}
            {ink.map(({ d, i }) => (
              <path
                key={`ink-${i}`}
                data-ink
                d={d}
                opacity={0}
                className="fill-foreground"
              />
            ))}
            {orange.map(({ d, i }) => (
              <path
                key={`orange-${i}`}
                data-orange
                d={d}
                opacity={0}
                className="fill-accent"
              />
            ))}
          </svg>

          {/*
            The words sit inside the tick ring. text-2xl is the design's 39px
            on the 1.25 scale; the max-widths are in em so the lines break
            where the design breaks them at either size.
          */}
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-space--1x px-[14%] text-center lg:gap-space-2x">
            <div className="flex flex-col items-center gap-space--2x">
              <p
                data-split="up"
                className="text-xs text-secondary uppercase lg:text-sm"
              >
                {words.label ?? t("label")}
              </p>
              <p
                data-split="up"
                className="heading-style max-w-[10em] text-base lg:text-2xl"
              >
                {words.statement ?? t("statement")}
              </p>
            </div>
            <p
              data-closing
              // Not split: it arrives whole, with the orange pieces.
              className="heading-style max-w-[7.5em] text-base text-accent opacity-0 lg:text-2xl"
            >
              {words.gap ?? t("gap")}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
