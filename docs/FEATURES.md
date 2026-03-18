# FormSeed — Feature Documentation

## Table of Contents

1. [Smart Fill](#1-smart-fill)
2. [Environments](#2-environments)
3. [Templates](#3-templates)
4. [Floating Overlay](#4-floating-overlay)
5. [Visual Field Picker](#5-visual-field-picker)
6. [Popup Interface](#6-popup-interface)
7. [Options Page](#7-options-page)
8. [Context Menu](#8-context-menu)
9. [Keyboard Shortcuts](#9-keyboard-shortcuts)
10. [Import / Export](#10-import--export)
11. [Field Detection](#11-field-detection)
12. [UX Behaviours](#12-ux-behaviours)

---

## 1. Smart Fill

Автозаповнення полів без конфігурації шаблонів.
Аналізує атрибути кожного поля і генерує відповідні фейкові дані через Faker.js.

**Як працює:**
1. Знаходить всі fillable елементи на сторінці (input, textarea, select, contenteditable, Shadow DOM)
2. Для кожного поля визначає семантичний тип за пріоритетом:
   - `autocomplete` атрибут (confidence: 1.0)
   - `type` атрибут — email, tel, url, password, date, number (confidence: 0.95)
   - `name` атрибут (confidence: 0.85)
   - `id` атрибут (confidence: 0.80)
   - `placeholder` текст (confidence: 0.70)
   - Текст пов'язаного `<label>` (confidence: 0.65)
   - `aria-label` (confidence: 0.65)
   - Fallback: `lorem.paragraph` для textarea/contenteditable, `lorem.word` для інших (confidence: 0.2–0.3)
3. Генерує значення через Faker.js
4. Заповнює поле і тригерить events

**Активація:**
- Кнопка "Fill All Fields" у popup
- Клавіші `Alt+Shift+F`
- Контекстне меню → "FormSeed: Fill this form"

---

## 2. Environments

Середовище — це прив'язка до домену проєкту.

**Параметри:**
| Поле | Опис | Приклад |
|------|------|---------|
| `name` | Назва середовища | "My Project [staging]" |
| `domainPattern` | Glob-патерн домену | `*.myshop.com` |

**Glob-патерни:**
- `staging.myshop.com` — точний збіг
- `*.myshop.com` — будь-який один рівень піддомену (staging, dev, test)
- `**` — будь-який рівень вкладеності (включаючи крапки)
- `?` — один символ (крім крапки)

**CRUD операції:**
- Створення, редагування, видалення через Options → Environments
- Пошук по назві та домен-патерну
- Кнопка "Test on Current Tab" — перевірка збігу з поточною вкладкою

**Каскадне видалення:**
При видаленні environment його `id` автоматично видаляється з `envIds` всіх шаблонів.

---

## 3. Templates

Шаблон — набір правил заповнення форми для конкретної сторінки.

**Параметри:**
| Поле | Опис | Приклад |
|------|------|---------|
| `name` | Назва шаблону | "Checkout Form — UA User" |
| `pagePattern` | Regex/string для URL path | `/checkout/` |
| `envIds` | ID прив'язаних environments | `["env-uuid-1"]` |
| `fields` | Масив правил полів | (див. нижче) |

**Поле шаблону (FieldDef):**
| Поле | Опис |
|------|------|
| `selector` | CSS-селектор елемента |
| `selectorType` | Тип: `id`, `name`, `css` |
| `label` | Людська назва поля |
| `fillType` | `faker` або `fixed` |
| `fakerMethod` | Метод faker (якщо fillType=faker) |
| `value` | Фіксоване значення (якщо fillType=fixed) |

**Логіка активації шаблону:**
Шаблон активний, якщо виконуються **обидві** умови:
1. Домен поточної сторінки збігається з `domainPattern` хоча б одного environment з `envIds`
2. URL path збігається з `pagePattern` (regex або string-includes)

**Пріоритет:**
- Шаблони з довшим `pagePattern` мають вищий пріоритет (більш специфічні)
- Порядок можна змінити drag-and-drop у Options

**Live preview:**
При редагуванні `pagePattern` в модалці показується індикатор: `✓ matches current page` / `✗ no match`

---

## 4. Floating Overlay

Автоматичний UI-елемент, що з'являється при завантаженні сторінки, якщо є matching templates.

**Lifecycle:**
1. Content script завантажується на сторінці
2. Перевіряє environments + templates з storage
3. Якщо знайдені matching шаблони → показує overlay

**Функціональність:**
- Заголовок "🌱 FormSeed" з кнопкою закриття (×)
- Список підходящих шаблонів: назва + кількість полів
- **Apply** — застосувати шаблон (заповнити форму)
- **Skip** — пропустити шаблон (прибрати з overlay)
- Overlay зникає коли всі шаблони applied/skipped

**Drag & Drop:**
- Перетягування за header
- Позиція зберігається у `chrome.storage.sync` (top/left px)
- Default: верхній правий кут (top: 16, right: 16)

**Auto-dismiss:**
- Зникає через 10 секунд (налаштовується в Settings, 3–60 сек)
- Таймер **зупиняється** при наведенні курсору
- Таймер **відновлюється** при виході курсору
- Зникнення через плавну анімацію fade-out (500ms)

**Налаштування:**
- Можна повністю вимкнути в Settings → "Show overlay on matching pages"

---

## 5. Visual Field Picker

Інтерактивний режим створення шаблону через клік на полях сторінки.

**Активація:**
- Кнопка "Pick Fields" у popup
- Кнопка "Add via Picker" в Options → Template Editor

**Workflow:**

### Крок 1: Вхід у режим
- Курсор змінюється на crosshair на всій сторінці
- З'являється bottom bar: "🌱 FormSeed Picker" + лічильник + Done/Cancel

### Крок 2: Hover & Select
- При наведенні на fillable елемент — dashed зелена рамка + світло-зелений фон
- Клік на елемент — solid синя рамка, відкривається popover

### Крок 3: Конфігурація поля (Popover)
Popover відображає:
- **Label** — автовизначена назва (з label/placeholder/name/id)
- **Selector** — автозгенерований CSS-селектор (пріоритет: `#id` → `[name="..."]` → CSS path)
- **Fill Type** — перемикач Faker / Fixed
- **Faker Method** — з автодоповненням (32 методи), або **Fixed Value** — текстове поле
- **Test** — підсвічує знайдені елементи оранжевою рамкою на 3 секунди
- **Cancel** — скасовує вибір поля
- **Add Field** — додає поле до списку

### Крок 4: Автодоповнення Faker
При введенні тексту у поле faker method з'являється dropdown з фільтрованими варіантами:
```
person.firstName, person.lastName, person.fullName, person.prefix, person.suffix, person.jobTitle
internet.email, internet.username, internet.password, internet.url, internet.domainName, internet.ip
phone.number, phone.imei
location.streetAddress, location.city, location.state, location.zipCode, location.country, ...
company.name, company.catchPhrase
finance.creditCardNumber, finance.creditCardCVV, finance.amount, finance.currencyCode, finance.iban
lorem.word, lorem.words, lorem.sentence, lorem.sentences, lorem.paragraph, lorem.paragraphs
date.recent, date.past, date.future, date.birthdate
number.int, number.float
string.uuid, string.alphanumeric
color.rgb, color.human
image.avatar, image.url
```

### Крок 5: Завершення
- **Done** — відправляє зібрані поля у popup/options
- **Cancel** або **Escape** — скасовує picker
- Всі підсвітки знімаються, режим деактивується

---

## 6. Popup Interface

Мінімалістичний popup 320×400px з темною темою.

**Елементи:**

| Елемент | Опис |
|---------|------|
| Environment Bar | Зелений бар з назвою matching environment (якщо є) |
| Template List | Список matching шаблонів з кнопкою "Fill" для кожного |
| Fill All Fields | Smart fill без шаблону (⚡) |
| Clear All | Очистити всі поля (🗑) |
| Force Fill toggle | Перезаписувати вже заповнені поля |
| Pick Fields | Активувати Visual Picker (🎯) |
| Field Counter | "X fields detected" — кількість fillable полів на сторінці |
| Settings (⚙) | Відкрити options page |

---

## 7. Options Page

Повноцінна сторінка налаштувань з трьома вкладками.

### Environments Tab
- Список environments з пошуком
- Кнопка "+ Add Environment"
- Для кожного: Edit / Delete
- Modal форма: Name + Domain Pattern + Test on Current Tab

### Templates Tab
- Список шаблонів з пошуком і drag-and-drop для пріоритету
- Кнопка "+ Add Template"
- Для кожного: Edit / Delete / drag handle (⠿)
- Modal форма:
  - Template Name + Page Pattern (з live match indicator)
  - Checkboxes environments
  - Таблиця полів: Selector / Label / Fill Type / Value / Delete
  - Кнопки: "🎯 Add via Picker" / "+ Add Manually"

### Settings Tab
- Toggle: Show overlay on matching pages
- Number: Auto-dismiss timeout (3–60 sec)
- Toggle: Force Fill by default

---

## 8. Context Menu

Два пункти при правому кліку:

| Контекст | Пункт | Дія |
|----------|-------|-----|
| На editable полі | "FormSeed: Fill this field" | Smart fill одного поля |
| На будь-якому місці | "FormSeed: Fill this form" | Smart fill всіх полів |

"Fill this field" запам'ятовує елемент через `contextmenu` event і заповнює саме його.

---

## 9. Keyboard Shortcuts

| Комбінація | Дія |
|-----------|-----|
| `Alt+Shift+F` | Fill all fields (з урахуванням Force Fill setting) |
| `Escape` (в picker) | Закрити popover або вийти з picker |

---

## 10. Import / Export

**Export:**
- Options → кнопка "Export JSON"
- Зберігає `formseed-config.json` з environments, templates, settings

**Import:**
- Options → кнопка "Import JSON"
- Обирається `.json` файл
- Замінює всі environments, templates, settings
- Валідація: перевірка на масиви та об'єкти

**Формат файлу:**
```json
{
  "environments": [...],
  "templates": [...],
  "settings": {...}
}
```

---

## 11. Field Detection

### Підтримувані елементи
- `<input>` (text, email, tel, url, password, number, date, search)
- `<textarea>`
- `<select>` (обирає random valid option або matching)
- `<div contenteditable="true">`
- Shadow DOM елементи (рекурсивний обхід)

### Виключення
- `type="hidden"`, `type="submit"`, `type="button"`, `type="reset"`
- `type="checkbox"`, `type="radio"`, `type="file"`
- `disabled`, `readonly` елементи
- `display:none`, `visibility:hidden`

### Підтримувані типи полів (30+ маппінгів)

| Категорія | Поля | Faker метод |
|-----------|------|-------------|
| **Персона** | firstName, lastName, fullName, name | `person.*` |
| **Контакт** | email, phone, tel | `internet.email`, `phone.number` |
| **Авторизація** | username, password | `internet.username/password` |
| **Адреса** | address, street, city, state, zip, country | `location.*` |
| **Компанія** | company, organization | `company.name` |
| **Фінанси** | credit_card, cvv | `finance.*` |
| **Текст** | description, comment, message, notes, bio | `lorem.*` |
| **Інше** | url, website, age, date, birthday, search, number | відповідні faker методи |

---

## 12. UX Behaviours

### Підсвітка заповнених полів
- Зелена рамка (#00ff88) на 2 секунди після заповнення
- CSS клас `.formseed-filled`

### Toast-нотифікація
- Темний popup в правому нижньому куті
- Emoji 🌱 + повідомлення: "FormSeed: filled 12 fields"
- Slide-in анімація, зникає через 3 секунди

### Force Fill
- Вимкнено за замовчуванням
- Коли ввімкнено — перезаписує поля що вже мають значення
- Toggle в popup та settings

### Event Triggering
Після заповнення кожного поля тригеряться:
1. `focus` (bubbles)
2. `input` (bubbles)
3. `change` (bubbles)
4. `blur` (bubbles)

Для React: використовується native input value setter (`HTMLInputElement.prototype.value.set`) щоб обійти React's synthetic events.

### Select елементи
1. Спочатку шукає option з matching value або text
2. Якщо не знайдено — обирає random valid (не disabled, не пустий) option
