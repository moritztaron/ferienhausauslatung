// Farb-Hilfen für Personenfarben (Balken, Jahresansicht, Legende).

export const DARK_TEXT = "#1c1917";
export const WHITE_TEXT = "#ffffff";

/** Relative Leuchtdichte nach WCAG für eine Hex-Farbe "#rrggbb". */
function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Gut lesbare Schriftfarbe auf `bg`: Weiß, solange es gut lesbar ist, sonst die kontrastreichere Farbe. */
export function readableTextColor(bg: string): string {
  const onWhite = contrast(bg, WHITE_TEXT);
  if (onWhite >= 4.5) return WHITE_TEXT;
  return onWhite >= contrast(bg, DARK_TEXT) ? WHITE_TEXT : DARK_TEXT;
}

/** Schriftfarbe einer Person: selbst gewählt oder automatisch passend zur Personenfarbe. */
export function memberTextColor(color: string, textColor: string | null | undefined): string {
  return textColor ?? readableTextColor(color);
}

/** Deutliche Schraffur für „geplant“: volle Farbe im Wechsel mit blasser Farbe auf Weiß. */
export function hatch(color: string, stripePx: number): string {
  return `repeating-linear-gradient(135deg, ${color} 0 ${stripePx}px, ${color}33 ${stripePx}px ${stripePx * 2}px), #fff`;
}
