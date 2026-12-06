/**
 * Reading-Mode-Integration über einen Markdown Post Processor.
 *
 * Jede gerenderte Sektion mit <mark>-Elementen erhält ein MarkerSection-Kind.
 * Es misst erst, wenn die Sektion tatsächlich im Layout ist (ResizeObserver),
 * bündelt Aktualisierungen in einem Animation Frame und räumt beim Entladen
 * Ebenen und Observer vollständig auf.
 */
import type { MarkdownPostProcessorContext } from "obsidian";
import { MarkdownRenderChild } from "obsidian";
import type { MarkerConfig } from "real-highlights/engine";
import type { HighlightColor } from "../core/highlightColors";
import { markColor, seedText } from "../core/highlightColors";
import { applyPrintBackground } from "../core/printBackground";
import type { RenderCache } from "real-highlights";
import { LAYER_CLASS, ROOT_CLASS, clearLayer, nextInstanceId, renderMarks, wrapColorEmoji } from "../core/markLayer";

export interface ReadingModeHost {
  cache: RenderCache;
  /** null = Reading Mode deaktiviert. */
  readingConfig(color: HighlightColor | null, theme?: "light" | "dark"): MarkerConfig | null;
  sections: Set<MarkerSection>;
}

export class MarkerSection extends MarkdownRenderChild {
  private frame = 0;
  private observer: ResizeObserver | null = null;
  private readonly id = nextInstanceId();

  constructor(
    containerEl: HTMLElement,
    private readonly host: ReadingModeHost,
  ) {
    super(containerEl);
  }

  onload(): void {
    this.host.sections.add(this);
    this.observer = new ResizeObserver(() => this.schedule());
    this.observer.observe(this.containerEl);
    // Nach dem Laden von Webfonts neu messen; ein Fehler dabei ist unkritisch.
    this.containerEl.ownerDocument.fonts?.ready.then(
      () => this.schedule(),
      () => undefined,
    );
    this.schedule();
  }

  onunload(): void {
    this.host.sections.delete(this);
    this.observer?.disconnect();
    this.observer = null;
    this.cancel();
    this.clear();
  }

  schedule(): void {
    if (this.frame) return;
    const win = this.containerEl.ownerDocument.defaultView ?? window;
    this.frame = win.requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  }

  private cancel(): void {
    if (!this.frame) return;
    (this.containerEl.ownerDocument.defaultView ?? window).cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private clear(): void {
    const el = this.containerEl;
    el.querySelectorAll<HTMLElement>(`.${ROOT_CLASS}`).forEach(clearLayer);
    if (el.classList.contains(ROOT_CLASS)) clearLayer(el);
  }

  render(): void {
    const el = this.containerEl;
    const config = this.host.readingConfig(null);
    // Nicht sichtbar/angehängt -> später erneut (ResizeObserver meldet sich).
    if (!config || !el.isConnected || el.offsetWidth === 0) {
      if (!config) this.clear();
      return;
    }
    const marks = Array.from(el.querySelectorAll<HTMLElement>("mark")).filter(
      (m) => !m.closest(`.${LAYER_CLASS}`),
    );
    marks.forEach(wrapColorEmoji);
    renderMarks(el, marks, {
      cache: this.host.cache,
      config: (m) => this.host.readingConfig(markColor(m)) ?? config,
      idPrefix: `rmr${this.id}`,
    });
  }
}

/** Druck/PDF: Hintergrundbild je Markierung, immer im hellen Theme (Papier). */
async function applyPrintBackgrounds(el: HTMLElement, host: ReadingModeHost): Promise<void> {
  const base = host.readingConfig(null, "light");
  if (!base) return;
  const marks = Array.from(el.querySelectorAll<HTMLElement>("mark"));
  await Promise.all(
    marks.map((m) => {
      const config = host.readingConfig(markColor(m), "light") ?? base;
      return applyPrintBackground(m, host.cache, config, seedText(m.textContent ?? ""), "rmp");
    }),
  );
}

export function createPostProcessor(host: ReadingModeHost) {
  // Asynchron: Obsidian wartet beim PDF-Export, bis die gerasterten Striche fertig sind.
  return async (el: HTMLElement, ctx: MarkdownPostProcessorContext): Promise<void> => {
    if (!el.querySelector("mark")) return;
    ctx.addChild(new MarkerSection(el, host));
    await applyPrintBackgrounds(el, host);
  };
}
