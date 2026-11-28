// Outils du bilingue (chapitre 6 de docs/DEVELOPPEMENT.md).
//   node scripts/i18n.mjs coverage    couverture du wolof par rapport au français
// Lecture seule : ce script ne modifie ni fr.ts ni wo.ts et ne produit aucune traduction.
import { readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const ROOT = new URL("..", import.meta.url).pathname;

/** Charge un module TypeScript du dossier i18n ; les imports relatifs sont résolus entre eux. */
const cache = new Map();
const load = (file) => {
  const path = join(ROOT, file);
  if (cache.has(path)) return cache.get(path);
  const src = readFileSync(path, "utf8");
  const out = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  const req = (spec) => {
    if (!spec.startsWith(".")) return {};
    const target = join(dirname(path), spec);
    return load(relative(ROOT, target) + ".ts");
  };
  new Function("module", "exports", "require", out)(mod, mod.exports, req);
  cache.set(path, mod.exports);
  return mod.exports;
};

function coverage() {
  const { fr } = load("web-angular/src/lib/i18n/fr.ts");
  const { wo, REVIEWED_WO, TO_TRANSLATE } = load("web-angular/src/lib/i18n/wo.ts");
  const keys = Object.keys(fr);
  const reviewed = keys.filter((k) => REVIEWED_WO.includes(k));
  const marker = keys.filter((k) => !REVIEWED_WO.includes(k) && /^\[.*\]$/.test(wo[k] ?? ""));
  const todo = keys.filter((k) => TO_TRANSLATE.includes(k));
  const missing = keys.filter((k) => !(k in wo) && !TO_TRANSLATE.includes(k));
  const pct = (n) => `${((100 * n) / (keys.length || 1)).toFixed(1)} %`;
  console.log(`Clés françaises : ${keys.length}`);
  console.log(`  relues en wolof     : ${reviewed.length} (${pct(reviewed.length)})`);
  console.log(`  texte repère        : ${marker.length} (${pct(marker.length)})`);
  console.log(`  marquées à traduire : ${todo.length}`);
  console.log(`  sans entrée         : ${missing.length}`);
  const byScreen = new Map();
  for (const k of keys) {
    const s = k.split(".")[0];
    const e = byScreen.get(s) ?? { total: 0, reviewed: 0 };
    e.total++;
    if (REVIEWED_WO.includes(k)) e.reviewed++;
    byScreen.set(s, e);
  }
  console.log("\nPar écran (relues / total) :");
  for (const [s, e] of [...byScreen].sort())
    console.log(`  ${s.padEnd(16)} ${e.reviewed} / ${e.total}`);
  if (missing.length) process.exitCode = 1;
}

const [cmd] = process.argv.slice(2);
if (cmd === "coverage") coverage();
else {
  console.error("Usage : node scripts/i18n.mjs coverage");
  process.exitCode = 2;
}
