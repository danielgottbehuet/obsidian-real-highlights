# Entwicklung (Real Highlights)

*(Arbeitstitel: RealMarker)*

Obsidian-Plugin für realistische, deterministisch generierte Textmarker-Striche. Die Rendering-Engine liegt im Paket [real-highlights](https://github.com/danielgottbehuet/real-highlights), Playground und Website im Repo [real-highlights-site](https://github.com/danielgottbehuet/real-highlights-site).

Die vollständige Spezifikation steht in [PROJECT.md](../PROJECT.md).

## Schnellstart

```bash
npm install
npm test            # alle Tests
npm run build       # Typecheck + Plugin-Build nach dist/obsidian
```

| Befehl                 | Zweck                                                        |
| ---------------------- | ------------------------------------------------------------ |
| `npm run build`        | Typecheck + Plugin-Build (`main.js`, `manifest.json`, `styles.css`) |
| `npm run dev:plugin`   | Plugin im Watch-Modus bauen                                  |
| `npm run lint`         | ESLint mit den Regeln des Obsidian-Community-Scanners        |
| `npm test`             | Alle automatisierten Tests (Vitest) ausführen                |
| `npm run typecheck`    | TypeScript-Prüfung ohne Ausgabe                              |
| `npm run dev:harness`  | CodeMirror-Testaufbau (`tests/harness`) auf http://localhost:5173 |
| `npm run link:vault`   | Plugin per Symlink in `test-vault/` einbinden                |

## Website und Playground

Landingpage, Playground und Stroke Lab liegen im eigenen Repo [real-highlights-site](https://github.com/danielgottbehuet/real-highlights-site) (https://danielgottbehuet.github.io/real-highlights-site/). Sie binden die Engine wie das Plugin über das Paket `real-highlights` ein.

Grund für die Trennung: Obsidians Community-Scanner prüft jeden Quellcode im Plugin-Repo. Website und Playground sind Browser-Seiten, für die Obsidians Plugin-Regeln (`activeDocument`, `createEl` …) nicht gelten.

## Engine (Paket real-highlights)

Engine, Zeilenmessung, Render-Cache und die Strich-Ebene (`renderMarks`) liegen im Paket [real-highlights](https://github.com/danielgottbehuet/real-highlights) (lokal im selben Projektordner: `../real-highlights`). Das Plugin bindet es aus npm ein, auf eine exakte Version festgelegt (ohne `^`, damit eine neue Engine nur bewusst übernommen wird):

```json
"real-highlights": "0.1.1"
```

- **Beim Build** bündelt esbuild das Paket in `main.js`. In Obsidian wird nichts nachgeladen; das Release enthält wie bisher nur `main.js`, `manifest.json` und `styles.css`.
- **Importe:** DOM-freie Engine aus `real-highlights/engine`, Cache, Messung und `renderMarks` aus `real-highlights`.
- **Obsidian-Eigenheiten** bleiben im Plugin: `core/markLayer.ts` ruft `renderMarks` mit Callouts als eigenen Bezugscontainern und dem Seed-Text ohne Farb-Emoji auf.
- **Engine-Änderung:** im Paket umsetzen, taggen und auf npm veröffentlichen, dann hier übernehmen (`npm install --save-exact real-highlights@<version>`), testen und ein Plugin-Release erstellen. Ändert sich die Ausgabe der Engine (`ALGORITHM_VERSION`), ändern sich die Striche aller Nutzer.
- **Gleichzeitig an Paket und Plugin arbeiten:** `npm link ../real-highlights` (im Paket vorher `npm run build`). Einen `file:`-Pfad nicht committen, sonst findet die CI das Paket nicht.

Engine-Doku (Module, Rendering-Verfahren, Parameter, Entscheidungen): `docs/architecture.md` und `docs/rendering.md` im Paket. Plugin-Doku: [docs/obsidian.md](obsidian.md).

## Projektstruktur

```text
src/obsidian/      Obsidian-Plugin „Real Highlights“ (main.ts, settings.ts, core/, integrations/)
styles.css         Plugin-Stylesheet (wie manifest.json im Hauptordner)
manifest.json      Plugin-Manifest (ID real-highlights), dazu versions.json
test-vault/        Demo-Vault zum Testen des Plugins
tests/             Vitest: Plugin-Logik (tests/obsidian);
                   CodeMirror-Testaufbau in tests/harness
docs/              Plugin-Dokumentation (obsidian.md)
```

## Status

- **Phase 1** (Engine + Playground): abgeschlossen, visuell freigegeben. Die Engine ist seit Plugin 0.2.x ein eigenes Paket.
- **Phase 2** (Obsidian-Plugin): Reading Mode, Live Preview, Einstellungen und Befehle umgesetzt und in Obsidian 1.13.7 und 1.15.1 geprüft – siehe [docs/obsidian.md](obsidian.md).
