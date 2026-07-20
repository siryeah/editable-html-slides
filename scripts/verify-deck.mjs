#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";

function usage() {
  console.log("Usage: node scripts/verify-deck.mjs <presentation.html> [--json]");
}

function count(text, pattern) {
  return (text.match(pattern) || []).length;
}

function extractConfig(html) {
  const match = html.match(/window\.EDITABLE_HTML_SLIDES_CONFIG\s*=\s*(\{[\s\S]*?\});/);
  if (!match) return null;
  return JSON.parse(match[1]);
}

function countSimpleSelector(html, selector) {
  if (selector.startsWith("#")) {
    const id = selector.slice(1).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return count(html, new RegExp(`\\bid=["']${id}["']`, "gi"));
  }
  if (selector.startsWith(".") && !selector.includes(" ")) {
    const className = selector.slice(1);
    const attrs = html.match(/\bclass=["'][^"']+["']/gi) || [];
    return attrs.filter((attribute) => {
      const classes = attribute.replace(/^class=["']|["']$/gi, "").split(/\s+/);
      return classes.includes(className);
    }).length;
  }
  if (/^\[data-[\w-]+\]$/.test(selector)) {
    const attribute = selector.slice(1, -1);
    return count(html, new RegExp(`\\b${attribute}(?:=["'][^"']*["'])?`, "gi"));
  }
  return null;
}

function attributeReferences(text) {
  const refs = [];
  const attributePattern = /\b(?:src|href)=["']([^"']+)["']/gi;
  for (const match of text.matchAll(attributePattern)) refs.push(match[1]);
  return refs;
}

function cssReferences(text) {
  const refs = [];
  const cssPattern = /url\(\s*["']?([^"')]+)["']?\s*\)/gi;
  for (const match of text.matchAll(cssPattern)) refs.push(match[1]);
  return refs;
}

function localReferences(refs) {
  return refs.filter((ref) => {
    const value = ref.trim();
    return value && !/^(?:data:|https?:|mailto:|tel:|javascript:|#|\/\/)/i.test(value);
  });
}

async function checkReference(baseDir, reference) {
  const clean = reference.split(/[?#]/)[0];
  let decoded = clean;
  try { decoded = decodeURIComponent(clean); } catch { /* keep original */ }
  const absolute = path.resolve(baseDir, decoded);
  try {
    const stat = await fs.stat(absolute);
    return { reference, absolute, exists: stat.isFile(), kind: path.extname(absolute).toLowerCase() };
  } catch {
    return { reference, absolute, exists: false, kind: path.extname(absolute).toLowerCase() };
  }
}

async function checkStylesheetReferences(item) {
  if (!item.exists || item.kind !== ".css") return [];
  const css = await fs.readFile(item.absolute, "utf8");
  const baseDir = path.dirname(item.absolute);
  return Promise.all(localReferences(cssReferences(css)).map((ref) => checkReference(baseDir, ref)));
}

async function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const inputArg = args.find((arg) => !arg.startsWith("-"));
  if (!inputArg) {
    usage();
    process.exitCode = 1;
    return;
  }

  const input = path.resolve(inputArg);
  const html = await fs.readFile(input, "utf8");
  const selectorMarkup = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "");
  const errors = [];
  const warnings = [];

  const styleStarts = count(html, /<!-- EHS:STYLE:START -->/g);
  const styleEnds = count(html, /<!-- EHS:STYLE:END -->/g);
  const scriptStarts = count(html, /<!-- EHS:SCRIPT:START -->/g);
  const scriptEnds = count(html, /<!-- EHS:SCRIPT:END -->/g);
  if (styleStarts !== 1 || styleEnds !== 1) errors.push("Expected exactly one complete EHS style block");
  if (scriptStarts !== 1 || scriptEnds !== 1) errors.push("Expected exactly one complete EHS script block");
  if (count(html, /data-ehs-runtime-style=/g) !== 1) errors.push("Runtime style marker is missing or duplicated");
  if (count(html, /data-ehs-runtime-script=/g) !== 1) errors.push("Runtime script marker is missing or duplicated");

  let config = null;
  try {
    config = extractConfig(html);
  } catch (error) {
    errors.push(`Runtime config is invalid JSON: ${error.message}`);
  }
  if (!config) errors.push("Runtime config was not found");

  let stageCount = null;
  let slideCount = null;
  if (config) {
    stageCount = countSimpleSelector(selectorMarkup, config.stageSelector);
    slideCount = countSimpleSelector(selectorMarkup, config.slideSelector);
    if (stageCount === 0) errors.push(`Stage selector does not match static HTML: ${config.stageSelector}`);
    if (stageCount > 1) warnings.push(`Stage selector matches ${stageCount} elements: ${config.stageSelector}`);
    if (slideCount === 0) errors.push(`Slide selector does not match static HTML: ${config.slideSelector}`);
    if (stageCount === null) warnings.push(`Stage selector requires browser validation: ${config.stageSelector}`);
    if (slideCount === null) warnings.push(`Slide selector requires browser validation: ${config.slideSelector}`);
  }

  const baseDir = path.dirname(input);
  const htmlWithoutScripts = html.replace(/<script\b[\s\S]*?<\/script>/gi, "");
  const refs = localReferences([
    ...attributeReferences(htmlWithoutScripts),
    ...cssReferences(htmlWithoutScripts)
  ]);
  const firstLevelRefs = await Promise.all(refs.map((ref) => checkReference(baseDir, ref)));
  const stylesheetRefs = (await Promise.all(firstLevelRefs.map(checkStylesheetReferences))).flat();
  const allRefs = [...firstLevelRefs, ...stylesheetRefs];
  const missingAssets = allRefs.filter((item) => !item.exists);
  missingAssets.forEach((item) => errors.push(`Missing local asset: ${item.reference}`));

  if (/file:\/\/\//i.test(html)) warnings.push("The HTML contains a file:// URL; confirm it is not a deploy-time dependency");
  if (/\/(?:Users|home)\//.test(html)) warnings.push("The HTML contains an absolute local path");

  const result = {
    ok: errors.length === 0,
    input,
    config,
    stageCount,
    slideCount,
    localAssetCount: allRefs.length,
    missingAssetCount: missingAssets.length,
    errors,
    warnings
  };

  if (json) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(`${result.ok ? "PASS" : "FAIL"}: ${input}`);
    console.log(`Stage: ${config?.stageSelector || "unknown"} (${stageCount ?? "browser check"})`);
    console.log(`Slides: ${config?.slideSelector || "unknown"} (${slideCount ?? "browser check"})`);
    console.log(`Local assets checked: ${allRefs.length}; missing: ${missingAssets.length}`);
    warnings.forEach((warning) => console.log(`WARN: ${warning}`));
    errors.forEach((error) => console.error(`ERROR: ${error}`));
  }
  if (!result.ok) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`ERROR: ${error.message}`);
  process.exitCode = 1;
});
