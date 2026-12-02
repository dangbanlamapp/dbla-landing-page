"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { CustomEase } from "gsap/CustomEase";
import NumberFlow, { continuous } from "@number-flow/react";
import { useTranslations } from "next-intl";
import { MENU_EASE } from "./menu-motion";

gsap.registerPlugin(useGSAP, CustomEase);

// Freezes the aligned dial on screen, for looking at it.
const PAUSE: boolean = false;

// Each ring makes one move, easing in and then slowing all the way down to rest.
// They start together, and each has longer than the last, so they come home in
// turn, core first.
const TURN_EASE = CustomEase.create("preloaderTurn", "0.35,0,0.25,1");
const LOCK_FIRST = 0.95;
const LOCK_EVERY = 0.25;
const lockAt = (i: number) => LOCK_FIRST + i * LOCK_EVERY;

// How far into its move a ring counts as home. It has a degree or two left there,
// on a creep too slow to see: waiting for the end would turn it orange well after
// the eye has seen it land.
const HOME = 0.87;
const turnTime = (i: number) => lockAt(i) / HOME;

// The exit, in seconds from the beam, which fires BEAM_AFTER the last lock. The
// dial then comes apart along it. The ink leads and the accent trails it, the
// menu's own two-layer move on the menu's own curve.
const BEAM_AFTER = 0.1;
const SWAP_AT = 0.16;
const SPLIT_AT = 0.2;
const SPLIT = 1.4;
const ACCENT_LAG = 0.12;

const ASSET_TIMEOUT_MS = 3000;

// A frame this late means the main thread is busy, and how long to hold a move
// back for it. Two on-time frames in a row clear it.
const LATE_MS = 50;
const STEADY_TIMEOUT_MS = 1000;

/**
 * Runs `move` once frames are arriving on time. A tween runs on the clock,
 * so a stall does not slow it down, it skips a piece of it.
 */
const whenSteady = (move: () => void) => {
  const since = performance.now();
  let last = since;
  let onTime = 0;
  let frame = requestAnimationFrame(function check() {
    const now = performance.now();
    onTime = now - last < LATE_MS ? onTime + 1 : 0;
    last = now;
    if (onTime >= 2 || now - since > STEADY_TIMEOUT_MS) move();
    else frame = requestAnimationFrame(check);
  });
  return () => cancelAnimationFrame(frame);
};

// Half the width of the slot the gaps line up into.
const SLOT = 26;

// The beam starts clear of the counter.
const CORE = 84;

// The rings, from the core out, on a 1440x900 frame. A band's `r` is its centre
// line; a tick ring's is its outer edge, with a mark every `step` degrees or so.
// `from` is where it starts, in degrees: a fixed scatter, not a random one, so the
// server and the client draw the same thing, and one that keeps every gap on a
// desktop screen. It grows with the time each ring has, so that they all turn at
// much the same slow pace. Half a turn would land a ring back on itself.
type Ring = { r: number; from: number } & (
  | { kind: "band"; width: number; opacity?: number }
  | { kind: "ticks"; step: number; length: number }
);

const RINGS: Ring[] = [
  { kind: "band", r: 124, width: 12, from: -58 },
  { kind: "ticks", r: 196, step: 5, length: 22, from: 68 },
  { kind: "band", r: 268, width: 46, from: -100 },
  { kind: "ticks", r: 366, step: 3, length: 26, from: 118 },
  { kind: "band", r: 454, width: 4, from: -150 },
  { kind: "band", r: 548, width: 64, opacity: 0.3, from: 150 },
];

const LAST = lockAt(RINGS.length - 1);

// The value is tweened up quickly and NumberFlow then rolls the digits the rest
// of the way on one long ease-in-out, so the count lands on 100 after both, with
// the last ring.
const COUNT = 0.5;
const COUNTER_PLUGINS = [continuous];
const COUNTER_TIMING: EffectTiming = {
  duration: (LAST - COUNT) * 1000,
  easing: "cubic-bezier(0.785, 0.135, 0.15, 0.86)",
};

