/**
 * FormSeed — Visual Field Picker
 * Interactive mode to select fields on a page and configure fill rules.
 */
const FormSeedPicker = (() => {
  let isActive = false;
  let pickedFields = [];
  let hoveredEl = null;
  let popoverEl = null;
  let barEl = null;
  let autocompleteEl = null;

  // Common faker methods for autocomplete
  const FAKER_METHODS = [
    'person.firstName', 'person.lastName', 'person.fullName',
    'person.prefix', 'person.suffix', 'person.jobTitle',
    'internet.email', 'internet.username', 'internet.password',
    'internet.url', 'internet.domainName', 'internet.ip',
    'phone.number', 'phone.imei',
    'location.streetAddress', 'location.city', 'location.state',
    'location.zipCode', 'location.country', 'location.latitude',
    'location.longitude', 'location.secondaryAddress',
    'company.name', 'company.catchPhrase',
    'finance.creditCardNumber', 'finance.creditCardCVV',
    'finance.amount', 'finance.currencyCode', 'finance.iban',
    'lorem.word', 'lorem.words', 'lorem.sentence',
    'lorem.sentences', 'lorem.paragraph', 'lorem.paragraphs',
    'date.recent', 'date.past', 'date.future', 'date.birthdate',
    'number.int', 'number.float',
    'string.uuid', 'string.alphanumeric',
    'color.rgb', 'color.human',
    'image.avatar', 'image.url'
  ];

  /**
   * Start the picker mode.
   */
  function start() {
    if (isActive) return;
    isActive = true;
    pickedFields = [];

    document.body.classList.add('formseed-picker-active');
    showBar();

    document.addEventListener('mouseover', onMouseOver, true);
    document.addEventListener('mouseout', onMouseOut, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKeyDown, true);
  }

  /**
   * Stop the picker mode.
   */
  function stop() {
    if (!isActive) return;
    isActive = false;

    document.body.classList.remove('formseed-picker-active');
    document.removeEventListener('mouseover', onMouseOver, true);
    document.removeEventListener('mouseout', onMouseOut, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKeyDown, true);

    if (hoveredEl) {
      hoveredEl.classList.remove('formseed-picker-highlight');
      hoveredEl = null;
    }
    closePopover();
    hideBar();

    // Remove selected highlights
    document.querySelectorAll('.formseed-picker-selected').forEach(el => {
      el.classList.remove('formseed-picker-selected');
    });
  }

  /**
   * Handle mouse over — highlight potential fields.
   */
  function onMouseOver(e) {
    if (!isActive) return;
    if (isPickerUI(e.target)) return;

    const el = findFillableAncestor(e.target);
    if (!el) return;

    if (hoveredEl && hoveredEl !== el) {
      hoveredEl.classList.remove('formseed-picker-highlight');
    }
    hoveredEl = el;
    el.classList.add('formseed-picker-highlight');
  }

  /**
   * Handle mouse out — remove highlight.
   */
  function onMouseOut(e) {
    if (!isActive) return;
    if (hoveredEl) {
      hoveredEl.classList.remove('formseed-picker-highlight');
    }
  }

  /**
   * Handle click — show popover for field configuration.
   */
  function onClick(e) {
    if (!isActive) return;
    if (isPickerUI(e.target)) return;

    e.preventDefault();
    e.stopPropagation();

    const el = findFillableAncestor(e.target);
    if (!el) return;

    el.classList.remove('formseed-picker-highlight');
    el.classList.add('formseed-picker-selected');

    showPopover(el);
  }

  /**
   * Handle Escape key to cancel picker.
   */
  function onKeyDown(e) {
    if (e.key === 'Escape') {
      if (popoverEl) {
        closePopover();
      } else {
        stop();
      }
    }
  }

  /**
   * Find the closest fillable element from a click target.
   */
  function isPickable(el) {
    if (el.disabled) return false;
    if (el.type === 'hidden' || el.type === 'submit' || el.type === 'button' || el.type === 'reset' || el.type === 'file') return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    return true;
  }

  function findFillableAncestor(el) {
    let current = el;
    while (current && current !== document.body) {
      // Label with for="id" → find the linked hidden input
      if (current.tagName === 'LABEL' && current.htmlFor) {
        const linked = document.getElementById(current.htmlFor);
        if (linked && linked.matches('input') && (linked.type === 'checkbox' || linked.type === 'radio')) {
          return linked;
        }
      }
      // Label wrapping a hidden input
      if (current.tagName === 'LABEL') {
        const nested = current.querySelector('input[type="checkbox"], input[type="radio"]');
        if (nested) return nested;
      }
      if (current.matches('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) {
        if (isPickable(current)) {
          return current;
        }
      }
      current = current.parentElement;
    }
    return null;
  }

  /**
   * Check if element is part of picker UI.
   */
  function isPickerUI(el) {
    return el.closest('.formseed-picker-popover, .formseed-picker-bar, .formseed-autocomplete');
  }

  /**
   * Show the field configuration popover.
   */
  function showPopover(el) {
    closePopover();

    const selectorInfo = FormSeedFieldDetector.generateSelector(el);
    const detection = FormSeedFieldDetector.detectFieldType(el);
    const label = FormSeedFieldDetector.getAssociatedLabelText(el) ||
      el.getAttribute('placeholder') || el.getAttribute('name') || el.id || 'Unnamed field';

    popoverEl = document.createElement('div');
    popoverEl.className = 'formseed-picker-popover';

    const isToggle = el.type === 'checkbox' || el.type === 'radio';

    popoverEl.innerHTML = `
      <h4>Configure Field</h4>
      <label>Label</label>
      <input type="text" id="fs-picker-label" value="${escapeAttr(label)}">

      <label>Selector</label>
      <input type="text" id="fs-picker-selector" value="${escapeAttr(selectorInfo.selector)}">

      ${isToggle ? `
        <label>State</label>
        <select id="fs-picker-toggle-state">
          <option value="true">Checked</option>
          <option value="false">Unchecked</option>
        </select>
      ` : `
        <label>Fill Type</label>
        <select id="fs-picker-filltype">
          <option value="faker" ${detection.fakerMethod ? 'selected' : ''}>Faker (random)</option>
          <option value="fixed">Fixed value</option>
          <option value="dynamic">Dynamic (expression)</option>
        </select>

        <div id="fs-picker-faker-group">
          <label>Faker Method</label>
          <input type="text" id="fs-picker-faker" value="${escapeAttr(detection.fakerMethod || 'lorem.word')}"
            autocomplete="off" placeholder="e.g. internet.email">
        </div>

        <div id="fs-picker-fixed-group" style="display:none">
          <label>Fixed Value</label>
          <input type="text" id="fs-picker-value" placeholder="Enter fixed value">
        </div>

        <div id="fs-picker-dynamic-group" style="display:none">
          <label>Expression</label>
          <input type="text" id="fs-picker-expression" placeholder="e.g. now+30d">
          <div class="formseed-picker-hints">now, now+30d, now-1m|DD/MM/YYYY, timestamp, uuid, random:1-100</div>
        </div>
      `}

      <div class="formseed-picker-popover-actions">
        <button class="formseed-picker-popover-btn formseed-picker-popover-btn-test">Test</button>
        <button class="formseed-picker-popover-btn formseed-picker-popover-btn-secondary" id="fs-picker-cancel">Cancel</button>
        <button class="formseed-picker-popover-btn formseed-picker-popover-btn-primary" id="fs-picker-add">Add Field</button>
      </div>
    `;

    // Position near the element
    const rect = el.getBoundingClientRect();
    popoverEl.style.left = Math.min(rect.left, window.innerWidth - 340) + 'px';
    popoverEl.style.top = Math.min(rect.bottom + 8, window.innerHeight - 300) + 'px';

    document.body.appendChild(popoverEl);

    // Fill type toggle (not for checkbox/radio)
    if (!isToggle) {
      const fillTypeSelect = popoverEl.querySelector('#fs-picker-filltype');
      const fakerGroup = popoverEl.querySelector('#fs-picker-faker-group');
      const fixedGroup = popoverEl.querySelector('#fs-picker-fixed-group');
      const dynamicGroup = popoverEl.querySelector('#fs-picker-dynamic-group');

      function updateFillTypeUI() {
        fakerGroup.style.display = fillTypeSelect.value === 'faker' ? '' : 'none';
        fixedGroup.style.display = fillTypeSelect.value === 'fixed' ? '' : 'none';
        dynamicGroup.style.display = fillTypeSelect.value === 'dynamic' ? '' : 'none';
      }
      fillTypeSelect.addEventListener('change', updateFillTypeUI);

      // Faker autocomplete
      const fakerInput = popoverEl.querySelector('#fs-picker-faker');
      fakerInput.addEventListener('input', () => {
        showAutocomplete(fakerInput);
      });
      fakerInput.addEventListener('focus', () => {
        showAutocomplete(fakerInput);
      });
    }

    // Test button
    popoverEl.querySelector('.formseed-picker-popover-btn-test').addEventListener('click', () => {
      const selector = popoverEl.querySelector('#fs-picker-selector').value;
      testSelector(selector);
    });

    // Cancel
    popoverEl.querySelector('#fs-picker-cancel').addEventListener('click', () => {
      el.classList.remove('formseed-picker-selected');
      closePopover();
    });

    // Add field
    popoverEl.querySelector('#fs-picker-add').addEventListener('click', () => {
      const field = {
        selector: popoverEl.querySelector('#fs-picker-selector').value,
        selectorType: selectorInfo.selectorType,
        label: popoverEl.querySelector('#fs-picker-label').value,
      };

      if (isToggle) {
        field.fillType = 'fixed';
        field.value = popoverEl.querySelector('#fs-picker-toggle-state').value;
      } else {
        const fillTypeSelect = popoverEl.querySelector('#fs-picker-filltype');
        field.fillType = fillTypeSelect.value;
        if (field.fillType === 'faker') {
          field.fakerMethod = popoverEl.querySelector('#fs-picker-faker').value;
        } else if (field.fillType === 'dynamic') {
          field.expression = popoverEl.querySelector('#fs-picker-expression').value;
        } else {
          field.value = popoverEl.querySelector('#fs-picker-value').value;
        }
      }

      pickedFields.push(field);
      updateBar();
      closePopover();
    });
  }

  /**
   * Close the popover.
   */
  function closePopover() {
    if (popoverEl) {
      popoverEl.remove();
      popoverEl = null;
    }
    closeAutocomplete();
  }

  /**
   * Show autocomplete dropdown for faker methods.
   */
  function showAutocomplete(input) {
    closeAutocomplete();

    const query = input.value.toLowerCase();
    const filtered = FAKER_METHODS.filter(m => m.toLowerCase().includes(query));
    if (filtered.length === 0 || (filtered.length === 1 && filtered[0] === input.value)) return;

    autocompleteEl = document.createElement('div');
    autocompleteEl.className = 'formseed-autocomplete';

    const rect = input.getBoundingClientRect();
    autocompleteEl.style.left = rect.left + 'px';
    autocompleteEl.style.top = rect.bottom + 'px';
    autocompleteEl.style.width = rect.width + 'px';

    for (const method of filtered.slice(0, 10)) {
      const item = document.createElement('div');
      item.className = 'formseed-autocomplete-item';
      item.textContent = method;
      item.addEventListener('mousedown', (e) => {
        e.preventDefault();
        input.value = method;
        closeAutocomplete();
      });
      autocompleteEl.appendChild(item);
    }

    document.body.appendChild(autocompleteEl);

    // Close on blur
    input.addEventListener('blur', () => {
      setTimeout(closeAutocomplete, 200);
    }, { once: true });
  }

  /**
   * Close autocomplete dropdown.
   */
  function closeAutocomplete() {
    if (autocompleteEl) {
      autocompleteEl.remove();
      autocompleteEl = null;
    }
  }

  /**
   * Test a selector — highlight matched elements.
   */
  function testSelector(selector) {
    // Remove previous test highlights
    document.querySelectorAll('.formseed-picker-test-highlight').forEach(el => {
      el.style.outline = '';
      el.classList.remove('formseed-picker-test-highlight');
    });

    try {
      const elements = document.querySelectorAll(selector);
      elements.forEach(el => {
        el.style.outline = '3px solid #ff8800';
        el.classList.add('formseed-picker-test-highlight');
      });

      FormSeedFiller.showToast(`Selector matched ${elements.length} element${elements.length !== 1 ? 's' : ''}`);

      setTimeout(() => {
        document.querySelectorAll('.formseed-picker-test-highlight').forEach(el => {
          el.style.outline = '';
          el.classList.remove('formseed-picker-test-highlight');
        });
      }, 3000);
    } catch {
      FormSeedFiller.showToast('Invalid selector');
    }
  }

  /**
   * Show the bottom bar.
   */
  function showBar() {
    hideBar();

    barEl = document.createElement('div');
    barEl.className = 'formseed-picker-bar';
    barEl.innerHTML = `
      <div class="formseed-picker-bar-info">
        <span>[🌱] FormSeed Picker</span>
        <span class="formseed-picker-bar-count">${pickedFields.length} fields selected</span>
      </div>
      <div class="formseed-picker-bar-actions">
        <button class="formseed-picker-bar-btn formseed-picker-bar-btn-cancel">Cancel</button>
        <button class="formseed-picker-bar-btn formseed-picker-bar-btn-done">Done</button>
      </div>
    `;

    barEl.querySelector('.formseed-picker-bar-btn-cancel').addEventListener('click', () => {
      stop();
      chrome.runtime.sendMessage({ action: 'pickerCancelled' });
    });

    barEl.querySelector('.formseed-picker-bar-btn-done').addEventListener('click', () => {
      finishPicking();
    });

    document.body.appendChild(barEl);
  }

  /**
   * Update bar count.
   */
  function updateBar() {
    if (!barEl) return;
    const count = barEl.querySelector('.formseed-picker-bar-count');
    if (count) {
      count.textContent = `${pickedFields.length} fields selected`;
    }
  }

  /**
   * Hide the bottom bar.
   */
  function hideBar() {
    if (barEl) {
      barEl.remove();
      barEl = null;
    }
  }

  /**
   * Finish picking — send collected fields to popup/options.
   */
  function finishPicking() {
    const fields = [...pickedFields];
    stop();

    chrome.runtime.sendMessage({
      action: 'pickerDone',
      fields: fields
    });
  }

  // Listen for start picker message
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'startPicker') {
      start();
      sendResponse({ ok: true });
    }
    if (message.action === 'stopPicker') {
      stop();
      sendResponse({ ok: true });
    }
    return true;
  });

  /**
   * Escape HTML attribute.
   */
  function escapeAttr(str) {
    return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  if (typeof window !== 'undefined') {
    window.FormSeedPicker = { start, stop, pickedFields: () => pickedFields };
  }

  return { start, stop, pickedFields: () => pickedFields };
})();
