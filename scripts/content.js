(function initializeControlPanel() {
  "use strict";

  const settingsModel = globalThis.BetterXSettings;
  if (!settingsModel) {
    console.error("[Better X] Settings model is unavailable.");
    return;
  }

  const STYLE_ID = "better-x-styles";
  const HIDDEN_TIMELINE_CLASS = "better-x-hidden-timeline";
  const HIDDEN_FOLLOWING_DROPDOWN_ATTRIBUTE = "data-better-x-hide-following-dropdown";
  const HOME_TIMELINE_NAVIGATION_ATTRIBUTE = "data-better-x-home-timeline-navigation";
  const HIDDEN_COMPOSER_CLASS = "better-x-hidden-composer";
  const HIDDEN_TIMELINE_MANAGE_CLASS = "better-x-hidden-timeline-manage";
  const HIDDEN_RIGHT_CLASS = "better-x-hidden-right";
  const AUTO_HIDE_HEADER_CLASS = "better-x-auto-hide-header";
  const HIDDEN_HEADER_CLASS = "better-x-auto-hide-header-hidden";
  const HEADER_NAVIGATION_ATTRIBUTE = "data-better-x-header-navigation";
  const CENTERED_TABS_LAYOUT_CLASS = "better-x-centered-tabs-layout";
  const CENTERED_TABS_AREA_CLASS = "better-x-centered-tabs-area";
  const CENTERED_TABS_ACTION_CLASS = "better-x-centered-tabs-action";
  const SETTINGS_READY_CLASS = "better-x-settings-ready";
  const ENABLED_CLASS = "better-x-enabled";
  const SIDEBAR_READY_CLASS = "better-x-sidebar-ready";
  const HIDE_SIDEBAR_CLASS = "better-x-hide-sidebar";
  const HIDE_GROK_DRAWER_CLASS = "better-x-hide-grok-drawer";
  const HIDE_CHAT_DRAWER_CLASS = "better-x-hide-chat-drawer";
  const HIDE_VERIFIED_BADGE_CLASS = "better-x-hide-verified-badge";
  const HIDE_AFFILIATION_BADGE_CLASS = "better-x-hide-affiliation-badge";
  const HIDE_POST_GROK_BUTTON_CLASS = "better-x-hide-post-grok-button";
  const HIDE_POST_ID_CLASS = "better-x-hide-post-id";
  const HIDE_POST_SHARE_BUTTON_CLASS = "better-x-hide-post-share-button";
  const NOTIFICATION_DOT_ONLY_CLASS = "better-x-notification-dot-only";
  const BANNER_SELECTOR = '[role="banner"]';
  const BANNER_NAVIGATION_SELECTOR = `${BANNER_SELECTOR} nav[role="navigation"]`;
  const MAIN_NAVIGATION_SELECTOR = `:is(${BANNER_NAVIGATION_SELECTOR}, ${settingsModel.WEB_NAVIGATION_SELECTOR})`;
  const COMPOSE_BUTTON_SELECTOR = `${BANNER_SELECTOR} [data-testid="SideNav_NewTweet_Button"]`;
  const ACCOUNT_SWITCHER_SELECTOR = `${BANNER_SELECTOR} [data-testid="SideNav_AccountSwitcher_Button"]`;
  const SCROLL_DIRECTION_THRESHOLD = 12;
  const PAGE_TOP_THRESHOLD = 4;
  const followingDropdownAttributes = new Map();

  let settings = settingsModel.normalizeSettings(settingsModel.DEFAULT_SETTINGS);
  let observer = null;
  let timelineTabsResizeObserver = null;
  let observedTimelineTabList = null;
  let scrollListenerStarted = false;
  let lastScrollPosition = Math.max(0, window.scrollY);
  let accumulatedScrollDistance = 0;
  let lastScrollDirection = 0;
  let shouldHideTimelineHeader = false;
  let ignoreTimelineNavigationScroll = false;
  let lastSelectedHomeTabIndex = -1;
  let lastKnownPathname = location.pathname;

  function getOrCreateStyleElement() {
    let styleElement = document.getElementById(STYLE_ID);
    if (styleElement) {
      return styleElement;
    }

    styleElement = document.createElement("style");
    styleElement.id = STYLE_ID;
    // Intent：在 document_start 阶段尽早挂载样式，减少 X 完成渲染后再隐藏元素造成的闪烁。
    (document.head || document.documentElement).append(styleElement);
    return styleElement;
  }

  function buildNavigationCss() {
    const hiddenIds = new Set(settings.hiddenNavItems);
    // Intent：X 会随可用高度（包括浏览器缩放）把入口在主侧栏和 More 之间移动。
    // 持续挂载 CSS，而不根据初始化时是否存在入口决定是否隐藏，确保之后插入的入口也立即受控。
    // 选择器仅作用于主导航的直接子项，保留 More 菜单中的访问路径，也避免误隐藏正文中的同名链接。
    const selectors = settingsModel.NAV_ITEMS
      .filter((item) => hiddenIds.has(item.id))
      .flatMap((item) => item.selectors)
      .map((selector) => `${MAIN_NAVIGATION_SELECTOR} > ${selector}`);

    const navigationRule = selectors.length > 0
      ? `${selectors.join(",\n")} {\n  display: none !important;\n}`
      : "";

    const navigationLabelSelectors = ["a", "button"]
      .map((entry) => `${BANNER_NAVIGATION_SELECTOR} > ${entry} > div > div:last-child:not(:first-child)`);
    const expandedBannerSelectors = [
      `${BANNER_SELECTOR}:hover`,
      `${BANNER_SELECTOR}:has(:focus-visible)`
    ];
    const visibleNavigationLabelSelectors = expandedBannerSelectors
      .flatMap((expandedBanner) => ["a", "button"].map((entry) => (
        `${expandedBanner} nav[role="navigation"] > ${entry} > div > div:last-child:not(:first-child)`
      )));
    const visibleComposeButtonSelectors = expandedBannerSelectors
      .map((expandedBanner) => `${expandedBanner} [data-testid="SideNav_NewTweet_Button"]`);

    return [
      navigationRule,
      // Intent：X 主导航入口在宽侧栏时第一列是图标、最后一列是文字；浏览器缩放或窄视口下 X 会移除文字列，
      // 仅保留单个图标子节点。限定 :not(:first-child) 只收起真正的文字，避免窄侧栏下误隐藏图标。
      // 鼠标进入整个左栏或键盘的可见焦点位于其中时统一恢复，避免逐项悬停造成宽度反复跳动。
      // 不能使用 :focus-within：鼠标点击 Tab 后普通焦点会一直保留，导致鼠标离开后标签仍无法收起。
      `${navigationLabelSelectors.join(",\n")} {\n  display: none !important;\n}`,
      `${visibleNavigationLabelSelectors.join(",\n")} {\n  display: block !important;\n}`,
      // Intent：发帖按钮必须保留原生布局尺寸，仅做视觉与交互隐藏。
      // 使用 display:none 会让 X 误判左栏多出一行空间，动态插入“创作者工作室”，
      // 同时按钮从 0×0 恢复时可能丢失文字布局；visibility 可同时规避这两个问题。
      `${COMPOSE_BUTTON_SELECTOR} {\n  visibility: hidden !important;\n  opacity: 0 !important;\n  pointer-events: none !important;\n}`,
      `${visibleComposeButtonSelectors.join(",\n")} {\n  visibility: visible !important;\n  opacity: 1 !important;\n  pointer-events: auto !important;\n}`,
      // Intent：左下角账号切换按钮只保留最后一个省略号分支，并复用导航图标的 1.75rem 宽度与 12px padding。
      // 这样按钮中心与左侧 Tab 图标中心一致，同时仍保留完整的账号菜单点击能力。
      `${ACCOUNT_SWITCHER_SELECTOR} {\n  box-sizing: border-box !important;\n  width: calc(1.75rem + 24px) !important;\n  height: calc(1.75rem + 24px) !important;\n  flex: 0 0 calc(1.75rem + 24px) !important;\n  align-items: center !important;\n  justify-content: center !important;\n  padding: 12px !important;\n}`,
      `${ACCOUNT_SWITCHER_SELECTOR} > div:not(:last-child) {\n  display: none !important;\n}`,
      `${ACCOUNT_SWITCHER_SELECTOR} > div:last-child {\n  display: flex !important;\n  width: 100% !important;\n  height: 100% !important;\n  flex: 1 1 auto !important;\n  align-items: center !important;\n  justify-content: center !important;\n}`,
      // Intent：仅移动 X 自身的 sticky 时间轴栏，不改变其文档流高度，避免帖子列表在显隐时上下跳动。
      // 基础 class 始终保留，隐藏修饰 class 只控制目标状态，因此上滑恢复时也能播放平滑过渡。
      `.${AUTO_HIDE_HEADER_CLASS} {\n  transition: transform 180ms ease, opacity 120ms ease !important;\n  will-change: transform, opacity;\n}`,
      `.${AUTO_HIDE_HEADER_CLASS}.${HIDDEN_HEADER_CLASS} {\n  transform: translateY(calc(-100% - 1px)) !important;\n  opacity: 0 !important;\n  pointer-events: none !important;\n}`,
      // Intent：切换时间轴时 X 会先恢复滚动位置再回到顶部。这属于导航，而非用户向下阅读；
      // 切换期间直接保持顶部栏显示，避免先收起再带动画滑回，造成整个 Tab 栏上下跳动。
      `.${AUTO_HIDE_HEADER_CLASS}[${HEADER_NAVIGATION_ATTRIBUTE}] {\n  transition: none !important;\n  transform: none !important;\n  opacity: 1 !important;\n  pointer-events: auto !important;\n}`,
      // Intent：X 默认把 Tab 与右侧“管理时间线”按钮做成两个并排 flex 区域，导致剩余单一 Tab
      // 只在扣除按钮后的空间内居中。改为重叠 grid 后，Tab 横跨整条 bar，操作按钮仍叠放在最右侧。
      `.${CENTERED_TABS_LAYOUT_CLASS} {\n  display: grid !important;\n  grid-template-columns: minmax(0, 1fr) auto !important;\n}`,
      `.${CENTERED_TABS_AREA_CLASS} {\n  grid-column: 1 / -1 !important;\n  grid-row: 1 !important;\n  width: 100% !important;\n  min-width: 0 !important;\n  z-index: 0 !important;\n}`,
      // X 的 nav 默认按原 flex 剩余空间固化宽度；外层扩展后必须让 nav 一起填满，
      // 否则 tablist 仍会保留扣除“+”按钮后的旧宽度。
      `.${CENTERED_TABS_AREA_CLASS} > nav[role="navigation"] {\n  width: 100% !important;\n  flex: 1 1 auto !important;\n}`,
      // Intent：仅剩“正在关注”一个 Tab 时，X 的 ScrollSnap 左右翻页按钮已经没有用途，
      // 但其原生 hover 样式仍会显示禁用的圆形箭头。仅在单 Tab 居中布局生效时移除两个包装层，
      // 防止用户把“上一个”误认为页面返回按钮；恢复多个 Tab 时会随布局 class 一起自动还原。
      `.${CENTERED_TABS_AREA_CLASS} [data-testid="ScrollSnap-prevButtonWrapper"],\n.${CENTERED_TABS_AREA_CLASS} [data-testid="ScrollSnap-nextButtonWrapper"] {\n  display: none !important;\n}`,
      // Intent：X 在 hover 时可能错误地重新启用左箭头，因此不能只依赖 disabled。
      // 当实际内容没有超出可视宽度时，整个导航都不需要翻页；有溢出时再尊重原生按钮边界状态。
      `[${HOME_TIMELINE_NAVIGATION_ATTRIBUTE}="fit"] [data-testid="ScrollSnap-prevButtonWrapper"],\n[${HOME_TIMELINE_NAVIGATION_ATTRIBUTE}="fit"] [data-testid="ScrollSnap-nextButtonWrapper"] {\n  display: none !important;\n}`,
      // 此规则独立于居中布局，并限定在已确认的主页导航内，避免影响发帖工具栏等 ScrollSnap。
      `[${HOME_TIMELINE_NAVIGATION_ATTRIBUTE}] [data-testid="ScrollSnap-prevButtonWrapper"]:has(:disabled, [aria-disabled="true"]),\n[${HOME_TIMELINE_NAVIGATION_ATTRIBUTE}] [data-testid="ScrollSnap-nextButtonWrapper"]:has(:disabled, [aria-disabled="true"]) {\n  display: none !important;\n}`,
      `.${CENTERED_TABS_ACTION_CLASS} {\n  position: relative !important;\n  grid-column: 2 !important;\n  grid-row: 1 !important;\n  justify-self: end !important;\n  z-index: 1 !important;\n}`,
      // Intent：X 在 hover 时会重写 Following 的 className；使用插件独立的 data 属性标记，
      // 避免隐藏状态被覆盖后箭头重新出现。只隐藏标签内的下拉图标，保留标题文字与选中下划线。
      `[${HIDDEN_FOLLOWING_DROPDOWN_ATTRIBUTE}] svg {\n  display: none !important;\n}`,
      `[${HIDDEN_FOLLOWING_DROPDOWN_ATTRIBUTE}][aria-selected="true"] {\n  cursor: default !important;\n}`,
      `@media (prefers-reduced-motion: reduce) {\n  .${AUTO_HIDE_HEADER_CLASS} {\n    transition: none !important;\n  }\n}`,
      `.${HIDDEN_TIMELINE_CLASS},\n.${HIDDEN_COMPOSER_CLASS},\n.${HIDDEN_TIMELINE_MANAGE_CLASS},\n.${HIDDEN_RIGHT_CLASS} {\n  display: none !important;\n}`
    ].filter(Boolean).join("\n");
  }

  function updatePersistentRightStateClasses() {
    const hiddenRightIds = new Set(settings.hiddenRightItems);
    const hideEntireSidebar = settings.enabled
      && ["searchBox", "whatsHappening", "whoToFollow"]
        .every((settingId) => hiddenRightIds.has(settingId));

    // Intent：这些状态 class 与具体 DOM 是否已经出现无关。
    // 即使 X 在设置读取完成后才异步创建右栏或悬浮按钮，manifest 静态 CSS 仍会在首次绘制前命中。
    document.documentElement.classList.toggle(ENABLED_CLASS, settings.enabled);
    document.documentElement.classList.toggle(HIDE_SIDEBAR_CLASS, hideEntireSidebar);
    document.documentElement.classList.toggle(
      "better-x-hide-right-search",
      settings.enabled && hiddenRightIds.has("searchBox")
    );
    document.documentElement.classList.toggle(
      "better-x-hide-right-trends",
      settings.enabled && hiddenRightIds.has("whatsHappening")
    );
    document.documentElement.classList.toggle(
      "better-x-hide-right-suggestions",
      settings.enabled && hiddenRightIds.has("whoToFollow")
    );
    document.documentElement.classList.toggle(
      HIDE_GROK_DRAWER_CLASS,
      settings.enabled && hiddenRightIds.has("grokDrawer")
    );
    document.documentElement.classList.toggle(
      HIDE_CHAT_DRAWER_CLASS,
      settings.enabled && hiddenRightIds.has("chatDrawer")
    );
  }

  function updatePersistentPostStateClasses() {
    const hiddenPostIds = new Set(settings.hiddenPostItems);

    // Intent：在 html 上维护持久状态 class，后续由静态 CSS 自动命中 X 异步插入的新推文。
    // 这样无需逐张卡片打 class，也不会因为无限滚动复用 DOM 而短暂恢复已隐藏的标志或按钮。
    document.documentElement.classList.toggle(
      HIDE_VERIFIED_BADGE_CLASS,
      settings.enabled && hiddenPostIds.has("verifiedBadge")
    );
    document.documentElement.classList.toggle(
      HIDE_AFFILIATION_BADGE_CLASS,
      settings.enabled && hiddenPostIds.has("affiliationBadge")
    );
    document.documentElement.classList.toggle(
      HIDE_POST_GROK_BUTTON_CLASS,
      settings.enabled && hiddenPostIds.has("grokButton")
    );
    document.documentElement.classList.toggle(
      HIDE_POST_ID_CLASS,
      settings.enabled && hiddenPostIds.has("accountId")
    );
    document.documentElement.classList.toggle(
      HIDE_POST_SHARE_BUTTON_CLASS,
      settings.enabled && hiddenPostIds.has("shareButton")
    );
    document.documentElement.classList.toggle(
      NOTIFICATION_DOT_ONLY_CLASS,
      settings.enabled && settings.notificationDotOnly
    );
  }

  function findHomeTimeline() {
    if (location.pathname !== "/home") {
      return null;
    }

    let legacyTimeline = null;
    const tabLists = document.querySelectorAll('main [role="tablist"]');
    for (const tabList of tabLists) {
      const tabs = Array.from(tabList.querySelectorAll('[role="tab"]'))
        .filter((tab) => tab.closest('[role="tablist"]') === tabList);

      // 新版原生标签提供固定的时间线标识。按标识定位，避免改序或原生取消固定后误隐藏关注或清单。
      const forYouTab = tabs.find((tab) => tab.dataset.pinnedTimeline === "for-you");
      const followingTab = tabs.find((tab) => tab.dataset.pinnedTimeline === "following");
      if (forYouTab || followingTab) {
        const customTabs = tabs.filter((tab) => tab !== forYouTab && tab !== followingTab);
        return { tabList, tabs, forYouTab, followingTab, customTabs };
      }

      // 旧版主页的首个标签为 For You，第二个标签为 Following，后面是固定的自定义列表。
      if (!legacyTimeline && tabs.length >= 2) {
        legacyTimeline = { tabList, tabs, forYouTab: tabs[0], followingTab: tabs[1], customTabs: tabs.slice(2) };
      }
    }

    return legacyTimeline;
  }

  function findHomeTimelineHeader(tabList = findHomeTimeline()?.tabList) {
    const main = tabList?.closest("main");
    if (!tabList || !main) {
      return null;
    }

    // Intent：X 没有为主页吸顶栏提供稳定的 data-testid，且 Tab 到 sticky 外层之间会随版本变化增加包装层。
    // 从已经确认的主页 tablist 向上寻找首个 sticky/fixed 祖先，可精确覆盖“正在关注”和右侧操作按钮整条栏，
    // 同时避免依赖本地化文案或固定的祖先层数。
    let current = tabList.parentElement;
    while (current && current !== main) {
      const position = getComputedStyle(current).position;
      if (position === "sticky" || position === "fixed") {
        return current;
      }
      current = current.parentElement;
    }

    return null;
  }

  function removeTimelineHeaderOverrides(exceptElement = null) {
    document.querySelectorAll(`.${AUTO_HIDE_HEADER_CLASS}, .${HIDDEN_HEADER_CLASS}, [${HEADER_NAVIGATION_ATTRIBUTE}]`)
      .forEach((element) => {
        if (element === exceptElement) {
          return;
        }
        element.classList.remove(AUTO_HIDE_HEADER_CLASS, HIDDEN_HEADER_CLASS);
        element.removeAttribute(HEADER_NAVIGATION_ATTRIBUTE);
      });
  }

  function resetTimelineHeaderScrollState() {
    lastScrollPosition = Math.max(0, window.scrollY);
    accumulatedScrollDistance = 0;
    lastScrollDirection = 0;
    shouldHideTimelineHeader = false;
  }

  function applyTimelineHeaderState() {
    if (location.pathname !== lastKnownPathname) {
      // Intent：X 使用单页路由。离开主页再返回时应从“显示”状态重新开始，
      // 不能沿用上一次浏览主页时的隐藏状态，否则新页面可能在用户尚未滚动时就缺少吸顶栏。
      lastKnownPathname = location.pathname;
      ignoreTimelineNavigationScroll = false;
      lastSelectedHomeTabIndex = -1;
      resetTimelineHeaderScrollState();
    }

    if (!settings.enabled || location.pathname !== "/home") {
      ignoreTimelineNavigationScroll = false;
      lastSelectedHomeTabIndex = -1;
      removeTimelineHeaderOverrides();
      return;
    }

    const timeline = findHomeTimeline();
    const selectedIndex = timeline?.tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true") ?? -1;
    if (selectedIndex !== -1) {
      // 也覆盖键盘选择、X 自身切换和隐藏当前列表后的自动切回，不只依赖鼠标点击。
      if (lastSelectedHomeTabIndex !== -1 && selectedIndex !== lastSelectedHomeTabIndex) {
        beginTimelineTabNavigation();
      }
      lastSelectedHomeTabIndex = selectedIndex;
    }

    const header = findHomeTimelineHeader(timeline?.tabList);
    removeTimelineHeaderOverrides(header);
    if (!header) {
      return;
    }

    header.classList.add(AUTO_HIDE_HEADER_CLASS);
    header.toggleAttribute(HEADER_NAVIGATION_ATTRIBUTE, ignoreTimelineNavigationScroll);
    header.classList.toggle(HIDDEN_HEADER_CLASS, shouldHideTimelineHeader && !ignoreTimelineNavigationScroll);
  }

  function beginTimelineTabNavigation() {
    ignoreTimelineNavigationScroll = true;
    resetTimelineHeaderScrollState();
    const header = findHomeTimelineHeader();
    header?.classList.add(AUTO_HIDE_HEADER_CLASS);
    header?.classList.remove(HIDDEN_HEADER_CLASS);
    header?.setAttribute(HEADER_NAVIGATION_ATTRIBUTE, "");
  }

  function handleTimelineTabNavigation(event) {
    if (!settings.enabled || location.pathname !== "/home") {
      return;
    }
    const tab = event.target instanceof Element ? event.target.closest('[role="tab"]') : null;
    if (!tab || !findHomeTimeline()?.tabs.includes(tab)) {
      return;
    }
    const navigationKey = event.type === "keydown"
      && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key);
    if (event.type === "keydown" && !navigationKey && !["Enter", " "].includes(event.key)) {
      return;
    }
    if (navigationKey || tab.getAttribute("aria-selected") !== "true") {
      // 在 X 的点击/焦点默认行为之前进入导航状态，防止 aria-selected 更新前的滚动先触发隐藏。
      beginTimelineTabNavigation();
    }
  }

  function handleTimelineUserScrollIntent(event) {
    if (!ignoreTimelineNavigationScroll || !settings.enabled || location.pathname !== "/home") {
      return;
    }
    if (event.type === "keydown") {
      const scrollKeys = ["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "];
      const control = event.target instanceof Element
        && event.target.closest('input, textarea, select, [contenteditable="true"], [role="tab"], [role="menu"]');
      if (event.defaultPrevented || !scrollKeys.includes(event.key) || control) {
        return;
      }
    }
    // Intent：不使用固定超时猜测 X 的恢复耗时；等到真实滚轮、触摸移动或页面滚动按键后，
    // 才恢复向下收起/向上显示。此前所有程序滚动只更新基线，不播放顶部栏动画。
    ignoreTimelineNavigationScroll = false;
    // 被动滚轮事件到达时，合成线程可能已更新 scrollY；保留此前程序滚动的基线，
    // 否则把当前值重新作为起点，会吞掉用户切换时间轴后的第一次滚动。
    applyTimelineHeaderState();
  }

  function handleTimelineScroll() {
    const currentScrollPosition = Math.max(0, window.scrollY);

    if (!settings.enabled || location.pathname !== "/home") {
      resetTimelineHeaderScrollState();
      applyTimelineHeaderState();
      return;
    }

    if (ignoreTimelineNavigationScroll) {
      resetTimelineHeaderScrollState();
      return;
    }

    if (currentScrollPosition <= PAGE_TOP_THRESHOLD) {
      const wasHidden = shouldHideTimelineHeader;
      resetTimelineHeaderScrollState();
      if (wasHidden) {
        applyTimelineHeaderState();
      }
      return;
    }

    const delta = currentScrollPosition - lastScrollPosition;
    lastScrollPosition = currentScrollPosition;
    if (Math.abs(delta) < 1) {
      return;
    }

    const direction = delta > 0 ? 1 : -1;
    if (direction !== lastScrollDirection) {
      lastScrollDirection = direction;
      accumulatedScrollDistance = 0;
    }
    accumulatedScrollDistance += Math.abs(delta);

    // Intent：触控板和惯性滚动会产生细小的反向抖动。累计越过阈值后才切换状态，
    // 既能让上滑及时恢复吸顶栏，也避免用户阅读时栏位在相邻帧反复闪动。
    if (accumulatedScrollDistance < SCROLL_DIRECTION_THRESHOLD) {
      return;
    }

    const nextHiddenState = direction > 0;
    accumulatedScrollDistance = 0;
    if (nextHiddenState !== shouldHideTimelineHeader) {
      shouldHideTimelineHeader = nextHiddenState;
      applyTimelineHeaderState();
    }
  }

  function removeTimelineOverrides() {
    document.querySelectorAll(`.${HIDDEN_TIMELINE_CLASS}`).forEach((element) => {
      element.classList.remove(HIDDEN_TIMELINE_CLASS);
    });
    document.querySelectorAll(`[${HOME_TIMELINE_NAVIGATION_ATTRIBUTE}]`).forEach((element) => {
      element.removeAttribute(HOME_TIMELINE_NAVIGATION_ATTRIBUTE);
    });
  }

  function removeTimelineCenteringOverrides() {
    document.querySelectorAll([
      `.${CENTERED_TABS_LAYOUT_CLASS}`,
      `.${CENTERED_TABS_AREA_CLASS}`,
      `.${CENTERED_TABS_ACTION_CLASS}`
    ].join(",")).forEach((element) => {
      element.classList.remove(
        CENTERED_TABS_LAYOUT_CLASS,
        CENTERED_TABS_AREA_CLASS,
        CENTERED_TABS_ACTION_CLASS
      );
    });
  }

  function findHomeTimelineHeaderLayout(tabList) {
    if (tabList?.querySelector("[data-pinned-timeline]")) {
      // 新版滚动容器本身就是 tablist，管理按钮是同一行上的直属兄弟节点。
      const layout = tabList.parentElement;
      const actionArea = layout?.querySelector(':scope > button[data-slot="xds-button"]:has(svg[data-icon="icon-plus"])');
      return actionArea
        ? { layout, tabArea: tabList, actionArea }
        : null;
    }

    const navigation = tabList?.closest('nav[role="navigation"]');
    const tabArea = navigation?.parentElement;
    const layout = tabArea?.parentElement;
    const actionArea = tabArea?.nextElementSibling;
    const isExpectedLayout = layout
      && tabArea
      && actionArea
      && tabArea.parentElement === layout
      && actionArea.parentElement === layout
      && tabArea.contains(tabList)
      && Boolean(actionArea.querySelector("button"))
      && !actionArea.querySelector('[role="tab"]');

    if (!isExpectedLayout) {
      return null;
    }

    return { layout, tabArea, actionArea };
  }

  function applyFullWidthTimelineTabLayout(tabList) {
    const headerLayout = findHomeTimelineHeaderLayout(tabList);
    if (!headerLayout) {
      return;
    }

    const { layout, tabArea, actionArea } = headerLayout;
    layout.classList.add(CENTERED_TABS_LAYOUT_CLASS);
    tabArea.classList.add(CENTERED_TABS_AREA_CLASS);
    actionArea.classList.add(CENTERED_TABS_ACTION_CLASS);
  }

  function removeTimelineManageButtonOverrides() {
    document.querySelectorAll(`.${HIDDEN_TIMELINE_MANAGE_CLASS}`).forEach((element) => {
      element.classList.remove(HIDDEN_TIMELINE_MANAGE_CLASS);
    });
  }

  function applyTimelineManageButtonSetting() {
    removeTimelineManageButtonOverrides();
    if (!settings.hideTimelineManageButton) {
      return;
    }

    const tabList = findHomeTimeline()?.tabList;
    const actionArea = findHomeTimelineHeaderLayout(tabList)?.actionArea;

    // Intent：管理时间线按钮没有稳定的 data-testid，且 tooltip 文案会随语言变化。
    // 通过已确认的主页 tablist 定位同一行、紧邻 Tab 区域且只包含操作按钮的兄弟区域，
    // 可以完整移除按钮占位，同时避免误伤帖子菜单或其他页面的“+”按钮。
    actionArea?.classList.add(HIDDEN_TIMELINE_MANAGE_CLASS);
  }

  function updateTimelineScrollButtonState(tabList) {
    const navigation = tabList?.closest('nav[role="navigation"]');
    if (!navigation) {
      return;
    }

    const viewport = tabList.closest('[data-testid="ScrollSnap-SwipeableList"]') || tabList;
    // Intent：隐藏 For You 后，X 缓存的滚动状态仍可能认为左侧存在内容，即使 scrollLeft 为 0。
    // 直接比较浏览器实际的内容/可视宽度，允许 1px 缩放舍入误差，防止无溢出时 hover 重新显示箭头。
    const contentFits = viewport.clientWidth > 0 && tabList.scrollWidth <= viewport.clientWidth + 1;
    navigation.setAttribute(HOME_TIMELINE_NAVIGATION_ATTRIBUTE, contentFits ? "fit" : "overflow");
  }

  function observeTimelineTabSize(tabList) {
    if (observedTimelineTabList === tabList) {
      return;
    }

    timelineTabsResizeObserver?.disconnect();
    observedTimelineTabList = tabList;
    if (!tabList) {
      return;
    }

    // Intent：窗口缩放、侧栏变化和顶部布局调整可能在没有新增节点时改变可视宽度。
    // 只观察主页标签栏及其视口，避免为尺寸变化重新扫描整页；离开主页或暂停插件时会断开。
    timelineTabsResizeObserver ||= new ResizeObserver(() => {
      if (settings.enabled && location.pathname === "/home" && observedTimelineTabList?.isConnected) {
        updateTimelineScrollButtonState(observedTimelineTabList);
      }
    });
    timelineTabsResizeObserver.observe(tabList);
    const viewport = tabList.closest('[data-testid="ScrollSnap-SwipeableList"]');
    if (viewport && viewport !== tabList) {
      timelineTabsResizeObserver.observe(viewport);
    }
  }

  function applyTimelineSetting() {
    removeTimelineOverrides();
    removeTimelineCenteringOverrides();
    const timeline = findHomeTimeline();
    if (!timeline) {
      observeTimelineTabSize(null);
      return;
    }

    const { tabList, tabs, forYouTab, followingTab, customTabs } = timeline;
    observeTimelineTabSize(tabList);
    if (!followingTab || (!settings.hideForYouTimeline && !settings.hideCustomListTimelines)) {
      updateTimelineScrollButtonState(tabList);
      return;
    }

    const hiddenTabs = [
      ...(settings.hideForYouTimeline && forYouTab ? [forYouTab] : []),
      ...(settings.hideCustomListTimelines ? customTabs : [])
    ];

    // Intent：隐藏当前选中的列表时先返回 Following，避免页面停留在没有可见选中入口的时间轴。
    // 只检查本次要隐藏的 Tab；仅隐藏列表时，正在浏览的 For You 不会被切走。
    if (hiddenTabs.some((tab) => tab.getAttribute("aria-selected") === "true")) {
      followingTab.click();
    }

    // Intent：X 为每个 tab 额外包了一层 role="presentation"，该包装层自身参与 flex 分栏。
    // 必须连同只包含该 Tab 的包装层一起隐藏，才能移除所有自定义列表留下的空白分栏。
    hiddenTabs.forEach((tab) => {
      const presentation = tab.closest('[role="presentation"]');
      const presentationTabs = presentation?.querySelectorAll('[role="tab"]') || [];
      const hiddenTarget = presentation
        && presentation.parentElement?.getAttribute("role") === "tablist"
        && presentationTabs.length === 1
        ? presentation
        : tab;
      hiddenTarget.classList.add(HIDDEN_TIMELINE_CLASS);
    });

    // Intent：只有剩下 Following 一个 Tab 时才居中并收起翻页箭头；仍有可见自定义列表时，
    // 保留 X 原生横向滚动和翻页能力，避免隐藏 For You 后列表多于一屏却无法切换。
    if (tabs.length - hiddenTabs.length === 1) {
      applyFullWidthTimelineTabLayout(tabList);
    }
    updateTimelineScrollButtonState(tabList);
  }

  function removeFollowingDropdownOverrides() {
    followingDropdownAttributes.forEach((attributes, tab) => {
      tab.removeAttribute(HIDDEN_FOLLOWING_DROPDOWN_ATTRIBUTE);
      attributes.forEach((value, name) => {
        if (value === null) {
          tab.removeAttribute(name);
        } else {
          tab.setAttribute(name, value);
        }
      });
    });
    followingDropdownAttributes.clear();
  }

  function applyFollowingDropdownSetting() {
    removeFollowingDropdownOverrides();
    if (!settings.hideFollowingDropdown) {
      return;
    }

    const followingTab = findHomeTimeline()?.followingTab;
    if (!followingTab) {
      return;
    }

    // Intent：设置可能从另一个弹窗/设备同步过来，此时排序菜单仍然展开。
    // 仅在 Following 自己声明展开时，让该菜单走原生 Escape 关闭流程，避免隐藏箭头后遗留浮层。
    const wasExpanded = followingTab.getAttribute("aria-expanded") === "true";
    if (wasExpanded) {
      document.querySelector('[role="menu"]')?.dispatchEvent(new KeyboardEvent("keydown", {
        key: "Escape",
        code: "Escape",
        bubbles: true,
        cancelable: true
      }));
    }

    // Intent：X 的 Following 本身既是时间轴 Tab，也是排序菜单的触发器，并没有独立的箭头按钮。
    // 隐藏下拉时仍保留 Tab 的角色、焦点与切换能力，只撤下菜单的 ARIA 提示；恢复显示、关闭插件或
    // 离开主页时按原值还原，避免辅助技术仍把已经屏蔽的排序入口读作可展开菜单。
    const attributes = new Map(["aria-haspopup", "aria-expanded"]
      .map((name) => [name, name === "aria-expanded" && wasExpanded
        ? "false"
        : followingTab.getAttribute(name)]));
    followingDropdownAttributes.set(followingTab, attributes);
    followingTab.setAttribute(HIDDEN_FOLLOWING_DROPDOWN_ATTRIBUTE, "");
    for (const name of attributes.keys()) {
      followingTab.removeAttribute(name);
    }
  }

  function handleFollowingDropdownInteraction(event) {
    if (!settings.enabled || !settings.hideFollowingDropdown || location.pathname !== "/home") {
      return;
    }

    const tab = event.target instanceof Element
      ? event.target.closest('[role="tab"]')
      : null;
    if (!tab || tab.getAttribute("aria-selected") !== "true" || tab !== findHomeTimeline()?.followingTab) {
      return;
    }
    if (event.type === "keydown" && !["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) {
      return;
    }

    // Intent：只隐藏 SVG 仍然能通过点击标题或键盘打开排序菜单。
    // 在 X 的事件处理之前拦截已经选中的 Following；未选中时正常放行，保证手动切换以及
    // 隐藏 For You/自定义列表时的自动切回都能继续工作。Tab、左右方向键等焦点导航也保留。
    event.preventDefault();
    event.stopPropagation();
  }

  function findHomeTimelineComposer() {
    if (location.pathname !== "/home") {
      return null;
    }

    // 新版首页可能先渲染发帖卡片，再加载时间线标签。直接识别页头以便在这段时间也能隐藏卡片。
    const timelineHeader = document.querySelector("main header.x-page-header-surface") || findHomeTimelineHeader();
    const timelineContainer = timelineHeader?.parentElement;
    // 新版发帖卡片的拖放区是吸顶栏的同级节点。限定这一层，避免把弹窗或帖子回复框一起隐藏。
    const composerCard = timelineContainer?.querySelector(
      ':scope > [data-media-upload-dropzone]:has(> form textarea)'
    );
    if (composerCard) {
      return composerCard;
    }

    const textarea = timelineContainer?.querySelector('[data-testid^="tweetTextarea_"]');
    if (!timelineHeader || !timelineContainer || !textarea) {
      return null;
    }

    // Intent：X 没有给主页发帖卡片的完整外层提供稳定 data-testid，但它与吸顶 Tab 栏共享同一个直属容器。
    // 从稳定的 tweetTextarea 向上走到这个共同容器的直接子元素，可一次隐藏头像、输入区、工具栏、发帖按钮和边框，
    // 同时不会把后续帖子列表纳入目标，也不依赖“有什么新鲜事”这类本地化文案或固定祖先层数。
    let composer = textarea;
    while (composer.parentElement && composer.parentElement !== timelineContainer) {
      composer = composer.parentElement;
    }

    const isCompleteComposer = composer.parentElement === timelineContainer
      && Boolean(composer.querySelector('[data-testid="toolBar"]'))
      && Boolean(composer.querySelector('[data-testid="tweetButtonInline"]'))
      && !composer.querySelector('article, [data-testid="cellInnerDiv"]');
    return isCompleteComposer ? composer : null;
  }

  function removeComposerOverrides() {
    document.querySelectorAll(`.${HIDDEN_COMPOSER_CLASS}`).forEach((element) => {
      element.classList.remove(HIDDEN_COMPOSER_CLASS);
    });
  }

  function applyComposerSetting() {
    removeComposerOverrides();
    if (!settings.hideTimelineComposer) {
      return;
    }

    findHomeTimelineComposer()?.classList.add(HIDDEN_COMPOSER_CLASS);
  }

  function removeRightOverrides() {
    document.querySelectorAll(`.${HIDDEN_RIGHT_CLASS}`).forEach((element) => {
      element.classList.remove(HIDDEN_RIGHT_CLASS);
    });
  }

  function findRoundedCardContainer(element, boundary, fallbackLevels) {
    if (!element) {
      return null;
    }

    let fallback = element;
    for (let level = 0; level < fallbackLevels && fallback.parentElement; level += 1) {
      fallback = fallback.parentElement;
    }

    // Intent：X 把 border-radius 和边框放在 section/aside 外层，而且两类卡片的嵌套层数不同。
    // 向上查找真正带圆角边框的视觉容器，可以在隐藏内容的同时移除空白边框，并降低 DOM 层级变化的影响。
    let current = element.parentElement;
    while (current && current !== boundary) {
      const style = getComputedStyle(current);
      const hasVisibleBorder = Number.parseFloat(style.borderTopWidth) > 0;
      const hasRoundedCorners = Number.parseFloat(style.borderTopLeftRadius) > 0;
      if (hasVisibleBorder && hasRoundedCorners) {
        return current;
      }
      current = current.parentElement;
    }

    return fallback;
  }

  function findRightFooterContainer(sidebar) {
    // 页脚 aria-label 会随语言变化，因此用服务条款的稳定 URL 定位整组页脚链接。
    const termsLink = sidebar?.querySelector('nav a[href$="/tos"]');
    const footerNavigation = termsLink?.closest("nav");
    return footerNavigation?.parentElement || footerNavigation || null;
  }

  function findEmptyFooterSeparator(footerContainer) {
    const candidate = footerContainer?.previousElementSibling;
    if (!candidate) {
      return null;
    }

    // Intent：X 会在页脚前插入广告/分隔占位，加载中包含一个骨架 div，完成后表现为搜索框下的一条横线。
    // 骨架子节点本身不算真实内容；仅当存在文字、交互控件或已知卡片标记时才保留，避免误伤有效内容。
    const hasText = candidate.textContent.trim().length > 0;
    const hasRealContent = Boolean(candidate.querySelector([
      "a",
      "button",
      "input",
      '[data-testid="trend"]',
      '[data-testid="UserCell"]',
      '[role="region"]',
      '[role="complementary"]'
    ].join(",")));
    return hasText || hasRealContent ? null : candidate;
  }

  function findRightSearchElements(sidebar) {
    const searchForm = sidebar?.querySelector('form[role="search"]');
    if (!searchForm) {
      return [];
    }

    // Intent：X 的搜索表单嵌在 fixed/sticky 吸顶容器中，并用紧邻的空 div 保留同等高度。
    // 两者必须同时隐藏，否则输入框虽然消失，右栏顶部仍会留下约 53px 的空白占位。
    let searchContainer = searchForm;
    while (searchContainer && searchContainer !== sidebar) {
      const position = getComputedStyle(searchContainer).position;
      if (position === "fixed" || position === "sticky") {
        break;
      }
      searchContainer = searchContainer.parentElement;
    }

    if (!searchContainer || searchContainer === sidebar) {
      // 如果 X 以后移除吸顶外层，至少隐藏表单本身，保证开关仍有基本效果。
      return [searchForm];
    }

    const elements = [searchContainer];
    const placeholder = searchContainer.nextElementSibling;
    if (placeholder) {
      const searchHeight = searchContainer.getBoundingClientRect().height;
      const placeholderHeight = placeholder.getBoundingClientRect().height;
      const placeholderHasContent = placeholder.textContent.trim().length > 0
        || Boolean(placeholder.querySelector("a, button, input, form, section, aside"));

      // 仅移除无内容且与搜索容器等高的相邻元素，避免 DOM 更新后误伤真正的右栏卡片。
      if (!placeholderHasContent && Math.abs(searchHeight - placeholderHeight) < 2) {
        elements.push(placeholder);
      }
    }

    return elements;
  }

  function findRightElements(settingId) {
    const sidebar = document.querySelector('[data-testid="sidebarColumn"]');

    switch (settingId) {
      case "searchBox":
        return findRightSearchElements(sidebar);
      case "whatsHappening": {
        // Intent：从稳定的 trend 单元向上找到整张趋势卡片，避免依赖“有什么新鲜事”的本地化文案。
        const trend = sidebar?.querySelector('[data-testid="trend"]');
        const region = trend?.closest('section[role="region"]');
        return [findRoundedCardContainer(region, sidebar, 1)].filter(Boolean);
      }
      case "whoToFollow": {
        // UserCell 在时间轴里也可能出现，因此必须限定在 sidebarColumn 内，避免隐藏正文中的账号推荐。
        const userCell = sidebar?.querySelector('[data-testid="UserCell"]');
        const recommendations = userCell?.closest('aside[role="complementary"]');
        return [findRoundedCardContainer(recommendations, sidebar, 2)].filter(Boolean);
      }
      case "grokDrawer":
        return [document.querySelector('[data-testid="GrokDrawer"]')].filter(Boolean);
      case "chatDrawer":
        // DMDrawer 是旧版 X 的兼容选择器，当前界面使用 chat-drawer-root。
        return [document.querySelector('[data-testid="chat-drawer-root"], [data-testid="DMDrawer"]')]
          .filter(Boolean);
      default:
        return [];
    }
  }

  function applyRightSettings() {
    removeRightOverrides();

    settings.hiddenRightItems.forEach((settingId) => {
      findRightElements(settingId).forEach((element) => {
        element.classList.add(HIDDEN_RIGHT_CLASS);
      });
    });

    // 右栏页脚属于固定干扰项，按产品约定始终隐藏，不在设置弹窗中暴露开关。
    const sidebar = document.querySelector('[data-testid="sidebarColumn"]');
    const footerContainer = findRightFooterContainer(sidebar);
    findEmptyFooterSeparator(footerContainer)?.classList.add(HIDDEN_RIGHT_CLASS);
    footerContainer?.classList.add(HIDDEN_RIGHT_CLASS);

    if (sidebar) {
      document.documentElement.classList.add(SIDEBAR_READY_CLASS);
    }
  }

  function applySettings() {
    if (!document.documentElement) {
      return;
    }

    updatePersistentRightStateClasses();
    updatePersistentPostStateClasses();
    const styleElement = getOrCreateStyleElement();
    if (!settings.enabled) {
      // Intent：总开关关闭时完整撤销插件施加的 CSS 和 class，同时保留用户的各项子设置，
      // 以便重新开启后原样恢复。已经发生的页面导航（例如切换到“正在关注”）不主动回滚。
      styleElement.textContent = "";
      removeTimelineOverrides();
      removeTimelineCenteringOverrides();
      observeTimelineTabSize(null);
      removeFollowingDropdownOverrides();
      removeComposerOverrides();
      removeTimelineManageButtonOverrides();
      removeRightOverrides();
      resetTimelineHeaderScrollState();
      ignoreTimelineNavigationScroll = false;
      lastSelectedHomeTabIndex = -1;
      removeTimelineHeaderOverrides();
      document.documentElement.classList.remove(SIDEBAR_READY_CLASS);
      document.documentElement.classList.add(SETTINGS_READY_CLASS);
      return;
    }

    styleElement.textContent = buildNavigationCss();
    applyTimelineSetting();
    applyFollowingDropdownSetting();
    applyComposerSetting();
    applyTimelineManageButtonSetting();
    applyTimelineHeaderState();
    applyRightSettings();
    // 必须最后解除 manifest 首帧保护，确保同一任务中已经先写入永久隐藏状态和具体元素 class。
    document.documentElement.classList.add(SETTINGS_READY_CLASS);
  }

  function scheduleUpdate() {
    if (!settings.enabled) {
      return;
    }

    // MutationObserver 本身已经会批量处理同一轮 DOM 变化；直接执行可确保在浏览器绘制前完成隐藏，避免 loading 骨架闪现一帧。
    applyTimelineSetting();
    applyFollowingDropdownSetting();
    applyComposerSetting();
    applyTimelineManageButtonSetting();
    applyTimelineHeaderState();
    applyRightSettings();
  }

  function startObserver() {
    if (observer || !document.documentElement) {
      return;
    }

    // X 是单页应用，导航和时间轴会在不刷新页面的情况下反复重建。
    // 监听新增节点并合并到下一帧处理，既保证新元素立即套用设置，也避免每次 DOM 变化都重复扫描。
    observer = new MutationObserver(scheduleUpdate);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      // Intent：只关注时间轴选中状态，避免监听我们自己添加的 class 而形成重复更新。
      attributeFilter: ["aria-selected"]
    });

    ["pointerdown", "click", "keydown"].forEach((type) => {
      document.addEventListener(type, handleTimelineTabNavigation, { capture: true });
      document.addEventListener(type, handleFollowingDropdownInteraction, { capture: true });
    });

    if (!scrollListenerStarted) {
      // passive 监听不会阻塞 X 的滚动主线程；处理函数只在越过方向阈值时修改 DOM class。
      window.addEventListener("scroll", handleTimelineScroll, { passive: true });
      window.addEventListener("wheel", handleTimelineUserScrollIntent, { passive: true, capture: true });
      window.addEventListener("touchmove", handleTimelineUserScrollIntent, { passive: true, capture: true });
      window.addEventListener("keydown", handleTimelineUserScrollIntent);
      scrollListenerStarted = true;
    }
  }

  function handleStorageChange(changes, areaName) {
    if (areaName !== "sync" || !changes[settingsModel.STORAGE_KEY]) {
      return;
    }

    settings = settingsModel.normalizeSettings(changes[settingsModel.STORAGE_KEY].newValue);
    applySettings();
  }

  function initialize() {
    if (!document.documentElement) {
      document.addEventListener("readystatechange", initialize, { once: true });
      return;
    }

    // 先安装首帧保护样式，再异步读取用户设置，避免 X 在 storage 回调前抢先绘制右栏 loading 状态。
    getOrCreateStyleElement().textContent = buildNavigationCss();

    chrome.storage.sync.get(
      { [settingsModel.STORAGE_KEY]: settingsModel.DEFAULT_SETTINGS },
      (result) => {
        settings = settingsModel.normalizeSettings(result[settingsModel.STORAGE_KEY]);
        applySettings();
        startObserver();
      }
    );

    chrome.storage.onChanged.addListener(handleStorageChange);
  }

  initialize();
})();
