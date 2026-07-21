(function initializeControlPanel() {
  "use strict";

  const settingsModel = globalThis.BetterXSettings;
  if (!settingsModel) {
    console.error("[Better X] Settings model is unavailable.");
    return;
  }

  const STYLE_ID = "better-x-styles";
  const HIDDEN_TIMELINE_CLASS = "better-x-hidden-timeline";
  const HIDDEN_RIGHT_CLASS = "better-x-hidden-right";
  const SETTINGS_READY_CLASS = "better-x-settings-ready";
  const ENABLED_CLASS = "better-x-enabled";
  const SIDEBAR_READY_CLASS = "better-x-sidebar-ready";
  const HIDE_SIDEBAR_CLASS = "better-x-hide-sidebar";
  const HIDE_GROK_DRAWER_CLASS = "better-x-hide-grok-drawer";
  const HIDE_CHAT_DRAWER_CLASS = "better-x-hide-chat-drawer";
  const BANNER_SELECTOR = '[role="banner"]';
  const BANNER_NAVIGATION_SELECTOR = `${BANNER_SELECTOR} nav[role="navigation"]`;
  const COMPOSE_BUTTON_SELECTOR = `${BANNER_SELECTOR} [data-testid="SideNav_NewTweet_Button"]`;
  const ACCOUNT_SWITCHER_SELECTOR = `${BANNER_SELECTOR} [data-testid="SideNav_AccountSwitcher_Button"]`;

  let settings = settingsModel.normalizeSettings(settingsModel.DEFAULT_SETTINGS);
  let observer = null;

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
    const selectors = settingsModel.NAV_ITEMS
      .filter((item) => hiddenIds.has(item.id))
      .flatMap((item) => item.selectors)
      .map((selector) => `${BANNER_NAVIGATION_SELECTOR} > ${selector}`);

    const navigationRule = selectors.length > 0
      ? `${selectors.join(",\n")} {\n  display: none !important;\n}`
      : "";

    const navigationLabelSelectors = ["a", "button"]
      .map((entry) => `${BANNER_NAVIGATION_SELECTOR} > ${entry} > div > div:last-child`);
    const expandedBannerSelectors = [
      `${BANNER_SELECTOR}:hover`,
      `${BANNER_SELECTOR}:has(:focus-visible)`
    ];
    const visibleNavigationLabelSelectors = expandedBannerSelectors
      .flatMap((expandedBanner) => ["a", "button"].map((entry) => (
        `${expandedBanner} nav[role="navigation"] > ${entry} > div > div:last-child`
      )));
    const visibleComposeButtonSelectors = expandedBannerSelectors
      .map((expandedBanner) => `${expandedBanner} [data-testid="SideNav_NewTweet_Button"]`);

    return [
      navigationRule,
      // Intent：X 主导航入口的第一列是图标、最后一列是文字。默认统一收起所有文字，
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
      `.${HIDDEN_TIMELINE_CLASS},\n.${HIDDEN_RIGHT_CLASS} {\n  display: none !important;\n}`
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
      HIDE_GROK_DRAWER_CLASS,
      settings.enabled && hiddenRightIds.has("grokDrawer")
    );
    document.documentElement.classList.toggle(
      HIDE_CHAT_DRAWER_CLASS,
      settings.enabled && hiddenRightIds.has("chatDrawer")
    );
  }

  function findHomeTimelineTabs() {
    if (location.pathname !== "/home") {
      return [];
    }

    const main = document.querySelector("main");
    if (!main) {
      return [];
    }

    const tabLists = main.querySelectorAll('[role="tablist"]');
    for (const tabList of tabLists) {
      const tabs = Array.from(tabList.querySelectorAll('[role="tab"]'))
        .filter((tab) => tab.closest('[role="tablist"]') === tabList);

      // Intent：X 主页的首个标签为算法时间轴，第二个标签为关注时间轴。
      // 仅处理至少有两个真正 tab 的列表，可避开发帖工具栏等同样使用 navigation 的区域。
      if (tabs.length >= 2) {
        return tabs;
      }
    }

    return [];
  }

  function removeTimelineOverrides() {
    document.querySelectorAll(`.${HIDDEN_TIMELINE_CLASS}`).forEach((element) => {
      element.classList.remove(HIDDEN_TIMELINE_CLASS);
    });
  }

  function applyTimelineSetting() {
    removeTimelineOverrides();
    if (!settings.hideForYouTimeline) {
      return;
    }

    const tabs = findHomeTimelineTabs();
    if (tabs.length < 2) {
      return;
    }

    const forYouTab = tabs[0];
    const followingTab = tabs[1];

    // 如果用户当前停留在“为你推荐”，先切换到“正在关注”，再隐藏入口。
    // 这里依靠标签顺序与 aria-selected，不依赖中英文文案。
    if (forYouTab.getAttribute("aria-selected") === "true") {
      followingTab.click();
    }

    // Intent：X 为每个 tab 额外包了一层 role="presentation"，该包装层自身参与 flex 分栏。
    // 只隐藏内层 tab 会留下左半栏占位，使“正在关注”仍停在右半区；隐藏单一 tab 的包装层后，
    // 剩余包装层会自动占满 tablist，从而让“正在关注”在整条时间轴顶部真正居中。
    const presentation = forYouTab.closest('[role="presentation"]');
    const presentationTabs = presentation?.querySelectorAll('[role="tab"]') || [];
    const hiddenTarget = presentation
      && presentation.parentElement?.getAttribute("role") === "tablist"
      && presentationTabs.length === 1
      ? presentation
      : forYouTab;
    hiddenTarget.classList.add(HIDDEN_TIMELINE_CLASS);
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
    const styleElement = getOrCreateStyleElement();
    if (!settings.enabled) {
      // Intent：总开关关闭时完整撤销插件施加的 CSS 和 class，同时保留用户的各项子设置，
      // 以便重新开启后原样恢复。已经发生的页面导航（例如切换到“正在关注”）不主动回滚。
      styleElement.textContent = "";
      removeTimelineOverrides();
      removeRightOverrides();
      document.documentElement.classList.remove(SIDEBAR_READY_CLASS);
      document.documentElement.classList.add(SETTINGS_READY_CLASS);
      return;
    }

    styleElement.textContent = buildNavigationCss();
    applyTimelineSetting();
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
