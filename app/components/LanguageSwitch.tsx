"use client";

import { useLocale } from "next-intl";
import { getPathname, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

/** Each language named in itself, so a reader who cannot read the page they
 *  landed on can still find their own. */
const NAMES = { en: "English", vi: "Tiếng Việt" } as const;

/**
 * One link, to the language you are NOT reading: VI on an English page, EN on
 * a Vietnamese one. Showing both with the current one bolded spent half the
 * control on an option that does nothing; with two languages the other one is
 * the only useful target. (Add a third locale and this wants to become a list
 * again — `find` below would quietly pick just one of the others.)
 *
 * Plain `<a>`, not TransitionLink, and so a full page load — deliberately.
 * The root layout lives under [locale], so a different locale is a different
 * layout whichever way you get there: the preloader curtain plays and Lenis
 * starts over. The page transition would only cover a wipe that the curtain
 * then replays; a straight load is the honest version of the same thing.
 *
 * `hrefLang` and `lang` tell crawlers and screen readers what is at the other
 * end, and the aria-label names that language in itself ("Tiếng Việt"), since
 * a bare "VI" means little read aloud. The canonical cross-references between
 * the two languages are the hreflang tags in <head>; this is the human-facing
 * one.
 */
export default function LanguageSwitch({
  className = "",
  onNavigate,
}: {
  className?: string;
  onNavigate?: () => void;
}) {
  const current = useLocale();
  const other = routing.locales.find((locale) => locale !== current)!;
  // The path without its locale — "/projects/rutine24" on either language.
  const pathname = usePathname();

  return (
    <a
      href={getPathname({ href: pathname, locale: other })}
      hrefLang={other}
      lang={other}
      aria-label={NAMES[other]}
      onClick={onNavigate}
      className={`uppercase hover:underline ${className}`}
    >
      {other}
    </a>
  );
}
