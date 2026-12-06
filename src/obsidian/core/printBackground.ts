/**
 * Druck-/PDF-Export: Striche als Hintergrundbild des <mark>-Elements.
 *
 * Die Strich-Ebenen der Bildschirmansicht messen Zeilenpositionen. Beim PDF-Export
 * rendert Obsidian aber in einem Fenster mit anderer Breite als die PDF-Seite, der
 * Text bricht danach neu um. Ein Hintergrundbild mit `box-decoration-break: clone`
 * braucht keine Messung: Der Browser zeichnet es pro Zeilenfragment und streckt es
 * auf dessen Größe.
 */
import type { MarkerConfig } from "real-highlights/engine";
import type { RenderCache } from "real-highlights";

export const PRINT_CLASS = "real-highlights-print";
export const PRINT_VAR = "--real-highlights-print-bg";

/** Rückfallwerte, solange das Element nicht im Layout hängt (Post Processor läuft vor dem Einfügen). */
const FALLBACK_FONT_PX = 16;
const FALLBACK_LINE_PX = 24;
/** Mittlere Zeichenbreite relativ zur Schriftgröße (Proportionalschrift). */
const CHAR_WIDTH_EM = 0.5;
const MIN_WIDTH = 40;
const MAX_WIDTH = 640;

/**
 * Referenzgröße des Strichs. Das Bild wird per CSS auf das tatsächliche Fragment
 * gestreckt; je näher die Referenz daran liegt, desto weniger verzerrt es.
 * Breite aus Textlänge und Schriftgröße geschätzt, Höhe = Zeilenhöhe.
 */
export function referenceSize(mark: HTMLElement, text: string): { width: number; height: number } {
  let font = FALLBACK_FONT_PX;
  let line = FALLBACK_LINE_PX;
  if (mark.isConnected) {
    const cs = (mark.ownerDocument.defaultView ?? window).getComputedStyle(mark);
    font = parseFloat(cs.fontSize) || font;
    line = parseFloat(cs.lineHeight) || font * 1.5;
  }
  const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(text.length * font * CHAR_WIDTH_EM)));
  return { width, height: Math.round(line) };
}

/** Passt das SVG der Engine auf die Zeilenbox an: genau diese Box, dehnbar, ohne Überstand. */
export function fitSvgToBox(svg: string, width: number, height: number, pixelSize = false): string {
  const size = pixelSize ? `width="${width}" height="${height}"` : `width="100%" height="100%"`;
  return svg.replace(/^<svg\b[^>]*>/, (tag) => {
    const attrs = tag
      .replace(/\s(?:width|height|viewBox|preserveAspectRatio)="[^"]*"/g, "")
      .replace(/\sstyle="[^"]*"/, "")
      .slice(0, -1);
    return `${attrs} ${size} viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" style="mix-blend-mode:multiply">`;
  });
}

export function svgDataUri(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** Auflösung des gerasterten Strichs (Faktor gegenüber CSS-Pixeln); 3 reicht für ~288 dpi. */
const RASTER_SCALE = 3;
const RASTER_CACHE_MAX = 600;
const rasterCache = new Map<string, string>();

/**
 * Rastert die SVG zu einem PNG. Chromiums PDF-Ausgabe gibt Luminanzmasken mit
 * Farbverläufen nicht korrekt wieder (harte Stufen im Strich); als fertiges Bild
 * wird der Strich so ausgegeben, wie ihn der Bildschirm zeigt. Liefert null, wenn
 * Rastern nicht möglich ist.
 */
export async function rasterizeSvg(doc: Document, svg: string, width: number, height: number): Promise<string | null> {
  try {
    const img = doc.createElement("img");
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await img.decode();
    const canvas = doc.createElement("canvas");
    canvas.width = Math.round(width * RASTER_SCALE);
    canvas.height = Math.round(height * RASTER_SCALE);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

/**
 * Setzt das Druck-Hintergrundbild eines <mark> (PNG, sonst als Rückfall die
 * Vektor-SVG). Liefert false, wenn nichts gesetzt wurde.
 */
export async function applyPrintBackground(
  mark: HTMLElement,
  cache: RenderCache,
  config: MarkerConfig,
  text: string,
  idPrefix: string,
): Promise<boolean> {
  const { width, height } = referenceSize(mark, text);
  const result = cache.generate({ ...config, text, width, height, lineIndex: 0, idPrefix });
  if (!result.svg) return false;
  let png = rasterCache.get(result.cacheKey);
  if (!png) {
    png = (await rasterizeSvg(mark.ownerDocument, fitSvgToBox(result.svg, width, height, true), width, height)) ?? undefined;
    if (png) {
      if (rasterCache.size >= RASTER_CACHE_MAX) rasterCache.delete(rasterCache.keys().next().value as string);
      rasterCache.set(result.cacheKey, png);
    }
  }
  const value = png ? `url("${png}")` : svgDataUri(fitSvgToBox(result.svg, width, height));
  mark.style.setProperty(PRINT_VAR, value);
  mark.classList.add(PRINT_CLASS);
  return true;
}
