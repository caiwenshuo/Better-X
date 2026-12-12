// 从本项目的本地 HTTP 页面运行：playwright-cli run-code --filename tests/x-web-compatibility.js
async (page) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  const fixture = new URL("/tests/x-web-fixture.html", page.url());
  await page.goto(fixture.href);
  await page.mouse.move(1160, 120);

  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const apply = (settings) => page.evaluate((patch) => applyFixtureSettings(patch), settings);
  const visible = async (selector, expected = true) => {
    assert(await page.locator(selector).isVisible() === expected, `${selector} 可见状态错误`);
  };
  const collapsedSidebar = [
    '#rail a[href="/explore"]', "#home-label", "#sidebar-avatar", "#sidebar-user", "#sidebar-compose-post"
  ];
  const navigateWithSidebar = (pathname) => page.evaluate((path) => {
    // X 保留左栏，但进入详情时会把品牌链接的外层由 div 换成 h1，返回列表时再换回来。
    const logo = document.getElementById("logo");
    const wrapper = document.createElement(path === "/home" ? "div" : "h1");
    logo.parentElement.replaceWith(wrapper);
    wrapper.append(logo);
    history.pushState({}, "", path);
  }, pathname);
  const following = page.locator('[data-pinned-timeline="following"]');
  const unread = page.locator(".better-x-unread-badge");
  const unreadCount = unread.locator(".better-x-unread-count");
  const waitForUnread = (count) => page.waitForFunction(
    (expected) => document.querySelector(".better-x-unread-count")?.textContent === expected,
    count,
    { timeout: 5000 }
  );

  assert(await following.getAttribute("aria-selected") === "true", "必须按新版标签标识从推荐切回关注");
  for (const selector of [
    '[data-pinned-timeline="for-you"]', '[data-pinned-timeline="following"] svg',
    "#composer", "#manage", "#search", "#suggestions", "#footer", "#chat-dock",
    "#handle", "#quote-handle", "#verified", "#affiliation", "#ask-grok",
    '[data-engagement-action="share"]', ...collapsedSidebar
  ]) await visible(selector, false);
  for (const selector of [
    "#custom-list", "#trends", "#grok-dock", "#timestamp", "#mention",
    '[data-engagement-action="bookmark"]', "#reply", "#sidebar-menu-icon"
  ]) await visible(selector);
  const dot = await page.locator("#bell-count").boundingBox();
  assert(dot.width === 7 && dot.height === 7, "通知设置应把原生数字角标缩成圆点");
  await page.locator("#rail").hover({ position: { x: 150, y: 30 } });
  await visible("#home-label");
  await visible("#sidebar-compose-post");

  await page.mouse.move(1160, 120);
  await navigateWithSidebar("/writer/status/120");
  for (const selector of collapsedSidebar) await visible(selector, false);
  await visible("#sidebar-menu-icon");
  const detailDot = await page.locator("#bell-count").boundingBox();
  assert(detailDot.width === 7 && detailDot.height === 7, "进入详情后仍应使用通知圆点");
  await page.locator("#rail").hover({ position: { x: 150, y: 30 } });
  await visible("#home-label");
  await visible("#sidebar-compose-post");
  await visible('#rail a[href="/explore"]', false);
  await page.mouse.move(1160, 120);
  await navigateWithSidebar("/home");
  for (const selector of collapsedSidebar) await visible(selector, false);

  await following.click();
  assert(await page.evaluate(() => sortMenuOpens === 0), "隐藏下拉后，点击关注标签不应打开排序菜单");
  await apply({ hideFollowingDropdown: false });
  await following.click();
  assert(await page.evaluate(() => sortMenuOpens === 1), "恢复下拉后应保留原生排序菜单交互");

  await page.locator("#custom-list").click();
  await apply({ hideCustomListTimelines: true, hideTimelineManageButton: false });
  assert(await following.getAttribute("aria-selected") === "true", "隐藏当前清单后应自动切回关注");
  await visible("#custom-list", false);
  await visible("#manage");
  const row = await page.locator("#home-row").boundingBox();
  const tab = await following.boundingBox();
  assert(Math.abs((row.x + row.width / 2) - (tab.x + tab.width / 2)) <= 1,
    "保留管理按钮时唯一的关注标签也应相对整条栏居中");

  await apply({ hiddenRightItems: ["whatsHappening", "grokDrawer"], hiddenNavItems: ["profile", "more"] });
  await visible("#search");
  await visible("#suggestions");
  await visible("#chat-dock");
  await visible("#trends", false);
  await visible("#grok-dock", false);
  await visible('#rail a[href="/writer"]', false);
  await visible('#rail nav button', false);
  await apply({ hiddenRightItems: ["searchBox", "whatsHappening", "whoToFollow"] });
  await visible("main + aside", false);
  await apply({ hiddenRightItems: [] });
  await visible("main + aside");
  await visible("#footer", false);

  // 新版 X 先绘制发帖区，再异步挂载标签栏。
  await apply({ hideTimelineComposer: false });
  const tabs = await page.locator("#home-row [role=tablist]").evaluateHandle((tabList) => {
    tabList.remove();
    return tabList;
  });
  await visible("#composer");
  await apply({ hideTimelineComposer: true });
  await visible("#composer", false);
  await tabs.evaluate((tabList) => document.querySelector("#home-row").prepend(tabList));
  await tabs.dispose();

  // 开启未读前已加载关注首屏。验证复用原请求、保留 Relay 变量并跟进真正的分页游标。
  assert(await page.evaluate(() => timelineRequests.length === 1 && timelinePages.length === 0),
    "未读关闭时仅记录模板，不解析或分页");
  await apply({ showUnreadCount: true });
  await waitForUnread("2");
  // 115 同时是首屏里的引用帖和后续时间轴条目。只有后者作为独立卡片可见时才算已读。
  await page.waitForFunction(() => readState.readPostIds.join(",") === "120");
  const timeline = await page.evaluate(() => ({
    requests: timelineRequests,
    pages: timelinePages.map((page) => page.entryIds)
  }));
  assert(JSON.stringify(timeline.requests.map((request) => request.cursor)) === '[null,null,"page-2"]',
    "未沿用新版关注流模板或未识别下一页游标");
  assert(timeline.requests.every((request) => request.enableRanking === false), "请求改变了原来的关注流排序");
  assert(JSON.stringify(timeline.pages) === '[["120","118"],["115","110"]]',
    "新版解析应使用转帖显示 ID，并排除广告与引用帖");
  assert(await unread.getAttribute("data-layout") === null, "宽侧栏应行内显示未读");
  await page.locator("#rail").evaluate((rail) => { rail.style.width = "72px"; });
  await page.waitForFunction(() => document.querySelector(".better-x-unread-badge")?.dataset.layout === "compact");
  const main = await page.locator("main").boundingBox();
  const badge = await unread.boundingBox();
  assert(badge.x + badge.width <= main.x, "窄侧栏未读徽标越过主栏");
  await page.locator("#repost").scrollIntoViewIfNeeded();
  await waitForUnread("1");
  await unread.click();
  await page.getByRole("menuitem", { name: "Mark all as read" }).click();
  await waitForUnread("0");
  assert(await page.evaluate(() => readState.lastReadId === "120"), "标记已读应保存最新的主帖 ID");

  await apply({ enabled: false });
  await visible(".better-x-unread-badge", false);
  for (const selector of [
    "#composer", "#manage", "#custom-list", "#footer", "#handle", "#affiliation",
    '[data-engagement-action="share"]', "#sidebar-avatar", "#sidebar-user", "#sidebar-compose-post"
  ]) await visible(selector);

  fixture.searchParams.set("unreadOnLoad", "1");
  await page.goto(fixture.href);
  await waitForUnread("2");
  assert(await page.evaluate(() => JSON.stringify(timelineRequests.map((request) => request.cursor))) === '[null,"page-2"]',
    "Relay 读取原响应时仍应捕获首屏，且无需重发首屏请求");
  await page.locator("#repost").scrollIntoViewIfNeeded();
  await waitForUnread("1");
  await page.locator("#legacy-post").scrollIntoViewIfNeeded();
  await waitForUnread("0");

  // 同一条原帖在两个串帖中重复出现，每条回复都应按自己的可见区域单独计数。
  await page.goto(fixture.href);
  await waitForUnread("2");
  await page.evaluate(() => {
    for (const reply of document.querySelectorAll("#repost, #legacy-post")) {
      const card = reply.parentElement;
      card.setAttribute("role", "article");
      const parent = card.cloneNode(false);
      parent.dataset.href = "/writer/status/120";
      parent.append(document.createElement("article"));
      card.before(parent);
    }
  });
  await page.locator("#repost").scrollIntoViewIfNeeded();
  await waitForUnread("1");
  await page.locator("#legacy-post").evaluate(async (reply) => {
    // 留出一帧让浏览器送出相交面积为零的通知。随后仅滚动，不修改 DOM 触发补扫。
    window.scrollBy(0, reply.getBoundingClientRect().top - innerHeight);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  assert(await page.locator("#legacy-post").evaluate((reply) => reply.getBoundingClientRect().top === innerHeight),
    "最后一条回复应恰好贴住视口下沿");
  assert(await unreadCount.textContent() === "1", "仅露出重复的原帖时回复仍应未读");
  await page.evaluate(() => window.scrollBy(0, 1));
  await waitForUnread("0");
  await page.waitForFunction(() => readState.readPostIds.join(",") === "120,118,115");

  // 另一个标签页读完最后一条时，本页应同步数字，随后再滚到同一条也不能重复扣减。
  await page.goto(fixture.href);
  await waitForUnread("2");
  await page.waitForFunction(() => readState.readPostIds.join(",") === "120");
  await page.evaluate(() => applyFixtureReadState({ ...readState, readPostIds: ["120", "118"] }));
  await waitForUnread("1");
  await page.locator("#repost").scrollIntoViewIfNeeded();
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert(await unreadCount.textContent() === "1", "已在其他标签页读过的帖子不能重复扣减");
  await page.evaluate(() => applyFixtureReadState({ ...readState, readPostIds: ["120", "118", "115"] }));
  await waitForUnread("0");

  // 在本页的延迟写入前收到另一页的记录，两页刚读过的内容都要保留。
  await page.goto(fixture.href);
  await waitForUnread("2");
  await page.waitForFunction(() => readState.readPostIds.join(",") === "120");
  await page.evaluate(() => {
    document.getElementById("repost").scrollIntoView({ block: "center" });
    document.dispatchEvent(new Event("visibilitychange"));
    applyFixtureReadState({ ...readState, readPostIds: ["120", "115"] });
  });
  await waitForUnread("0");
  await page.waitForFunction(() => readState.readPostIds.join(",") === "120,115,118");
  return {
    passed: [
      "新版首页开关与布局", "列表与详情间左栏一致", "左右侧栏与浮窗", "帖子及引用帖",
      "未读分页、扣减与窄侧栏", "重复原帖与视口边缘的回复", "跨标签页已读同步与合并", "暂停恢复原样"
    ]
  };
}
