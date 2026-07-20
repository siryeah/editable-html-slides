---
name: editable-html-slides
description: Add or upgrade reusable presentation controls and in-browser editing for HTML slide decks. Use when creating or modifying an HTML PPT, web presentation, lecture deck, or speaker deck that needs fixed-stage scaling, previous/next navigation, keyboard/wheel/touch controls, fullscreen playback, inline text editing, image replacement/deletion, slide deletion with confirmation, or saving an edited HTML file. Works with decks produced by any AI skill, presentation generator, template, conversion tool, or hand-written HTML while preserving their visual design.
---

# Editable HTML Slides

Inject a zero-dependency presentation and editing runtime into an HTML deck. Keep the deck's content and visual system separate from the reusable controls.

## Choose The Workflow

- **New deck:** Create the deck with any HTML presentation tool, template, AI workflow, or hand-written markup, then apply this skill after the visual layout is stable.
- **Existing deck:** Inspect its stage, slide nodes, navigation code, and asset paths before injection. Output a new file unless the user explicitly asks to overwrite.
- **Already enhanced deck:** Run the injector again to replace the old runtime block instead of adding a duplicate.
- **Locked deck:** Do not inject the editor when the user requests playback-only or export-only output. Pass `--locked`.

## Required HTML Contract

Prefer this structure:

```html
<div id="deckStage">
  <section class="slide active visible">...</section>
  <section class="slide">...</section>
</div>
```

The stage and slide selectors are configurable. Read [references/html-contract.md](references/html-contract.md) when the source does not follow the preferred contract or contains its own navigation logic.

## Enhance A Deck

1. Inspect the source before editing:

   ```bash
   rg -n "deckStage|class=\"slide|requestFullscreen|keydown|contenteditable" presentation.html
   ```

2. Confirm that all slides share one selector and live inside one fixed stage.
3. If the deck already has controls or keyboard navigation, remove or disable the conflicting implementation before injection. Do not leave two wheel, keyboard, or fullscreen controllers active.
4. Run the injector from this skill directory:

   ```bash
   node scripts/inject-runtime.mjs presentation.html
   ```

   The default output is `presentation-editable.html`. The source is not overwritten.

5. For nonstandard markup, pass explicit selectors:

   ```bash
   node scripts/inject-runtime.mjs presentation.html \
     --output presentation-editable.html \
     --stage-selector '#presentationStage' \
     --slide-selector '.presentation-page' \
     --editable-selector 'h1,h2,h3,p,li,.tag' \
     --width 1920 \
     --height 1080
   ```

6. Validate the result:

   ```bash
   node scripts/verify-deck.mjs presentation-editable.html
   ```

7. Open the output in a browser and check at least:
   - first/last slide navigation;
   - keyboard and fullscreen;
   - 16:9 scaling at desktop and phone viewports;
   - edit mode hidden by default;
   - text editing, image replacement, slide deletion confirmation, and HTML saving;
   - no layout change to the deck itself.

## Injector Options

```text
--output <path>                 Explicit output path
--in-place                      Replace the source file
--stage-selector <selector>     Stage element selector
--slide-selector <selector>     Slide element selector
--editable-selector <selector>  Editable text selector
--width <number>                Authored stage width, default 1920
--height <number>               Authored stage height, default 1080
--locked                        Playback only; disable editing features
--show-controls-fullscreen      Keep the control bar visible in fullscreen
--no-wheel                      Disable wheel navigation
--no-touch                      Disable touch navigation
```

Use `--in-place` only when the user explicitly requests overwriting or a backup already exists.

## Runtime Behavior

### Playback

- Fixed-stage uniform scaling; never reflow slide content.
- Previous/next buttons, progress, and page indicator.
- Arrow keys, Space, Page Up/Down, Home/End.
- Optional wheel and touch navigation.
- `F` toggles fullscreen.
- Controls hide completely in fullscreen by default.

### Editing

- Hover the top-left hot zone or press `E` to expose edit mode.
- Editing UI exists only in edit mode.
- Editable text uses `contenteditable` without changing its visual style.
- Clicking an image opens replace/delete/restore actions.
- Replaced images are embedded as data URLs when the HTML is saved.
- Deleting a slide always requires a confirmation dialog.
- At least one slide must remain.
- `Cmd/Ctrl+S` saves while edit mode is active.

### Saving

- Prefer the File System Access API when supported.
- Otherwise download a new HTML file.
- Remove temporary UI, selection, dialog, and edit state during serialization.
- Preserve the runtime so the saved file remains editable.
- A deployed static page cannot overwrite the server copy. Saving creates or updates a local file; publishing that file remains a separate deployment step.

## Compatibility Rules

- Use one runtime per document.
- Keep runtime UI outside the 1920×1080 stage.
- Do not edit the deck's theme variables or slide layout when adding the runtime.
- Do not use `display: block/none` for slide state if the source layout can override it. Prefer active/visible classes with opacity, visibility, and pointer-events.
- Ignore navigation shortcuts while focus is inside editable text, form fields, or a confirmation dialog.
- Use relative asset paths in deployable output; never preserve local absolute paths.
- SVG replacement is disabled by default. PNG, JPEG, and WebP are accepted.

## Delivery

Report:

- input and output paths;
- detected stage and slide selectors;
- slide count;
- whether editing is enabled;
- validation result;
- the save limitation for deployed static pages when relevant.

When the skill was newly installed or updated, remind the user to restart Codex if it does not appear in the skill picker immediately.
