"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { SplitText } from "gsap/SplitText";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import DashedCircle from "./DashedCircle";
import ScopeBar from "./ScopeBar";
import { fallToSeam, PEAK, SEAM, SEAM_SCALE } from "./circle-fall";
import ServiceBlock, { type Service } from "./ServiceBlock";
import { useTranslations } from "next-intl";

gsap.registerPlugin(useGSAP, SplitText, ScrollTrigger);

// Tailwind's `lg` in pixels. A tween value cannot be a class, so the width the
// rest of the responsive pass treats as the mobile line has to exist here too —
// keep it in step with the `lg:` variants in the markup.
const LG_BREAKPOINT = 1024;

// What the accent circle grows to once it has finished opening.
//
// 1.5 is a covering value by construction: the circle is 100vmax across, the
// viewport diagonal can never exceed sqrt(2) vmax, and 1.5 clears that at every
// aspect ratio — see the note on the element itself.
//
// The portrait target is far past covering, and what it buys is TIMING, not
// reach: once the disc has swallowed the diagonal the rest of the growth
// happens off-screen either way, and the beige foreground circle is painted
// over the middle of it regardless. Growing harder makes the orange edge clear
// the frame sooner — on a 430x932 phone the corners close about 27% into the
// beat rather than 40%. It also keeps the flood covering if the diameter is
// ever pulled back off vmax, which 1.5 alone would not survive.
const ACCENT_GROW = 1.5;
const ACCENT_GROW_PORTRAIT = 3.5;

// Content drives the pin length: one service is one viewport of scrolling (see
// VIEWPORTS), so adding a service in the Studio grows the pin by 100vh and
// slots its block into the sequence without a position being rewritten.
/** The Studio's Homepage → Services. Each field missing falls back to messages/. */
export type ServicesCopy = { label?: string; title?: string };

