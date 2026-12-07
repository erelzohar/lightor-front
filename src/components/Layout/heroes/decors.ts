// LT-758: which `design.decor` values are backdrops that draw the hero's whole
// background (no Vanta under them), apart from their files, so the hero and the
// parts list can ask without loading them (LT-603).

/** Pattern Craft's four still patterns (free). */
export const PATTERN_DECORS: ReadonlySet<string> = new Set(['dots', 'grid', 'glow', 'diagonal']);

/** Every backdrop of its own: LT-531's sonar and metal, LT-758's flowing lines and the patterns. */
export const OWN_DECORS: ReadonlySet<string> = new Set(['sonar', 'metal', 'paths', ...PATTERN_DECORS]);
