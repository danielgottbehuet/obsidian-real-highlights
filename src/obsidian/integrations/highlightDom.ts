/**
 * Erkennung von Highlights im Live-Preview-DOM von Obsidian.
 *
 * Obsidian rendert `==Text==` im Live Preview als Spans mit der Klasse
 * `cm-highlight`; die `==`-Zeichen tragen zusätzlich `cm-formatting` /
 * `cm-formatting-highlight` und sind nur sichtbar, wenn der Cursor in der
 * Markierung steht. Farbige Highlights (`==🔴Text==`) tragen in Versionen mit
 * Farbunterstützung (getestet: 1.15.1) zusätzlich `cm-highlight-<farbe>`.
 * Versionen ohne Farbunterstützung (getestet: 1.13.7) zeigen das Farb-Emoji als
 * Text; es wird dann aus Text und Strich herausgenommen.
 *
 * Widgets innerhalb einer Markierung (z. B. Formeln `==… $O(n)$==`) rendert
 * Obsidian ohne `cm-highlight`. Ob ein Widget zur Markierung gehört, entscheidet
 * deshalb der optionale Rückruf `widgetInHighlight` (im Plugin über den
 * Syntaxbaum); das Widget wird dann als Ganzes Teil des Laufs.
 *
 * Wir werten das gerenderte DOM aus (statt den Parser nachzubauen) und
 * ignorieren Formatierungszeichen. Dadurch ist der Text – und damit der Seed –
 * identisch zum Reading Mode und bleibt beim Bearbeiten stabil.
 */
import type { HighlightColor } from "../core/highlightColors";
import { classColor, leadingColorEmoji } from "../core/highlightColors";

export interface HighlightRun {
  /** Sichtbarer Text ohne Formatierungszeichen und Farb-Emoji (bestimmt den Seed). */
  text: string;
  /** Obsidian-Highlight-Farbe oder null für die Standardfarbe. */
  color: HighlightColor | null;
  /** Erster Textknoten oder ein Widget-Element am Anfang der Markierung. */
  startNode: Node;
  /** Versatz im ersten Textknoten (z. B. hinter einem sichtbaren Farb-Emoji). */
  startOffset: number;
  /** Letzter Textknoten oder ein Widget-Element am Ende der Markierung. */
  endNode: Node;
}

/** Entscheidet, ob ein Widget (contenteditable=false) innerhalb einer Markierung liegt. */
export type WidgetInHighlight = (widget: HTMLElement) => boolean;

/**
 * Ist dieses leere Widget ein ausgeblendetes `==`? Obsidian ersetzt auch andere
 * ausgeblendete Formatierungszeichen (z. B. `**` bei fettem Text in einer
 * Markierung) durch ein leeres Widget; das darf die Markierung nicht teilen.
 */
export type WidgetIsMarkup = (widget: HTMLElement) => boolean;

const HIGHLIGHT = "cm-highlight";
const FORMATTING = "cm-formatting";
const FORMATTING_HIGHLIGHT = "cm-formatting-highlight";
const WIDGET = '[contenteditable="false"]';

/**
 * Beginnt dieses Highlight-Element eine neue Markierung? Bei ausgeblendeten `==`
 * steht davor ein leeres Widget (`<span contenteditable="false">`, ggf. von
 * `cm-widgetBuffer`-Bildern gerahmt); bei Fortsetzungszeilen fehlt es.
 */
function startsHighlight(hl: Element, isMarkup?: WidgetIsMarkup): boolean {
  let prev = hl.previousElementSibling;
  while (prev?.classList.contains("cm-widgetBuffer")) prev = prev.previousElementSibling;
  if (!prev || !prev.matches(WIDGET) || prev.textContent) return false;
  return isMarkup ? isMarkup(prev as HTMLElement) : true;
}