// Both halves, as the sign of the normal: below the slot, then above it.
const SIDES = [1, -1];

const px = (n: number) => n.toFixed(2);

/**
 * One half of a band, from slot to slot, outlined so that its ends are cut
 * straight along the slot and the six gaps make a channel of one width.
 */
const band = (r: number, width: number, side: number) => {
  const outer = r + width / 2;
  const inner = r - width / 2;
  const y = SLOT * side;
  const x = (radius: number) => Math.sqrt(radius * radius - SLOT * SLOT);
  const sweep = side > 0 ? 1 : 0;
  return (
    `M${px(x(outer))} ${y}A${outer} ${outer} 0 0 ${sweep} ${px(-x(outer))} ${y}` +
    `L${px(-x(inner))} ${y}A${inner} ${inner} 0 0 ${1 - sweep} ${px(x(inner))} ${y}Z`
  );
};

/** One half of a tick ring. Every fifth mark is long, both ends included. */
const ticks = (r: number, step: number, length: number, side: number) => {
  const edge = Math.asin(SLOT / (r - length));
  const sweep = Math.PI - 2 * edge;
  const count = Math.round((sweep * 180) / Math.PI / step / 5) * 5;
  return Array.from({ length: count + 1 }, (_, k) => {
    const angle = edge + (sweep * k) / count;
    const x = Math.cos(angle);
    const y = Math.sin(angle) * side;
    const inner = r - (k % 5 ? length * 0.55 : length);
    return `M${px(x * inner)} ${px(y * inner)}L${px(x * r)} ${px(y * r)}`;
  }).join("");
};

// Drawn once, at module scope: the counter re-renders the component many
// times as the dial starts to turn.
const ART = RINGS.map((ring) => ({
  radius:
    Math.ceil(ring.kind === "band" ? ring.r + ring.width / 2 : ring.r) + 1,
  halves: SIDES.map((side) =>
    ring.kind === "band"
      ? band(ring.r, ring.width, side)
      : ticks(ring.r, ring.step, ring.length, side),
  ),
}));

const DIAL = ART[ART.length - 1].radius;

function RingHalf({ index, half }: { index: number; half: number }) {
  const ring = RINGS[index];
  return ring.kind === "band" ? (
    <path
      d={ART[index].halves[half]}
      className="fill-current"
      opacity={ring.opacity}
    />
  ) : (
    <path
      d={ART[index].halves[half]}
      fill="none"
      className="stroke-current"
      strokeWidth={1.5}
    />
  );
}

// The frame, in CSS: --u is one unit of the 1440x900 drawing, scaled to cover any
// screen, and --d is the screen's diagonal. Halves that are one diagonal by half
// of one cover the screen at any angle, and are clear of it once moved by their
// own depth. The 4px keeps a corner from landing exactly on an edge.
const FRAME = {
  "--u": "max(100vw / 1440, 100dvh / 900)",
  "--d": "calc(hypot(100vw, 100dvh) + 4px)",
} as React.CSSProperties;

const units = (n: number) => `calc(${n} * var(--u))`;

const halfBox = (side: number): React.CSSProperties => ({
  left: "calc(var(--d) / -2)",
  width: "var(--d)",
  height: "calc(var(--d) / 2)",
  top: side > 0 ? 0 : "calc(var(--d) / -2)",
});

// Exported so PageTransition can re-provide it: an incoming page holds its
// entrance behind the route-change panel exactly as it would behind this one.
export const RevealContext = createContext(true);

export const useRevealed = () => useContext(RevealContext);

let hasPlayed = false;

/**
 * Six rings of an instrument, out of register. They turn together, and one by
 * one their gaps settle onto the diagonal that HeaderBg's z-line then draws. The last one
 * opens a slot straight through, and the dial splits along it onto the page,
 * which is really there behind it.
 *
 * Everything that moves is an element of its own moved by a CSS transform, so
 * the browser draws each ring once and the compositor turns it. As one svg, with
 * the rotation written as an attribute, the whole screen was redrawn every frame,
 * right while the page behind was hydrating.
 */
