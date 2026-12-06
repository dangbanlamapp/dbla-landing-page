// The beige circle's last move, shared by Services and OurMotto.
//
// The circle lives in two sections. Services owns it until its pin releases,
// and OurMotto draws an identical disc from the next frame on. The last beat
// and the motto's shrink are one curve cut in two, so the circle never stops
// at the hand-off. On that beat it thumps up to PEAK like every other beat,
// then turns straight round and falls into the cross without stopping.
//
// The fall is   scale(τ) = PEAK · (1 - fall(τ / FALL))
// with τ counted, in viewports of scroll, from the peak.
//
// `fall` starts at a non-zero speed (DEPART), so the circle leaves the peak
// the instant it gets there instead of hanging at the top. It then
// accelerates (POWER) until it reaches 0.
//
// Services owns the first SEAM viewports of it and cuts off at SEAM_SCALE,
// already below the circle's resting size. The motto's disc starts at exactly
// that scale and plays the rest. Both timelines measure time in viewports, so
// a single τ runs across both and the speed matches on each side of the cut.
// An earlier version cut at scale 1. It had to cover just 4% of the
// circle's size in half a screen, so it hung near the top.

/** The pulse's peak scale, the same "thump" every Services beat uses. */
export const PEAK = 1.04;

/** Viewports from the peak to 0, across both sections. */
const FALL = 0.9;

/**
 * Viewports from the peak to the hand-off, i.e. Services' share. Every beat
 * is one viewport, so the rise to PEAK gets the other 1 - SEAM.
 */
export const SEAM = 0.5;

/**
 * How fast the circle leaves the peak, as a share of a straight-line fall.
 * 0 brings back the hang at the top; 1 is a constant-speed fall.
 */
const DEPART = 0.15;

/** How sharply the fall accelerates after it leaves the peak. */
const POWER = 3;

/** Progress of the whole fall, 0 at the peak and 1 at scale 0. */
const fall = (u: number) => DEPART * u + (1 - DEPART) * u ** POWER;

const SEAM_U = SEAM / FALL;
const SEAM_DONE = fall(SEAM_U);

/** The scale at the hand-off: Services' last frame and the motto's first. */
export const SEAM_SCALE = PEAK * (1 - SEAM_DONE);

/** Viewports from the hand-off to 0, i.e. the motto's share. */
export const FALL_REST = FALL - SEAM;

/** Services' part of the fall, PEAK → SEAM_SCALE over SEAM. Use as an ease. */
export const fallToSeam = (t: number) => fall(t * SEAM_U) / SEAM_DONE;

/** The motto's part of the fall, SEAM_SCALE → 0 over FALL_REST. Use as an ease. */
export const fallFromSeam = (t: number) =>
  (fall(SEAM_U + t * (1 - SEAM_U)) - SEAM_DONE) / (1 - SEAM_DONE);