export function collectHighlightRuns(
  root: Element,
  widgetInHighlight?: WidgetInHighlight,
  widgetIsMarkup?: WidgetIsMarkup,
): HighlightRun[] {
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  const runs: HighlightRun[] = [];
  let cur: HighlightRun | null = null;
  /** Farbe aus einem bereits gesehenen, sichtbaren Emoji, bevor Inhalt folgt. */
  let pendingColor: HighlightColor | null = null;
  /** Lauf beginnt mit einem Widget: Farbe kommt vom ersten folgenden Highlight-Span. */
  let colorOpen = false;
  /** Bereits vollständig übernommenes Widget; seine Textknoten werden übersprungen. */
  let widgetDone: Element | null = null;

  /** Zeile (.cm-line) des zuletzt aufgenommenen Textknotens des aktuellen Laufs. */
  let lastLine: Element | null = null;
  /** Zuletzt ausgewertetes Highlight-Element (mehrere Textknoten teilen sich eines). */
  let lastHl: Element | null = null;

  const close = () => {
    if (cur && cur.text.length > 0) runs.push(cur);
    cur = null;
    lastLine = null;
    pendingColor = null;
    colorOpen = false;
  };

  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (!node.data) continue;
    const el = node.parentElement;
    if (!el) continue;
    if (widgetDone?.contains(node)) continue;
    // Absatzgrenze: Liegt zwischen der letzten Zeile des Laufs und dieser eine
    // weitere (hier zwangsläufig leere) Zeile, endet die Markierung. Bei
    // ausgeblendeten `==` gibt es dafür sonst keinen Textknoten als Trenner.
    const line = el.closest(".cm-line");
    if (cur && lastLine && line && line !== lastLine && lastLine.nextElementSibling !== line) close();
    const hl = el.closest(`.${HIGHLIGHT}`);
    if (!hl || !root.contains(hl)) {
      const widget = widgetInHighlight ? el.closest<HTMLElement>(WIDGET) : null;
      if (widget && widget !== root && root.contains(widget) && widgetInHighlight?.(widget)) {
        // Widget innerhalb der Markierung (z. B. Formel): als Ganzes übernehmen.
        widgetDone = widget;
        if (!cur) {
          cur = { text: "", color: pendingColor, startNode: widget, startOffset: 0, endNode: widget };
          colorOpen = pendingColor === null;
        }
        cur.text += widget.textContent ?? "";
        cur.endNode = widget;
        if (line) lastLine = line;
        continue;
      }
      // Normaler Text beendet eine Markierung.
      close();
      continue;
    }
    const formatting = el.closest(`.${FORMATTING}`);
    if (formatting) {
      // Schließendes `==` beendet die Markierung, andere Formatierung (z. B. `**`) wird übersprungen.
      if (formatting.classList.contains(FORMATTING_HIGHLIGHT) && cur && cur.text.length > 0) close();
      continue;
    }

    // Direkt aufeinanderfolgende Markierungen: das Start-Widget der neuen trennt sie.
    if (hl !== lastHl) {
      lastHl = hl;
      if (cur && cur.text.length > 0 && startsHighlight(hl, widgetIsMarkup)) close();
    }

    const color = classColor(el) ?? classColor(hl);
    if (cur && colorOpen) {
      cur.color = color;
      colorOpen = false;
    }
    // Farbwechsel ohne Text dazwischen = zwei direkt aufeinanderfolgende Markierungen.
    if (cur && color !== cur.color && !(pendingColor && color === null)) close();

    let offset = 0;
    if (!cur) {
      // Versionen ohne Farbunterstützung: sichtbares Farb-Emoji am Anfang.
      const lead = leadingColorEmoji(node.data);
      if (lead) {
        pendingColor = lead.color;
        offset = lead.emoji.length;
        if (offset >= node.data.length) continue;
      }
      cur = { text: "", color: color ?? pendingColor, startNode: node, startOffset: offset, endNode: node };
    }
    cur.text += node.data.slice(offset);
    cur.endNode = node;
    if (line) lastLine = line;
  }
  close();
  return runs;
}

const INLINE_CODE = "cm-inline-code";

/**
 * Inline-Code-Span, dessen Text vollständig ab dem Anfang (bzw. bis zum Ende)
 * in der Markierung liegt. Dann zählt der ganze Span samt Innenabstand mit,
 * wie im Reading Mode, wo das <code>-Element vollständig in der Range liegt.
 */
function codeSpanAtEdge(node: Text, offset: number, edge: "start" | "end"): Element | null {
  const el = node.parentElement;
  if (!el?.classList.contains(INLINE_CODE)) return null;
  if (edge === "start") return offset === 0 && el.firstChild === node ? el : null;
  return el.lastChild === node ? el : null;
}

/** DOM-Range über den sichtbaren Text einer Markierung. */
export function rangeForRun(run: HighlightRun): Range {
  const { startNode, endNode } = run;
  const range = (startNode.ownerDocument ?? (startNode as Document)).createRange();
  const startCode = startNode.nodeType === 3 ? codeSpanAtEdge(startNode as Text, run.startOffset, "start") : null;
  if (startNode.nodeType !== 3) range.setStartBefore(startNode);
  else if (startCode) range.setStartBefore(startCode);
  else range.setStart(startNode, run.startOffset);
  const endCode = endNode.nodeType === 3 ? codeSpanAtEdge(endNode as Text, 0, "end") : null;
  if (endNode.nodeType !== 3) range.setEndAfter(endNode);
  else if (endCode) range.setEndAfter(endCode);
  else range.setEnd(endNode, (endNode as Text).data.length);
  return range;
}