export default function Preloader({ children }: { children: React.ReactNode }) {
  const t = useTranslations("Preloader");
  const places = useTranslations("Footer");
  const overlay = useRef<HTMLDivElement>(null);

  const [revealed, setRevealed] = useState(hasPlayed);
  const [done, setDone] = useState(hasPlayed);

  const [percent, setPercent] = useState(0);
  const [locked, setLocked] = useState(0);
  const shown = useRef(0);

  const reveal = useCallback(() => {
    hasPlayed = true;
    setRevealed(true);
  }, []);

  useGSAP(
    (_, contextSafe) => {
      if (hasPlayed) return;

      if (
        !PAUSE &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        reveal();
        setDone(true);
        return;
      }

      const progress = { value: 0 };

      let cancelled = false;
      let aligned = false;
      let assetsIn = false;
      let stopWaiting = () => {};

      // Hero and HeaderBg wait 0.7 from the reveal. Fired as the beam is, that
      // puts their first movement just after the halves start to part.
      const exit = contextSafe!(() => {
        // Mounts the page's entrances, which costs a few frames. The split waits
        // them out, on a dial that is standing still anyway.
        reveal();

        const away = (selector: string, at: number) =>
          SIDES.forEach((side) =>
            split.to(
              `${selector}[data-side="${side}"]`,
              { yPercent: 100 * side, duration: SPLIT, ease: MENU_EASE },
              at,
            ),
          );

        const split = gsap
          .timeline({ paused: true, onComplete: () => setDone(true) })
          .to(
            "[data-beam]",
            { scaleX: 1, duration: 0.4, ease: "power3.out" },
            0,
          )
          .to(
            "[data-readout]",
            { autoAlpha: 0, duration: 0.3, ease: "power1.out" },
            0,
          )
          // The turning rings hand over to the two half dials that ride off with
          // the ink. By now the last ring is within a tenth of a degree of home,
          // and the halves are drawn before they have to move.
          .set("[data-dial]", { display: "none" }, SWAP_AT)
          .set("[data-half-dial]", { visibility: "visible" }, SWAP_AT)
          // Covers the hairline where the halves meet, until they part.
          .set("[data-plug]", { display: "none" }, SPLIT_AT)
          .to(
            "[data-beam]",
            { opacity: 0, duration: 0.5, ease: "power1.in" },
            SPLIT_AT + 0.1,
          );

        away("[data-ink]", SPLIT_AT);
        away("[data-accent]", SPLIT_AT + ACCENT_LAG);

        stopWaiting = whenSteady(() => split.play());
      });

      const open = () => {
        if (cancelled || PAUSE || !aligned || !assetsIn) return;

        exit();
      };

      const intro = gsap
        .timeline({
          paused: true,
        })
        .to(
          progress,
          {
            value: 100,
            duration: COUNT,
            onUpdate: () => {
              const next = Math.round(progress.value);
              if (next === shown.current) return;
              shown.current = next;
              setPercent(next);
            },
          },
          0,
        );

      RINGS.forEach((ring, i) => {
        const dial = overlay.current!.querySelector<SVGSVGElement>(
          `[data-dial="${i}"]`,
        )!;

        intro
          .fromTo(
            dial,
            { rotation: ring.from },
            { rotation: 0, duration: turnTime(i), ease: TURN_EASE },
            0,
          )
          .call(
            () => {
              dial.dataset.locked = "true";
              setLocked(i + 1);
            },
            undefined,
            lockAt(i),
          );
      });

      // Not onComplete: the last ring is still creeping the final degree.
      intro.call(
        () => {
          aligned = true;
          open();
        },
        undefined,
        LAST + BEAM_AFTER,
      );

      // The rest of the page is hydrating around this effect.
      stopWaiting = whenSteady(() => intro.play());

      let timer = 0;
      let settled = false;
      const assetsReady = () => {
        if (cancelled || settled) return;
        settled = true;
        window.clearTimeout(timer);
        assetsIn = true;
        open();
      };

      timer = window.setTimeout(assetsReady, ASSET_TIMEOUT_MS);
      document.fonts.ready.then(assetsReady);

      return () => {
        cancelled = true;
        stopWaiting();
        window.clearTimeout(timer);
      };
    },
    { scope: overlay },
  );

  return (
    <RevealContext.Provider value={revealed}>
      {!done && (
        <div
          ref={overlay}
          aria-hidden
          className="fixed inset-0 z-90 overflow-hidden"
        >
          {/* A point at the centre, turned so that the slot is its x axis and
              the halves part along y. */}
          <div
            style={FRAME}
            className="absolute top-1/2 left-1/2 size-0 transform-[rotate(-45deg)]"
          >
            {SIDES.map((side) => (
              <div
                key={side}
                data-accent
                data-side={side}
                style={halfBox(side)}
                className="absolute bg-accent will-change-transform"
              />
            ))}
            {SIDES.map((side, half) => (
              <div
                key={side}
                data-ink
                data-side={side}
                style={halfBox(side)}
                className="absolute overflow-hidden bg-foreground will-change-transform"
              >
                <svg
                  data-half-dial
                  viewBox={`${-DIAL} ${side > 0 ? 0 : -DIAL} ${DIAL * 2} ${DIAL}`}
                  style={{
                    width: units(DIAL * 2),
                    height: units(DIAL),
                    left: `calc(50% - ${DIAL} * var(--u))`,
                    [side > 0 ? "top" : "bottom"]: 0,
                  }}
                  className="invisible absolute max-w-none text-accent"
                >
                  {RINGS.map((ring, i) => (
                    <RingHalf key={ring.r} index={i} half={half} />
                  ))}
                </svg>
              </div>
            ))}
            <div
              data-plug
              style={{ left: "calc(var(--d) / -2)", width: "var(--d)" }}
              className="absolute -top-0.5 h-1 bg-foreground"
            />
            {RINGS.map((ring, i) => {
              const { radius } = ART[i];
              return (
                <svg
                  key={ring.r}
                  data-dial={i}
                  viewBox={`${-radius} ${-radius} ${radius * 2} ${radius * 2}`}
                  style={{
                    width: units(radius * 2),
                    height: units(radius * 2),
                    left: units(-radius),
                    top: units(-radius),
                    transform: `rotate(${ring.from}deg)`,
                  }}
                  className="absolute max-w-none text-background opacity-60 transition-[color,opacity] duration-150 will-change-transform data-locked:text-accent data-locked:opacity-100"
                >
                  {SIDES.map((side, half) => (
                    <RingHalf key={side} index={i} half={half} />
                  ))}
                </svg>
              );
            })}
            {SIDES.map((side) => (
              <div
                key={side}
                data-beam
                style={{
                  width: "calc(var(--d) / 2)",
                  [side > 0 ? "left" : "right"]: units(CORE),
                  transform: "scaleX(0)",
                }}
                className={`absolute -top-[1.5px] h-[3px] bg-background ${side > 0 ? "origin-left" : "origin-right"}`}
              />
            ))}
          </div>

          <div
            data-readout
            className="heading-style absolute inset-0 text-background"
          >
            <p className="absolute top-space-2x left-space-base text-sm lg:left-[5vw] lg:text-base">
              {t("loading")}{" "}
              <span className="tabular-nums">
                {String(locked).padStart(2, "0")} /{" "}
                {String(RINGS.length).padStart(2, "0")}
              </span>
            </p>
            <p className="absolute inset-0 m-auto flex size-fit text-2xl lg:text-3xl">
              <NumberFlow
                value={percent}
                format={{ minimumIntegerDigits: 2 }}
                plugins={COUNTER_PLUGINS}
                trend={1}
                transformTiming={COUNTER_TIMING}
              />
            </p>
            <p className="absolute bottom-space-2x left-space-base text-xs lg:left-[5vw] lg:text-base">
              {places("hcmc")}
            </p>
            <p className="absolute right-space-base bottom-space-2x text-xs lg:right-[5vw] lg:text-base">
              {places("paris")}
            </p>
          </div>
        </div>
      )}
      {children}
    </RevealContext.Provider>
  );
}
