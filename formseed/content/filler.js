/**
 * FormSeed — Filler module
 * Handles filling fields with faker data or fixed values.
 * Triggers proper events for React/Vue/Angular compatibility.
 */
const FormSeedFiller = (() => {
  let lastRightClickedEl = null;

  // Track right-clicked element for context menu
  document.addEventListener('contextmenu', (e) => {
    lastRightClickedEl = e.target;
  }, true);

  /**
   * Fill a single field with a value.
   */
  function fillField(el, value) {
    if (el.type === 'checkbox' || el.type === 'radio') {
      const shouldCheck = value === 'true' || value === '1' || value === true;
      if (el.checked !== shouldCheck) {
        el.checked = shouldCheck;
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      highlightField(el);
      return;
    } else if (el.getAttribute('contenteditable') !== null &&
        el.getAttribute('contenteditable') !== 'false') {
      el.textContent = value;
    } else if (el.tagName === 'SELECT') {
      fillSelect(el, value);
      return;
    } else {
      // Use native setter to work with React/Vue
      const proto = el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
      const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;

      if (nativeSetter) {
        nativeSetter.call(el, value);
      } else {
        el.value = value;
      }
    }

    triggerEvents(el);
    highlightField(el);
  }

  /**
   * Fill a select element — try to find a matching option.
   */
  function fillSelect(el, value) {
    const options = Array.from(el.options);
    const validOptions = options.filter(o => o.value && !o.disabled);
    if (validOptions.length === 0) return;

    const valStr = String(value).toLowerCase();

    let match = validOptions.find(o =>
      o.value.toLowerCase() === valStr ||
      o.textContent.trim().toLowerCase() === valStr
    );

    if (!match) {
      match = validOptions[Math.floor(Math.random() * validOptions.length)];
    }

    el.selectedIndex = match.index;
    triggerEvents(el);
    highlightField(el);
  }

  /**
   * Trigger input, change, blur events to activate framework validators.
   */
  function triggerEvents(el) {
    el.dispatchEvent(new Event('focus', { bubbles: true }));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  /**
   * Highlight a filled field with green border for 2 seconds.
   */
  function highlightField(el) {
    el.classList.add('formseed-filled');
    setTimeout(() => {
      el.classList.remove('formseed-filled');
    }, 2000);
  }

  /**
   * Generate a value for a field based on fill type.
   */
  function generateValue(fieldDef) {
    if (fieldDef.fillType === 'fixed') {
      return fieldDef.value || '';
    }

    if (fieldDef.fillType === 'dynamic' && fieldDef.expression) {
      return evaluateDynamic(fieldDef.expression);
    }

    if (fieldDef.fillType === 'faker' && fieldDef.fakerMethod) {
      return executeFaker(fieldDef.fakerMethod);
    }

    return '';
  }

  /**
   * Evaluate a dynamic expression.
   *
   * Date expressions:
   *   now                → today (YYYY-MM-DD)
   *   now+30d            → 30 days from now
   *   now-7d             → 7 days ago
   *   now+3m             → 3 months from now
   *   now-1y             → 1 year ago
   *   now+30d|DD/MM/YYYY → with custom format
   *   now|datetime       → ISO datetime (YYYY-MM-DDTHH:mm)
   *   now|time           → HH:mm
   *
   * Other:
   *   timestamp          → Unix timestamp (seconds)
   *   uuid               → UUID v4
   *   random:100-999     → random integer in range
   */
  function evaluateDynamic(expr) {
    expr = expr.trim();

    // UUID
    if (expr === 'uuid') {
      return crypto.randomUUID();
    }

    // Unix timestamp
    if (expr === 'timestamp') {
      return String(Math.floor(Date.now() / 1000));
    }

    // Random number: random:min-max
    const randomMatch = expr.match(/^random:(\d+)-(\d+)$/);
    if (randomMatch) {
      const min = parseInt(randomMatch[1]);
      const max = parseInt(randomMatch[2]);
      return String(Math.floor(Math.random() * (max - min + 1)) + min);
    }

    // Date expressions: now, now+30d, now-1m, now+1y, with optional |format
    const dateMatch = expr.match(/^now(?:([+-])(\d+)([dmy]))?(?:\|(.+))?$/i);
    if (dateMatch) {
      const date = new Date();
      const sign = dateMatch[1];
      const amount = parseInt(dateMatch[2]) || 0;
      const unit = dateMatch[3]?.toLowerCase();
      const format = dateMatch[4];

      if (sign && amount && unit) {
        const mult = sign === '+' ? 1 : -1;
        if (unit === 'd') date.setDate(date.getDate() + mult * amount);
        else if (unit === 'm') date.setMonth(date.getMonth() + mult * amount);
        else if (unit === 'y') date.setFullYear(date.getFullYear() + mult * amount);
      }

      return formatDate(date, format);
    }

    return expr;
  }

  /**
   * Format a Date object.
   * Supported formats: YYYY-MM-DD (default), DD/MM/YYYY, MM/DD/YYYY,
   * DD.MM.YYYY, datetime, time, iso
   */
  function formatDate(date, format) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');

    if (!format) return `${y}-${m}-${d}`;

    switch (format) {
      case 'DD/MM/YYYY': return `${d}/${m}/${y}`;
      case 'MM/DD/YYYY': return `${m}/${d}/${y}`;
      case 'DD.MM.YYYY': return `${d}.${m}.${y}`;
      case 'YYYY/MM/DD': return `${y}/${m}/${d}`;
      case 'datetime':   return `${y}-${m}-${d}T${hh}:${mm}`;
      case 'time':       return `${hh}:${mm}`;
      case 'iso':        return date.toISOString();
      case 'timestamp':  return String(Math.floor(date.getTime() / 1000));
      default:
        // Custom: replace tokens
        return format
          .replace('YYYY', y).replace('MM', m).replace('DD', d)
          .replace('hh', hh).replace('mm', mm).replace('ss', ss);
    }
  }

  /**
   * Execute a faker method by dot notation string.
   * e.g. "internet.email" → faker.internet.email()
   */
  function executeFaker(methodPath) {
    try {
      if (typeof faker === 'undefined') {
        console.warn('FormSeed: faker is not loaded');
        return 'test-' + Math.random().toString(36).substring(2, 8);
      }

      const parts = methodPath.split('.');
      let obj = faker;
      for (const part of parts) {
        obj = obj[part];
        if (obj === undefined) {
          console.warn(`FormSeed: faker.${methodPath} not found`);
          return 'test-' + Math.random().toString(36).substring(2, 8);
        }
      }

      if (typeof obj === 'function') {
        const result = obj();
        // Handle date objects
        if (result instanceof Date) {
          return result.toISOString().split('T')[0];
        }
        return String(result);
      }

      return String(obj);
    } catch (err) {
      console.warn('FormSeed: faker error:', err);
      return 'test-' + Math.random().toString(36).substring(2, 8);
    }
  }

  /**
   * Fill fields according to a template.
   * Returns number of filled fields.
   */
  function fillByTemplate(template, forceFill = false) {
    let count = 0;

    for (const fieldDef of template.fields) {
      const el = document.querySelector(fieldDef.selector);
      if (!el) continue;

      if (!forceFill && hasValue(el)) continue;

      const value = generateValue(fieldDef);
      if (value !== null && value !== undefined) {
        fillField(el, value);
        count++;
      }
    }

    showToast(`Filled ${count} field${count !== 1 ? 's' : ''} (${template.name})`);
    return count;
  }

  /**
   * Smart fill detected fields within a root element.
   * Returns number of filled fields.
   */
  function smartFill(root = document, forceFill = false) {
    const fields = FormSeedFieldDetector.getAllFields(root);
    let count = 0;

    for (const el of fields) {
      if (!forceFill && hasValue(el)) continue;

      const detection = FormSeedFieldDetector.detectFieldType(el);
      const value = executeFaker(detection.fakerMethod);
      if (value) {
        fillField(el, value);
        count++;
      }
    }

    showToast(`Smart-filled ${count} field${count !== 1 ? 's' : ''}`);
    return count;
  }

  function smartFillAll(forceFill = false) {
    return smartFill(document, forceFill);
  }

  /**
   * Smart fill fields within the form that was right-clicked.
   * Falls back to all fields if no parent form found.
   */
  function smartFillForm(forceFill = false) {
    const form = lastRightClickedEl?.closest('form') || document;
    return smartFill(form, forceFill);
  }

  /**
   * Clear all fillable fields.
   */
  function clearAll() {
    const fields = FormSeedFieldDetector.getAllFields();
    let count = 0;

    for (const el of fields) {
      if (!hasValue(el)) continue;

      if (el.getAttribute('contenteditable') !== null) {
        el.textContent = '';
      } else {
        const nativeSetter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype, 'value'
        )?.set || Object.getOwnPropertyDescriptor(
          window.HTMLTextAreaElement.prototype, 'value'
        )?.set;
        if (nativeSetter) {
          nativeSetter.call(el, '');
        } else {
          el.value = '';
        }
      }
      triggerEvents(el);
      count++;
    }

    showToast(`Cleared ${count} field${count !== 1 ? 's' : ''}`);
    return count;
  }

  /**
   * Fill a single right-clicked field.
   */
  function fillRightClickedField() {
    if (!lastRightClickedEl) return;
    const el = lastRightClickedEl;
    const detection = FormSeedFieldDetector.detectFieldType(el);
    const value = executeFaker(detection.fakerMethod);
    if (value) {
      fillField(el, value);
      showToast(`Filled 1 field (${detection.fakerMethod})`);
    }
  }

  /**
   * Check if an element has a value.
   */
  function hasValue(el) {
    if (el.getAttribute('contenteditable') !== null) {
      return el.textContent.trim().length > 0;
    }
    if (el.tagName === 'SELECT') {
      // Select with first option selected is considered "not filled"
      return el.selectedIndex > 0;
    }
    if (el.type === 'checkbox' || el.type === 'radio') {
      return false; // always allow filling
    }
    return el.value && el.value.trim().length > 0;
  }

  /**
   * Show a toast notification.
   */
  function showToast(message) {
    // Remove existing toast
    const existing = document.querySelector('.formseed-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'formseed-toast';
    toast.innerHTML = `<span class="formseed-toast-icon">[🌱]</span> <span>${message}</span>`;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.animation = 'formseed-slide-out 0.3s ease forwards';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  // Listen for messages from popup and background
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    try {
      switch (message.action) {
        case 'fillByTemplate':
          sendResponse({
            count: fillByTemplate(message.template, message.forceFill)
          });
          break;

        case 'smartFillAll':
          sendResponse({
            count: smartFillAll(message.forceFill)
          });
          break;

        case 'smartFillForm':
          sendResponse({
            count: smartFillForm(message.forceFill)
          });
          break;

        case 'clearAll':
          sendResponse({ count: clearAll() });
          break;

        case 'fillRightClickedField':
          fillRightClickedField();
          sendResponse({ ok: true });
          break;

        case 'getFieldCount':
          sendResponse({
            count: FormSeedFieldDetector.getAllFields().length
          });
          break;

        case 'getPageInfo':
          sendResponse({
            url: window.location.href,
            domain: window.location.hostname,
            path: window.location.pathname + window.location.search
          });
          break;

        default:
          break;
      }
    } catch (err) {
      console.error('FormSeed filler error:', err);
      sendResponse({ error: err.message });
    }
    return true;
  });

  // Expose for overlay and picker
  if (typeof window !== 'undefined') {
    window.FormSeedFiller = {
      fillField,
      fillByTemplate,
      smartFillAll,
      smartFillForm,
      clearAll,
      fillRightClickedField,
      executeFaker,
      evaluateDynamic,
      generateValue,
      showToast,
      hasValue
    };
  }

  return {
    fillField,
    fillByTemplate,
    smartFillAll,
    smartFillForm,
    clearAll,
    fillRightClickedField,
    executeFaker,
    generateValue,
    showToast,
    hasValue
  };
})();
