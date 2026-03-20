/**
 * FormSeed — Options Page Script
 * Manages environments, templates, settings CRUD operations.
 */
document.addEventListener('DOMContentLoaded', async () => {
  // State
  let environments = [];
  let templates = [];
  let settings = {};
  let editingEnvId = null;
  let editingTplId = null;
  let tplFields = [];
  let currentTabUrl = '';

  // Load data
  async function loadData() {
    const data = await chrome.storage.sync.get(['environments', 'templates', 'settings']);
    environments = data.environments || [];
    templates = data.templates || [];
    settings = data.settings || {
      forceFill: false,
      overlayEnabled: true,
      overlayTimeout: 10000
    };
  }

  async function saveEnvironments() {
    await chrome.storage.sync.set({ environments });
  }

  async function saveTemplates() {
    await chrome.storage.sync.set({ templates });
  }

  async function saveSettings() {
    await chrome.storage.sync.set({ settings });
  }

  // Get current tab URL for testing (skip extension pages)
  try {
    const allTabs = await chrome.tabs.query({ currentWindow: true });
    const realTab = allTabs
      .filter(t => t.url && !t.url.startsWith('chrome://') && !t.url.startsWith('chrome-extension://'))
      .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
    if (realTab) currentTabUrl = realTab.url;
  } catch { /* ignore */ }

  await loadData();

  // --- Tabs ---
  const tabs = document.querySelectorAll('.tab');
  const tabContents = document.querySelectorAll('.tab-content');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tabContents.forEach(tc => tc.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
    });
  });

  // ========== ENVIRONMENTS ==========

  const envList = document.getElementById('env-list');
  const envModal = document.getElementById('env-modal');
  const envSearch = document.getElementById('env-search');

  function renderEnvironments(filter = '') {
    envList.innerHTML = '';
    const filtered = environments.filter(e =>
      e.name.toLowerCase().includes(filter.toLowerCase()) ||
      e.domainPattern.toLowerCase().includes(filter.toLowerCase())
    );

    if (filtered.length === 0) {
      envList.innerHTML = '<div class="list-empty">No environments yet. Add one to get started.</div>';
      return;
    }

    for (const env of filtered) {
      const item = document.createElement('div');
      item.className = 'list-item';
      item.innerHTML = `
        <div class="list-item-info">
          <div class="list-item-name">${escapeHtml(env.name)}</div>
          <div class="list-item-meta">${escapeHtml(env.domainPattern)}</div>
        </div>
        <div class="list-item-actions">
          <button class="btn btn-ghost btn-sm btn-edit">Edit</button>
          <button class="btn btn-danger btn-sm btn-delete">Delete</button>
        </div>
      `;

      item.querySelector('.btn-edit').addEventListener('click', () => openEnvModal(env));
      item.querySelector('.btn-delete').addEventListener('click', () => deleteEnv(env.id));

      envList.appendChild(item);
    }
  }

  function openEnvModal(env = null) {
    editingEnvId = env ? env.id : null;
    document.getElementById('env-modal-title').textContent = env ? 'Edit Environment' : 'Add Environment';
    document.getElementById('env-name').value = env ? env.name : '';
    document.getElementById('env-domain').value = env ? env.domainPattern : '';
    document.getElementById('env-test-result').style.display = 'none';
    envModal.style.display = 'flex';
  }

  function closeEnvModal() {
    envModal.style.display = 'none';
    editingEnvId = null;
  }

  document.getElementById('btn-add-env').addEventListener('click', () => openEnvModal());
  document.getElementById('btn-env-cancel').addEventListener('click', closeEnvModal);

  document.getElementById('btn-env-save').addEventListener('click', async () => {
    const name = document.getElementById('env-name').value.trim();
    const domainPattern = document.getElementById('env-domain').value.trim();

    if (!name || !domainPattern) return;

    if (editingEnvId) {
      const idx = environments.findIndex(e => e.id === editingEnvId);
      if (idx !== -1) {
        environments[idx].name = name;
        environments[idx].domainPattern = domainPattern;
      }
    } else {
      environments.push({
        id: crypto.randomUUID(),
        name,
        domainPattern
      });
    }

    await saveEnvironments();
    renderEnvironments(envSearch.value);
    closeEnvModal();
  });

  document.getElementById('btn-env-test').addEventListener('click', () => {
    const pattern = document.getElementById('env-domain').value.trim();
    const testResult = document.getElementById('env-test-result');

    if (!pattern || !currentTabUrl) {
      testResult.textContent = 'No current tab URL available';
      testResult.className = 'test-result fail';
      testResult.style.display = 'block';
      return;
    }

    try {
      const url = new URL(currentTabUrl);
      const matches = matchDomain(url.hostname, pattern);
      testResult.textContent = matches
        ? `✓ Matches: ${url.hostname}`
        : `✗ Does not match: ${url.hostname}`;
      testResult.className = 'test-result ' + (matches ? 'success' : 'fail');
    } catch {
      testResult.textContent = 'Invalid URL';
      testResult.className = 'test-result fail';
    }

    testResult.style.display = 'block';
  });

  async function deleteEnv(id) {
    if (!confirm('Delete this environment?')) return;
    environments = environments.filter(e => e.id !== id);
    // Remove envId from templates
    for (const tpl of templates) {
      tpl.envIds = tpl.envIds.filter(eid => eid !== id);
    }
    await saveEnvironments();
    await saveTemplates();
    renderEnvironments(envSearch.value);
  }

  envSearch.addEventListener('input', () => renderEnvironments(envSearch.value));

  // Close modal on backdrop click
  envModal.addEventListener('click', (e) => {
    if (e.target === envModal) closeEnvModal();
  });

  // ========== TEMPLATES ==========

  const tplList = document.getElementById('tpl-list');
  const tplModal = document.getElementById('tpl-modal');
  const tplSearch = document.getElementById('tpl-search');

  function renderTemplates(filter = '') {
    tplList.innerHTML = '';
    const filtered = templates.filter(t =>
      t.name.toLowerCase().includes(filter.toLowerCase())
    );

    if (filtered.length === 0) {
      tplList.innerHTML = '<div class="list-empty">No templates yet. Add one to get started.</div>';
      return;
    }

    for (let i = 0; i < filtered.length; i++) {
      const tpl = filtered[i];
      const envNames = tpl.envIds
        .map(id => environments.find(e => e.id === id))
        .filter(Boolean)
        .map(e => e.name)
        .join(', ');

      const item = document.createElement('div');
      item.className = 'list-item';
      item.draggable = true;
      item.dataset.id = tpl.id;
      item.innerHTML = `
        <span class="drag-handle">⠿</span>
        <div class="list-item-info">
          <div class="list-item-name">${escapeHtml(tpl.name)}</div>
          <div class="list-item-meta">${tpl.fields.length} fields · ${escapeHtml(tpl.pagePattern || '*')} · ${escapeHtml(envNames || 'No env')}</div>
        </div>
        <div class="list-item-actions">
          <button class="btn btn-ghost btn-sm btn-edit">Edit</button>
          <button class="btn btn-danger btn-sm btn-delete">Delete</button>
        </div>
      `;

      item.querySelector('.btn-edit').addEventListener('click', () => openTplModal(tpl));
      item.querySelector('.btn-delete').addEventListener('click', () => deleteTpl(tpl.id));

      // Drag and drop
      item.addEventListener('dragstart', (e) => {
        item.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', tpl.id);
      });

      item.addEventListener('dragend', () => {
        item.classList.remove('dragging');
        document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
      });

      item.addEventListener('dragover', (e) => {
        e.preventDefault();
        item.classList.add('drag-over');
      });

      item.addEventListener('dragleave', () => {
        item.classList.remove('drag-over');
      });

      item.addEventListener('drop', async (e) => {
        e.preventDefault();
        item.classList.remove('drag-over');
        const draggedId = e.dataTransfer.getData('text/plain');
        const draggedIdx = templates.findIndex(t => t.id === draggedId);
        const dropIdx = templates.findIndex(t => t.id === tpl.id);
        if (draggedIdx === -1 || dropIdx === -1 || draggedIdx === dropIdx) return;

        const [moved] = templates.splice(draggedIdx, 1);
        templates.splice(dropIdx, 0, moved);
        await saveTemplates();
        renderTemplates(tplSearch.value);
      });

      tplList.appendChild(item);
    }
  }

  function openTplModal(tpl = null) {
    editingTplId = tpl ? tpl.id : null;
    document.getElementById('tpl-modal-title').textContent = tpl ? 'Edit Template' : 'Add Template';
    document.getElementById('tpl-name').value = tpl ? tpl.name : '';
    document.getElementById('tpl-page').value = tpl ? tpl.pagePattern : '';
    tplFields = tpl ? JSON.parse(JSON.stringify(tpl.fields)) : [];

    // Render environment checkboxes
    const envsContainer = document.getElementById('tpl-envs');
    envsContainer.innerHTML = '';

    if (environments.length === 0) {
      envsContainer.innerHTML = '<p class="hint">No environments created yet.</p>';
    } else {
      for (const env of environments) {
        const label = document.createElement('label');
        label.className = 'checkbox-label';
        const checked = tpl && tpl.envIds.includes(env.id) ? 'checked' : '';
        label.innerHTML = `
          <input type="checkbox" value="${env.id}" ${checked}>
          ${escapeHtml(env.name)}
        `;
        envsContainer.appendChild(label);
      }
    }

    renderTplFields();
    updatePageMatchIndicator();
    tplModal.style.display = 'flex';
  }

  function closeTplModal() {
    tplModal.style.display = 'none';
    editingTplId = null;
    tplFields = [];
  }

  function renderTplFields() {
    const body = document.getElementById('tpl-fields-body');
    body.innerHTML = '';

    for (let i = 0; i < tplFields.length; i++) {
      const field = tplFields[i];
      const row = document.createElement('div');
      row.className = 'field-row';
      row.innerHTML = `
        <input type="text" value="${escapeAttr(field.selector)}" data-idx="${i}" data-prop="selector" placeholder="Selector">
        <input type="text" value="${escapeAttr(field.label || '')}" data-idx="${i}" data-prop="label" placeholder="Label">
        <select data-idx="${i}" data-prop="fillType">
          <option value="faker" ${field.fillType === 'faker' ? 'selected' : ''}>Faker</option>
          <option value="fixed" ${field.fillType === 'fixed' ? 'selected' : ''}>Fixed</option>
          <option value="dynamic" ${field.fillType === 'dynamic' ? 'selected' : ''}>Dynamic</option>
        </select>
        <input type="text" value="${escapeAttr(field.fillType === 'faker' ? (field.fakerMethod || '') : field.fillType === 'dynamic' ? (field.expression || '') : (field.value || ''))}"
          data-idx="${i}" data-prop="value" placeholder="${field.fillType === 'faker' ? 'e.g. internet.email' : field.fillType === 'dynamic' ? 'e.g. now+30d' : 'Fixed value'}">
        <button class="btn-remove" data-idx="${i}">&times;</button>
      `;

      // Update field data on change
      row.querySelectorAll('input, select').forEach(input => {
        input.addEventListener('change', () => {
          const idx = parseInt(input.dataset.idx);
          const prop = input.dataset.prop;
          if (prop === 'selector') tplFields[idx].selector = input.value;
          else if (prop === 'label') tplFields[idx].label = input.value;
          else if (prop === 'fillType') {
            tplFields[idx].fillType = input.value;
            renderTplFields();
          } else if (prop === 'value') {
            if (tplFields[idx].fillType === 'faker') {
              tplFields[idx].fakerMethod = input.value;
            } else if (tplFields[idx].fillType === 'dynamic') {
              tplFields[idx].expression = input.value;
            } else {
              tplFields[idx].value = input.value;
            }
          }
        });
      });

      row.querySelector('.btn-remove').addEventListener('click', () => {
        tplFields.splice(i, 1);
        renderTplFields();
      });

      body.appendChild(row);
    }
  }

  function updatePageMatchIndicator() {
    const indicator = document.getElementById('tpl-page-match');
    const pattern = document.getElementById('tpl-page').value;

    if (!currentTabUrl || !pattern) {
      indicator.textContent = '';
      return;
    }

    try {
      const url = new URL(currentTabUrl);
      const path = url.pathname + url.search;
      const matches = matchPage(path, pattern);
      indicator.textContent = matches ? '✓ matches current page' : '✗ no match';
      indicator.className = 'match-indicator ' + (matches ? 'match' : 'no-match');
    } catch {
      indicator.textContent = '';
    }
  }

  document.getElementById('tpl-page').addEventListener('input', updatePageMatchIndicator);
  document.getElementById('btn-add-tpl').addEventListener('click', () => openTplModal());
  document.getElementById('btn-tpl-cancel').addEventListener('click', closeTplModal);

  document.getElementById('btn-tpl-save').addEventListener('click', async () => {
    const name = document.getElementById('tpl-name').value.trim();
    const pagePattern = document.getElementById('tpl-page').value.trim();

    if (!name) return;

    const envIds = Array.from(document.querySelectorAll('#tpl-envs input:checked'))
      .map(cb => cb.value);

    // Sync field values from inputs
    document.querySelectorAll('#tpl-fields-body .field-row').forEach((row, i) => {
      const inputs = row.querySelectorAll('input, select');
      inputs.forEach(input => {
        const idx = parseInt(input.dataset.idx);
        const prop = input.dataset.prop;
        if (prop === 'selector') tplFields[idx].selector = input.value;
        else if (prop === 'label') tplFields[idx].label = input.value;
        else if (prop === 'fillType') tplFields[idx].fillType = input.value;
        else if (prop === 'value') {
          if (tplFields[idx].fillType === 'faker') {
            tplFields[idx].fakerMethod = input.value;
          } else {
            tplFields[idx].value = input.value;
          }
        }
      });
    });

    if (editingTplId) {
      const idx = templates.findIndex(t => t.id === editingTplId);
      if (idx !== -1) {
        templates[idx].name = name;
        templates[idx].pagePattern = pagePattern;
        templates[idx].envIds = envIds;
        templates[idx].fields = tplFields;
      }
    } else {
      templates.push({
        id: crypto.randomUUID(),
        name,
        pagePattern,
        envIds,
        fields: tplFields
      });
    }

    await saveTemplates();
    renderTemplates(tplSearch.value);
    closeTplModal();
  });

  document.getElementById('btn-add-field-manual').addEventListener('click', () => {
    tplFields.push({
      selector: '',
      selectorType: 'css',
      label: '',
      fillType: 'faker',
      fakerMethod: ''
    });
    renderTplFields();
  });

  document.getElementById('btn-add-field-picker').addEventListener('click', async () => {
    const allTabs = await chrome.tabs.query({ currentWindow: true });
    const tab = allTabs
      .filter(t => t.url && !t.url.startsWith('chrome://') && !t.url.startsWith('chrome-extension://'))
      .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
    if (!tab) return;
    // Switch to target tab so user can interact with picker
    await chrome.tabs.update(tab.id, { active: true });
    chrome.runtime.sendMessage({ action: 'injectPicker', tabId: tab.id });
  });

  async function deleteTpl(id) {
    if (!confirm('Delete this template?')) return;
    templates = templates.filter(t => t.id !== id);
    await saveTemplates();
    renderTemplates(tplSearch.value);
  }

  tplSearch.addEventListener('input', () => renderTemplates(tplSearch.value));

  tplModal.addEventListener('click', (e) => {
    if (e.target === tplModal) closeTplModal();
  });

  // Listen for picker results
  chrome.runtime.onMessage.addListener((message) => {
    if (message.action === 'pickerDone' && message.fields) {
      for (const field of message.fields) {
        tplFields.push(field);
      }
      renderTplFields();
    }
  });

  // ========== SETTINGS ==========

  const settingOverlay = document.getElementById('setting-overlay');
  const settingTimeout = document.getElementById('setting-timeout');
  const settingForce = document.getElementById('setting-force');

  settingOverlay.checked = settings.overlayEnabled !== false;
  settingTimeout.value = Math.round((settings.overlayTimeout || 10000) / 1000);
  settingForce.checked = settings.forceFill || false;

  settingOverlay.addEventListener('change', () => {
    settings.overlayEnabled = settingOverlay.checked;
    saveSettings();
  });

  settingTimeout.addEventListener('change', () => {
    settings.overlayTimeout = parseInt(settingTimeout.value) * 1000;
    saveSettings();
  });

  settingForce.addEventListener('change', () => {
    settings.forceFill = settingForce.checked;
    saveSettings();
  });

  // ========== IMPORT / EXPORT ==========

  document.getElementById('btn-export').addEventListener('click', () => {
    const data = { environments, templates, settings };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'formseed-config.json';
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('btn-import').addEventListener('click', () => {
    document.getElementById('file-import').click();
  });

  document.getElementById('file-import').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text);

      if (data.environments && Array.isArray(data.environments)) {
        environments = data.environments;
        await saveEnvironments();
      }
      if (data.templates && Array.isArray(data.templates)) {
        templates = data.templates;
        await saveTemplates();
      }
      if (data.settings && typeof data.settings === 'object') {
        settings = data.settings;
        await saveSettings();
      }

      renderEnvironments();
      renderTemplates();
      alert('Configuration imported successfully!');
    } catch (err) {
      alert('Failed to import: ' + err.message);
    }

    e.target.value = '';
  });

  // ========== PENDING ACTIONS ==========

  const pending = await chrome.storage.local.get('pendingAction');
  if (pending.pendingAction) {
    const action = pending.pendingAction;
    const tplId = pending.pendingTemplateId;
    await chrome.storage.local.remove(['pendingAction', 'pendingTemplateId']);

    // Switch to templates tab
    tabs.forEach(t => t.classList.remove('active'));
    tabContents.forEach(tc => tc.classList.remove('active'));
    document.querySelector('[data-tab="templates"]').classList.add('active');
    document.getElementById('tab-templates').classList.add('active');

    if (action === 'openNewTemplate') {
      openTplModal();
    } else if (action === 'editTemplate' && tplId) {
      const tpl = templates.find(t => t.id === tplId);
      if (tpl) openTplModal(tpl);
    }
  }

  // ========== HELPERS ==========

  function matchDomain(domain, pattern) {
    if (!domain || !pattern) return false;
    domain = domain.toLowerCase();
    pattern = pattern.toLowerCase();
    if (domain === pattern) return true;
    let regexStr = '^';
    for (let i = 0; i < pattern.length; i++) {
      const c = pattern[i];
      if (c === '*') {
        if (pattern[i + 1] === '*') { regexStr += '.*'; i++; }
        else regexStr += '[^.]*';
      } else if ('.+^${}()|[]\\'.includes(c)) {
        regexStr += '\\' + c;
      } else {
        regexStr += c;
      }
    }
    regexStr += '$';
    return new RegExp(regexStr).test(domain);
  }

  function matchPage(urlPath, pagePattern) {
    if (!pagePattern) return true;
    try {
      return new RegExp(pagePattern).test(urlPath);
    } catch {
      return urlPath.includes(pagePattern);
    }
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function escapeAttr(str) {
    return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // Initial render
  renderEnvironments();
  renderTemplates();
});
