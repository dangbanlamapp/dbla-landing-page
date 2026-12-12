// No "use client", unlike Header. That directive is not decoration there — it
// exists because Header owns the single `open` state that MenuButton and
// MenuPanel both read, plus the Escape listener that closes it. With no menu
// there is no state, no handler and nothing to hydrate: this bar is static
// markup, and Logo says the same of itself.

import TransitionLink from "./TransitionLink";
import Logo from "./Logo";
import LanguageSwitch from "./LanguageSwitch";
import { BAR_ROW, BAR_SHELL, BAR_SURFACE } from "./bar";
import { PILL } from "./pill";
import { useTranslations } from "next-intl";

/**
 * The bar for routes that are not the homepage: the mark, and one way back.
 *
 * Deliberately not a prop on Header. The difference is not a hidden cell — the
 * menu is the reason Header is a client component at all, and the reason its
 * row is a three-column grid rather than two ends. Threading a `variant` through
 * would keep the state, the Escape listener and MenuPanel in the bundle of every
 * page that renders none of them.
 *
 * The surface is unconditional here for the same reason. Header drops its plate
 * while the panel is down; nothing can be down behind this one.
 *
 * `href` / `label` default to the homepage, which is what /contact and the
 * /projects index want. A project page passes /projects instead: "back" from
 * one case study means the list it was opened from, not the top of the site.
 */
export default function BackHeader({
  href = "/",
  label,
}: {
  href?: string;
  /** Defaults to "Back to homepage" in the current language. */
  label?: string;
}) {
  const common = useTranslations("Common");
  return (
    <header className={BAR_SHELL}>
      <div className={`${BAR_ROW} ${BAR_SURFACE}`}>
        <Logo className="pointer-events-auto text-foreground" />

        {/*
          A `TransitionLink`, not the `<a href="#footer">` Header prints in this
          corner: that one is a same-page anchor, this is a route change, and
          next/link underneath is what keeps it a client-side navigation
          (played behind the route-change transition) rather than a full
          document load back to the homepage.

          Same pill as that CTA, down to the colour pair, so the two bars read as
          one component with one cell swapped — which is exactly what they are.
          It carries no `lg:hidden` counterpart either: Header can hide its CTA
          below lg because MenuPanel prints a copy at the foot of its nav, and
          there is no panel here to hold the fallback. This is the only way back,
          so it shows at every width.
        */}
        {/* The language switch sits beside the back pill, as it sits beside
            the CTA in Header — the bar is where it lives on every route. */}
        <div className="flex items-center gap-space-base lg:gap-space-2x">
          <LanguageSwitch className="heading-style pointer-events-auto text-base text-foreground" />
          <TransitionLink
            href={href}
            className={`${PILL} pointer-events-auto bg-foreground text-background`}
          >
            {label ?? common("backToHome")}
          </TransitionLink>
        </div>
      </div>
    </header>
  );
}
