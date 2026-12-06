(() => {
  const root = document.documentElement;
  const host = location.hostname;
  // Chrome resolves prefers-color-scheme from its own Appearance setting, which follows
  // macOS when set to "Device": one query covers both.
  const darkScheme = matchMedia('(prefers-color-scheme: dark)');

  const keys = { mode: `mode:${host}`, detected: `detected:${host}` };
  const state = {
    loaded: false,
    enabled: true,
    mode: 'auto', // auto | always | never
    cachedDetection: undefined, // 'dark' | 'light', from an earlier visit
    liveDetection: undefined, // 'dark' | 'light', from this page load
  };

  function shouldApply() {
    if (!state.loaded || !state.enabled || !darkScheme.matches) return false;
    if (state.mode === 'never') return false;
    if (state.mode === 'always') return true;
    const detection = state.liveDetection ?? state.cachedDetection;
    return detection === 'light';
  }

  function render() {
    const on = shouldApply();
    if (root.hasAttribute('data-dusk') !== on) root.toggleAttribute('data-dusk', on);
  }

  // Some frameworks rewrite <html> attributes on hydration; put ours back.
  new MutationObserver(render).observe(root, { attributes: true, attributeFilter: ['data-dusk'] });

  // ---- detection -----------------------------------------------------------------------

  // The fallback root background from content.css, as getComputedStyle reports it.
  const OWN_ROOT_BACKGROUND = 'rgb(255, 255, 254)';
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const colorCache = new Map();

  // getComputedStyle returns modern colour syntaxes (oklch, color(), …) verbatim, so let
  // the canvas convert any CSS colour to sRGB.
  function toRGBA(css) {
    let rgba = colorCache.get(css);
    if (rgba) return rgba;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    rgba = [r, g, b, a / 255];
    colorCache.set(css, rgba);
    return rgba;
  }

  function luminance([r, g, b]) {
    const lin = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }

  // With no opaque background anywhere, the browser paints the canvas: dark only when the
  // page opts into a dark color-scheme and the system is dark.
  function canvasLuminance() {
    const scheme = getComputedStyle(root).colorScheme || '';
    return /dark/.test(scheme) && darkScheme.matches ? 0 : 1;
  }

  // Luminance of the first opaque background under the point. Also marks text-free layers
  // with a stylesheet background image (Gmail themes) so the CSS restores them like an <img>.
  function backgroundAt(x, y) {
    let lum;
    for (const el of document.elementsFromPoint(x, y)) {
      const cs = getComputedStyle(el);
      if (cs.backgroundImage.includes('url(') && !el.hasAttribute('data-dusk-media') && !el.textContent.trim()) {
        el.setAttribute('data-dusk-media', '');
      }
      if (lum !== undefined) continue;
      if (cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.1) continue;
      if (el === root && cs.backgroundColor === OWN_ROOT_BACKGROUND) continue;
      const rgba = toRGBA(cs.backgroundColor);
      if (rgba[3] >= 0.5) lum = luminance(rgba);
    }
    return lum ?? canvasLuminance();
  }

  // Median background luminance over a 5×3 grid: robust to a dark header or a hero image.
  function detect() {
    if (!darkScheme.matches || !document.body) return;
    const w = innerWidth;
    const h = innerHeight;
    if (!w || !h) return;
    const samples = [];
    for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      for (const fy of [0.2, 0.5, 0.8]) samples.push(backgroundAt(fx * w, fy * h));
    }
    samples.sort((a, b) => a - b);
    const median = samples[samples.length >> 1];
    // 0.2 relative luminance is roughly #7c7c7c: below it the page reads as dark.
    const result = median < 0.2 ? 'dark' : 'light';
    state.liveDetection = result;
    if (result !== state.cachedDetection) {
      state.cachedDetection = result;
      chrome.storage.local.set({ [keys.detected]: result });
    }
    render();
  }

  function scheduleDetection() {
    const run = () => {
      detect();
      // Single-page apps (Gmail) show a loading screen first; look again once they settle.
      setTimeout(detect, 1500);
      setTimeout(detect, 4000);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', run, { once: true });
    } else {
      run();
    }
    addEventListener('load', detect, { once: true });
  }

  // ---- wiring --------------------------------------------------------------------------

  chrome.storage.local.get(['enabled', keys.mode, keys.detected]).then((stored) => {
    state.enabled = stored.enabled ?? true;
    state.mode = stored[keys.mode] ?? 'auto';
    state.cachedDetection = stored[keys.detected];
    state.loaded = true;
    render();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if ('enabled' in changes) state.enabled = changes.enabled.newValue ?? true;
    if (keys.mode in changes) state.mode = changes[keys.mode].newValue ?? 'auto';
    render();
  });

  darkScheme.addEventListener('change', () => {
    state.liveDetection = undefined;
    render();
    if (darkScheme.matches) setTimeout(detect, 300);
  });

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg?.type !== 'dusk:status') return;
    reply({
      host,
      applied: root.hasAttribute('data-dusk'),
      systemDark: darkScheme.matches,
      detection: state.liveDetection ?? state.cachedDetection ?? null,
      mode: state.mode,
      enabled: state.enabled,
    });
  });

  scheduleDetection();
})();
