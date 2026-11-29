/**
 * DOM-Aufbau für Texte aus den eigenen Übersetzungen (ohne HTML zu parsen).
 * Generiertes SVG-Markup setzt das Paket "real-highlights" (setMarkup).
 */
export { setMarkup, setMarkupIfChanged } from "real-highlights";

/**
 * Baut einen Text mit <mark>…</mark>-Abschnitten (aus den Übersetzungen) als
 * DOM auf, ohne HTML zu parsen.
 */
export function appendMarkedText(parent: HTMLElement, text: string, attrs: Record<string, string> = {}): void {
  const parts = text.split(/<mark>(.*?)<\/mark>/);
  parts.forEach((part, i) => {
    if (!part) return;
    if (i % 2 === 1) parent.createEl("mark", { text: part, attr: attrs });
    else parent.appendText(part);
  });
}
