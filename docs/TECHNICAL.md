# FormSeed — Technical Documentation

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [File Structure & Modules](#2-file-structure--modules)
3. [Data Schemas](#3-data-schemas)
4. [Message Passing Protocol](#4-message-passing-protocol)
5. [Content Script Execution Order](#5-content-script-execution-order)
6. [Matching Engine](#6-matching-engine)
7. [Field Detection Algorithm](#7-field-detection-algorithm)
8. [Fill Engine](#8-fill-engine)
9. [Overlay Lifecycle](#9-overlay-lifecycle)
10. [Picker State Machine](#10-picker-state-machine)
11. [Storage Schema](#11-storage-schema)
12. [CSS Architecture](#12-css-architecture)
13. [Security & Permissions](#13-security--permissions)
14. [Browser Compatibility](#14-browser-compatibility)

---

## 1. Architecture Overview

```
┌──────────────────────────────────────────────────────────┐
│                    Chrome Extension                       │
├──────────────┬───────────────┬───────────────────────────┤
│  Background  │    Popup      │     Options Page           │
│  (SW)        │    (UI)       │     (UI)                   │
│              │               │                            │
│ • Context    │ • Template    │ • Environment CRUD         │
│   menus      │   list        │ • Template CRUD            │
│ • Keyboard   │ • Fill/Clear  │ • Settings                 │
│   shortcuts  │ • Force fill  │ • Import/Export            │
│ • Message    │ • Pick fields │ • Drag-and-drop priority   │
│   routing    │               │                            │
├──────────────┴───────────────┴───────────────────────────┤
│              chrome.runtime.sendMessage                    │
│              chrome.tabs.sendMessage                       │
├──────────────────────────────────────────────────────────┤
│                    Content Scripts                         │
│                                                           │
│  ┌─────────────┐  ┌──────────┐  ┌──────────┐            │
│  │ faker.min.js│  │matcher.js│  │fieldDet. │            │
│  │ (bundled)   │  │ (utils)  │  │  (utils) │            │
│  └─────────────┘  └──────────┘  └──────────┘            │
│  ┌─────────────┐  ┌──────────┐  ┌──────────┐            │
│  │  overlay.js │  │ filler.js│  │ picker.js│            │
│  │  (auto UI)  │  │ (core)   │  │ (visual) │            │
│  └─────────────┘  └──────────┘  └──────────┘            │
│  ┌─────────────────────────────────────────────┐         │
│  │              content.css                     │         │
│  └─────────────────────────────────────────────┘         │
├──────────────────────────────────────────────────────────┤
│                  chrome.storage.sync                      │
│  ┌──────────────┬──────────────┬──────────────┐          │
│  │ environments │  templates   │   settings   │          │
│  └──────────────┴──────────────┴──────────────┘          │
└──────────────────────────────────────────────────────────┘
```

**Технічний стек:**
- Manifest V3
- Vanilla JS (IIFE pattern, no frameworks)
- Faker.js (bundled via esbuild, IIFE format, ~475KB)
- Chrome Extensions API: `storage`, `scripting`, `activeTab`, `contextMenus`

---

## 2. File Structure & Modules

### Background

**`background/service-worker.js`**
- Chrome Extension Service Worker (Manifest V3)
- Реєструє context menus при `chrome.runtime.onInstalled`
- Ініціалізує default storage values
- Обробляє `chrome.contextMenus.onClicked` → відправляє повідомлення в content script
- Обробляє `chrome.commands.onCommand` для keyboard shortcuts
- Message router: `getTabInfo`, `executeOnTab`, `injectPicker`

### Utils

**`utils/matcher.js`** — Module `FormSeedMatcher`

| Функція | Сигнатура | Опис |
|---------|-----------|------|
| `matchDomain` | `(domain: string, pattern: string) → boolean` | Glob-матчинг домену |
| `matchPage` | `(urlPath: string, pagePattern: string) → boolean` | Regex або includes для URL path |
| `getMatchingTemplates` | `(url: string, envs: Env[], tpls: Template[]) → Template[]` | Повертає відсортовані matching шаблони |
| `getMatchingEnvironment` | `(domain: string, envs: Env[]) → Env\|null` | Знаходить matching environment |
| `globToRegex` | `(glob: string) → RegExp` | Конвертує glob-патерн в RegExp |

**`utils/fieldDetector.js`** — Module `FormSeedFieldDetector`

| Функція | Сигнатура | Опис |
|---------|-----------|------|
| `getAllFields` | `(root?: Document\|ShadowRoot) → Element[]` | Всі fillable поля, включаючи Shadow DOM |
| `isFieldFillable` | `(el: Element) → boolean` | Перевірка видимості, disabled, type |
| `detectFieldType` | `(el: Element) → DetectionResult` | Визначення типу поля з confidence |
| `generateSelector` | `(el: Element) → SelectorInfo` | Генерація CSS-селектора |
| `getAssociatedLabelText` | `(el: Element) → string` | Пошук пов'язаного label тексту |
| `computeCssPath` | `(el: Element) → string` | (internal) Побудова CSS path |
| `findMatch` | `(hint: string) → string\|null` | (internal) Пошук faker method за текстом |

**`utils/faker.min.js`** — Bundled Faker.js
- ESBuild bundle: `@faker-js/faker` → IIFE, minified
- Exposes `window.faker` global
- Target: Chrome 110+
- Розмір: ~475KB

### Content Scripts

**`content/filler.js`** — Module `FormSeedFiller`

| Функція | Сигнатура | Опис |
|---------|-----------|------|
| `fillField` | `(el, value)` | Заповнити одне поле + events |
| `fillByTemplate` | `(template, forceFill?) → number` | Заповнити за шаблоном |
| `smartFillAll` | `(forceFill?) → number` | Auto-detect і заповнити все |
| `clearAll` | `() → number` | Очистити всі поля |
| `fillRightClickedField` | `()` | Заповнити поле з контекстного меню |
| `executeFaker` | `(methodPath: string) → string` | Виконати faker метод за dot-notation |
| `generateValue` | `(fieldDef) → string` | Згенерувати значення (faker або fixed) |
| `showToast` | `(message: string)` | Показати toast-нотифікацію |
| `hasValue` | `(el) → boolean` | Перевірити чи поле має значення |
| `triggerEvents` | `(el)` | (internal) focus → input → change → blur |
| `highlightField` | `(el)` | (internal) 2s зелена рамка |
| `fillSelect` | `(el, value)` | (internal) Заповнити select елемент |

**`content/overlay.js`** — Module `FormSeedOverlay`

| Функція | Опис |
|---------|------|
| `init()` | Ініціалізація при завантаженні сторінки |
| `showOverlay(templates, settings)` | Створення і показ overlay |
| `dismiss()` | Fade-out і видалення |
| `makeDraggable(el, handle)` | (internal) Drag-and-drop |
| `resetDismissTimer(timeout)` | (internal) Перезапуск авто-dismiss |

**`content/picker.js`** — Module `FormSeedPicker`

| Функція | Опис |
|---------|------|
| `start()` | Активація picker mode |
| `stop()` | Деактивація, cleanup |
| `pickedFields()` | Повернути зібрані поля |
| `showPopover(el)` | (internal) Показати popover конфігурації |
| `closePopover()` | (internal) Закрити popover |
| `showAutocomplete(input)` | (internal) Показати faker dropdown |
| `testSelector(selector)` | (internal) Підсвітити matching елементи |
| `showBar()` / `hideBar()` | (internal) Bottom bar |
| `finishPicking()` | (internal) Зібрати дані і відправити |

### UI

**`popup/popup.js`** — Popup Script (не модуль, DOMContentLoaded handler)
- Дублює matcher logic для popup context (не має доступу до content script globals)
- Працює з `chrome.tabs.query` і `chrome.tabs.sendMessage`

**`options/options.js`** — Options Script (не модуль, DOMContentLoaded handler)
- CRUD для environments і templates
- Drag-and-drop для пріоритету шаблонів
- Import/Export JSON
- Settings management
- Дублює matcher logic для live preview

---

## 3. Data Schemas

### Environment
```typescript
interface Environment {
  id: string;           // crypto.randomUUID()
  name: string;         // "My Project [staging]"
  domainPattern: string; // "*.myshop.com"
}
```

### Template
```typescript
interface Template {
  id: string;           // crypto.randomUUID()
  name: string;         // "Checkout Form — UA User"
  pagePattern: string;  // "/checkout/" (regex or string)
  envIds: string[];     // ["env-uuid-1", "env-uuid-2"]
  fields: FieldDef[];
}
```

### FieldDef
```typescript
interface FieldDef {
  selector: string;      // "#email" | "[name='phone']" | "div > input:nth-of-type(2)"
  selectorType: string;  // "id" | "name" | "css"
  label: string;         // "Email"
  fillType: string;      // "faker" | "fixed"
  fakerMethod?: string;  // "internet.email" (when fillType === 'faker')
  value?: string;        // "+380991234567" (when fillType === 'fixed')
}
```

### Settings
```typescript
interface Settings {
  forceFill: boolean;       // default: false
  overlayEnabled: boolean;  // default: true
  overlayTimeout: number;   // default: 10000 (ms)
  overlayPosition: {
    top?: number;    // px
    right?: number;  // px
    left?: number;   // px
    bottom?: number; // px
  };
}
```

### DetectionResult
```typescript
interface DetectionResult {
  fakerMethod: string;  // "internet.email"
  confidence: number;   // 0.0 — 1.0
  detectedBy: string;   // "autocomplete" | "type" | "name" | "id" | "placeholder" | "label" | "aria-label" | "fallback"
}
```

### SelectorInfo
```typescript
interface SelectorInfo {
  selector: string;     // "#email"
  selectorType: string; // "id" | "name" | "css"
}
```

---

## 4. Message Passing Protocol

### Content Script Handlers (filler.js)

```
Background/Popup → Content Script
─────────────────────────────────

{ action: "fillByTemplate", template: Template, forceFill: boolean }
  → { count: number }

{ action: "smartFillAll", forceFill: boolean }
  → { count: number }

{ action: "clearAll" }
  → { count: number }

{ action: "fillRightClickedField" }
  → { ok: true }

{ action: "getFieldCount" }
  → { count: number }

{ action: "getPageInfo" }
  → { url: string, domain: string, path: string }
```

### Content Script Handlers (picker.js)

```
Background → Content Script
───────────────────────────

{ action: "startPicker" }
  → { ok: true }

{ action: "stopPicker" }
  → { ok: true }
```

### Background Handlers (service-worker.js)

```
Popup/Options → Background
──────────────────────────

{ action: "getTabInfo" }
  → { tab: chrome.tabs.Tab }

{ action: "executeOnTab", tabId: number, payload: Message }
  → (forwards response from content script)

{ action: "injectPicker", tabId: number }
  → (forwards to content script startPicker)
```

### Picker → Background → Options

```
Content Script → Background → Options
─────────────────────────────────────

{ action: "pickerDone", fields: FieldDef[] }
  → Options page receives and adds fields to template editor

{ action: "pickerCancelled" }
  → notification only
```

### Context Menu → Background → Content

```
contextMenus.onClicked:
  "formseed-fill-field" → { action: "fillRightClickedField" }
  "formseed-fill-form"  → { action: "smartFillAll", forceFill: false }
```

### Keyboard Shortcut → Background → Content

```
commands.onCommand:
  "fill-all" → { action: "smartFillAll", forceFill: settings.forceFill }
```

---

## 5. Content Script Execution Order

Визначається в `manifest.json` → `content_scripts.js`:

```
1. utils/faker.min.js      → window.faker
2. utils/matcher.js         → window.FormSeedMatcher
3. utils/fieldDetector.js   → window.FormSeedFieldDetector
4. content/overlay.js       → window.FormSeedOverlay (auto-init on load)
5. content/filler.js        → window.FormSeedFiller (registers message listeners)
6. content/picker.js        → window.FormSeedPicker (waits for startPicker message)
```

Всі скрипти — IIFE, що expose на `window.*` для cross-script доступу.
`run_at: "document_idle"` — виконується після завантаження DOM.

---

## 6. Matching Engine

### Domain Matching (`matcher.js`)

**Алгоритм:**
1. Exact string comparison (case-insensitive)
2. Якщо не збіг — конвертація glob → regex:
   - `*` → `[^.]*` (один сегмент, без крапок)
   - `**` → `.*` (будь-що, включаючи крапки)
   - `?` → `[^.]` (один символ, не крапка)
   - Спецсимволи regex escaped: `. + ^ $ { } ( ) | [ ] \`

**Приклади:**
| Pattern | Matches | Not Matches |
|---------|---------|-------------|
| `staging.myshop.com` | `staging.myshop.com` | `dev.myshop.com` |
| `*.myshop.com` | `staging.myshop.com`, `dev.myshop.com` | `a.b.myshop.com` |
| `**.myshop.com` | `staging.myshop.com`, `a.b.myshop.com` | `other.com` |

### Page Matching

**Алгоритм:**
1. Якщо `pagePattern` пустий → завжди match
2. Спроба створити `new RegExp(pagePattern)` і `.test(urlPath)`
3. Якщо regex invalid → fallback до `urlPath.includes(pagePattern)`

`urlPath` = `pathname + search` (без hash)

### Template Resolution

**`getMatchingTemplates(url, environments, templates)`:**
1. Parse URL
2. Для кожного environment — перевірити `matchDomain(hostname, domainPattern)`
3. Зібрати Set matching environment IDs
4. Для кожного template:
   - Перевірити чи хоча б один `envIds` є в matching set
   - Перевірити `matchPage(path, pagePattern)`
5. Сортування: довший `pagePattern` → вищий пріоритет

---

## 7. Field Detection Algorithm

### `detectFieldType(el)` — Порядок перевірки:

```
Priority 1: autocomplete attribute → AUTOCOMPLETE_MAP lookup
  → confidence: 1.0, detectedBy: "autocomplete"

Priority 2: type attribute (email, tel, url, password, number, date)
  → confidence: 0.5–0.95, detectedBy: "type"

Priority 3: name attribute → FIELD_MAP lookup (cleaned: lowercase, remove [-_[]])
  → confidence: 0.85, detectedBy: "name"

Priority 4: id attribute → FIELD_MAP lookup (cleaned: lowercase, remove [-_])
  → confidence: 0.80, detectedBy: "id"

Priority 5: placeholder text → FIELD_MAP lookup
  → confidence: 0.70, detectedBy: "placeholder"

Priority 6: associated label text → FIELD_MAP lookup
  → confidence: 0.65, detectedBy: "label"
  Sources: label[for], aria-labelledby, parent <label>

Priority 7: aria-label attribute → FIELD_MAP lookup
  → confidence: 0.65, detectedBy: "aria-label"

Fallback: textarea/contenteditable → lorem.paragraph (0.3)
          інше → lorem.word (0.2)
```

### `FIELD_MAP` Lookup Logic

`findMatch(hint)`:
1. Clean hint: `toLowerCase().replace(/[^a-z0-9]/g, '')`
2. Iterate FIELD_MAP entries, clean key the same way
3. Return first match where `hint.includes(cleanedKey)`

### `generateSelector(el)` — Пріоритет:

1. `el.id` → `#${CSS.escape(id)}`, type: "id"
2. `el.name` → `[name="${name}"]`, type: "name"
3. `computeCssPath(el)` → full CSS path, type: "css"

### `computeCssPath(el)`:

Побудова від елемента до body:
- Якщо є id — зупиняємося: `#id`
- Якщо є siblings з тим самим tagName — додаємо `:nth-of-type(n)`
- Join через ` > `

### `getAllFields(root)` — Shadow DOM traversal:

```javascript
// Regular DOM
root.querySelectorAll('input, textarea, select, [contenteditable]')
  .filter(isFieldFillable)

// Shadow DOM recursion
root.querySelectorAll('*').forEach(el => {
  if (el.shadowRoot) fields.push(...getAllFields(el.shadowRoot))
})
```

---

## 8. Fill Engine

### Value Setting (React/Vue/Angular Compatible)

```javascript
// For input/textarea — use native setter to bypass React
const nativeSetter = Object.getOwnPropertyDescriptor(
  HTMLInputElement.prototype, 'value'
)?.set;
nativeSetter.call(el, value);

// For contenteditable
el.textContent = value;

// For select — match by value/text or random valid option
```

### Event Sequence

Після кожного заповнення поля:
```javascript
el.dispatchEvent(new Event('focus',  { bubbles: true }));
el.dispatchEvent(new Event('input',  { bubbles: true }));
el.dispatchEvent(new Event('change', { bubbles: true }));
el.dispatchEvent(new Event('blur',   { bubbles: true }));
```

### Faker Execution

```javascript
executeFaker("internet.email"):
  faker → faker.internet → faker.internet.email → faker.internet.email()

// Date handling:
if (result instanceof Date) return result.toISOString().split('T')[0]

// Fallback on error:
return 'test-' + Math.random().toString(36).substring(2, 8)
```

### Fill Strategies

**By Template:**
1. Iterate `template.fields`
2. `document.querySelector(field.selector)` — знайти елемент
3. Skip якщо не знайдено
4. Skip якщо `hasValue(el) && !forceFill`
5. `generateValue(fieldDef)` → `fillField(el, value)`

**Smart Fill:**
1. `getAllFields()` — знайти всі fillable поля
2. Skip якщо `hasValue(el) && !forceFill`
3. `detectFieldType(el)` → `executeFaker(detection.fakerMethod)` → `fillField(el, value)`

---

## 9. Overlay Lifecycle

```
                  Page Load
                     │
                     ▼
              ┌──────────────┐
              │ overlay.init()│
              └──────┬───────┘
                     │
          ┌──────────▼──────────┐
          │ Load storage:        │
          │ environments,        │
          │ templates, settings  │
          └──────────┬──────────┘
                     │
          ┌──────────▼──────────┐
          │ overlayEnabled?      │──── No ──→ (exit)
          └──────────┬──────────┘
                    Yes
                     │
          ┌──────────▼──────────┐
          │ getMatchingTemplates │
          │ (url, envs, tpls)   │
          └──────────┬──────────┘
                     │
              matched.length > 0?
              │              │
             No             Yes
              │              │
           (exit)    ┌───────▼────────┐
                     │ showOverlay()   │
                     │ • Create DOM    │
                     │ • Apply position│
                     │ • Make draggable│
                     │ • Start timer   │
                     └───────┬────────┘
                             │
              ┌──────────────┼──────────────┐
              ▼              ▼              ▼
        ┌──────────┐  ┌──────────┐  ┌──────────┐
        │ Hover:   │  │ Apply:   │  │ Timeout: │
        │ pause    │  │ fill +   │  │ auto     │
        │ timer    │  │ remove   │  │ dismiss  │
        └──────────┘  └──────────┘  └──────────┘
              │              │              │
              │         all items          │
              │         removed?           │
              │         │      │           │
              │        Yes    No           │
              │         │      │           │
              │         ▼      │           ▼
              │    ┌─────────┐ │    ┌─────────┐
              └───→│ dismiss │◄┘    │ dismiss │
                   │ fadeout │      │ fadeout │
                   │ 500ms  │      │ 500ms  │
                   └────┬────┘      └────┬────┘
                        ▼                ▼
                   ┌──────────────────────┐
                   │ Remove from DOM      │
                   │ overlayEl = null     │
                   └──────────────────────┘
```

**Position Persistence:**
- При drag-end: `chrome.storage.sync.set({ settings: { overlayPosition: { top, left } } })`
- При створенні: `settings.overlayPosition || { top: 16, right: 16 }`
- При drag — перемикається з right/bottom на left/top positioning

---

## 10. Picker State Machine

```
                    ┌──────────┐
             ───────│  IDLE    │◄──────────────────┐
            │       └────┬─────┘                   │
            │            │ startPicker message      │
            │            │ or start()               │
            │            ▼                          │
            │       ┌──────────┐                   │
            │       │ HOVERING │◄──────┐           │
            │       └────┬─────┘       │           │
            │            │ click on    │ mouseout   │
            │            │ field       │ / escape   │
            │            ▼             │           │
            │       ┌──────────┐       │           │
            │       │ POPOVER  │───────┘           │
            │       │ OPEN     │  cancel           │
            │       └────┬─────┘                   │
            │            │ Add Field               │
            │            ▼                          │
            │       ┌──────────┐                   │
            │       │ FIELD    │                   │
            │       │ ADDED    │──→ HOVERING       │
            │       └──────────┘    (continue)     │
            │                                       │
            │       Done clicked                    │
            │            │                          │
            │            ▼                          │
            │       ┌──────────┐                   │
            │       │ FINISHING│                    │
            │       │ send msg │                    │
            │       └────┬─────┘                   │
            │            │                          │
            │            ▼                          │
            │       ┌──────────┐                   │
            └───────│ CLEANUP  │───────────────────┘
                    │ remove UI│
                    │ listeners│
                    └──────────┘
```

**Capture Phase Events:**
Всі event listeners picker'а реєструються з `capture: true` для перехоплення до інших handlers.

---

## 11. Storage Schema

Використовується `chrome.storage.sync` (синхронізується між пристроями).

```json
{
  "environments": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "My Project [staging]",
      "domainPattern": "staging.myshop.com"
    }
  ],
  "templates": [
    {
      "id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      "name": "Checkout Form — UA User",
      "pagePattern": "/checkout/",
      "envIds": ["550e8400-e29b-41d4-a716-446655440000"],
      "fields": [
        {
          "selector": "#email",
          "selectorType": "id",
          "label": "Email",
          "fillType": "faker",
          "fakerMethod": "internet.email"
        },
        {
          "selector": "[name='phone']",
          "selectorType": "name",
          "label": "Phone",
          "fillType": "fixed",
          "value": "+380991234567"
        }
      ]
    }
  ],
  "settings": {
    "forceFill": false,
    "overlayEnabled": true,
    "overlayTimeout": 10000,
    "overlayPosition": { "top": 16, "right": 16 }
  }
}
```

**Ліміти `chrome.storage.sync`:**
- Max 100KB total
- Max 8KB per item
- 120 write operations per minute

---

## 12. CSS Architecture

Єдиний CSS файл `content/content.css` інжектується в усі сторінки.

### Naming Convention
Всі класи мають префікс `formseed-` для уникнення конфліктів.

### Z-Index Stack
| z-index | Element |
|---------|---------|
| `2147483647` | Toast, Picker Popover, Autocomplete (max) |
| `2147483646` | Overlay, Picker Bottom Bar |

### Theme Tokens
| Token | Value | Usage |
|-------|-------|-------|
| `--bg-primary` | `#1a1a2e` | Основний фон |
| `--bg-darker` | `#12122a` | Заголовки |
| `--border` | `#2a2a4a` | Границі |
| `--accent` | `#00ff88` | Акцент, зелений |
| `--accent-hover` | `#00cc6e` | Hover акцент |
| `--text` | `#e0e0e0` | Основний текст |
| `--text-muted` | `#888` | Вторинний текст |
| `--danger` | `#ff4444` | Видалення, помилки |
| `--info` | `#0088ff` | Picker selection |
| `--warning` | `#ff8800` | Test selector |

*(Токени не використовуються як CSS variables — значення hardcoded для простоти)*

### Animations
| Animation | Duration | Effect |
|-----------|----------|--------|
| `formseed-slide-in` | 300ms | Toast entry: translateY(20→0) + opacity |
| `formseed-slide-out` | 300ms | Toast exit: translateY(0→20) + opacity |
| `formseed-fade-out` | 500ms | Overlay dismiss: opacity(1→0) + translateY(0→-10) |

---

## 13. Security & Permissions

### Manifest Permissions
| Permission | Usage |
|------------|-------|
| `activeTab` | Доступ до поточної вкладки для заповнення |
| `storage` | Збереження environments, templates, settings |
| `scripting` | Інжекція content scripts |
| `contextMenus` | Пункти контекстного меню |

### Host Permissions
```json
"host_permissions": ["http://*/*", "https://*/*"]
```
Необхідно для content scripts на всіх сторінках.

### Content Security Policy
```json
"content_security_policy": {
  "extension_pages": "script-src 'self'; object-src 'self'"
}
```
Без `unsafe-eval` — faker.js bundled, не використовує eval.

### Data Privacy
- Жодні дані не відправляються назовні
- Все зберігається локально в `chrome.storage.sync`
- Faker генерує дані in-browser
- Немає analytics, tracking, або network requests

### Input Sanitization
- `escapeHtml()` для відображення user-provided strings в DOM
- `escapeAttr()` для атрибутів
- `CSS.escape()` для CSS-селекторів з user IDs

---

## 14. Browser Compatibility

| Requirement | Value |
|------------|-------|
| Chrome | 110+ (Manifest V3) |
| APIs | `crypto.randomUUID()`, `CSS.escape()`, `:has()` selector |
| JS Features | `async/await`, optional chaining, nullish coalescing |
| Protocols | HTTP, HTTPS, localhost |

### Limitations
- `file://` протокол не підтримується (Chrome restriction для content scripts)
- `chrome://` pages не підтримуються
- `chrome.storage.sync` має ліміт 100KB — при великій кількості шаблонів може бути недостатньо
- Faker.js bundle ~475KB — збільшує час завантаження content scripts
