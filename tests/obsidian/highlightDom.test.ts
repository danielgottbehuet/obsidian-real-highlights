// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { collectHighlightRuns, rangeForRun } from "../../src/obsidian/integrations/highlightDom";

function dom(html: string): HTMLElement {
  const el = document.createElement("div");
  el.innerHTML = html;
  return el;
}

const H = (t: string, extra = "") => `<span class="cm-highlight${extra}">${t}</span>`;
const F = (t: string) => `<span class="cm-formatting cm-formatting-highlight cm-highlight">${t}</span>`;

describe("Highlight-Erkennung im Live Preview", () => {
  it("erkennt Markierungen bei ausgeblendeten ==", () => {
    const root = dom(`<div class="cm-line">Text ${H("eins")} und ${H("zwei drei")}.</div>`);
    expect(collectHighlightRuns(root).map((r) => r.text)).toEqual(["eins", "zwei drei"]);
  });

  it("ignoriert sichtbare == und andere Formatierung (Seed bleibt stabil)", () => {
    const root = dom(
      `<div class="cm-line">${F("==")}${H("<span class='cm-formatting cm-formatting-strong'>**</span>")}` +
        `${H("fett", " cm-strong")}${H("<span class='cm-formatting cm-formatting-strong'>**</span>")}${H(" Text")}${F("==")}</div>`,
    );
    expect(collectHighlightRuns(root).map((r) => r.text)).toEqual(["fett Text"]);
  });

  it("trennt direkt aufeinanderfolgende Markierungen an == ", () => {
    const root = dom(`<div class="cm-line">${F("==")}${H("a")}${F("==")}${F("==")}${H("b")}${F("==")}</div>`);
    expect(collectHighlightRuns(root).map((r) => r.text)).toEqual(["a", "b"]);
  });

  it("ein Highlight über mehrere Textknoten ergibt einen Lauf", () => {
    const root = dom(`<div class="cm-line">${H("Anfang ")}${H("<em>kursiv</em>", " cm-em")}${H(" Ende")}</div>`);
    const runs = collectHighlightRuns(root);
    expect(runs).toHaveLength(1);
    expect(runs[0].text).toBe("Anfang kursiv Ende");
    expect(runs[0].startNode.textContent).toBe("Anfang ");
    expect(runs[0].endNode.textContent).toBe(" Ende");
  });

  it("trennt Markierungen, zwischen denen nur Leerzeilen liegen (ausgeblendete ==)", () => {
    const L = (inner: string) => `<div class="cm-line">${inner}</div>`;
    const blank = `<div class="cm-line"><br></div>`;
    const root = dom(L(H("eins")) + blank + blank + blank + L(H("zwei")));
    expect(collectHighlightRuns(root).map((r) => r.text)).toEqual(["eins", "zwei"]);
  });

  it("eine Markierung über direkt aufeinanderfolgende Zeilen bleibt ein Lauf", () => {
    const L = (inner: string) => `<div class="cm-line">${inner}</div>`;
    const root = dom(L(H("eins")) + L(H("zwei")));
    expect(collectHighlightRuns(root).map((r) => r.text)).toEqual(["einszwei"]);
  });

  describe("Marker-Widgets bei ausgeblendeten == (echtes Obsidian-DOM)", () => {
    const W = `<img class="cm-widgetBuffer" aria-hidden="true"><span contenteditable="false"></span><img class="cm-widgetBuffer" aria-hidden="true">`;
    const line = (inner: string) => `<div class="cm-line">${inner}</div>`;

    it("trennt Markierungen in direkt aufeinanderfolgenden Zeilen", () => {
      const root = dom(line(W + H("erster") + W) + line(W + H("direkt darunter") + W));
      expect(collectHighlightRuns(root).map((r) => r.text)).toEqual(["erster", "direkt darunter"]);
    });

    it("trennt direkt aneinanderstoßende Markierungen in einer Zeile", () => {
      const root = dom(line(W + H("a") + W + W + H("b") + W));
      expect(collectHighlightRuns(root).map((r) => r.text)).toEqual(["a", "b"]);
    });

    it("teilt eine Markierung nicht an ausgeblendeten ** (leeres Widget vor fettem Text)", () => {
      const root = dom(line(W + H("a ") + W + H("fett", " cm-strong") + W + H(" b") + W));
      expect(collectHighlightRuns(root, undefined, () => false).map((r) => r.text)).toEqual(["a fett b"]);
    });

    it("eine Markierung über einen Zeilenumbruch bleibt ein Lauf", () => {
      const root = dom(line(W + H("Zeile eins")) + line(H("Zeile zwei") + W));
      expect(collectHighlightRuns(root).map((r) => r.text)).toEqual(["Zeile einsZeile zwei"]);
    });

    it("mehrere Textknoten in einer Markierung bleiben ein Lauf", () => {
      const root = dom(line(W + H("fett", " cm-strong") + H(" Rest") + W));
      expect(collectHighlightRuns(root).map((r) => r.text)).toEqual(["fett Rest"]);
    });
  });

  it("liefert nichts ohne Markierungen", () => {
    expect(collectHighlightRuns(dom(`<div class="cm-line">nur Text</div>`))).toEqual([]);
  });

  describe("Inline-Code am Rand der Markierung", () => {
    const C = (t: string) => H(t, " cm-inline-code");

    it("misst Code am Anfang und Ende ab der Kante des Code-Spans", () => {
      const root = dom(`<div class="cm-line">${C("enumerate()")}${H(" zählt ")}${C("nonlocal")}</div>`);
      const [run] = collectHighlightRuns(root);
      const range = rangeForRun(run);
      const line = root.firstElementChild!;
      expect(range.startContainer).toBe(line);
      expect(range.startOffset).toBe(0);
      expect(range.endContainer).toBe(line);
      expect(range.endOffset).toBe(3);
      expect(range.toString()).toBe("enumerate() zählt nonlocal");
    });

    it("bleibt beim Text, wenn kein Code am Rand steht", () => {
      const root = dom(`<div class="cm-line">${H("a ")}${C("x")}${H(" b")}</div>`);
      const range = rangeForRun(collectHighlightRuns(root)[0]);
      expect(range.startContainer.nodeType).toBe(3);
      expect(range.endContainer.nodeType).toBe(3);
    });
  });

  describe("Widgets in der Markierung (Formeln)", () => {
    // Wie Obsidian 1.15.1 für ==🟠Laufzeit $O(n)$==: Formel als Widget ohne cm-highlight.
    const HIDDEN = `<img class="cm-widgetBuffer"><span contenteditable="false"></span><img class="cm-widgetBuffer">`;
    const MATH = `<span class="math" contenteditable="false"><mjx-container><mjx-c>𝑂</mjx-c><mjx-c>(</mjx-c><mjx-c>𝑛</mjx-c><mjx-c>)</mjx-c></mjx-container></span>`;
    const inHl = (w: HTMLElement) => w.classList.contains("math");

    it("nimmt ein Widget am Ende in die Markierung auf", () => {
      const root = dom(`<div class="cm-line">${HIDDEN}${H("Laufzeit ", " cm-highlight-orange")}${MATH}${HIDDEN}</div>`);
      const runs = collectHighlightRuns(root, inHl);
      expect(runs).toHaveLength(1);
      expect(runs[0].text).toBe("Laufzeit 𝑂(𝑛)");
      expect(runs[0].color).toBe("orange");
      const range = rangeForRun(runs[0]);
      expect(range.endContainer).toBe(root.firstElementChild);
      expect(range.toString()).toBe("Laufzeit 𝑂(𝑛)");
    });

    it("nimmt ein Widget am Anfang auf und übernimmt die Farbe des folgenden Texts", () => {
      const root = dom(`<div class="cm-line">${MATH}${H(" ist linear", " cm-highlight-orange")}</div>`);
      const runs = collectHighlightRuns(root, inHl);
      expect(runs.map((r) => [r.text, r.color])).toEqual([["𝑂(𝑛) ist linear", "orange"]]);
      expect(rangeForRun(runs[0]).toString()).toBe("𝑂(𝑛) ist linear");
    });

    it("Widget außerhalb der Markierung beendet sie weiterhin", () => {
      const root = dom(`<div class="cm-line">${H("a")}${MATH}</div>`);
      expect(collectHighlightRuns(root, () => false).map((r) => r.text)).toEqual(["a"]);
      expect(collectHighlightRuns(root).map((r) => r.text)).toEqual(["a"]);
    });
  });
});
