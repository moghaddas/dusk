const $ = (id) => document.getElementById(id);
const HINTS = {
  auto: 'Darkens this site only when it has no dark mode of its own.',
  always: 'Always darkens this site while your system is dark.',
  never: 'Never touches this site.',
};

async function refresh() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const { enabled = true } = await chrome.storage.local.get('enabled');
  $('enabled').checked = enabled;

  let status = null;
  try {
    status = await chrome.tabs.sendMessage(tab.id, { type: 'dusk:status' });
  } catch {
    // no content script: chrome:// pages, the Web Store, or a tab opened before install
  }

  if (!status) {
    $('status').textContent = 'Dusk cannot run on this page. Reload the tab if it was open before installing.';
    $('site').hidden = true;
    return;
  }

  const scheme = status.systemDark ? 'dark' : 'light';
  let line;
  if (!enabled) line = 'Turned off everywhere.';
  else if (!status.systemDark) line = 'Your system is light, so pages stay as they are.';
  else if (status.applied) line = 'Darkened by Dusk.';
  else if (status.mode === 'never') line = 'Left alone on this site.';
  else if (status.detection === 'dark') line = 'Already dark: this site has its own dark mode.';
  else line = 'Checking this page…';
  $('status').innerHTML = `System: <b>${scheme}</b> · ${line}`;

  $('site').hidden = false;
  $('host').textContent = status.host;
  for (const btn of document.querySelectorAll('[data-mode]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.mode === status.mode));
    btn.onclick = async () => {
      const key = `mode:${status.host}`;
      if (btn.dataset.mode === 'auto') await chrome.storage.local.remove(key);
      else await chrome.storage.local.set({ [key]: btn.dataset.mode });
      setTimeout(refresh, 50);
    };
  }
  $('hint').textContent = HINTS[status.mode];
}

$('enabled').addEventListener('change', async (e) => {
  await chrome.storage.local.set({ enabled: e.target.checked });
  setTimeout(refresh, 50);
});

refresh();
