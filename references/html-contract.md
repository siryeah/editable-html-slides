# HTML Contract And Compatibility

## Preferred Contract

```html
<div id="deckStage">
  <section class="slide active visible">...</section>
  <section class="slide">...</section>
</div>
```

- The stage is the authored fixed-size canvas.
- Every slide matches one selector and belongs to the stage.
- The first slide may already carry `active visible`; the runtime normalizes state on startup.
- Runtime controls are injected next to the stage, never inside it.

## Configuration

The injector writes `window.EDITABLE_HTML_SLIDES_CONFIG` before the runtime:

```js
{
  stageSelector: "#deckStage",
  slideSelector: ".slide",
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

1. `#deckStage`
2. `[data-deck-stage]`
3. `.deck-stage`
4. `.presentation-stage`

Use these slide candidates in order:

1. `.slide`
2. `[data-slide]`
3. `.presentation-slide`
4. `.deck-slide`

If detection is ambiguous, add explicit attributes or pass selectors on the command line. Do not guess based on all `<section>` elements when the document contains unrelated sections.

## Existing Runtime Conflicts

Search for:

```text
requestFullscreen
fullscreenchange
addEventListener("keydown"
addEventListener("wheel"
addEventListener("touchstart"
prevBtn / nextBtn / pageIndicator
contenteditable
```

If existing code handles the same events, choose one implementation. Prefer replacing old generic controls with this runtime while preserving deck-specific animation hooks.

The runtime dispatches this event after navigation:

```js
window.addEventListener("ehs:slidechange", (event) => {
  console.log(event.detail.index, event.detail.total);
});
```

Use the event to reconnect deck-specific animations when necessary.

## Visibility CSS

The runtime adds active and visible classes but does not assume the source theme. Ensure the source has stable slide state rules such as:

```css
.slide {
  position: absolute;
  inset: 0;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}

.slide.active,
.slide.visible {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
}
```

Do not rely on a generic `.slide { display: none; }` rule when layout-specific classes can override `display`.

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
