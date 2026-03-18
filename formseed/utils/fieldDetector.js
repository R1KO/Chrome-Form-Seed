/**
 * FormSeed — Field Detector module
 * Detects field types for smart fill (without templates).
 * Analyzes type, name, placeholder, label, autocomplete attributes.
 * Supports: input, textarea, select, contenteditable, Shadow DOM.
 */
const FormSeedFieldDetector = (() => {
  // Mapping from detected field semantic to faker method
  const FIELD_MAP = {
    email:       'internet.email',
    phone:       'phone.number',
    tel:         'phone.number',
    firstName:   'person.firstName',
    first_name:  'person.firstName',
    firstname:   'person.firstName',
    lastName:    'person.lastName',
    last_name:   'person.lastName',
    lastname:    'person.lastName',
    fullName:    'person.fullName',
    full_name:   'person.fullName',
    fullname:    'person.fullName',
    name:        'person.fullName',
    username:    'internet.username',
    user_name:   'internet.username',
    password:    'internet.password',
    address:     'location.streetAddress',
    street:      'location.street',
    city:        'location.city',
    state:       'location.state',
    zip:         'location.zipCode',
    zipcode:     'location.zipCode',
    zip_code:    'location.zipCode',
    postalcode:  'location.zipCode',
    postal_code: 'location.zipCode',
    country:     'location.country',
    company:     'company.name',
    organization:'company.name',
    url:         'internet.url',
    website:     'internet.url',
    age:         'number.int',
    date:        'date.recent',
    birthday:    'date.birthdate',
    birthdate:   'date.birthdate',
    dob:         'date.birthdate',
    credit_card: 'finance.creditCardNumber',
    creditcard:  'finance.creditCardNumber',
    card_number: 'finance.creditCardNumber',
    cvv:         'finance.creditCardCVV',
    cvc:         'finance.creditCardCVV',
    description: 'lorem.paragraph',
    comment:     'lorem.sentence',
    comments:    'lorem.sentence',
    message:     'lorem.sentences',
    notes:       'lorem.sentences',
    bio:         'lorem.paragraph',
    title:       'lorem.words',
    subject:     'lorem.words',
    search:      'lorem.word',
    number:      'number.int'
  };

  // Autocomplete attribute mapping
  const AUTOCOMPLETE_MAP = {
    'given-name':          'person.firstName',
    'family-name':         'person.lastName',
    'name':                'person.fullName',
    'email':               'internet.email',
    'tel':                 'phone.number',
    'tel-national':        'phone.number',
    'street-address':      'location.streetAddress',
    'address-line1':       'location.streetAddress',
    'address-line2':       'location.secondaryAddress',
    'address-level2':      'location.city',
    'address-level1':      'location.state',
    'postal-code':         'location.zipCode',
    'country-name':        'location.country',
    'organization':        'company.name',
    'username':            'internet.username',
    'new-password':        'internet.password',
    'current-password':    'internet.password',
    'bday':                'date.birthdate',
    'url':                 'internet.url',
    'cc-number':           'finance.creditCardNumber',
    'cc-name':             'person.fullName',
    'cc-csc':              'finance.creditCardCVV'
  };

  /**
   * Get all fillable fields from the document, including Shadow DOM.
   */
  function getAllFields(root = document) {
    const fields = [];
    const selectors = 'input, textarea, select, [contenteditable="true"], [contenteditable=""]';

    // Regular DOM
    root.querySelectorAll(selectors).forEach(el => {
      if (isFieldFillable(el)) fields.push(el);
    });

    // Shadow DOM traversal
    root.querySelectorAll('*').forEach(el => {
      if (el.shadowRoot) {
        fields.push(...getAllFields(el.shadowRoot));
      }
    });

    return fields;
  }

  /**
   * Check if a field is fillable (visible, not hidden, not disabled).
   */
  function isFieldFillable(el) {
    if (el.disabled || el.readOnly) return false;
    if (el.type === 'hidden' || el.type === 'submit' || el.type === 'button' || el.type === 'reset') return false;
    if (el.type === 'checkbox' || el.type === 'radio') return false;
    if (el.type === 'file') return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    return true;
  }

  /**
   * Check if a field is pickable (fillable + checkbox/radio).
   */
  function isFieldPickable(el) {
    if (el.disabled) return false;
    if (el.type === 'hidden' || el.type === 'submit' || el.type === 'button' || el.type === 'reset') return false;
    if (el.type === 'file') return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    return true;
  }

  /**
   * Detect the semantic type of a field.
   * Returns { fakerMethod, confidence, detectedBy }.
   */
  function detectFieldType(el) {
    // 1. Check autocomplete attribute (highest priority)
    const autocomplete = (el.getAttribute('autocomplete') || '').toLowerCase().trim();
    if (autocomplete && AUTOCOMPLETE_MAP[autocomplete]) {
      return {
        fakerMethod: AUTOCOMPLETE_MAP[autocomplete],
        confidence: 1.0,
        detectedBy: 'autocomplete'
      };
    }

    // 2. Check type attribute
    const type = (el.type || '').toLowerCase();
    if (type === 'email') return { fakerMethod: 'internet.email', confidence: 0.95, detectedBy: 'type' };
    if (type === 'tel') return { fakerMethod: 'phone.number', confidence: 0.95, detectedBy: 'type' };
    if (type === 'url') return { fakerMethod: 'internet.url', confidence: 0.95, detectedBy: 'type' };
    if (type === 'password') return { fakerMethod: 'internet.password', confidence: 0.95, detectedBy: 'type' };
    if (type === 'number') return { fakerMethod: 'number.int', confidence: 0.5, detectedBy: 'type' };
    if (type === 'date') return { fakerMethod: 'date.recent', confidence: 0.8, detectedBy: 'type' };

    // 3. Check name attribute
    const name = (el.getAttribute('name') || '').toLowerCase().replace(/[-_\[\]]/g, '');
    const nameMatch = findMatch(name);
    if (nameMatch) return { fakerMethod: nameMatch, confidence: 0.85, detectedBy: 'name' };

    // 4. Check id attribute
    const id = (el.id || '').toLowerCase().replace(/[-_]/g, '');
    const idMatch = findMatch(id);
    if (idMatch) return { fakerMethod: idMatch, confidence: 0.8, detectedBy: 'id' };

    // 5. Check placeholder
    const placeholder = (el.getAttribute('placeholder') || '').toLowerCase();
    const phMatch = findMatch(placeholder);
    if (phMatch) return { fakerMethod: phMatch, confidence: 0.7, detectedBy: 'placeholder' };

    // 6. Check associated label
    const labelText = getAssociatedLabelText(el).toLowerCase();
    const labelMatch = findMatch(labelText);
    if (labelMatch) return { fakerMethod: labelMatch, confidence: 0.65, detectedBy: 'label' };

    // 7. Check aria-label
    const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
    const ariaMatch = findMatch(ariaLabel);
    if (ariaMatch) return { fakerMethod: ariaMatch, confidence: 0.65, detectedBy: 'aria-label' };

    // Fallback: generic text
    if (el.tagName === 'TEXTAREA' || (el.getAttribute('contenteditable') !== null)) {
      return { fakerMethod: 'lorem.paragraph', confidence: 0.3, detectedBy: 'fallback' };
    }

    return { fakerMethod: 'lorem.word', confidence: 0.2, detectedBy: 'fallback' };
  }

  /**
   * Find a matching faker method from a string hint.
   */
  function findMatch(hint) {
    if (!hint) return null;
    const cleaned = hint.replace(/[^a-z0-9]/g, '');
    // Direct lookup
    for (const [key, method] of Object.entries(FIELD_MAP)) {
      if (cleaned.includes(key.toLowerCase().replace(/[^a-z0-9]/g, ''))) {
        return method;
      }
    }
    return null;
  }

  /**
   * Get the label text associated with a field element.
   */
  function getAssociatedLabelText(el) {
    // Via 'for' attribute
    if (el.id) {
      const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (label) return label.textContent.trim();
    }
    // Via aria-labelledby
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const ids = labelledBy.split(/\s+/);
      const texts = ids.map(id => {
        const labelEl = document.getElementById(id);
        return labelEl ? labelEl.textContent.trim() : '';
      });
      const combined = texts.join(' ').trim();
      if (combined) return combined;
    }
    // Via parent label
    const parentLabel = el.closest('label');
    if (parentLabel) return parentLabel.textContent.trim();
    return '';
  }

  /**
   * Generate best CSS selector for a field element.
   * Priority: #id → [name] → auto CSS selector.
   */
  function generateSelector(el) {
    if (el.id) {
      return { selector: `#${CSS.escape(el.id)}`, selectorType: 'id' };
    }
    const name = el.getAttribute('name');
    if (name) {
      return { selector: `[name="${name}"]`, selectorType: 'name' };
    }
    return { selector: computeCssPath(el), selectorType: 'css' };
  }

  /**
   * Compute a unique CSS selector path for an element.
   */
  function computeCssPath(el) {
    const parts = [];
    let current = el;
    while (current && current !== document.body && current !== document.documentElement) {
      let selector = current.tagName.toLowerCase();
      if (current.id) {
        parts.unshift(`#${CSS.escape(current.id)}`);
        break;
      }
      const parent = current.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter(c => c.tagName === current.tagName);
        if (siblings.length > 1) {
          const index = siblings.indexOf(current) + 1;
          selector += `:nth-of-type(${index})`;
        }
      }
      parts.unshift(selector);
      current = current.parentElement;
    }
    return parts.join(' > ');
  }

  // Expose
  if (typeof window !== 'undefined') {
    window.FormSeedFieldDetector = {
      getAllFields,
      isFieldFillable,
      isFieldPickable,
      detectFieldType,
      generateSelector,
      getAssociatedLabelText,
      FIELD_MAP,
      AUTOCOMPLETE_MAP
    };
  }

  return {
    getAllFields,
    isFieldFillable,
    detectFieldType,
    generateSelector,
    getAssociatedLabelText,
    FIELD_MAP,
    AUTOCOMPLETE_MAP
  };
})();
