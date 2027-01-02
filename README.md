<div align="center">

<img src="images/icon-128.png" width="96" height="96" alt="Better X icon">

# Better X

**A calmer, more focused X.** Hide the algorithmic feed, sidebar clutter, and distracting UI on x.com. Every change is a toggle.

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/libefbadfaooliicphbjhapddegkkejd?label=Chrome%20Web%20Store&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/better-x-control-panel-fo/libefbadfaooliicphbjhapddegkkejd)
[![Users](https://img.shields.io/chrome-web-store/users/libefbadfaooliicphbjhapddegkkejd)](https://chromewebstore.google.com/detail/better-x-control-panel-fo/libefbadfaooliicphbjhapddegkkejd)
![Manifest V3](https://img.shields.io/badge/manifest-v3-blue)
![Permissions: storage only](https://img.shields.io/badge/permissions-storage%20only-brightgreen)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow)](LICENSE)

[Install](#installation) · [Features](#features) · [Privacy](#privacy) · [Contributing](#contributing) · [License](#license) · [Report a bug](https://github.com/caiwenshuo/Better-X/issues) · [简体中文](README.zh-CN.md)

<img src="docs/before-after.png" width="800" alt="X Home before and after Better X: the For You tab, composer, trends, follow suggestions, and most sidebar entries are removed">

</div>

---

## Why Better X?

X's web app keeps adding surfaces built to hold your attention: an algorithmic **For You** feed, trend cards, follow suggestions, Grok, Premium upsells, and a growing list of badges. Better X lets you remove them so the chronological **Following** feed is what remains.

- **Following by default.** Better X hides For You and switches you to Following when X changes your timeline.
- **Granular control.** More than 30 toggles, grouped the same way as X's layout.
- **Instant.** Changes apply right away on open X tabs, and the right sidebar rules apply before the first paint, so hidden content doesn't flash on load.
- **Private.** The extension requests only the `storage` permission, includes no analytics, and connects to no servers.
- **Lightweight.** It uses plain JavaScript and CSS, with no build step or runtime dependencies.

## Features

Settings are grouped in the popup by the part of X they control. **On shows an element, and off hides it.**

### Home Timeline

| Setting | What it does |
| --- | --- |
| For You | The algorithmic timeline. When it's off, Better X keeps you on Following. |
| Custom lists | List tabs pinned to Home. If you hide the active list, Better X switches you to Following. |
| Following dropdown | The sort arrow and menu on the Following tab. |
| Post composer | The "What's happening?" box at the top of Home. |
| Manage timelines | The **+** button in the tab bar. |
| Unread count | The **Unread** badge next to the X logo counts unseen Following posts up to `100+`, excluding promoted posts. Open the badge menu to **Jump to next unread** or **Mark all as read**. |

On Following, **Jump to next unread** looks below your current position first. If all remaining unread posts are above you, it jumps back to the nearest one. Press **Esc** or scroll manually to stop. Posts you scroll past during a jump stay unread. Posts in view when you land count as read. When you scroll manually, posts count as read as soon as they enter the viewport.

**If Unread shows `?`**, the count stopped before it could finish. Open Better X from the browser toolbar, scroll to the bottom and select **Diagnostics** to the right of **Restore defaults** to see when and why it stopped. **No report yet** means no report is stored on this device. Use **Copy report** to copy the details or **Clear report** to remove them without changing your read position. The report survives a refresh or a closed tab until the next failure replaces it or you clear it.

Better X also cleans up the timeline header without any settings:

- The sticky header hides when you scroll down and reappears when you scroll up.
- When Following is the only tab left, it's centered and the pagination arrows are hidden.

### Left Navigation

- Show or hide Explore, Follow suggestions, Notifications, Chat / Messages, Calls, Grok, Premium, Money, Bookmarks, History, Communities, Lists, Creator Studio, Articles, Jobs, Profile, and More individually.
- **Notification dot only** replaces the unread number on the bell with a small dot.
- The sidebar shows icons only. Labels and the Post button appear when you hover over the sidebar or move keyboard focus into it.
- These settings also apply on post detail pages and in X's narrow sidebar layout, such as at 110% browser zoom.

### Right Sidebar

- Show or hide the search bar, What's happening, Who to follow, and the floating Grok and Chat buttons.
- The footer links (Terms, Privacy, Cookies, and so on) are always hidden.

### Post Cards

- Show or hide `@handles`, verified badges, affiliation badges, the **Ask Grok** button, and the **Share** button. These settings also apply to quoted posts.

### General

- The master switch pauses all changes and keeps your preferences.
- Settings sync across devices through `chrome.storage.sync`.
- **Restore defaults** resets everything to the defaults below.

<details>
<summary><b>Default settings</b></summary>

| Area | Hidden by default | Visible by default |
| --- | --- | --- |
| Home Timeline | For You, post composer | Custom lists, Following dropdown, Manage timelines |
| Left Navigation | Explore, Follow suggestions, Grok, Premium, Communities, Articles, Jobs | Notifications, Chat / Messages, Calls, Money, Bookmarks, History, Lists, Creator Studio, Profile, More |
| Right Sidebar | Search bar, What's happening, Who to follow, Grok button, Chat button | None |
| Post Cards | `@handle`, verified badge, affiliation badge, Ask Grok | Share |
| Optional | | Unread count and Notification dot only are **off** |

Navigation items added in future releases start visible, and upgrades keep your existing choices.

</details>

## Installation

### Chrome Web Store (recommended)

Install Better X from the [Chrome Web Store](https://chromewebstore.google.com/detail/better-x-control-panel-fo/libefbadfaooliicphbjhapddegkkejd). It works in Chrome and other Chromium browsers that support Chrome Web Store extensions, such as Edge, Brave, and Arc.

### From source

1. Clone the repository.

   ```bash
   git clone https://github.com/caiwenshuo/Better-X.git
   ```

2. Open `chrome://extensions/` and turn on **Developer mode**.
3. Click **Load unpacked** and select the `Better-X` folder.
4. Open [x.com/home](https://x.com/home), then click the Better X toolbar icon to adjust your settings.

## Privacy

Better X doesn't collect or transmit any personal data.

- **Permissions.** The extension requests only `storage`, and its content scripts run only on `x.com` and `twitter.com`.
- **Stored data.** Your preferences are stored in Chrome sync storage. If you turn on **Unread count**, Better X also stores a read-position marker and up to 200 post IDs on your device.
- **Unread diagnostics.** Only the most recent failure report is kept on your device. It includes the time, extension version, timeline type, reason, counts and summaries of up to eight page responses. Page markers use temporary sequence numbers. Reports exclude post IDs, text, account details, URLs and headers. Better X never uploads them.
- **Network.** If you turn on **Unread count**, Better X may request additional pages of your Following timeline **directly from X** to find your last read position. It processes these responses in memory and doesn't save or send them anywhere else.

For details, see [PRIVACY.md](PRIVACY.md).

## Contributing

Bug reports and pull requests are welcome. X changes its markup often, so reports that a feature stopped working are especially useful.

### Reporting a bug

[Open an issue](https://github.com/caiwenshuo/Better-X/issues) and include:

- Your Better X version from `chrome://extensions/`, your browser, and your browser zoom level.
- The page where the problem happens, such as Home, a post, or a profile.
- A screenshot, and the relevant elements from DevTools if you can.

### Development setup

You only need Chrome. There's no build step, so you edit the source files and reload the extension.

1. Load the repository as an unpacked extension as described in [From source](#from-source).
2. After you change code, click **Reload** for Better X on `chrome://extensions/`, **then refresh your X tabs**. If you only reopen the popup, the old content scripts keep running.

### How it works

```text
manifest.json               MV3 manifest with storage permission and x.com / twitter.com matches
scripts/timeline-bridge.js  Runs in the page's MAIN world at document_start and captures the Following request for Unread count
scripts/settings.js         Settings model, defaults, normalization, and X element selectors
scripts/content.js          Applies visibility rules, switches timelines, and handles header and sidebar behavior
scripts/unread.js           Tracks the unread boundary, enforces the 100-post limit, and renders the badge
styles/content.css          Styles applied before first paint so hidden content doesn't flash
popup.html, scripts/popup.js, styles/popup.css   Settings popup
docs/                       README images (not shipped in the extension package)
tests/                      HTML fixtures and Playwright regression scripts
```

Better X saves settings under a single `betterXSettings` key in `chrome.storage.sync`. Content scripts listen for storage changes, so open tabs update without a reload.

### Guidelines

- **Selectors.** Add X element selectors to `scripts/settings.js`. Provide both a `data-testid` selector and an `href` or structural fallback when possible, so a single X change doesn't break a feature.
- **Setting IDs.** Keep existing setting IDs. For example, `messages` still backs **Chat / Messages** so upgrades keep users' settings.
- **New settings.** Add a default to `DEFAULT_SETTINGS` and handle the setting in the normalization logic.
- **New files.** Add new shipped files to the list in `scripts/package.sh`. The script includes only the files listed there.
- **UI text.** Write popup labels in English and name the element a toggle controls.
- **Tests.** When you fix a regression, add a matching fixture scenario to `tests/`.

### Running tests

The tests are [Playwright CLI](https://github.com/microsoft/playwright-cli) scripts that run against local HTML fixtures. The fixtures simulate X's markup and load the real content scripts.

```bash
# 1. Serve the repository root.
python3 -m http.server 8765

# 2. In another terminal, open a fixture page.
npx --package @playwright/cli playwright-cli open http://localhost:8765/tests/x-web-fixture.html

# 3. Run one or more test scripts. Each script prints the checks that passed or throws an error.
npx --package @playwright/cli playwright-cli run-code --filename tests/x-web-compatibility.js
npx --package @playwright/cli playwright-cli run-code --filename tests/unread-diagnostics.js
npx --package @playwright/cli playwright-cli run-code --filename tests/unread-jump.js
npx --package @playwright/cli playwright-cli run-code --filename tests/unread-zoom-layout.js
npx --package @playwright/cli playwright-cli run-code --filename tests/timeline-scroll-controls.js
npx --package @playwright/cli playwright-cli run-code --filename tests/timeline-tab-switching.js

# 4. Close the browser.
npx --package @playwright/cli playwright-cli close
```

Fixtures can't reproduce every X change, so also check your change on [x.com](https://x.com) before you open a PR.

### Packaging

```bash
./scripts/package.sh
```

This writes `dist/better-x-v<version>.zip` using the version in `manifest.json`. The archive is ready to upload to the Chrome Web Store.

## Support

Better X is built and maintained by [@masoncaiws](https://x.com/masoncaiws). If it makes X better for you, please consider [leaving a review](https://chromewebstore.google.com/detail/better-x-control-panel-fo/libefbadfaooliicphbjhapddegkkejd) or starring the repository.

Better X isn't affiliated with or endorsed by X Corp.

## License

Better X is released under the [MIT License](LICENSE).
