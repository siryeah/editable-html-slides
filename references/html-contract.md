# HTML Contract And Compatibility

## Preferred Contract

```html
<main data-ehs-stage>
  <section data-ehs-slide class="slide active visible">...</section>
  <section data-ehs-slide class="slide">...</section>
</main>
```

- The stage is the authored fixed-size canvas.
- Every slide matches one selector and belongs to the stage.
- The first slide may already carry `active visible`; the runtime normalizes state on startup.
- Runtime controls are injected next to the stage, never inside it.

## Configuration

The injector writes `window.EDITABLE_HTML_SLIDES_CONFIG` before the runtime:

```js
{
  stageSelector: "[data-ehs-stage]",
  slideSelector: "[data-ehs-slide]",
  editableSelector: "h1,h2,h3,p,li,.tag,.kicker",
  activeClass: "active",
  visibleClass: "visible",
  width: 1920,
  height: 1080,
  enableEditor: true,
  enableWheel: true,
  enableTouch: true,
  hideControlsInFullscreen: true
}
```

## Detection Order

Use these stage candidates in order:

1. `[data-ehs-stage]`
2. `#deckStage`
3. `[data-deck-stage]`
4. `.deck-stage`
5. `.presentation-stage`

Use these slide candidates in order:

1. `[data-ehs-slide]`
2. `.slide`
3. `[data-slide]`
4. `.presentation-slide`
5. `.deck-slide`

If detection is ambiguous, add explicit attributes or pass selectors on the command line. Do not guess based on all `<section>` elements when the document contains unrelated sections.

For existing runtime conflicts, visibility CSS, and animation hooks, read [compatibility.md](compatibility.md).

## Saving And Assets

- Original relative image paths remain unchanged.
- Browser replacements become data URLs in the saved HTML.
- Browser deletion removes the image only during serialization.
- Static hosting cannot receive browser edits without a backend.
- File System Access API availability varies by browser and security context; the runtime falls back to downloading HTML.

## Verification Checklist

- Exactly one runtime style block and one runtime script block.
- Exactly one config block.
- Stage selector resolves to one element.
- Slide selector resolves to one or more slides.
- Every referenced relative asset exists.
- No duplicate keyboard, wheel, touch, or fullscreen controller remains.
- Edit controls are hidden outside edit mode.
- Saved output opens and can be edited again.
