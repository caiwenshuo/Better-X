# Better X - Control Panel for Twitter

[简体中文](README.zh-CN.md)

A lightweight Chrome Manifest V3 extension that reduces distractions on the web version of X.

[View the source on GitHub](https://github.com/caiwenshuo/Better-X)

## Features in v0.18.24

- Supports the redesigned X Home timeline, sidebar, and post components, and restores the unread count on Following. Your left navigation settings also apply when you open a post.
- Use the master switch to pause or resume all page adjustments while keeping your individual preferences.
- Hide the For You timeline and switch to Following automatically when needed.
- **Custom lists** under **Home Timeline** controls pinned custom list tabs independently of **For You**. Hiding the active list switches you to Following. Turning the setting back on restores the list tabs.
- **Following dropdown** controls the arrow and sorting menu on the Following tab. Turn it off to keep both hidden even on hover. You can still switch to Following from another timeline.
- When Following is the only visible tab, its title is centered across the full tab bar regardless of the space reserved for the **Manage timelines** button.
- When Following is the only visible tab, the left and right pagination arrows are hidden so they cannot be mistaken for back buttons on hover.
- With custom lists visible, the pagination arrows appear only when the tabs overflow. Better X recalculates the layout on resize and keeps the arrows hidden when all tabs fit, even if X enables them on hover.
- Hide the Home timeline composer, including the avatar, input field, toolbar, and Post button.
- Show or hide the **Manage timelines** (+) button independently of Following tab alignment and header scrolling.
- **Unread count** displays a muted gray count badge labeled **Unread** next to the X logo. When the sidebar enters its narrow layout, such as at 110% browser zoom or on a smaller viewport, the badge stacks below the logo and moves the navigation down to keep the icons and feed clear. The wider layout restores the badge to its original position. On first use, the 101st post sets a local boundary that yields up to 100 unread posts. After that, the counter shows the exact count when it finds the previous read boundary and shows `100+` when it reaches 100 posts before finding it. Each post is marked as read as soon as it enters the viewport. The count updates immediately and progress is saved locally. Use **Mark all as read** from the badge menu to clear the count.
- Returning to Home from a post restores the last unread count even if X rebuilds the sidebar account area later.
- Turning off **Unread count** or disabling Better X stops the timeline bridge from parsing responses or fetching more pages. The bridge keeps only the Following request template, which contains no response data. Updates to the unread badge are excluded from page-wide rescans to keep Home responsive.
- Enable **Unread count** on an open X tab to initialize the counter from the saved Following request template without reloading or getting stuck on the `…` placeholder.
- The unread counter maps repost wrapper IDs to the original post IDs shown on the page. Each post is counted as read only when it enters the viewport.
- The unread counter excludes `promoted-tweet` entries from timeline responses, including ads removed by an ad blocker before rendering.
- The sticky Home timeline header hides as you scroll down and reappears as you scroll up or return to the top.
- When switching between Following and a custom list, the header stays visible while X restores the saved scroll position. Automatic hiding resumes the next time you scroll.
- Show or hide Explore, Follow suggestions, Notifications, Chat / Messages, Calls, Grok, Premium, Money, Bookmarks, History, Communities, Lists, Creator Studio, Articles, Jobs, Profile, and More independently in the left navigation.
- **Notification dot only**, under **Notifications** in **Left Navigation**, is off by default. When enabled, it replaces the unread number on the bell with a small dot that uses X's theme colors and outline.
- Calls, Money, History, and Creator Studio have individual toggles that work when X moves an item from **More** into the main navigation after a zoom or window height change. The same destinations remain available in **More**.
- By default, the left navigation shows icons and hides the Post button. Hovering over the sidebar or moving keyboard focus into it reveals the labels and Post button. Zooming into X's narrow sidebar layout keeps the navigation icons visible.
- The account area at the lower left shows the account menu's ellipsis, centered with the navigation icons.
- All left navigation settings scroll with the extension popup as one list.
- Each toggle shows its setting name in a compact row.
- The extension interface is in English.
- **Post Cards** controls whether account handles (such as `@dhh`), verification badges, organization affiliation badges, the Ask Grok button, and the Share button appear. These settings also apply to supported elements in quoted posts.
- The extension icon uses two adhesive bandages crossed into an X on a black rounded square. Gray and white layers, center pads, and perforations stay recognizable at Chrome toolbar sizes.
- **Contact the Developer** at the bottom of the popup opens the developer's X profile, `@masoncaiws`. **Source code on GitHub** below it opens the project repository.
- Hide the search bar, What's happening, Who to follow, and the floating Grok and Chat buttons independently.
- The right sidebar's Terms, Privacy, Cookies, and Accessibility links and their empty space are hidden by default.
- Right sidebar settings take effect before the sidebar first appears, preventing placeholders for hidden sections from flashing during a page load.
- Settings use `chrome.storage.sync` to sync across devices signed in to the same Chrome account.
- Setting changes take effect immediately on X tabs that are already open.
- The visibility toggles use the names of the elements they control. On shows the element, and off hides it.

Better X hides For You, the Home composer, all five right sidebar and floating controls, and account handles, verification badges, affiliation badges, and Ask Grok on post cards by default. Custom lists, the Following dropdown, Manage timelines, and Share are visible. Unread count and Notification dot only are off.

The left navigation hides Explore, Follow suggestions, Grok, Premium, Communities, Articles, and Jobs. Notifications, Chat / Messages, Calls, Money, Bookmarks, History, Lists, Creator Studio, Profile, and More are visible. New navigation items start visible, and upgrades preserve your saved navigation choices. A fresh install and **Restore defaults** both use these settings.

## Install locally

1. Open `chrome://extensions/`.
2. Turn on **Developer mode** in the top right.
3. Click **Load unpacked**.
4. Select the `Better-X` project folder.
5. Open or refresh `https://x.com/home`, then click the extension icon in the Chrome toolbar to adjust your settings.

After changing the extension code, click **Reload** for Better X on `chrome://extensions/`, then refresh any open X tabs. This loads the updated content scripts along with the popup.

## Project structure

```text
manifest.json              Chrome extension manifest
popup.html                 Settings popup
scripts/settings.js        Settings model, defaults, and X element selectors
scripts/timeline-bridge.js Captures Following pagination in the X page and requests more pages as needed
scripts/content.js         Page visibility and timeline switching logic
scripts/unread.js          Unread boundary, 100-post limit, and Following badge
scripts/popup.js           Settings UI and storage logic
styles/content.css         Applies right sidebar visibility before the first render
styles/popup.css           Popup styles
images/                    Extension icons
```

## Permissions

Better X requests only the `storage` permission to save your preferences. Its content scripts run only on `x.com` and `twitter.com`. The extension collects and uploads no data.

## Package the extension

Run the packaging script from the project directory.

```bash
./scripts/package.sh
```

The archive is written to `dist/better-x-v0.18.24.zip`.
