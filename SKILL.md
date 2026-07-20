---
name: editable-html-slides
description: Add or upgrade reusable playback and optional in-browser editing for an existing HTML slide deck. Use only when the user asks to enhance an HTML PPT or web presentation with navigation, fixed-stage scaling, fullscreen, inline text editing, image replacement, slide deletion, or saving edited HTML. Also use when converting a plain HTML deck into a playback-ready or editable deck. Do not trigger for ordinary HTML slide design work that does not request these runtime capabilities.
---

# Editable HTML Slides

Apply the bundled zero-dependency runtime after the deck's content and visual layout are stable. Preserve the source design and keep runtime UI outside the authored stage.

## Select A Mode

- **Editable:** Default. Adds playback, text editing, image management, slide deletion, and HTML saving.
- **Playback only:** Use `--locked` when the user requests presentation controls without editing.
- **New output:** Default and safest. Creates `<name>-editable.html`.
- **Overwrite:** Use `--in-place` only when explicitly requested or after creating a backup.

## Inspect

1. Locate the fixed-size stage and the repeated slide nodes.
2. Prefer `[data-ehs-stage]` and `[data-ehs-slide]`. Legacy structures such as `#deckStage` and `.slide` remain supported.
3. Search for existing keyboard, wheel, touch, fullscreen, or editing handlers. Do not leave two presentation runtimes active.
4. Read [references/html-contract.md](references/html-contract.md) only for nonstandard markup, ambiguous detection, custom selectors, or asset/save questions.
5. Read [references/compatibility.md](references/compatibility.md) only when replacing an existing runtime or preserving deck-specific animations.

Quick inspection:

```bash
rg -n "data-ehs-stage|data-ehs-slide|deckStage|class=.?slide|requestFullscreen|keydown|wheel|touchstart|contenteditable" presentation.html
```

## Inject

Run from this skill directory:

```bash
node scripts/inject-runtime.mjs presentation.html
```

For nonstandard markup:

```bash
node scripts/inject-runtime.mjs presentation.html \
  --output presentation-editable.html \
  --stage-selector '#presentationStage' \
  --slide-selector '.presentation-page' \
  --editable-selector 'h1,h2,h3,p,li,.tag' \
  --width 1920 \
  --height 1080
```

Useful flags:

```text
--locked                    Playback without editing
--in-place                  Overwrite the input file
--show-controls-fullscreen  Keep controls visible in fullscreen
--no-wheel                  Disable wheel navigation
--no-touch                  Disable touch navigation
```

The injector is idempotent: reinjection replaces the previous EHS runtime block instead of duplicating it. Review any conflict warnings printed by the command.

## Verify

```bash
node scripts/verify-deck.mjs presentation-editable.html
```

Then open the result and confirm:

- first, middle, and last slide navigation;
- uniform scaling at desktop and phone sizes;
- fullscreen behavior and keyboard controls;
- edit UI hidden outside edit mode;
- text editing, image replacement, deletion confirmation, and HTML saving when editing is enabled;
- original layout, typography, animation, and relative assets remain intact.

## Deliver

Report the input/output paths, detected selectors, slide count, editing mode, warnings, and verification result. For deployed static pages, clarify that browser saving updates or downloads a local HTML file; publishing it remains a separate deployment step.