export default function Services({
  services,
  copy: words = {},
}: {
  services: Service[];
  copy?: ServicesCopy;
}) {
  const t = useTranslations("Services");
  const container = useRef<HTMLElement>(null);
  const accentCircle = useRef<HTMLDivElement>(null);
  const foregroundCircle = useRef<HTMLDivElement>(null);
  const centerCross = useRef<HTMLDivElement>(null);
  const ringsContainer = useRef<HTMLDivElement>(null);
  const yLine = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      // ── The master timeline ────────────────────────────────────────────────
      // One ScrollTrigger drives the whole section: it pins, and it scrubs this
      // timeline. Everything else is a tween *added to the timeline* rather than
      // its own trigger, so there is a single set of start/end measurements to
      // refresh and pieces are positioned relative to each other instead of
      // each re-deriving absolute scroll maths.
      //
      // Unlike Hero and Intro this pin keeps pin spacing (the default): it is
      // the last section, so nothing follows to supply the scroll distance the
      // pin has to consume.
      // The whole copy timeline hangs off TEXT_AT, so this one number slides
      // the section heading, all four service blocks AND the pin length
      // together — nothing downstream is written as an absolute viewport.
      //
      // The circle and the scope rule open over viewport 0 -> 1 regardless;
      // TEXT_AT is how long the section then holds on that image, wordless,
      // before the first line of copy arrives.
      const TEXT_AT = 0.5;

      // A viewport for the heading to arrive in, then one per service. Derived
      // rather than a literal so content and pin length cannot drift apart.
      const HEADING_DUR = 1;

      // A closing beat after the last service has gone: the dashed rings and
      // their labels clear, leaving only the orange, the beige circle, the
      // ruler and the cross. That bare image is the exact first frame of
      // OurMotto, which pins in this section's place the moment this pin
      // releases — so whatever is still on screen here at the end has to be
      // something the motto draws too. Change what this leaves behind and the
      // motto's opening layers have to change with it.
      //
      // Half a viewport also lands VIEWPORTS on a whole number (with the usual
      // 0.5 TEXT_AT), so the last pulse below — which runs a full viewport
      // from the last whole position — finishes on the pin's end instead of
      // stretching the timeline past its spacer.
      const OUTRO = 0.5;
      const VIEWPORTS = TEXT_AT + HEADING_DUR + services.length + OUTRO;

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: container.current,
          start: "top top",
          end: () => "+=" + window.innerHeight * VIEWPORTS,
          pin: true,
          scrub: true,
          invalidateOnRefresh: true,
        },
      });

      // The timeline's own unit of time is one viewport of scrolling: total
      // duration VIEWPORTS, so position 0 is the moment the pin engages and
      // position 1 is 100vh later. This empty spacer tween nails the duration to
      // exactly VIEWPORTS no matter what is added or removed — without it the
      // timeline is only as long as its longest child, so every viewport-to-time
      // mapping below would silently rescale when content changes (and it does
      // change: autoSplit removes and re-adds the heading tween on every
      // re-split).
      tl.to({}, { duration: VIEWPORTS }, 0);

      // Everything below animates over the FIRST viewport of the pin — position
      // 0 to 1 — rather than on the way in. That is what keeps the circle
      // growing from the centre of the screen: while the section is pinned it
      // does not move, so the circle — centred in the section — is centred in
      // the viewport for the whole tween and only ever scales. Run any earlier
      // and the section is still travelling upward, and the circle rides up the
      // screen as it grows. The copy lands on top of the circle while it is
      // still opening rather than being overtaken by it.

      tl.fromTo(
        accentCircle.current,
        { scale: 0 },
        { scale: 1, duration: 1, ease: "power4.inOut" },
        0,
      )
        .to(centerCross.current, { scale: 1, duration: 1, ease: "none" }, "<")
        .to(
          ringsContainer.current,
          {
            scale: 1,
            ease: "none",
            duration: 1,
          },
          "<",
        )
        .to(
          yLine.current,
          {
            scaleY: 1,
            ease: "power4.inOut",
            duration: 1,
          },
          "<",
        )
        .to(
          foregroundCircle.current,
          {
            scale: 1,
            duration: 1,
            ease: "power4.inOut",
          },
          ">",
        )

        .to(
          accentCircle.current,
          {
            // Function-based rather than a matchMedia branch: the pin's
            // ScrollTrigger already carries invalidateOnRefresh (its `end` is a
            // function for the same reason), and that re-resolves this on every
            // refresh — so one mechanism keeps the scroll range and the scale
            // target honest across a resize.
            scale: () =>
              window.innerWidth >= LG_BREAKPOINT
                ? ACCENT_GROW
                : ACCENT_GROW_PORTRAIT,
            duration: 1,
            ease: "power4.inOut",
          },
          "<",
        );

      // When the intro chain above finishes and the foreground circle is
      // finally sitting at its resting scale. Read back off the timeline rather
      // than written as a literal 2, because the chain positions its steps
      // relatively (">" / "<"): add or lengthen a step and the circle settles
      // later, and anything keyed to a hardcoded 2 would start writing `scale`
      // on top of a tween still running. Two animations driving one property is
      // not an error GSAP reports — it just lets whichever renders last win,
      // which shows up as jitter that flips with scrub direction.
      // recent() is typed to include a plain callback, which a timeline can
      // also hold as a child, so narrow it out before asking for a time.
      const introStep = tl.recent();
      const introTail = typeof introStep === "function" ? null : introStep;
      const CIRCLE_SETTLES = introTail?.endTime() ?? 0;

      // The rings open on the beat that step *starts*, so they read as one
      // gesture with the accent circle rather than as a reply to it.
      const RINGS_AT = introTail?.startTime() ?? 0;

      // ── The dashed rings ───────────────────────────────────────────────────
      // A conveyor. STOPS are fixed diameters, and on every beat each ring
      // advances one slot outward while a new one is born at the centre behind
      // it — so "take the sibling's place" is not written per ring, it falls
      // out of the indexing: ring i sits at STOPS[beat - i]. Every ring runs
      // the identical schedule, offset by one beat, and adding a stop is
      // inherited by all of them.
      //
      //   beat 0        ring0
      //   beat 1        ring1 → ring0
      //   beat 2        ring2 → ring1 → ring0
      //
      // height, not a transform, and deliberately so — this is the one place
      // the project's transform-first rule is the wrong call. scaleY on a ring
      // would stretch the dashes into ovals and thin the border along with them.
      const STOPS = ["80vh", "120vh", "160vh", "200vh", "240vh"];

      // Beat 0 is the entrance, which keeps its own longer, softer timing; every
      // later beat rides a pulse, so the rings surge outward on exactly the
      // scroll positions the scope rule and the foreground circle beat on.
      const RING_DUR = 1;
      const RING_STEP_DUR = 0.8; // settles before the next beat lands
      const RING_EASE = "expo.inOut";

      // Degrees added on every growth, so a ring's angle is simply how many
      // times it has grown. Written as an absolute target per beat rather than
      // a relative "+=45": a relative value resolves against whatever the
      // element happened to be at when the tween first rendered, which under a
      // scrub is a function of how the reader got there. Absolute keeps every
      // beat a pure function of timeline position, like everything else here.
      const RING_SPIN = 90;

      // How many of a ring's growths carry a turn: only its first two, the
      // birth out of nothing and the step off 80vh. Past that it is a settled
      // ring that only widens, so it keeps whatever angle the second turn
      // parked it at. Counted per ring rather than per beat, so every ring gets
      // the same two turns no matter which beat it was born on.
      const RING_TURNS = 2;
      const beatAt = (beat: number) =>
        beat === 0 ? RINGS_AT : CIRCLE_SETTLES + beat - 1;

      // Clamped to the pulses actually available: the schedule is driven by two
      // independent things (how many stops are declared, how long the pin runs)
      // and this is where they are reconciled, rather than letting a long STOPS
      // list quietly place tweens past the end of the timeline. The outro is
      // left out of the count: no ring is born or widened while the layer is
      // fading away.
      const LAST_BEAT = Math.min(
        STOPS.length - 1,
        VIEWPORTS - OUTRO - CIRCLE_SETTLES,
      );

      // Fraction of a birth that passes before the label starts fading in. It
      // cannot simply start with its ring: the label is a child of the ring box,
      // so at height 0 its two lines of text collapse onto the same point and
      // would be caught stacked. By 70% the ring is wide enough to hold them
      // apart, and the fade lands exactly as the ring does.
      const LABEL_AT = 0.7;

      const rings = gsap.utils.toArray<HTMLElement>(
        "[data-ring]",
        container.current,
      );

      rings.forEach((ring, i) => {
        const label = ring.querySelector<HTMLElement>("[data-ring-label]");

        // Ring i does nothing until beat i — the markup ships it collapsed, and
        // no tween touches it before, so it simply is not there yet.
        for (let beat = i; beat <= LAST_BEAT; beat++) {
          const height = STOPS[beat - i];
          if (!height) break;

          const born = beat === i;
          const duration = born && i === 0 ? RING_DUR : RING_STEP_DUR;
          const ease = born && i === 0 ? "power3.out" : RING_EASE;

          // Turn count, not turn delta: beat - i is how many beats this ring
          // has been alive, so +1 is the growth happening right now.
          const growth = beat - i + 1;
          const turn = growth * RING_SPIN;

          // The first ring's entrance is the one tween here that is a fromTo:
          // it is the only ring whose opening is a deliberate reveal rather
          // than part of the wave, so it keeps the softer power3.out over a
          // full unit. Every other growth is a plain `to`, which reads its
          // start from wherever the previous beat left the ring — the property
          // that lets one loop express both a birth and a step.
          if (born && i === 0) {
            tl.fromTo(
              ring,
              { height: 0 },
              { height, duration, ease },
              beatAt(beat),
            );
          } else {
            tl.to(ring, { height, duration, ease }, beatAt(beat));
          }

          // Concurrent with the growth rather than after it, matching HeaderBg:
          // the ring swells and turns as one move.
          //
          // One tween turns the whole ring, label included: the label lives
          // INSIDE the ring box — the same nesting that welds it to the
          // diameter — so it inherits the rotation for free and the words ride
          // round with the dashes and dots. Nothing here counters it.
          //
          // Once a ring is past its turning growths no tween is added at all,
          // rather than one that rotates it to the angle it already holds. A
          // no-op tween would still write `rotation` on every frame of the
          // scrub, and it would be the thing GSAP resolves last on that
          // property — cheaper and clearer to leave the angle alone.
          if (growth <= RING_TURNS) {
            tl.to(ring, { rotation: turn, duration, ease }, beatAt(beat));
          }

          if (born && label) {
            tl.fromTo(
              label,
              { autoAlpha: 0 },
              {
                autoAlpha: 1,
                duration: duration * (1 - LABEL_AT),
                ease: "power2.out",
              },
              beatAt(beat) + duration * LABEL_AT,
            );
          }
        }
      });

      // The scope rule draws itself outward from the centre line, so the
      // graduations spread ahead of the circle's edge. fromTo, not from: the
      // markup ships collapsed (see ScopeBar's `collapsed` prop) and a plain
      // `from` would take that as the end state and animate 0 -> 0. The stagger
      // is expressed as a total `amount` rather than per-tick `each` so adding
      // or removing ticks changes the density, not the duration.
      tl.fromTo(
        "[data-tick]",
        { scaleY: 0 },
        {
          scaleY: 1,
          duration: 0.4,
          ease: "power4.inOut",
          stagger: { amount: 0.6, from: "center" },
        },
        0,
      );

      // ── The pulse ──────────────────────────────────────────────────────────
      // Once the rule has drawn itself, it pulses once per viewport for the
      // rest of the pin: a crest starts at the centre line and runs out to both
      // edges, each tick stretching past its resting height and dropping
      // straight back as the wave passes over it.
      //
      // repeat/yoyo live INSIDE the stagger object, and that placement is the
      // whole animation. At tween level they apply to the staggered tween as a
      // unit: GSAP plays the entire outward stagger, then replays all of it
      // backwards — so an early tick stays stretched until the reverse pass
      // reaches it and the bar swells as one mass. Inside the stagger they
      // apply to each element's own sub-tween, so every tick does its own
      // out-and-back and only the crest is ever raised.
      const PULSE_SCALE = 2.4;
      const PULSE_SPAN = 1; // one full viewport, start to rest
      const PULSE_LEG = 0.06; // one leg; yoyo doubles it to the per-tick 0.12

      // The foreground circle thumps on the same beat, and the amplitude is not
      // a typo next to the ticks' 2.4: those are 6px lines, this is 80vh across,
      // so a few percent is already a large movement.
      // Shared with OurMotto through circle-fall.ts, because the last beat's
      // peak is where the circle's fall into the motto begins.
      const CIRCLE_PULSE = PEAK;

      // Derived, not hand-tuned: a tick starts as late as PULSE_SPREAD and then
      // needs both legs, so this is what makes the cycle land back at resting
      // height exactly on the viewport boundary — change PULSE_LEG and the
      // spread absorbs it instead of the wave spilling into the next pulse.
      const PULSE_SPREAD = PULSE_SPAN - PULSE_LEG * 2;

      // Positions 1..VIEWPORTS-1: the first crest leaves the centre the instant
      // the intro finishes at 1, and each one rests exactly as the next departs.
      //
      // One loop emits both the wave and the circle's thump at the same
      // position. Keeping them in a single loop rather than two is what makes
      // "parallel" structural — there is no second sequence that could be
      // retimed on its own and drift out of step.
      for (let viewport = 1; viewport < VIEWPORTS; viewport++) {
        tl.to(
          "[data-tick]",
          {
            scaleY: PULSE_SCALE,
            duration: PULSE_LEG,
            // Symmetric, so the yoyo'd return leg mirrors the rise.
            ease: "power4.out",
            stagger: {
              amount: PULSE_SPREAD,
              from: "center",
              repeat: 1,
              yoyo: true,
            },
          },
          viewport,
        );

        // The circle beats with the CENTRE ticks — same PULSE_LEG, same
        // position — so the crest reads as leaving a circle that just thumped,
        // rather than as two things that happen to move at once.
        //
        // repeat/yoyo sit at tween level here, and that is correct: the trap
        // they fell into on the rule above was specifically an interaction with
        // `stagger`, and there is no stagger on a single element. The yoyo also
        // makes the return self-correcting — a `to` tween records its start on
        // first render, so this lands back on whatever resting scale the intro
        // chain actually left behind, with no second value to keep in sync.
        //
        // Skipped until the intro has settled: before CIRCLE_SETTLES the growth
        // tween owns `scale`, and the circle is at scale 0 there anyway, so the
        // beat would be invisible as well as destructive.
        //
        // The last beat is not a pulse but the start of the circle's exit, so
        // it is left to the block after this loop.
        if (viewport >= CIRCLE_SETTLES && viewport < VIEWPORTS - 1) {
          tl.to(
            foregroundCircle.current,
            {
              scale: CIRCLE_PULSE,
              duration: 0.5,
              repeat: 1,
              yoyo: true,
              ease: "power2.in",
            },
            viewport,
          );
        }
      }

      // ── The last beat ──────────────────────────────────────────────────────
      // The rise is the same thump as every other beat: power2.in, so the
      // circle hits PEAK at speed. There the difference starts. It does not
      // ease back to rest. It turns straight round and begins the circle's
      // fall into OurMotto, already moving as it leaves the peak. On the pin's
      // last frame it is at SEAM_SCALE, below its resting size and still
      // falling. The motto's disc starts at that same scale and speed and
      // plays the rest, so the pulse and the shrink read as one move.
      // See circle-fall.ts for the curve.
      //
      // Skipped with the rest of the beat when the intro has not settled by
      // then. That only happens with a very short service list, and the motto
      // would then open on a slightly smaller circle than this one leaves.
      if (VIEWPORTS - 1 >= CIRCLE_SETTLES) {
        tl.to(
          foregroundCircle.current,
          { scale: PEAK, duration: 1 - SEAM, ease: "power2.in" },
          VIEWPORTS - 1,
        ).to(
          foregroundCircle.current,
          { scale: SEAM_SCALE, duration: SEAM, ease: fallToSeam },
          VIEWPORTS - SEAM,
        );
      }

      // ── The outro ──────────────────────────────────────────────────────────
      // The rings drift outward and fade, as one layer, over the closing beat.
      // A plain `to` on autoAlpha and scale: the container's scale was last
      // written by the intro (0 -> 1), so this one picks up from 1, and
      // autoAlpha ends on visibility: hidden so the faded labels stay out of
      // the accessibility tree too. Ends exactly on VIEWPORTS — the frame the
      // motto copies.
      tl.to(
        ringsContainer.current,
        { autoAlpha: 0, scale: 1.15, duration: OUTRO, ease: "power2.in" },
        VIEWPORTS - OUTRO,
      );

      // ── Shared timing for the service stack ────────────────────────────────
      // Blocks are ENTER long on the way in, EXIT long on the way out, and each
      // one starts OVERLAP early so its entrance runs on top of the previous
      // block's exit — the crossfade. Because every block starts OVERLAP early,
      // consecutive starts are still exactly 1 apart: each service keeps its
      // own 100vh, and the last block's exit lands precisely where the outro
      // begins (VIEWPORTS - OUTRO), so the copy is gone before the rings go.
      const ENTER = 0.35;
      const EXIT = 0.35;
      const OVERLAP = 0.12;
      const BLOCK_DUR = 1 + OVERLAP;
      const serviceStart = (i: number) => TEXT_AT + HEADING_DUR + i - OVERLAP;

      // Nothing below is played by a callback — no onEnter, no paused tween
      // waiting to be started the way Hero's exits are. Every value is a pure
      // function of timeline position, so a scrub that jumps half the section
      // in a single frame still lands on exactly the state that position
      // describes. Same reason there is no `overwrite` anywhere below:
      // overlapping tweens only ever touch different blocks, and an overwrite
      // fired during a fast scrub would kill a tween that scrolling back up
      // still needs.

      // Same contract as Hero and Intro: data-split declares which way the
      // lines travel, data-fade marks supporting copy. Scoped to
      // #services-intro because the service blocks carry the very same
      // attributes — an unscoped query would sweep all four of them into the
      // section heading's tween.
      const introScope = "#services-intro ";

      /**
       * A masked line reveal plus its mirrored exit, as one unit.
       *
       * The pair has to be built inside onSplit and returned together: autoSplit
       * re-splits on font load and resize, and GSAP kills whatever onSplit
       * returned before doing so. Returning a timeline rather than a tween is
       * what lets the exit be cleaned up too — killing it also lifts it out of
       * its parent, and the next onSplit adds a replacement at the same
       * position. Return only the entrance and the exit is left pointing at line
       * elements that no longer exist.
       */
      const splitInOut = (
        el: HTMLElement,
        parent: gsap.core.Timeline,
        at: number,
        exitAt: number,
      ) => {
        const yPercent = el.dataset.split === "down" ? -150 : 150;

        SplitText.create(el, {
          type: "lines",
          mask: "lines",
          // Matches Hero: keeps the mask off the caps at leading-heading (0.75).
          // linesClass: "pb-[0.1em]",
          autoSplit: true,
          onSplit: (self) => {
            const lines = gsap.timeline();

            lines.from(
              self.lines,
              { yPercent, duration: ENTER, ease: "power3.out", stagger: 0.08 },
              0,
            );

            // The mirror: the same yPercent, so each line retreats through the
            // edge of the mask it arrived from rather than continuing past.
            // from: "end" reverses the stagger order too, so the exit reads as
            // the entrance rewound.
            lines.to(
              self.lines,
              {
                yPercent,
                duration: EXIT,
                ease: "power3.in",
                stagger: { each: 0.08, from: "end" },
              },
              exitAt - at,
            );

            parent.add(lines, at);
            return lines;
          },
        });
      };

      // ── Section heading ────────────────────────────────────────────────────
      // Arrives at TEXT_AT — after the circle and rule have opened and held —
      // then clears out as the first service arrives: it sits in the same band
      // of the screen the service copy occupies, so it cannot just stay put for
      // the whole pin.
      const introHeading = container.current?.querySelector<HTMLElement>(
        introScope + "[data-split]",
      );

      if (introHeading) {
        splitInOut(introHeading, tl, TEXT_AT, serviceStart(0));
      }

      // The plain fade-and-rise Hero gives its supporting copy, scrubbed here
      // rather than played on a delay, and mirrored back out on the same beat
      // as the heading above.
      tl.from(
        introScope + "[data-fade]",
        { autoAlpha: 0, y: 16, duration: HEADING_DUR, ease: "power2.out" },
        TEXT_AT,
      );
      tl.to(
        introScope + "[data-fade]",
        { autoAlpha: 0, y: 16, duration: EXIT, ease: "power2.in" },
        serviceStart(0),
      );

      // ── The service stack ──────────────────────────────────────────────────
      // Each block gets its own nested timeline placed on the master, so the
      // internal rhythm is written once and the master only decides *when*.
      gsap.utils
        .toArray<HTMLElement>("[data-service]", container.current)
        .forEach((block, i) => {
          const btl = gsap.timeline();

          // The same spacer as the master, for the same reason: autoSplit
          // removes and re-adds the line tweens below, and without a fixed
          // length the block would rescale under itself and drift out of its
          // 100vh slot.
          btl.to({}, { duration: BLOCK_DUR }, 0);

          // The crossfade itself. fromTo, not from — the block ships invisible
          // so the four of them do not pile up before hydration, and a plain
          // `from` would read that as the end state and animate 0 -> 0.
          // autoAlpha rather than opacity: it parks visibility: hidden at zero,
          // which keeps the three inactive blocks out of hit-testing and out of
          // the accessibility tree instead of leaving them stacked invisibly on
          // top of the live one.
          btl.fromTo(
            block,
            { autoAlpha: 0 },
            { autoAlpha: 1, duration: ENTER, ease: "power2.out" },
            0,
          );
          btl.to(
            block,
            { autoAlpha: 0, duration: EXIT, ease: "power2.in" },
            BLOCK_DUR - EXIT,
          );

          // Upper half "up", lower half "down" — see ServiceBlock.
          gsap.utils
            .toArray<HTMLElement>("[data-split]", block)
            .forEach((el) => splitInOut(el, btl, 0, BLOCK_DUR - EXIT));

          tl.add(btl, serviceStart(i));
        });
    },
    { scope: container },
  );

  return (
    <section
      id="services"
      ref={container}
      className="relative h-screen overflow-hidden lg:mt-[-150vh]"
    >
      {/*
        vmax, not vw, and that is what makes the orange actually flood the
        screen on a portrait viewport. A centred circle covers its viewport only
        once its diameter reaches the DIAGONAL, sqrt(vw² + vh²) — and the tween
        above takes this to scale 1.5, so the resting diameter must satisfy
        1.5 × d >= sqrt(vw² + vh²). At 100vw that holds comfortably in landscape
        (1920x1080: 2880 against a 2202 diagonal) and fails badly in portrait
        (430x932: 645 against 1026), which is why the circle read as a growing
        orange disc on a phone instead of the full-bleed wash it is on desktop.

        100vmax fixes it for every aspect ratio at once rather than at a
        breakpoint: the diagonal can never exceed sqrt(2) × vmax ~ 1.414 vmax,
        which is always under the 1.5 vmax ACCENT_GROW ends at. In landscape
        vmax IS vw, so desktop renders exactly as before. Portrait grows further
        still — see ACCENT_GROW_PORTRAIT — but that is about how fast the edge
        clears the frame, not about whether it covers at all; this sizing is
        what makes covering true at either target.

        Flex-centred rather than `inset-0 m-auto` for the reason spelled out on
        the foreground circle below — and now unavoidably so, since 100vmax is
        wider than the section in portrait and auto margins would collapse it
        against the left edge. Even at 100vw it was already exposed: while the
        section is pinned ScrollTrigger freezes an inline `width` on it measured
        at the last refresh, so any moment 100vw and that frozen width disagree
        — a resize before the debounced refresh lands, device-emulation
        toggling, a refresh taken while ScrollLock has `overflow: clip` on
        <html> — hits the same fault.
      */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          id="accent-circle"
          ref={accentCircle}
          className="aspect-square w-[100vmax] scale-0 rounded-full bg-accent"
        ></div>
      </div>
      <div className="relative flex h-full w-full flex-col">
        <div
          id="services-intro"
          className="flex h-1/2 flex-col items-center justify-end pb-space-2x"
        >
          <p data-fade className="text-xs text-white/75 uppercase sm:text-sm">
            {words.label ?? t("label")}
          </p>
          <h2
            data-split="up"
            className="heading-style text-xl text-white sm:text-2xl lg:text-4xl"
          >
            {words.title ?? t("title")}
          </h2>
        </div>
      </div>
      {/*
        Centred by a flex layer rather than by `inset-0 m-auto` on the circle
        itself, and that is load-bearing rather than stylistic. The circle is
        80vh ACROSS — on any portrait viewport that is wider than the section,
        which makes the absolute box over-constrained horizontally (left: 0,
        right: 0 and a width it already has from aspect-square). Auto margins
        have no answer for that: CSS 10.3.7 says when equal auto margins would
        come out negative, margin-left is forced to 0 in an ltr containing block
        and the entire deficit is dumped into margin-right — so the circle stops
        being centred and hangs off the right edge. At 430x932 that is
        margin-right: -315.594px and a left edge pinned to 0, i.e. shifted right
        by half of that. The vertical axis has no such clause, which is why the
        same box stays perfectly centred top-to-bottom (margin: 93.203px).

        justify-center/items-center centre an oversized item by construction —
        the overflow splits evenly on both sides — so the circle stays on the
        crosshair at every viewport. Same pattern as #center-cross, #y-line and
        DashedCircle below, and as the accent circle above — see its note for the
        variant of this that bites there.

        The wrapper carries no transform of its own: GSAP scales the inner div,
        so the two never write the same property.
      */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          ref={foregroundCircle}
          className="aspect-square h-[80vh] scale-0 rounded-full bg-background"
        ></div>
      </div>
      {/*
        157 ticks across a phone is a 1.75px gap between 1px lines, which reads
        as a solid rule rather than as graduations. Every other tick is dropped
        below lg, leaving 79 at a 4.5px gap — and 2 divides the major of 6, so
        every long graduation, including the ones on the centre line and on both
        screen edges, survives the thinning.
      */}
      <ScopeBar id="scope-bar" collapsed mobileEvery={2} />
      <div
        ref={centerCross}
        id="center-cross"
        className="absolute inset-0 flex scale-0 flex-col items-center justify-center"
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
      <div
        id="y-line"
        className="absolute inset-0 flex items-center justify-center"
      >
        <div
          ref={yLine}
          className="h-full w-px scale-y-0 bg-black opacity-10"
        ></div>
      </div>
      {/*
        The stack. Every block occupies the same absolutely-positioned space and
        only one is fully visible at a time; DOM order is scroll order, which is
        what the [data-service] query above relies on.
      */}
      {services.map((service) => (
        <ServiceBlock key={service.title} {...service} />
      ))}

      <div
        ref={ringsContainer}
        className="absolute inset-0 h-full w-full scale-0"
      >
        {services.map((service, i) => (
          <DashedCircle
            key={service.title}
            id={`ring-${i + 1}`}
            dots="horizontal"
            size="0vh"
            label={service.label}
            collapsed
          />
        ))}
      </div>
    </section>
  );
}
