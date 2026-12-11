#!/usr/bin/env node
// Generates design/tokens.css from design/tokens.json and checks WCAG contrast.
// No dependencies. Usage: node design/tools/build-tokens.mjs [tokens-file.json] [--check]
//   default file: tokens.json -> tokens.css (same base name, in design/)
//   --check  only verify contrast and that tokens.css is up to date (exit 1 on failure)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const inFile = process.argv.slice(2).find((a) => a.endsWith(".json")) ?? "tokens.json";
const tokens = JSON.parse(readFileSync(join(root, inFile), "utf8"));
const sel = { base: ":root", light: ':root,\n:root[data-theme="light"]', dark: ':root[data-theme="dark"]', auto: ":root:not([data-theme])", ...(tokens.$selectors ?? {}) };
const checkOnly = process.argv.includes("--check");

const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
const prefix = tokens.$prefix ? `${tokens.$prefix}-` : "";

// Flatten { group: { name: value } } into [["--group-name", value]].
function flatten(obj, path = []) {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith("$")) continue;
    if (v && typeof v === "object" && !Array.isArray(v)) out.push(...flatten(v, [...path, kebab(k)]));
    else out.push([`--${prefix}${[...path, kebab(k)].join("-")}`, Array.isArray(v) ? v.join(", ") : String(v)]);
  }
  return out;
}

const block = (selector, vars) =>
  `${selector} {\n${vars.map(([n, v]) => `  ${n}: ${v};`).join("\n")}\n}\n`;

const { color, ...staticGroups } = tokens;
const staticVars = flatten(staticGroups);
const light = flatten({ color: color.light });
const dark = flatten({ color: color.dark });

const header = `/* GENERATED from design/${inFile} by design/tools/build-tokens.mjs. Do not edit by hand. */\n`;
const css =
  header +
  block(sel.base, staticVars) +
  "\n" +
  block(sel.light, [["color-scheme", "light"], ...light]) +
  "\n" +
  block(sel.dark, [["color-scheme", "dark"], ...dark]) +
  "\n/* No JS / no stored choice: follow the OS. */\n" +
  `@media (prefers-color-scheme: dark) {\n${block(sel.auto, [["color-scheme", "dark"], ...dark])
    .split("\n")
    .map((l) => (l ? "  " + l : l))
    .join("\n")}}\n` +
  `\n@media (prefers-reduced-motion: reduce) {\n  ${sel.base} {\n` +
  Object.keys(tokens.motion?.duration ?? {})
    .map((k) => `    --${prefix}motion-duration-${kebab(k)}: 0ms;`)
    .join("\n") +
  "\n  }\n}\n";

// ---- WCAG 2.x contrast ----
function hexToRgb(hex) {
  let h = hex.replace("#", "");
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}
const lum = (hex) =>
  hexToRgb(hex)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

let failed = false;
const rows = [];
for (const [fg, bg, min, note] of tokens.$contrast ?? []) {
  for (const theme of ["light", "dark"]) {
    const f = color[theme][fg];
    const b = color[theme][bg];
    if (!f || !b) {
      console.error(`unknown token in contrast check: ${fg} / ${bg} (${theme})`);
      failed = true;
      continue;
    }
    const r = ratio(f, b);
    const ok = r >= min;
    if (!ok) failed = true;
    rows.push(`| ${theme} | ${fg} ${f} | ${bg} ${b} | ${r.toFixed(2)}:1 | ${min}:1 | ${ok ? "pass" : "FAIL"} | ${note ?? ""} |`);
  }
}
console.log("| Theme | Foreground | Background | Ratio | Needs | Result | Use |");
console.log("|---|---|---|---|---|---|---|");
console.log(rows.join("\n"));

const outFile = join(root, inFile.replace(/\.json$/, ".css"));
if (checkOnly) {
  const current = existsSync(outFile) ? readFileSync(outFile, "utf8").split("\r\n").join("\n") : "";
  if (current !== css) {
    console.error(`${outFile} is out of date: run node design/tools/build-tokens.mjs ${inFile}`);
    failed = true;
  }
} else {
  writeFileSync(outFile, css);
  console.error(`wrote ${outFile}`);
}
process.exit(failed ? 1 : 0);
