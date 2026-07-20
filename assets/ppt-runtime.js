(function () {
  "use strict";

  const VERSION = "1.0.0";
  if (window.__EDITABLE_HTML_SLIDES_RUNTIME__) return;
  window.__EDITABLE_HTML_SLIDES_RUNTIME__ = VERSION;

  const defaults = {
    stageSelector: "#deckStage",
    slideSelector: ".slide",
    editableSelector: "h1,h2,h3,p,li,.tag,.kicker,.formula span",
    slideNumberSelector: ".slide-number",
    activeClass: "active",
    visibleClass: "visible",
    width: 1920,
    height: 1080,
    enableEditor: true,
    enableWheel: true,
    enableTouch: true,
    hideControlsInFullscreen: true,
    wheelCooldown: 650,
    storageNamespace: "editable-html-slides"
  };

  const config = Object.assign({}, defaults, window.EDITABLE_HTML_SLIDES_CONFIG || {});

  function isTypingTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    return Boolean(
      target.closest("input, textarea, select") ||
      target.getAttribute("contenteditable") === "true"
    );
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (typeof text === "string") node.textContent = text;
    return node;
  }

  function button(className, text, title) {
    const node = element("button", className, text);
    node.type = "button";
    if (title) node.title = title;
    return node;
  }

  function rememberInlineStyle(node) {
    if (!node || node.hasAttribute("data-ehs-original-style")) return;
    node.dataset.ehsOriginalStyle = node.hasAttribute("style") ? node.getAttribute("style") : "__EHS_NONE__";
  }

  class SlideDeck {
    constructor(options) {
      this.options = options;
      this.stage = document.querySelector(options.stageSelector);
      if (!this.stage) throw new Error(`Editable HTML Slides: stage not found: ${options.stageSelector}`);

      this.currentSlide = 0;
      this.lastWheel = 0;
      this.slides = [];
      this.createControls();
      this.refreshSlides();
      this.setupStageScale();
      this.setupNavigation();
      this.setupFullscreen();
      this.showSlide(this.findInitialSlide());
    }

    createControls() {
      const controls = element("div", "ehs-runtime-ui ehs-controls");
      controls.setAttribute("aria-label", "Presentation controls");

      this.prevButton = button("ehs-prev", "上一页", "上一页（←）");
      this.progressTrack = element("div", "ehs-progress-track");
      this.progressFill = element("div", "ehs-progress-fill");
      this.progressTrack.appendChild(this.progressFill);
      this.pageIndicator = element("span", "ehs-page-indicator", "1 / 1");
      this.nextButton = button("ehs-next", "下一页", "下一页（→ 或空格）");
      this.fullscreenButton = button("ehs-fullscreen", "全屏", "进入/退出全屏（F）");

      controls.append(
        this.prevButton,
        this.progressTrack,
        this.pageIndicator,
        this.nextButton,
        this.fullscreenButton
      );
      document.body.appendChild(controls);
      this.controls = controls;
    }

    getSlides() {
      const inStage = Array.from(this.stage.querySelectorAll(this.options.slideSelector));
      return inStage.length ? inStage : Array.from(document.querySelectorAll(this.options.slideSelector));
    }

    findInitialSlide() {
      const activeIndex = this.slides.findIndex((slide) => slide.classList.contains(this.options.activeClass));
      return activeIndex >= 0 ? activeIndex : 0;
    }

    refreshSlides(preferredIndex = this.currentSlide) {
      this.slides = this.getSlides();
      if (!this.slides.length) {
        throw new Error(`Editable HTML Slides: no slides found: ${this.options.slideSelector}`);
      }
      this.slides.forEach((slide, index) => {
        const number = slide.querySelector(this.options.slideNumberSelector);
        if (number) number.textContent = String(index + 1).padStart(2, "0");
      });
      this.currentSlide = Math.max(0, Math.min(preferredIndex, this.slides.length - 1));
      this.updateControls();
      window.dispatchEvent(new CustomEvent("ehs:slideschanged", {
        detail: { index: this.currentSlide, total: this.slides.length }
      }));
    }

    setupStageScale() {
      rememberInlineStyle(document.documentElement);
      rememberInlineStyle(document.body);
      rememberInlineStyle(this.stage);
      document.documentElement.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
      if (getComputedStyle(document.body).margin !== "0px") document.body.style.margin = "0";
      this.stage.style.width = `${this.options.width}px`;
      this.stage.style.height = `${this.options.height}px`;
      this.stage.style.transformOrigin = "top left";
      if (getComputedStyle(this.stage).position === "static") this.stage.style.position = "absolute";

      this.scaleStage = () => {
        const factor = Math.min(
          window.innerWidth / this.options.width,
          window.innerHeight / this.options.height
        );
        const x = (window.innerWidth - this.options.width * factor) / 2;
        const y = (window.innerHeight - this.options.height * factor) / 2;
        this.stage.style.transform = `translate(${x}px, ${y}px) scale(${factor})`;
      };
      this.scaleStage();
      window.addEventListener("resize", this.scaleStage);
    }

    setupNavigation() {
      this.prevButton.addEventListener("click", () => this.prev());
      this.nextButton.addEventListener("click", () => this.next());

      document.addEventListener("keydown", (event) => {
        if (document.body.classList.contains("ehs-modal-open") || isTypingTarget(event.target)) return;
        if (["ArrowRight", " ", "PageDown"].includes(event.key)) {
          event.preventDefault();
          this.next();
        } else if (["ArrowLeft", "PageUp"].includes(event.key)) {
          event.preventDefault();
          this.prev();
        } else if (event.key === "Home") {
          event.preventDefault();
          this.showSlide(0);
        } else if (event.key === "End") {
          event.preventDefault();
          this.showSlide(this.slides.length - 1);
        } else if (event.key.toLowerCase() === "f") {
          event.preventDefault();
          this.toggleFullscreen();
        }
      });

      if (this.options.enableWheel) {
        window.addEventListener("wheel", (event) => {
          if (document.body.classList.contains("ehs-modal-open") || document.body.classList.contains("ehs-edit-mode")) return;
          const now = Date.now();
          if (now - this.lastWheel < this.options.wheelCooldown || Math.abs(event.deltaY) < 30) return;
          this.lastWheel = now;
          event.deltaY > 0 ? this.next() : this.prev();
        }, { passive: true });
      }

      if (this.options.enableTouch) {
        let startX = 0;
        let startY = 0;
        window.addEventListener("touchstart", (event) => {
          if (!event.touches[0]) return;
          startX = event.touches[0].clientX;
          startY = event.touches[0].clientY;
        }, { passive: true });
        window.addEventListener("touchend", (event) => {
          if (document.body.classList.contains("ehs-edit-mode") || !event.changedTouches[0]) return;
          const dx = event.changedTouches[0].clientX - startX;
          const dy = event.changedTouches[0].clientY - startY;
          if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 45) dx < 0 ? this.next() : this.prev();
        }, { passive: true });
      }
    }

    setupFullscreen() {
      document.body.classList.toggle("ehs-hide-controls-fullscreen", this.options.hideControlsInFullscreen);
      this.fullscreenButton.addEventListener("click", () => this.toggleFullscreen());
      document.addEventListener("fullscreenchange", () => {
        const isFullscreen = Boolean(document.fullscreenElement);
        document.body.classList.toggle("ehs-is-fullscreen", isFullscreen);
        this.fullscreenButton.textContent = isFullscreen ? "退出" : "全屏";
      });
    }

    toggleFullscreen() {
      if (document.fullscreenElement) {
        document.exitFullscreen?.();
        return;
      }
      document.documentElement.requestFullscreen?.();
    }

    showSlide(index) {
      this.currentSlide = Math.max(0, Math.min(index, this.slides.length - 1));
      this.slides.forEach((slide, slideIndex) => {
        const active = slideIndex === this.currentSlide;
        slide.classList.toggle(this.options.activeClass, active);
        slide.classList.toggle(this.options.visibleClass, active);
        slide.setAttribute("aria-hidden", String(!active));
      });
      this.updateControls();
      window.dispatchEvent(new CustomEvent("ehs:slidechange", {
        detail: { index: this.currentSlide, total: this.slides.length }
      }));
    }

    updateControls() {
      if (!this.slides.length) return;
      const progress = ((this.currentSlide + 1) / this.slides.length) * 100;
      this.progressFill.style.width = `${progress}%`;
      this.pageIndicator.textContent = `${this.currentSlide + 1} / ${this.slides.length}`;
      this.prevButton.disabled = this.currentSlide === 0;
      this.nextButton.disabled = this.currentSlide === this.slides.length - 1;
    }

    next() {
      this.showSlide(this.currentSlide + 1);
    }

    prev() {
      this.showSlide(this.currentSlide - 1);
    }
  }

  class DeckEditor {
    constructor(deck, options) {
      this.deck = deck;
      this.options = options;
      this.isActive = false;
      this.structureDirty = false;
      this.fileHandle = null;
      this.selectedImage = null;
      this.originalImages = new WeakMap();
      this.saveTimer = null;
      this.storageKey = `${options.storageNamespace}:${location.pathname}:v${VERSION}`;
      this.createEditorUI();
      this.bindEvents();
      this.syncEditableNodes();
      this.loadEdits();
      this.updateDeleteButton();
    }

    createEditorUI() {
      this.hotzone = element("div", "ehs-runtime-ui ehs-edit-hotzone");
      this.hotzone.title = "编辑模式";
      this.toggleButton = button("ehs-runtime-ui ehs-edit-toggle", "E", "进入/退出编辑模式（E）");

      this.actionBar = element("div", "ehs-runtime-ui ehs-edit-action-bar");
      this.saveButton = button("ehs-save-html", "保存 HTML", "保存修改后的 HTML（Cmd/Ctrl+S）");
      this.deleteSlideButton = button("ehs-delete-slide", "删除本页", "删除当前页面");
      this.status = element("span", "ehs-edit-status");
      this.status.setAttribute("role", "status");
      this.actionBar.append(this.saveButton, this.deleteSlideButton, this.status);

      this.imageToolbar = element("div", "ehs-runtime-ui ehs-image-toolbar");
      this.replaceImageButton = button("", "替换图片");
      this.deleteImageButton = button("", "删除图片");
      this.restoreImageButton = button("", "恢复");
      this.restoreImageButton.disabled = true;
      this.imageInput = element("input");
      this.imageInput.type = "file";
      this.imageInput.accept = "image/png,image/jpeg,image/webp";
      this.imageInput.hidden = true;
      this.imageToolbar.append(
        this.replaceImageButton,
        this.deleteImageButton,
        this.restoreImageButton,
        this.imageInput
      );

      this.modal = element("div", "ehs-runtime-ui ehs-modal");
      const dialog = element("div", "ehs-modal-dialog");
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
      const title = element("h3", "", "确认删除这一页？");
      this.modalMessage = element("p");
      const actions = element("div", "ehs-modal-actions");
      this.cancelDeleteButton = button("", "取消");
      this.confirmDeleteButton = button("ehs-confirm-delete", "确认删除");
      actions.append(this.cancelDeleteButton, this.confirmDeleteButton);
      dialog.append(title, this.modalMessage, actions);
      this.modal.appendChild(dialog);

      document.body.append(this.hotzone, this.toggleButton, this.actionBar, this.imageToolbar, this.modal);
    }

    bindEvents() {
      this.hotzone.addEventListener("mouseenter", () => this.toggleButton.classList.add("ehs-show"));
      this.hotzone.addEventListener("mouseleave", () => {
        if (!this.isActive) setTimeout(() => this.toggleButton.classList.remove("ehs-show"), 250);
      });
      this.toggleButton.addEventListener("mouseenter", () => this.toggleButton.classList.add("ehs-show"));
      this.toggleButton.addEventListener("mouseleave", () => {
        if (!this.isActive) setTimeout(() => this.toggleButton.classList.remove("ehs-show"), 250);
      });
      this.hotzone.addEventListener("click", () => this.toggleEditMode());
      this.toggleButton.addEventListener("click", () => this.toggleEditMode());
      this.saveButton.addEventListener("click", () => void this.saveHtmlFile());
      this.deleteSlideButton.addEventListener("click", () => this.openDeleteModal());
      this.replaceImageButton.addEventListener("click", () => this.imageInput.click());
      this.deleteImageButton.addEventListener("click", () => this.deleteSelectedImage());
      this.restoreImageButton.addEventListener("click", () => this.restoreSelectedImage());
      this.imageInput.addEventListener("change", () => void this.replaceSelectedImage(this.imageInput.files?.[0]));
      this.cancelDeleteButton.addEventListener("click", () => this.closeDeleteModal());
      this.confirmDeleteButton.addEventListener("click", () => this.confirmDeleteSlide());
      this.modal.addEventListener("click", (event) => {
        if (event.target === this.modal) this.closeDeleteModal();
      });
      document.addEventListener("click", (event) => this.handleDocumentClick(event));
      document.addEventListener("input", (event) => {
        if (!this.isActive || !event.target?.matches?.("[contenteditable='true']")) return;
        clearTimeout(this.saveTimer);
        this.saveTimer = setTimeout(() => this.saveEdits(), 350);
      });
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          this.closeDeleteModal();
          this.clearImageSelection();
        }
        if (event.key.toLowerCase() === "e" && !isTypingTarget(event.target) && !document.body.classList.contains("ehs-modal-open")) {
          event.preventDefault();
          this.toggleEditMode();
        }
        if (this.isActive && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
          event.preventDefault();
          void this.saveHtmlFile();
        }
      });
      window.addEventListener("resize", () => this.positionImageToolbar());
      window.addEventListener("ehs:slidechange", () => {
        this.clearImageSelection();
        this.updateDeleteButton();
      });
      window.addEventListener("ehs:slideschanged", () => {
        this.syncEditableNodes();
        this.updateDeleteButton();
      });
    }

    syncEditableNodes() {
      const nodes = [];
      this.deck.slides.forEach((slide, slideIndex) => {
        Array.from(slide.querySelectorAll(this.options.editableSelector)).forEach((node, nodeIndex) => {
          node.dataset.ehsEditId = `${slideIndex}:${nodeIndex}`;
          node.setAttribute("contenteditable", this.isActive ? "true" : "false");
          nodes.push(node);
        });
      });
      this.editableNodes = nodes;
    }

    toggleEditMode(force) {
      this.isActive = typeof force === "boolean" ? force : !this.isActive;
      document.body.classList.toggle("ehs-edit-mode", this.isActive);
      this.toggleButton.classList.toggle("ehs-active", this.isActive);
      this.toggleButton.classList.toggle("ehs-show", this.isActive);
      this.syncEditableNodes();
      if (!this.isActive) {
        this.clearImageSelection();
        this.closeDeleteModal();
        if (!this.structureDirty) this.saveEdits();
      }
      this.updateDeleteButton();
    }

    setStatus(message, type = "") {
      this.status.textContent = message;
      this.status.className = `ehs-edit-status${type ? ` ehs-${type}` : ""}`;
    }

    handleDocumentClick(event) {
      if (!this.isActive) return;
      const image = event.target.closest?.(this.options.slideSelector + " img");
      if (image) {
        event.preventDefault();
        event.stopPropagation();
        this.selectImage(image);
      } else if (!event.target.closest?.(".ehs-image-toolbar,.ehs-edit-action-bar,.ehs-edit-toggle,.ehs-modal")) {
        this.clearImageSelection();
      }
    }

    selectImage(image) {
      this.clearImageSelection();
      this.selectedImage = image;
      image.classList.add("ehs-image-selected");
      this.imageToolbar.classList.add("ehs-show");
      this.restoreImageButton.disabled = !this.originalImages.has(image) && image.dataset.ehsDeleted !== "true";
      this.positionImageToolbar();
    }

    clearImageSelection() {
      this.selectedImage?.classList.remove("ehs-image-selected");
      this.selectedImage = null;
      this.imageToolbar.classList.remove("ehs-show");
      this.imageToolbar.removeAttribute("style");
      this.imageInput.value = "";
    }

    positionImageToolbar() {
      if (!this.selectedImage || !this.imageToolbar.classList.contains("ehs-show")) return;
      const rect = this.selectedImage.getBoundingClientRect();
      const width = this.imageToolbar.offsetWidth || 290;
      const height = this.imageToolbar.offsetHeight || 48;
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
      const above = rect.top - height - 12;
      const top = above >= 12 ? above : Math.min(window.innerHeight - height - 12, rect.bottom + 12);
      this.imageToolbar.style.left = `${left}px`;
      this.imageToolbar.style.top = `${top}px`;
    }

    rememberOriginalImage(image) {
      if (!this.originalImages.has(image)) this.originalImages.set(image, image.getAttribute("src") || "");
    }

    async replaceSelectedImage(file) {
      if (!this.selectedImage || !file) return;
      const types = new Set(["image/png", "image/jpeg", "image/webp"]);
      if (!types.has(file.type)) {
        this.setStatus("请选择 PNG、JPG 或 WebP 图片", "error");
        this.imageInput.value = "";
        return;
      }
      this.rememberOriginalImage(this.selectedImage);
      try {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(file);
        });
        this.selectedImage.src = dataUrl;
        delete this.selectedImage.dataset.ehsDeleted;
        this.restoreImageButton.disabled = false;
        this.setStatus("图片已替换，请保存 HTML", "success");
        this.positionImageToolbar();
      } catch (error) {
        console.error(error);
        this.setStatus("图片读取失败", "error");
      } finally {
        this.imageInput.value = "";
      }
    }

    deleteSelectedImage() {
      if (!this.selectedImage) return;
      this.rememberOriginalImage(this.selectedImage);
      this.selectedImage.dataset.ehsDeleted = "true";
      this.restoreImageButton.disabled = false;
      this.setStatus("图片已删除，可恢复或保存 HTML");
    }

    restoreSelectedImage() {
      if (!this.selectedImage) return;
      const original = this.originalImages.get(this.selectedImage);
      if (typeof original === "string") this.selectedImage.src = original;
      delete this.selectedImage.dataset.ehsDeleted;
      this.originalImages.delete(this.selectedImage);
      this.restoreImageButton.disabled = true;
      this.setStatus("已恢复原图", "success");
      this.positionImageToolbar();
    }

    currentSlideTitle() {
      const slide = this.deck.slides[this.deck.currentSlide];
      const heading = slide?.querySelector("h1,h2,h3");
      const image = slide?.querySelector("img[alt]");
      return (heading?.textContent || image?.alt || "未命名页面").trim().replace(/\s+/g, " ");
    }

    updateDeleteButton() {
      this.deleteSlideButton.disabled = this.deck.slides.length <= 1;
      this.deleteSlideButton.title = this.deck.slides.length <= 1 ? "至少需要保留一页" : "删除当前页面";
    }

    openDeleteModal() {
      if (!this.isActive || this.deck.slides.length <= 1) return;
      const number = this.deck.currentSlide + 1;
      this.modalMessage.textContent = `确认删除第 ${number} 页「${this.currentSlideTitle()}」吗？保存 HTML 后将永久生效。`;
      this.modal.classList.add("ehs-show");
      document.body.classList.add("ehs-modal-open");
      this.cancelDeleteButton.focus();
    }

    closeDeleteModal() {
      this.modal.classList.remove("ehs-show");
      document.body.classList.remove("ehs-modal-open");
    }

    confirmDeleteSlide() {
      if (!this.isActive || this.deck.slides.length <= 1) return;
      const index = this.deck.currentSlide;
      this.deck.slides[index].remove();
      this.structureDirty = true;
      localStorage.removeItem(this.storageKey);
      this.clearImageSelection();
      this.closeDeleteModal();
      this.deck.refreshSlides(Math.min(index, this.deck.slides.length - 2));
      this.deck.showSlide(this.deck.currentSlide);
      this.setStatus("页面已删除，请保存 HTML", "success");
    }

    saveEdits() {
      if (this.structureDirty) return;
      const edits = this.editableNodes.map((node) => ({
        id: node.dataset.ehsEditId,
        html: node.innerHTML
      }));
      try {
        localStorage.setItem(this.storageKey, JSON.stringify(edits));
      } catch (error) {
        console.warn("Editable HTML Slides: could not cache edits", error);
      }
    }

    loadEdits() {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return;
      try {
        const edits = JSON.parse(raw);
        const byId = new Map(this.editableNodes.map((node) => [node.dataset.ehsEditId, node]));
        edits.forEach((edit) => {
          if (byId.has(edit.id)) byId.get(edit.id).innerHTML = edit.html;
        });
      } catch (error) {
        console.warn("Editable HTML Slides: could not load cached edits", error);
      }
    }

    serializeDocument() {
      const clone = document.documentElement.cloneNode(true);
      const body = clone.querySelector("body");
      body?.classList.remove("ehs-edit-mode", "ehs-is-fullscreen", "ehs-modal-open", "ehs-hide-controls-fullscreen");
      clone.querySelectorAll(".ehs-runtime-ui").forEach((node) => node.remove());
      clone.querySelectorAll("[data-ehs-edit-id]").forEach((node) => {
        node.removeAttribute("contenteditable");
        node.removeAttribute("data-ehs-edit-id");
      });
      [clone, ...clone.querySelectorAll("[data-ehs-original-style]")].forEach((node) => {
        if (!node.hasAttribute("data-ehs-original-style")) return;
        const original = node.getAttribute("data-ehs-original-style");
        if (original === "__EHS_NONE__") node.removeAttribute("style");
        else node.setAttribute("style", original);
        node.removeAttribute("data-ehs-original-style");
      });
      clone.querySelectorAll(".ehs-image-selected").forEach((node) => node.classList.remove("ehs-image-selected"));
      clone.querySelectorAll('img[data-ehs-deleted="true"]').forEach((node) => node.remove());
      const slides = Array.from(clone.querySelectorAll(this.options.slideSelector));
      slides.forEach((slide, index) => {
        slide.classList.toggle(this.options.activeClass, index === 0);
        slide.classList.toggle(this.options.visibleClass, index === 0);
        slide.setAttribute("aria-hidden", String(index !== 0));
        const number = slide.querySelector(this.options.slideNumberSelector);
        if (number) number.textContent = String(index + 1).padStart(2, "0");
      });
      return `<!DOCTYPE html>\n${clone.outerHTML}`;
    }

    fallbackDownload(html) {
      const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
      const link = document.createElement("a");
      const sourceName = decodeURIComponent(location.pathname.split("/").pop() || "presentation.html");
      link.href = url;
      link.download = sourceName.replace(/\.html?$/i, "-edited.html");
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    }

    async saveHtmlFile() {
      if (!this.isActive) return;
      if (this.structureDirty) localStorage.removeItem(this.storageKey);
      else this.saveEdits();
      const html = this.serializeDocument();
      try {
        if (typeof window.showSaveFilePicker === "function") {
          const sourceName = decodeURIComponent(location.pathname.split("/").pop() || "presentation.html");
          this.fileHandle ||= await window.showSaveFilePicker({
            suggestedName: sourceName,
            types: [{ description: "HTML", accept: { "text/html": [".html"] } }]
          });
          const writable = await this.fileHandle.createWritable();
          await writable.write(html);
          await writable.close();
        } else {
          this.fallbackDownload(html);
        }
        localStorage.removeItem(this.storageKey);
        this.structureDirty = false;
        this.setStatus("已保存到 HTML", "success");
      } catch (error) {
        if (error?.name === "AbortError") {
          this.setStatus("已取消保存");
          return;
        }
        console.error("Editable HTML Slides: save failed", error);
        this.setStatus("保存失败，修改仍保留在当前页面", "error");
      }
    }
  }

  function start() {
    try {
      const deck = new SlideDeck(config);
      const editor = config.enableEditor ? new DeckEditor(deck, config) : null;
      window.EditableHTMLSlides = { version: VERSION, config, deck, editor };
      window.dispatchEvent(new CustomEvent("ehs:ready", {
        detail: { version: VERSION, slides: deck.slides.length, editor: Boolean(editor) }
      }));
    } catch (error) {
      console.error(error);
      window.dispatchEvent(new CustomEvent("ehs:error", { detail: { message: error.message } }));
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
