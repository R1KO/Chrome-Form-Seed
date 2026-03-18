/**
 * FormSeed — Floating Overlay
 * Shows matching templates when navigating to a matching page.
 * Draggable, auto-dismiss after timeout, position saved.
 */
const FormSeedOverlay = (() => {
  let overlayEl = null;
  let dismissTimer = null;

  /**
   * Initialize overlay — check for matching templates on page load.
   */
  function init() {
    chrome.storage.sync.get(['environments', 'templates', 'settings'], (data) => {
      const environments = data.environments || [];
      const templates = data.templates || [];
      const settings = data.settings || {};

      if (settings.overlayEnabled === false) return;

      const url = window.location.href;
      const matched = FormSeedMatcher.getMatchingTemplates(url, environments, templates);

      if (matched.length > 0) {
        showOverlay(matched, settings);
      }
    });
  }

  /**
   * Show the floating overlay with matching templates.
   */
  function showOverlay(templates, settings) {
    if (overlayEl) overlayEl.remove();

    overlayEl = document.createElement('div');
    overlayEl.className = 'formseed-overlay';

    // Position
    const pos = settings.overlayPosition || { top: 16, right: 16 };
    if (pos.top !== undefined) overlayEl.style.top = pos.top + 'px';
    if (pos.right !== undefined) overlayEl.style.right = pos.right + 'px';
    if (pos.left !== undefined) overlayEl.style.left = pos.left + 'px';
    if (pos.bottom !== undefined) overlayEl.style.bottom = pos.bottom + 'px';

    // Header
    const header = document.createElement('div');
    header.className = 'formseed-overlay-header';
    header.innerHTML = `
      <div class="formseed-overlay-title">[🌱] FormSeed</div>
      <button class="formseed-overlay-close">&times;</button>
    `;
    overlayEl.appendChild(header);

    // Close button
    header.querySelector('.formseed-overlay-close').addEventListener('click', () => {
      dismiss();
    });

    // Body
    const body = document.createElement('div');
    body.className = 'formseed-overlay-body';

    for (const tpl of templates) {
      const item = document.createElement('div');
      item.className = 'formseed-overlay-item';
      item.innerHTML = `
        <div class="formseed-overlay-item-info">
          <div class="formseed-overlay-item-name">${escapeHtml(tpl.name)}</div>
          <div class="formseed-overlay-item-count">${tpl.fields.length} field${tpl.fields.length !== 1 ? 's' : ''}</div>
        </div>
        <div class="formseed-overlay-item-actions">
          <button class="formseed-overlay-btn formseed-overlay-btn-apply">Apply</button>
          <button class="formseed-overlay-btn formseed-overlay-btn-skip">Skip</button>
        </div>
      `;

      item.querySelector('.formseed-overlay-btn-apply').addEventListener('click', () => {
        FormSeedFiller.fillByTemplate(tpl, false);
        item.remove();
        if (!body.children.length) dismiss();
      });

      item.querySelector('.formseed-overlay-btn-skip').addEventListener('click', () => {
        item.remove();
        if (!body.children.length) dismiss();
      });

      body.appendChild(item);
    }

    overlayEl.appendChild(body);
    document.body.appendChild(overlayEl);

    // Draggable
    makeDraggable(overlayEl, header);

    // Auto-dismiss after timeout
    const timeout = settings.overlayTimeout || 10000;
    resetDismissTimer(timeout);

    // Pause dismiss timer on hover
    overlayEl.addEventListener('mouseenter', () => {
      if (dismissTimer) clearTimeout(dismissTimer);
    });

    overlayEl.addEventListener('mouseleave', () => {
      resetDismissTimer(timeout);
    });
  }

  /**
   * Make an element draggable by its handle.
   */
  function makeDraggable(el, handle) {
    let isDragging = false;
    let startX, startY, origLeft, origTop;

    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('.formseed-overlay-close')) return;
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;

      const rect = el.getBoundingClientRect();
      origLeft = rect.left;
      origTop = rect.top;

      // Reset right/bottom positioning to use left/top
      el.style.right = 'auto';
      el.style.bottom = 'auto';
      el.style.left = origLeft + 'px';
      el.style.top = origTop + 'px';

      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      el.style.left = (origLeft + dx) + 'px';
      el.style.top = (origTop + dy) + 'px';
    });

    document.addEventListener('mouseup', () => {
      if (!isDragging) return;
      isDragging = false;

      // Save position
      const rect = el.getBoundingClientRect();
      chrome.storage.sync.get(['settings'], (data) => {
        const settings = data.settings || {};
        settings.overlayPosition = {
          top: Math.round(rect.top),
          left: Math.round(rect.left)
        };
        chrome.storage.sync.set({ settings });
      });
    });
  }

  /**
   * Reset the auto-dismiss timer.
   */
  function resetDismissTimer(timeout) {
    if (dismissTimer) clearTimeout(dismissTimer);
    dismissTimer = setTimeout(() => {
      dismiss();
    }, timeout);
  }

  /**
   * Dismiss the overlay with fade-out animation.
   */
  function dismiss() {
    if (!overlayEl) return;
    if (dismissTimer) clearTimeout(dismissTimer);
    overlayEl.classList.add('formseed-overlay-fadeout');
    setTimeout(() => {
      if (overlayEl) {
        overlayEl.remove();
        overlayEl = null;
      }
    }, 500);
  }

  /**
   * Escape HTML entities.
   */
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return { init, showOverlay, dismiss };
})();
