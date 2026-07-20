#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const VERSION = "1.1.0";
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(scriptDir, "..");

function usage() {
  console.log(`Usage:
  node scripts/inject-runtime.mjs <input.html> [options]

Options:
  --output <path>                 Output file (default: <name>-editable.html)
  --in-place                      Replace input file
  --stage-selector <selector>     Stage selector
  --slide-selector <selector>     Slide selector
  --editable-selector <selector>  Editable text selector
  --width <number>                Stage width (default: 1920)
  --height <number>               Stage height (default: 1080)
  --locked                        Disable browser editing
  --show-controls-fullscreen      Keep controls visible in fullscreen
  --no-wheel                      Disable wheel navigation
  --no-touch                      Disable touch navigation
  --help                          Show help
`);
}

function parseArgs(argv) {
  const result = {
    input: null,
    output: null,
    inPlace: false,
    stageSelector: null,
    slideSelector: null,
    editableSelector: "h1,h2,h3,p,li,.tag,.kicker,.formula span",
    width: 1920,
    height: 1080,
    enableEditor: true,
    enableWheel: true,
    enableTouch: true,
    hideControlsInFullscreen: true
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help") return { help: true };
    if (!arg.startsWith("-") && !result.input) {
      result.input = arg;
      continue;
    }
    if (arg === "--in-place") result.inPlace = true;
    else if (arg === "--locked") result.enableEditor = false;
    else if (arg === "--show-controls-fullscreen") result.hideControlsInFullscreen = false;
    else if (arg === "--no-wheel") result.enableWheel = false;
    else if (arg === "--no-touch") result.enableTouch = false;
    else if (["--output", "--stage-selector", "--slide-selector", "--editable-selector", "--width", "--height"].includes(arg)) {
      const value = argv[index + 1];
      if (!value) throw new Error(`Missing value for ${arg}`);
      index += 1;
      const key = {
        "--output": "output",
        "--stage-selector": "stageSelector",
        "--slide-selector": "slideSelector",
        "--editable-selector": "editableSelector",
        "--width": "width",
        "--height": "height"
      }[arg];
      result[key] = ["width", "height"].includes(key) ? Number(value) : value;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return result;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasId(html, id) {
  return new RegExp(`\\bid=["']${escapeRegex(id)}["']`, "i").test(html);
}

function hasClass(html, className) {
  const attributes = html.match(/\bclass=["'][^"']+["']/gi) || [];
  return attributes.some((attribute) => {
    const classes = attribute.replace(/^class=["']|["']$/gi, "").split(/\s+/);
    return classes.includes(className);
  });
}

function hasDataAttribute(html, attribute) {
  return new RegExp(`\\b${escapeRegex(attribute)}(?:=["'][^"']*["'])?`, "i").test(html);
}

function detectStageSelector(html) {
  if (hasDataAttribute(html, "data-ehs-stage")) return "[data-ehs-stage]";
  if (hasId(html, "deckStage")) return "#deckStage";
  if (hasDataAttribute(html, "data-deck-stage")) return "[data-deck-stage]";
  if (hasClass(html, "deck-stage")) return ".deck-stage";
  if (hasClass(html, "presentation-stage")) return ".presentation-stage";
  return null;
}

function detectSlideSelector(html) {
  if (hasDataAttribute(html, "data-ehs-slide")) return "[data-ehs-slide]";
  if (hasClass(html, "slide")) return ".slide";
  if (hasDataAttribute(html, "data-slide")) return "[data-slide]";
  if (hasClass(html, "presentation-slide")) return ".presentation-slide";
  if (hasClass(html, "deck-slide")) return ".deck-slide";
  return null;
}

function countSlides(html, selector) {
  if ([".slide", ".presentation-slide", ".deck-slide"].includes(selector)) {
    const className = selector.slice(1);
    const attributes = html.match(/\bclass=["'][^"']+["']/gi) || [];
    return attributes.filter((attribute) => {
      const classes = attribute.replace(/^class=["']|["']$/gi, "").split(/\s+/);
      return classes.includes(className);
    }).length;
  }
  if (selector === "[data-ehs-slide]") return (html.match(/\bdata-ehs-slide(?:=["'][^"']*["'])?/gi) || []).length;
  if (selector === "[data-slide]") return (html.match(/\bdata-slide(?:=["'][^"']*["'])?/gi) || []).length;
  return null;
}

function detectPotentialConflicts(html) {
  const checks = [
    ["fullscreen", /requestFullscreen|fullscreenchange/i],
    ["keyboard navigation", /addEventListener\s*\(\s*["']keydown["']/i],
    ["wheel navigation", /addEventListener\s*\(\s*["']wheel["']/i],
    ["touch navigation", /addEventListener\s*\(\s*["']touchstart["']/i]
  ];
  return checks
    .filter(([, pattern]) => pattern.test(html))
    .map(([label]) => `Source may already implement ${label}; review for duplicate handlers`);
}

function removeExistingRuntime(html) {
  return html
    .replace(/\s*<!-- EHS:STYLE:START -->[\s\S]*?<!-- EHS:STYLE:END -->\s*/g, "\n")
    .replace(/\s*<!-- EHS:SCRIPT:START -->[\s\S]*?<!-- EHS:SCRIPT:END -->\s*/g, "\n");
}

function defaultOutput(input) {
  const parsed = path.parse(input);
  return path.join(parsed.dir, `${parsed.name}-editable${parsed.ext || ".html"}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    return;
  }
  if (!args.input) {
    usage();
    throw new Error("Input HTML is required");
  }
  if (!Number.isFinite(args.width) || args.width <= 0 || !Number.isFinite(args.height) || args.height <= 0) {
    throw new Error("Width and height must be positive numbers");
  }
  if (args.inPlace && args.output) throw new Error("Use either --in-place or --output, not both");

  const input = path.resolve(args.input);
  const output = args.inPlace ? input : path.resolve(args.output || defaultOutput(input));
  let html = await fs.readFile(input, "utf8");
  if (!/<\/head>/i.test(html) || !/<\/body>/i.test(html)) {
    throw new Error("Input must contain closing </head> and </body> tags");
  }

  html = removeExistingRuntime(html);
  const warnings = detectPotentialConflicts(html);
  const stageSelector = args.stageSelector || detectStageSelector(html);
  const slideSelector = args.slideSelector || detectSlideSelector(html);
  if (!stageSelector) throw new Error("Could not detect a stage. Add [data-ehs-stage] or pass --stage-selector");
  if (!slideSelector) throw new Error("Could not detect slides. Add [data-ehs-slide] or pass --slide-selector");
  const detectedSlideCount = countSlides(html, slideSelector);

  const css = await fs.readFile(path.join(skillDir, "assets", "ppt-runtime.css"), "utf8");
  const runtime = await fs.readFile(path.join(skillDir, "assets", "ppt-runtime.js"), "utf8");
  const runtimeConfig = {
    stageSelector,
    slideSelector,
    editableSelector: args.editableSelector,
    width: args.width,
    height: args.height,
    enableEditor: args.enableEditor,
    enableWheel: args.enableWheel,
    enableTouch: args.enableTouch,
    hideControlsInFullscreen: args.hideControlsInFullscreen
  };

  const styleBlock = `\n<!-- EHS:STYLE:START -->\n<style data-ehs-runtime-style="${VERSION}">\n${css}\n</style>\n<!-- EHS:STYLE:END -->\n`;
  const scriptBlock = `\n<!-- EHS:SCRIPT:START -->\n<script data-ehs-runtime-config="${VERSION}">\nwindow.EDITABLE_HTML_SLIDES_CONFIG = ${JSON.stringify(runtimeConfig, null, 2)};\n</script>\n<script data-ehs-runtime-script="${VERSION}">\n${runtime}\n</script>\n<!-- EHS:SCRIPT:END -->\n`;

  html = html.replace(/<\/head>/i, () => `${styleBlock}</head>`);
  html = html.replace(/<\/body>/i, () => `${scriptBlock}</body>`);
  await fs.mkdir(path.dirname(output), { recursive: true });
  await fs.writeFile(output, html, "utf8");

  console.log(JSON.stringify({
    ok: true,
    version: VERSION,
    input,
    output,
    stageSelector,
    slideSelector,
    slideCount: detectedSlideCount,
    editor: args.enableEditor,
    mode: args.inPlace ? "in-place" : "new-file",
    warnings
  }, null, 2));
}

main().catch((error) => {
  console.error(`ERROR: ${error.message}`);
  process.exitCode = 1;
});
