# Runtime Compatibility

Read this reference only when the source deck already contains navigation, fullscreen, editing, or slide-animation code.

## Conflict Signals

Inspect the source for:

```text
requestFullscreen
fullscreenchange
addEventListener("keydown"
addEventListener("wheel"
addEventListener("touchstart"
contenteditable
prevBtn / nextBtn / pageIndicator
```

Use one controller for each interaction. Prefer replacing generic legacy controls with EHS. Preserve code that is specific to the deck's visual animations.

## Reconnect Slide Animations

EHS emits a navigation event after changing slides:

```js
window.addEventListener("ehs:slidechange", (event) => {
  const { index, total } = event.detail;
  // Restart deck-specific animation for index.
});
```

## Slide Visibility

EHS adds the configured active and visible classes. The deck remains responsible for its own visual state rules. A stable baseline is:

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

Avoid competing `display` rules when layout-specific classes can override them.

## Upgrade And Reinjection

- Keep one EHS runtime per document.
- Re-run the injector to replace marked EHS blocks with the current bundled runtime.
- Do not manually duplicate the runtime style, config, or script blocks.
- Re-run structural verification after every upgrade.

## Browser Saving

- Text and slide edits are serialized into the saved HTML.
- Replaced raster images are embedded as data URLs.
- Static hosting cannot overwrite the deployed server file without a backend.
- The File System Access API depends on browser and security context; the runtime falls back to downloading HTML.
