// Alt+Shift+D: pin the current site to the opposite of what it shows right now.
chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'toggle-site' || !tab?.id) return;
  let status;
  try {
    status = await chrome.tabs.sendMessage(tab.id, { type: 'dusk:status' });
  } catch {
    return; // chrome:// pages and the Web Store run no content script
  }
  await chrome.storage.local.set({ [`mode:${status.host}`]: status.applied ? 'never' : 'always' });
});
