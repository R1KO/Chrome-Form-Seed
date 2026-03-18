/**
 * FormSeed — Popup Script
 */
document.addEventListener('DOMContentLoaded', async () => {
  const envBar = document.getElementById('env-bar');
  const envName = document.getElementById('env-name');
  const templateList = document.getElementById('template-list');
  const templateCount = document.getElementById('template-count');
  const noTemplates = document.getElementById('no-templates');
  const btnSmartFill = document.getElementById('btn-smart-fill');
  const btnClear = document.getElementById('btn-clear');
  const btnPick = document.getElementById('btn-pick');
  const btnOptions = document.getElementById('btn-options');
  const toggleForce = document.getElementById('toggle-force');
  const fieldCount = document.getElementById('field-count');

  // Get current tab
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  // Load data
  const data = await chrome.storage.sync.get(['environments', 'templates', 'settings']);
  const environments = data.environments || [];
  const templates = data.templates || [];
  const settings = data.settings || {};

  // Force fill toggle
  toggleForce.checked = settings.forceFill || false;
  toggleForce.addEventListener('change', () => {
    settings.forceFill = toggleForce.checked;
    chrome.storage.sync.set({ settings });
  });

  // Match environment
  let currentUrl;
  try {
    currentUrl = new URL(tab.url);
  } catch {
    return;
  }

  const domain = currentUrl.hostname;
  let matchedEnv = null;

  for (const env of environments) {
    if (matchDomain(domain, env.domainPattern)) {
      matchedEnv = env;
      break;
    }
  }

  if (matchedEnv) {
    envBar.style.display = 'flex';
    envName.textContent = matchedEnv.name;
  }

  // Find matching templates
  const matchedTemplates = getMatchingTemplates(tab.url, environments, templates);

  templateCount.textContent = matchedTemplates.length;

  if (matchedTemplates.length > 0) {
    noTemplates.style.display = 'none';

    for (const tpl of matchedTemplates) {
      const item = document.createElement('div');
      item.className = 'template-item';
      item.innerHTML = `
        <div class="template-item-info">
          <div class="template-item-name">${escapeHtml(tpl.name)}</div>
          <div class="template-item-meta">${tpl.fields.length} field${tpl.fields.length !== 1 ? 's' : ''}</div>
        </div>
        <div class="template-item-actions">
          <button class="btn-edit-tpl" title="Edit template">✏️</button>
          <button class="btn-fill">Fill</button>
        </div>
      `;

      item.querySelector('.btn-fill').addEventListener('click', () => {
        chrome.tabs.sendMessage(tab.id, {
          action: 'fillByTemplate',
          template: tpl,
          forceFill: toggleForce.checked
        });
      });

      item.querySelector('.btn-edit-tpl').addEventListener('click', () => {
        chrome.storage.local.set({ pendingAction: 'editTemplate', pendingTemplateId: tpl.id }, () => {
          chrome.runtime.openOptionsPage();
          window.close();
        });
      });

      templateList.appendChild(item);
    }
  }

  // Get field count
  try {
    chrome.tabs.sendMessage(tab.id, { action: 'getFieldCount' }, (response) => {
      if (response && response.count !== undefined) {
        fieldCount.textContent = response.count;
      }
    });
  } catch {
    // Tab might not have content script
  }

  // Smart Fill
  btnSmartFill.addEventListener('click', () => {
    chrome.tabs.sendMessage(tab.id, {
      action: 'smartFillAll',
      forceFill: toggleForce.checked
    });
  });

  // Clear All
  btnClear.addEventListener('click', () => {
    chrome.tabs.sendMessage(tab.id, { action: 'clearAll' });
  });

  // Pick Fields
  btnPick.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'injectPicker', tabId: tab.id });
    window.close();
  });

  // New Template — open options on Templates tab with new template modal
  document.getElementById('btn-new-template').addEventListener('click', () => {
    chrome.storage.local.set({ pendingAction: 'openNewTemplate' }, () => {
      chrome.runtime.openOptionsPage();
      window.close();
    });
  });

  // Options
  btnOptions.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // --- Helper functions (duplicated from matcher for popup context) ---

  function matchDomain(domain, pattern) {
    if (!domain || !pattern) return false;
    domain = domain.toLowerCase();
    pattern = pattern.toLowerCase();
    if (domain === pattern) return true;
    const regex = globToRegex(pattern);
    return regex.test(domain);
  }

  function globToRegex(glob) {
    let regexStr = '^';
    for (let i = 0; i < glob.length; i++) {
      const c = glob[i];
      if (c === '*') {
        if (glob[i + 1] === '*') {
          regexStr += '.*';
          i++;
        } else {
          regexStr += '[^.]*';
        }
      } else if (c === '?') {
        regexStr += '[^.]';
      } else if ('.+^${}()|[]\\'.includes(c)) {
        regexStr += '\\' + c;
      } else {
        regexStr += c;
      }
    }
    regexStr += '$';
    return new RegExp(regexStr);
  }

  function matchPage(urlPath, pagePattern) {
    if (!pagePattern) return true;
    try {
      const regex = new RegExp(pagePattern);
      return regex.test(urlPath);
    } catch {
      return urlPath.includes(pagePattern);
    }
  }

  function getMatchingTemplates(url, environments, templates) {
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return [];
    }
    const dom = parsedUrl.hostname;
    const path = parsedUrl.pathname + parsedUrl.search;

    const matchingEnvIds = new Set();
    for (const env of environments) {
      if (matchDomain(dom, env.domainPattern)) {
        matchingEnvIds.add(env.id);
      }
    }
    if (matchingEnvIds.size === 0) return [];

    const matched = [];
    for (const tpl of templates) {
      if (!tpl.envIds.some(eid => matchingEnvIds.has(eid))) continue;
      if (!matchPage(path, tpl.pagePattern)) continue;
      matched.push(tpl);
    }
    matched.sort((a, b) => (b.pagePattern || '').length - (a.pagePattern || '').length);
    return matched;
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
});
