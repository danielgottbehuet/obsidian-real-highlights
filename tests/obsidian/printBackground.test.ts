// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { RenderCache } from "real-highlights";
import { presetConfig } from "real-highlights/engine";
import {
  PRINT_CLASS,
  PRINT_OVERHANG_CLASS,
  PRINT_PAD_BOTTOM_VAR,
  PRINT_PAD_TOP_VAR,
  applyPrintBackground,
  fitSvgToBox,
  printOverhang,
} from "../../src/obsidian/core/printBackground";

describe("PDF-Export: Überstand", () => {
  it("normale Presets bleiben in der Box", () => {
    for (const id of ["classic", "pastel", "dry", "quick", "heavy"]) {
      expect(printOverhang(presetConfig(id))).toEqual({ top: 0, bottom: 0 });
    }
  });

  it("Underline ragt unten etwa ein Drittel der Zeilenhöhe heraus", () => {
    const o = printOverhang(presetConfig("underline"));
    expect(o.top).toBe(0);
    expect(o.bottom).toBeCloseTo(0.33, 2);
  });

  it("sehr hohe Striche ragen oben und unten heraus", () => {
    const o = printOverhang({ strokeHeight: 1.6, verticalOffset: 0 });
    expect(o.top).toBeCloseTo(0.3);
    expect(o.bottom).toBeCloseTo(0.3);
  });

  it("viewBox reicht um den Überstand über die Box hinaus", () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="-5 -5 10 10" style="x"><g/></svg>';
    expect(fitSvgToBox(svg, 100, 20)).toContain('viewBox="0 0 100 20"');
    const out = fitSvgToBox(svg, 100, 20, true, { top: 0.1, bottom: 0.5 });
    expect(out).toContain('viewBox="0 -2 100 32"');
    expect(out).toContain('width="100" height="32"');
  });

  it("Underline bekommt Innenabstand unten, Classic nicht", async () => {
    const cache = new RenderCache(10);
    const under = document.createElement("mark");
    await applyPrintBackground(under, cache, presetConfig("underline"), "Text", "t");
    expect(under.classList.contains(PRINT_CLASS)).toBe(true);
    expect(under.classList.contains(PRINT_OVERHANG_CLASS)).toBe(true);
    expect(under.style.getPropertyValue(PRINT_PAD_TOP_VAR)).toBe("0.000em");
    expect(parseFloat(under.style.getPropertyValue(PRINT_PAD_BOTTOM_VAR))).toBeCloseTo(0.4, 1);

    const classic = document.createElement("mark");
    await applyPrintBackground(classic, cache, presetConfig("classic"), "Text", "t");
    expect(classic.classList.contains(PRINT_CLASS)).toBe(true);
    expect(classic.classList.contains(PRINT_OVERHANG_CLASS)).toBe(false);
    expect(classic.style.getPropertyValue(PRINT_PAD_BOTTOM_VAR)).toBe("");
  });
});
