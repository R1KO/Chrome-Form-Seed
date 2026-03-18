# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**FormSeed** — Chrome Extension (Manifest V3) for auto-filling forms with test data. Vanilla JS, no frameworks. Used by developers and testers to prefill forms with Faker.js-generated data.

## Build Commands

```bash
# Rebuild faker.js bundle (only needed if upgrading faker)
echo 'import { faker } from "@faker-js/faker"; window.faker = faker;' > _faker-entry.mjs && npx esbuild _faker-entry.mjs --bundle --outfile=formseed/utils/faker.min.js --format=iife --minify --target=chrome110 && rm _faker-entry.mjs

# Regenerate icons
node formseed/icons/generate-icons.js
```

No build step for the extension itself — all JS is vanilla, loaded directly by Chrome.

## Loading the Extension

1. `chrome://extensions/` → Developer mode → Load unpacked → select `formseed/` directory
2. Test with `formseed/test-form.html` (open via file:// or local server)

## Architecture

### Module System

All content scripts use **IIFE pattern** exposing globals on `window.*`. No ES modules (content scripts don't support them in Manifest V3).

Execution order matters (defined in `manifest.json` → `content_scripts.js`):
```
faker.min.js → FormSeedMatcher → FormSeedFieldDetector → FormSeedOverlay → FormSeedFiller → FormSeedPicker
```

Each module depends on previous ones (e.g., `FormSeedFiller` calls `FormSeedFieldDetector.detectFieldType()`).

### Communication Flow

- **Popup/Options → Content Script**: `chrome.tabs.sendMessage(tabId, { action, ... })`
- **Content Script → Background**: `chrome.runtime.sendMessage({ action, ... })`
- **Background → Content Script**: `chrome.tabs.sendMessage(tabId, { action, ... })`

Popup and Options **duplicate** matcher logic locally (can't access content script globals). All three contexts (popup, options, content) have their own copies of `matchDomain()`, `matchPage()`, `getMatchingTemplates()`.

### Data Layer

All data in `chrome.storage.sync` under three keys: `environments`, `templates`, `settings`. Limit: 100KB total. Templates reference environments by `envIds` array. When an environment is deleted, its ID must be removed from all templates' `envIds`.

### Template Activation Logic

A template matches when **both** conditions are true:
1. Current domain matches `domainPattern` of at least one environment in the template's `envIds`
2. Current URL path matches the template's `pagePattern` (regex or string includes)

### Fill Engine

Uses native property setters (`HTMLInputElement.prototype.value.set`) to bypass React/Vue synthetic event systems. After setting value, dispatches: `focus` → `input` → `change` → `blur` (all with `bubbles: true`).

## Key Conventions

- All CSS classes in content scripts prefixed with `formseed-` to avoid conflicts
- Z-index `2147483647` (max) for overlays/toasts to stay on top
- Dark theme: `#1a1a2e` background, `#00ff88` accent
- UI text may be in English; docs are in Ukrainian
- Faker.js is bundled as IIFE (not CDN) — rebuild only when upgrading the package
