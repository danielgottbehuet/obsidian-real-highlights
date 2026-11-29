/**
 * Obsidian-spezifische Ergänzungen zur Strich-Ebene aus dem Paket
 * "real-highlights": Callouts als eigene Bezugscontainer, Seed ohne führendes
 * Farb-Emoji und das Ausblenden dieses Emojis in älteren Obsidian-Versionen.
 * Wird vom Reading Mode und von der Vorschau in den Einstellungen verwendet.
 */
import type { MarkLayerOptions } from "real-highlights";
import { DEFAULT_ISOLATE, renderMarks as renderLayer } from "real-highlights";
import { leadingColorEmoji, seedText } from "./highlightColors";

export { LAYER_CLASS, ROOT_CLASS, clearLayer, nextInstanceId } from "real-highlights";

/** Callouts haben einen eigenen Hintergrund und erhalten deshalb eine eigene Ebene. */
export const OBSIDIAN_ISOLATE = `.callout-content, ${DEFAULT_ISOLATE}`;

/** Misst und rendert alle Markierungen. Liefert die Anzahl erzeugter Striche. */
export function renderMarks(
  container: HTMLElement,
  marks: HTMLElement[],
  opts: Omit<MarkLayerOptions, "text" | "isolate">,
): number {
  return renderLayer(container, marks, {
    ...opts,
    text: (m) => seedText(m.textContent ?? ""),
    isolate: OBSIDIAN_ISOLATE,
  });
}

export const COLOR_EMOJI_CLASS = "real-highlights-color-emoji";

/**
 * Obsidian-Versionen ohne Farbunterstützung (getestet: 1.13.7) zeigen das
 * Farb-Emoji (==🔴Text==) als Text. Wir kapseln es in ein Span, das per CSS nur
 * ausgeblendet wird, solange Real Highlights aktiv ist. Idempotent; mit
 * Farbunterstützung (getestet: 1.15.1) enthält das <mark> kein Emoji und es passiert nichts.
 */
export function wrapColorEmoji(mark: HTMLElement): void {
  if (mark.querySelector(`.${COLOR_EMOJI_CLASS}`)) return;
  const first = mark.firstChild;
  if (!first?.instanceOf(Text)) return;
  const lead = leadingColorEmoji(first.data);
  if (!lead) return;
  first.splitText(lead.emoji.length);
  // Span vor das Emoji setzen und das Emoji hineinverschieben.
  const span = mark.createSpan({ cls: COLOR_EMOJI_CLASS, prepend: true });
  span.appendChild(first);
}
