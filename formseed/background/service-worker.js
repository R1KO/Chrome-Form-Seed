/**
 * FormSeed — Background Service Worker
 * Handles context menus, keyboard shortcuts, and messaging.
 */

// Create context menus on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'formseed-fill-field',
    title: 'FormSeed: Fill this field',
    contexts: ['editable']
  });

  chrome.contextMenus.create({
    id: 'formseed-fill-form',
    title: 'FormSeed: Fill this form',
    contexts: ['page', 'frame']
  });

  // Initialize default storage
  chrome.storage.sync.get(['environments', 'templates', 'settings'], (data) => {
    if (!data.environments) {
      chrome.storage.sync.set({ environments: [] });
    }
    if (!data.templates) {
      chrome.storage.sync.set({ templates: [] });
    }
    if (!data.settings) {
      chrome.storage.sync.set({
        settings: {
          forceFill: false,
          overlayEnabled: true,
          overlayTimeout: 10000,
          overlayPosition: { top: 16, right: 16 }
        }
      });
    }
  });
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;

  if (info.menuItemId === 'formseed-fill-field') {
    chrome.tabs.sendMessage(tab.id, {
      action: 'fillRightClickedField'
    });
  } else if (info.menuItemId === 'formseed-fill-form') {
    chrome.tabs.sendMessage(tab.id, {
      action: 'smartFillForm',
      forceFill: false
    });
  }
});

// Handle keyboard shortcut
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'fill-all' && tab?.id) {
    chrome.storage.sync.get(['settings'], (data) => {
      chrome.tabs.sendMessage(tab.id, {
        action: 'smartFillAll',
        forceFill: data.settings?.forceFill || false
      });
    });
  }
});

// Handle messages from popup and content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'getTabInfo') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      sendResponse({ tab: tabs[0] });
    });
    return true;
  }

  if (message.action === 'executeOnTab') {
    chrome.tabs.sendMessage(message.tabId, message.payload, (response) => {
      sendResponse(response);
    });
    return true;
  }

  if (message.action === 'injectPicker') {
    const tabId = message.tabId || sender.tab?.id;
    if (tabId) {
      chrome.tabs.sendMessage(tabId, { action: 'startPicker' }, (response) => {
        sendResponse(response);
      });
    }
    return true;
  }

});
