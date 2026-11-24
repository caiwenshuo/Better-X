// Intent：覆盖浏览器缩放到 110% 等触发 X 窄侧栏模式时，未读控件跨出左栏压住时间轴、
// 以及单图标导航项被误隐藏的回归。
// 在 Playwright CLI 中打开本项目的本地 HTTP 页面后执行：
// playwright-cli run-code --filename tests/unread-zoom-layout.js
async (page) => {
  const fixture = new URL("/tests/content-fixture.html?scenario=exact&responsiveSidebar=1", page.url());
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto(fixture.href);

  const passed = [];
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };

  await page.waitForSelector(".better-x-unread-badge");
  await page.waitForFunction(() => {
    const count = document.querySelector(".better-x-unread-count");
    return count && count.textContent !== "…";
  });

  const measure = async () => page.evaluate(() => {
    const badge = document.querySelector(".better-x-unread-badge");
    const anchor = document.querySelector('[role="banner"] a[aria-label="X"]');
    const primary = document.querySelector('[data-testid="primaryColumn"]');
    const nav = document.querySelector('[role="banner"] nav[role="navigation"]');
    const homeIcon = document.getElementById("home-icon");
    const notificationsIcon = document.getElementById("notifications-icon");
    const moreIcon = document.getElementById("more-icon");
    const homeLabel = document.getElementById("home-label");
    return {
      layout: badge?.dataset.layout || "inline",
      compactClass: document.documentElement.classList.contains("better-x-unread-compact"),
      compactOffset: document.documentElement.style.getPropertyValue("--better-x-unread-compact-offset"),
      badge: badge?.getBoundingClientRect().toJSON() || null,
      anchor: anchor?.getBoundingClientRect().toJSON() || null,
      primary: primary?.getBoundingClientRect().toJSON() || null,
      nav: nav?.getBoundingClientRect().toJSON() || null,
      homeIconVisible: Boolean(homeIcon && homeIcon.getBoundingClientRect().width > 0),
      notificationsIconVisible: Boolean(notificationsIcon && notificationsIcon.getBoundingClientRect().width > 0),
      moreIconVisible: Boolean(moreIcon && moreIcon.getBoundingClientRect().width > 0),
      homeLabelVisible: Boolean(homeLabel && homeLabel.getBoundingClientRect().width > 0)
    };
  });

  // 1. 100% 宽侧栏：Unread 位于 Logo 右侧且不越过主时间轴左边框
  const wide = await measure();
  assert(wide.layout === "inline" && !wide.compactClass, "宽侧栏不应进入紧凑模式");
  assert(wide.badge.left >= wide.anchor.right + 7, "宽侧栏未读控件未位于 Logo 右侧");
  assert(wide.badge.right <= wide.primary.left - 7, "宽侧栏未读控件越过主时间轴左边界");
  assert(wide.homeIconVisible && wide.notificationsIconVisible && wide.moreIconVisible, "宽侧栏导航图标不可见");
  assert(!wide.homeLabelVisible, "宽侧栏默认应隐藏导航文字");
  passed.push("100% 宽侧栏：未读保持在 X Logo 右侧且导航文字默认收起");

  // 2. 110% 窄侧栏（88px）：自动切为双行紧凑态，居中于 Logo 下方，不遮挡时间轴和导航图标
  await page.evaluate(() => {
    globalThis.__setFixtureSidebarMode("compact");
    window.dispatchEvent(new Event("resize"));
  });
  await page.waitForFunction(() => document.querySelector(".better-x-unread-badge")?.dataset.layout === "compact");
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

  const compact = await measure();
  assert(compact.layout === "compact" && compact.compactClass, "窄侧栏未切为紧凑模式");
  assert(compact.badge.right <= compact.primary.left - 4,
    `窄侧栏未读控件越过主时间轴左边界：badge.right=${compact.badge.right}, primary.left=${compact.primary.left}`);
  const anchorCenter = compact.anchor.left + (compact.anchor.width / 2);
  const badgeCenter = compact.badge.left + (compact.badge.width / 2);
  assert(Math.abs(anchorCenter - badgeCenter) < 2,
    `紧凑态未读控件未相对 Logo 居中：anchorCenter=${anchorCenter}, badgeCenter=${badgeCenter}`);
  assert(compact.badge.top >= compact.anchor.bottom + 3, "紧凑态未读控件与 Logo 重叠");
  assert(compact.nav.top >= compact.badge.bottom + 2,
    `紧凑态导航列表未下移避让未读控件：nav.top=${compact.nav.top}, badge.bottom=${compact.badge.bottom}`);
  assert(compact.homeIconVisible && compact.notificationsIconVisible && compact.moreIconVisible,
    "窄侧栏下单子节点导航图标被误隐藏");

  // 点击打开未读菜单，验证菜单左对齐且不超出屏幕左边界
  await page.locator(".better-x-unread-badge").click();
  await page.waitForSelector(".better-x-unread-menu");
  const menuRect = await page.evaluate(() => document.querySelector(".better-x-unread-menu").getBoundingClientRect().toJSON());
  assert(menuRect.left >= 8, `紧凑态菜单超出屏幕左边界：left=${menuRect.left}`);
  assert(Math.abs(menuRect.left - Math.max(8, compact.badge.left)) < 2, "紧凑态菜单未左对齐未读控件");
  await page.keyboard.press("Escape");
  passed.push("110% 窄侧栏（88px）：未读切为紧凑居中布局、导航图标完整保留且菜单对齐正确");

  // 3. 极窄侧栏（68px）：仍完整留在左栏内
  await page.evaluate(() => {
    globalThis.__setFixtureSidebarMode("ultra-compact");
    window.dispatchEvent(new Event("resize"));
  });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const ultraCompact = await measure();
  assert(ultraCompact.layout === "compact", "极窄侧栏应保持紧凑模式");
  assert(ultraCompact.badge.left >= 4 && ultraCompact.badge.right <= ultraCompact.primary.left - 4,
    `极窄侧栏未读控件越界：left=${ultraCompact.badge.left}, right=${ultraCompact.badge.right}, primary.left=${ultraCompact.primary.left}`);
  assert(ultraCompact.nav.top >= ultraCompact.badge.bottom + 2, "极窄侧栏导航列表与未读控件重叠");
  passed.push("极窄侧栏（68px）：未读控件不越界且不遮挡导航");

  // 4. 恢复 100% 宽侧栏：自动还原横向模式与原生导航间距
  await page.evaluate(() => {
    globalThis.__setFixtureSidebarMode("wide");
    window.dispatchEvent(new Event("resize"));
  });
  await page.waitForFunction(() => !document.querySelector(".better-x-unread-badge")?.dataset.layout);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const restored = await measure();
  assert(restored.layout === "inline" && !restored.compactClass && !restored.compactOffset,
    "恢复宽侧栏后未清理紧凑态样式");
  assert(restored.badge.left >= restored.anchor.right + 7, "恢复宽侧栏后未回到 Logo 右侧");
  passed.push("切回 100% 宽侧栏：自动还原横向布局与导航间距");

  // 5. 紧凑态下离开主页或暂停插件时完整清理状态
  await page.evaluate(() => {
    globalThis.__setFixtureSidebarMode("compact");
    window.dispatchEvent(new Event("resize"));
  });
  await page.waitForFunction(() => document.documentElement.classList.contains("better-x-unread-compact"));
  await page.click("#fixture-open-post");
  await page.waitForFunction(() => !document.querySelector(".better-x-unread-badge"));
  const afterLeave = await page.evaluate(() => ({
    compactClass: document.documentElement.classList.contains("better-x-unread-compact"),
    compactOffset: document.documentElement.style.getPropertyValue("--better-x-unread-compact-offset")
  }));
  assert(!afterLeave.compactClass && !afterLeave.compactOffset, "离开主页后残留紧凑态 class 或 CSS 变量");
  passed.push("离开主页时完整清理紧凑态布局状态");

  return { passed };
}
