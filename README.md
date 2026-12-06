# Dusk

Dark mode for websites that don't have one, following Chrome or macOS.

While Chrome or macOS is in dark mode, Dusk darkens pages that only come in light. Pages that are already dark are left alone. Photos, video and maps keep their colours.

![A light page before and after Dusk](docs/screenshot.png)

## Use

- The toolbar popup has a switch that turns Dusk on or off everywhere.
- For the current site you can pick Auto (darken only if the site is light), Always or Never.
- Alt+Shift+D flips the current site between darkened and not.

Dusk follows `prefers-color-scheme`, which Chrome resolves from its Appearance setting. With Appearance set to Device, that is the macOS setting. When the system is light, Dusk does nothing.

## Install from source

1. Clone this repository.
2. Open `chrome://extensions` and turn on Developer mode.
3. Click Load unpacked and pick the cloned folder.

Tabs that were open before installing need a reload.

## How detection works

After the page loads, Dusk samples the background colour at 15 points in a 5 by 3 grid across the viewport, taking the first opaque background under each point. If the median is light, it inverts the page with a CSS filter on the root element (`invert(0.93) hue-rotate(180deg)`), then inverts images, video, canvas, video embeds and text-free background-image layers back so they keep their colours. Single-page apps get two more samples a few seconds later, once their loading screen is gone. The light or dark result is cached per site, so the next visit is darkened straight away.

## Known limits

- The very first visit to a light site shows a brief white flash before Dusk has a result to cache.
- Inversion makes emoji and coloured labels approximate rather than exact.
- Background photos with text over them stay inverted, because Dusk cannot tell them apart from a coloured panel.

## Privacy

Dusk collects no data and makes no network requests. See [PRIVACY.md](PRIVACY.md).

## License

[MIT](LICENSE)
