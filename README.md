# 🌱 FormSeed — Chrome Extension for Form Auto-Fill

Chrome Extension for developers and testers to auto-fill form fields with test data.

## Features

- **Smart Fill** — Automatically detects field types (email, phone, name, address, etc.) and fills with realistic fake data via Faker.js
- **Templates** — Create reusable fill templates with specific field mappings
- **Environments** — Match templates to specific domains (staging, dev, localhost)
- **Visual Picker** — Click on fields to create templates interactively
- **Floating Overlay** — Auto-shows matching templates when visiting matched pages
- **Context Menu** — Right-click to fill individual fields or entire forms
- **Keyboard Shortcut** — `Alt+Shift+F` to fill all fields
- **Import/Export** — Share configurations with team members via JSON

## Installation

1. Clone or download this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable **Developer mode** (toggle in top-right corner)
4. Click **Load unpacked**
5. Select the `formseed/` directory

## Usage

### Quick Fill (No Setup Required)
1. Navigate to any page with a form
2. Click the FormSeed icon in the toolbar
3. Click **"Fill All Fields"** — fields are detected and filled automatically
4. Or use `Alt+Shift+F` keyboard shortcut

### With Templates
1. Click the FormSeed icon → **⚙ Settings**
2. Go to **Environments** tab → create an environment (e.g., `*.myshop.com`)
3. Go to **Templates** tab → create a template:
   - Give it a name
   - Set a page pattern (e.g., `/checkout/`)
   - Select environments
   - Add fields (manually or via **Pick Fields**)
4. Templates auto-match when you visit matching pages

### Visual Field Picker
1. Click **"Pick Fields"** in the popup or options page
2. Hover over form fields — they highlight in green
3. Click a field to configure its selector and fill rule
4. Click **"Done"** to save all picked fields to a template

### Context Menu
- Right-click on any input field → **"FormSeed: Fill this field"**
- Right-click anywhere → **"FormSeed: Fill this form"**

## Testing

Open `formseed/test-form.html` in Chrome (via file:// or a local server) to test various field types:
- Registration form (name, email, phone, password, date)
- Address form (street, city, state, zip, country select)
- Contact form (textarea, URL, contenteditable)
- Payment form (card number, CVV, amount)
- Misc fields (search, disabled, readonly, pre-filled)

## Configuration

### Export/Import
Share your FormSeed configuration with colleagues:
1. Go to Settings → click **Export JSON**
2. Share the downloaded `formseed-config.json`
3. Colleagues import via Settings → **Import JSON**

### Settings
- **Overlay** — Toggle the floating overlay on matching pages
- **Auto-dismiss timeout** — How long the overlay stays visible (default: 10s)
- **Force Fill** — Overwrite fields that already have values

## Permissions

- `activeTab` — Access current tab for form filling
- `storage` — Save environments, templates, and settings
- `scripting` — Inject content scripts
- `contextMenus` — Right-click menu integration

No data is collected or sent externally.
