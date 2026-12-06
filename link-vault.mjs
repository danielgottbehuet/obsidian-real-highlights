/**
 * Verlinkt den Build (dist/obsidian) als Plugin in den Test-Vault.
 *
 * Liegt dort schon ein echter Ordner (z. B. eine kopierte ältere Version), würde
 * `ln -sfn` den Link nur in diesen Ordner legen und Obsidian lüde weiter die alte
 * Kopie. Daher wird der Ordner ersetzt; die Plugin-Einstellungen (data.json)
 * wandern vorher nach dist/obsidian, damit sie erhalten bleiben.
 */
import { existsSync, lstatSync, mkdirSync, renameSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";

const plugins = join("test-vault", ".obsidian", "plugins");
const target = join(plugins, "real-highlights");
const source = join("dist", "obsidian");

mkdirSync(source, { recursive: true });
mkdirSync(plugins, { recursive: true });

const stat = existsSync(target) || isLink(target) ? lstatSync(target) : null;
if (stat && !stat.isSymbolicLink()) {
  const data = join(target, "data.json");
  if (existsSync(data) && !existsSync(join(source, "data.json"))) renameSync(data, join(source, "data.json"));
  rmSync(target, { recursive: true, force: true });
  console.log("Vorhandenen Plugin-Ordner ersetzt (data.json nach dist/obsidian übernommen).");
} else if (stat) {
  rmSync(target);
}
symlinkSync(join("..", "..", "..", source), target, "dir");
console.log(`${target} -> ${source}`);

function isLink(path) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}
