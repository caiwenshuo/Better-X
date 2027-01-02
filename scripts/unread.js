(function initializeUnreadCount() {
  "use strict";

  const settingsModel = globalThis.BetterXSettings;
  if (!settingsModel) {
    console.error("[Better X] Settings model is unavailable for unread counting.");
    return;
  }

  const READ_STATE_KEY = "betterXUnreadState";
  const UNREAD_LIMIT = 100;
  const PAGE_EVENT = "better-x:timeline-page";
  const ENABLE_EVENT = "better-x:timeline-capture-enable";
  const DISABLE_EVENT = "better-x:timeline-capture-disable";
  const START_EVENT = "better-x:timeline-start";
  const NEXT_EVENT = "better-x:timeline-request-next";
  const STOP_EVENT = "better-x:timeline-stop";
  const ERROR_EVENT = "better-x:timeline-error";
  const STYLE_ID = "better-x-unread-styles";
  const BADGE_CLASS = "better-x-unread-badge";
  const BADGE_LABEL_CLASS = "better-x-unread-label";
  const BADGE_COUNT_CLASS = "better-x-unread-count";
  const COMPACT_LAYOUT_CLASS = "better-x-unread-compact";
  const COMPACT_NAV_OFFSET_VAR = "--better-x-unread-compact-offset";
  const INLINE_BADGE_GAP = 8;
  const COMPACT_BADGE_GAP = 4;
  const COMPACT_LAYOUT_HYSTERESIS = 8;
  const MENU_ID = "better-x-unread-menu";
  const MENU_CLASS = "better-x-unread-menu";
  const MENU_OPTION_CLASS = "better-x-unread-menu-option";
  const JUMP_STEP_MS = 60;
  const JUMP_GAP_MS = 300;
  const JUMP_STALL_MS = 5000;
  const JUMP_TIMEOUT_MS = 30000;
  const SIDEBAR_SELECTOR = `:is([role="banner"], ${settingsModel.WEB_RAIL_SELECTOR})`;
  const TIMELINE_POST_SELECTOR = settingsModel.TIMELINE_POST_SELECTOR;
  const NEXT_PAGE_DELAY = 180;
  const MAX_STORED_READ_IDS = 200;
  const MAX_DIAGNOSTIC_PAGES = 8;
  const REQUEST_FAILURES = ["http_error", "network_error", "invalid_json", "response_error"];

  let settings = settingsModel.normalizeSettings(settingsModel.DEFAULT_SETTINGS);
  let lastReadId = null;
  let readPostIds = new Set();
  const visiblePostIds = new Set();
  let settingsReady = false;
  let readStateReady = false;
  let observer = null;
  let tweetVisibilityObserver = null;
  let layoutResizeObserver = null;
  let observedBanner = null;
  let observedPrimaryColumn = null;
  let pendingInitialPage = null;
  let session = null;
  let nextPageTimer = null;
  let persistReadStateTimer = null;
  let visibleScanFrame = null;
  let badgePositionFrame = null;
  let cachedInlineBadgeWidth = null;
  let cachedInlineBadgeValue = null;
  let openReadMenu = null;
  let unreadJump = null;
  let badgeValue = "…";
  let badgeLoading = true;
  let lastInitialPageId = null;
  let lastKnownPathname = location.pathname;

  function isFeatureActive() {
    return settingsReady
      && readStateReady
      && settings.enabled
      && settings.showUnreadCount
      && location.pathname === "/home";
  }

  function isCaptureEnabled() {
    return settingsReady
      && settings.enabled
      && settings.showUnreadCount;
  }

  function normalizeId(value) {
    return /^\d+$/.test(String(value || "")) ? String(value) : null;
  }

  function normalizeReadIds(values) {
    if (!Array.isArray(values)) {
      return new Set();
    }

    return new Set(values
      .map(normalizeId)
      .filter(Boolean)
      .slice(-MAX_STORED_READ_IDS));
  }

  function getOrCreateStyleElement() {
    let style = document.getElementById(STYLE_ID);
    if (style) {
      return style;
    }

    style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      .${BADGE_CLASS} {
        position: fixed;
        z-index: 2147483646;
        display: inline-flex;
        box-sizing: border-box;
        height: 40px;
        align-items: center;
        gap: 7px;
        margin: 0;
        padding: 0 10px;
        border: 0;
        border-radius: 999px;
        background: transparent;
        color: rgb(15, 20, 25);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        white-space: nowrap;
        cursor: pointer;
      }

      .${BADGE_CLASS}:hover {
        background: rgba(15, 20, 25, 0.1);
      }

      .${BADGE_CLASS}:focus-visible {
        outline: 2px solid rgb(29, 155, 240);
        outline-offset: 2px;
      }

      .${BADGE_LABEL_CLASS} {
        font-size: 15px;
        font-weight: 700;
        line-height: 20px;
      }

      .${BADGE_COUNT_CLASS} {
        box-sizing: border-box;
        min-width: 24px;
        height: 18px;
        padding: 0 5px;
        border-radius: 999px;
        /* Intent：未读数是辅助阅读进度，不应像通知警报一样抢占注意力。
           使用 X 的次级文字灰配合低对比度底色，保留数字边界但移除高饱和蓝色。 */
        background: rgba(83, 100, 113, 0.12);
        color: rgb(83, 100, 113);
        font-size: 11px;
        font-weight: 600;
        line-height: 18px;
        text-align: center;
      }

      .${BADGE_CLASS}[data-loading="true"] .${BADGE_COUNT_CLASS} {
        background: rgba(83, 100, 113, 0.08);
        color: rgba(83, 100, 113, 0.72);
      }

      .${BADGE_CLASS}[data-layout="compact"] {
        height: auto;
        min-height: 36px;
        flex-direction: column;
        justify-content: center;
        gap: 3px;
        padding: 4px 6px;
        border-radius: 12px;
      }

      /* Intent：中文等语言环境的 Chrome 默认最小字号为 12px，直接写小于 12px 的 font-size 会被钳制。
         以 12px 为基准再做等比缩放，可保证各语言浏览器下的视觉字号一致且略窄于下方胶囊。 */
      .${BADGE_CLASS}[data-layout="compact"] .${BADGE_LABEL_CLASS} {
        font-size: 12px;
        font-weight: 600;
        line-height: 12px;
        letter-spacing: -0.01em;
        margin: -1px -4px;
        transform: scale(0.76);
        transform-origin: center;
      }

      .${BADGE_CLASS}[data-layout="compact"] .${BADGE_COUNT_CLASS} {
        min-width: 32px;
        height: 17px;
        padding: 0 7px;
        font-size: 11px;
        line-height: 17px;
      }

      /* Intent：浏览器缩放到 110% 等窄视口下，X 会把左栏收窄为仅图标列，Logo 右侧紧邻主时间轴。
         将未读控件切为居中双行紧凑态并放在 Logo 正下方，同时下移左侧导航列表以留出独立空间，
         避免跨出左栏压住时间轴或与首个导航图标重叠。 */
      html.${COMPACT_LAYOUT_CLASS} :is([role="banner"] nav[role="navigation"], ${settingsModel.WEB_NAVIGATION_SELECTOR}) {
        margin-top: var(${COMPACT_NAV_OFFSET_VAR}, 48px) !important;
      }

      .${MENU_CLASS} {
        position: fixed;
        z-index: 2147483647;
        box-sizing: border-box;
        min-width: 164px;
        padding: 6px;
        border: 1px solid rgba(83, 100, 113, 0.28);
        border-radius: 12px;
        background: white;
        color: rgb(15, 20, 25);
        box-shadow: 0 6px 24px rgba(0, 0, 0, 0.2);
      }

      .${MENU_OPTION_CLASS} {
        display: block;
        box-sizing: border-box;
        width: 100%;
        padding: 10px 12px;
        border: 0;
        border-radius: 8px;
        background: transparent;
        color: inherit;
        font: 700 14px/18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        text-align: left;
        white-space: nowrap;
        cursor: pointer;
      }

      .${MENU_OPTION_CLASS}:disabled {
        opacity: 0.5;
        cursor: default;
      }

      .${MENU_OPTION_CLASS}:enabled:hover,
      .${MENU_OPTION_CLASS}:focus-visible {
        outline: none;
        background: rgba(29, 155, 240, 0.12);
      }
    `;
    (document.head || document.documentElement).append(style);
    return style;
  }

  function findUnreadAnchor() {
    // X Logo 的 aria-label 使用稳定品牌词；第二个选择器用于兼容未提供 aria-label 的布局，
    // 并明确排除导航中的 Home Tab，避免把 Unread 放到主页图标旁边。
    return document.querySelector('[role="banner"] a[aria-label="X"]')
      || document.querySelector(settingsModel.WEB_RAIL_LOGO_SELECTOR)
      || document.querySelector(
        '[role="banner"] a[href="/home"]:not([data-testid="AppTabBar_Home_Link"])'
      );
  }

  function clearCompactLayoutState() {
    document.documentElement.classList.remove(COMPACT_LAYOUT_CLASS);
    document.documentElement.style.removeProperty(COMPACT_NAV_OFFSET_VAR);
  }

  function syncLayoutResizeObserver(anchor) {
    if (typeof ResizeObserver !== "function") {
      return;
    }

    const nextBanner = anchor?.closest(SIDEBAR_SELECTOR) || null;
    const nextPrimaryColumn = anchor
      ? document.querySelector('[data-testid="primaryColumn"]') || document.querySelector("main")
      : null;
    if (nextBanner === observedBanner && nextPrimaryColumn === observedPrimaryColumn) {
      return;
    }

    layoutResizeObserver?.disconnect();
    observedBanner = nextBanner;
    observedPrimaryColumn = nextPrimaryColumn;
    if (!nextBanner && !nextPrimaryColumn) {
      return;
    }

    // Intent：浏览器缩放或窗口跨过 X 的响应式断点时，左栏可能在无节点增删的情况下通过 CSS 改变宽度。
    // 直接观察左栏和主时间轴尺寸变化，确保 100% 与 110% 之间切换后立即重排未读控件。
    layoutResizeObserver ||= new ResizeObserver(() => {
      if (isFeatureActive()) {
        scheduleBadgePosition();
      }
    });
    if (nextBanner) {
      layoutResizeObserver.observe(nextBanner);
    }
    if (nextPrimaryColumn) {
      layoutResizeObserver.observe(nextPrimaryColumn);
    }
  }

  function removeUnreadBadge() {
    syncLayoutResizeObserver(null);
    clearCompactLayoutState();
    cachedInlineBadgeWidth = null;
    cachedInlineBadgeValue = null;
    document.querySelectorAll(`.${BADGE_CLASS}`).forEach((badge) => {
      if (openReadMenu?.badge === badge) {
        closeReadMenu();
      }
      badge.remove();
    });
  }

  function findRightBoundary(anchor, anchorRect) {
    const candidates = [window.innerWidth];
    const primaryColumn = document.querySelector('[data-testid="primaryColumn"]');
    const main = document.querySelector("main");
    const banner = anchor.closest(SIDEBAR_SELECTOR);

    // Intent：缩放或窄视口下 X 会把左栏收窄为仅图标列，此时 Logo 右侧紧邻主时间轴。
    // 以左栏右边界及主内容区左边界共同约束横向可用空间，避免未读控件跨出左栏压住时间轴。
    [primaryColumn, main].forEach((element) => {
      if (!element) {
        return;
      }
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.left > anchorRect.left && rect.top < anchorRect.bottom + 80) {
        candidates.push(rect.left);
      }
    });

    if (banner) {
      const bannerRect = banner.getBoundingClientRect();
      if (bannerRect.width > 0 && bannerRect.right > anchorRect.left) {
        candidates.push(bannerRect.right);
      }
    }

    return Math.min(...candidates);
  }

  function measureInlineBadgeWidth(badge) {
    const currentValue = badge.querySelector(`.${BADGE_COUNT_CLASS}`)?.textContent || "";
    if (badge.dataset.layout !== "compact") {
      const measured = badge.getBoundingClientRect().width || badge.offsetWidth;
      if (measured > 0) {
        cachedInlineBadgeWidth = measured;
        cachedInlineBadgeValue = currentValue;
        return measured;
      }
    }

    if (cachedInlineBadgeWidth && cachedInlineBadgeValue === currentValue) {
      return cachedInlineBadgeWidth;
    }

    const previousLayout = badge.dataset.layout;
    delete badge.dataset.layout;
    const measured = badge.getBoundingClientRect().width || badge.offsetWidth || 104;
    if (previousLayout) {
      badge.dataset.layout = previousLayout;
    }
    cachedInlineBadgeWidth = measured;
    cachedInlineBadgeValue = currentValue;
    return measured;
  }

  function positionUnreadBadge(badge, anchor) {
    if (!badge?.isConnected || !anchor?.isConnected) {
      return;
    }

    const anchorRect = anchor.getBoundingClientRect();
    if (anchorRect.width <= 0 || anchorRect.height <= 0) {
      badge.style.visibility = "hidden";
      clearCompactLayoutState();
      return;
    }

    badge.style.visibility = "visible";
    const rightBoundary = findRightBoundary(anchor, anchorRect);
    const availableRight = rightBoundary - (anchorRect.right + INLINE_BADGE_GAP) - INLINE_BADGE_GAP;
    const wasCompact = badge.dataset.layout === "compact";
    const requiredInlineWidth = measureInlineBadgeWidth(badge);
    const useCompact = availableRight < requiredInlineWidth + (wasCompact ? COMPACT_LAYOUT_HYSTERESIS : 0);

    if (useCompact) {
      if (badge.dataset.layout !== "compact") {
        badge.dataset.layout = "compact";
      }
      const badgeRect = badge.getBoundingClientRect();
      const badgeWidth = badgeRect.width || badge.offsetWidth || 44;
      const badgeHeight = badgeRect.height || badge.offsetHeight || 38;
      const maxLeft = Math.max(4, Math.min(window.innerWidth, rightBoundary) - badgeWidth - 4);
      const centeredLeft = anchorRect.left + ((anchorRect.width - badgeWidth) / 2);
      const nextLeft = Math.max(4, Math.min(maxLeft, centeredLeft));
      const nextTop = Math.max(8, Math.min(
        window.innerHeight - badgeHeight - 8,
        anchorRect.bottom + COMPACT_BADGE_GAP
      ));

      badge.style.left = `${nextLeft}px`;
      badge.style.top = `${nextTop}px`;

      const navOffset = `${Math.ceil(badgeHeight + (COMPACT_BADGE_GAP * 2) + 2)}px`;
      if (!document.documentElement.classList.contains(COMPACT_LAYOUT_CLASS)) {
        document.documentElement.classList.add(COMPACT_LAYOUT_CLASS);
      }
      if (document.documentElement.style.getPropertyValue(COMPACT_NAV_OFFSET_VAR) !== navOffset) {
        document.documentElement.style.setProperty(COMPACT_NAV_OFFSET_VAR, navOffset);
      }
      return;
    }

    if (badge.dataset.layout) {
      delete badge.dataset.layout;
    }
    clearCompactLayoutState();

    const badgeWidth = badge.getBoundingClientRect().width || badge.offsetWidth || requiredInlineWidth;
    const badgeHeight = badge.offsetHeight || 40;
    const maxRight = Math.min(window.innerWidth, rightBoundary);
    // Intent：宽侧栏模式下，Unread 以顶部 X Logo 为锚点，排列在 Logo 右侧并垂直居中。
    // 不再移动左下角账号“更多”按钮，避免其 hover 布局变化影响未读控件的位置。
    badge.style.left = `${Math.max(8, Math.min(
      maxRight - badgeWidth - 8,
      anchorRect.right + INLINE_BADGE_GAP
    ))}px`;
    badge.style.top = `${Math.max(8, Math.min(
      window.innerHeight - badgeHeight - 8,
      anchorRect.top + ((anchorRect.height - badgeHeight) / 2)
    ))}px`;
  }

  function scheduleBadgePosition() {
    if (badgePositionFrame !== null) {
      return;
    }
    badgePositionFrame = window.requestAnimationFrame(() => {
      badgePositionFrame = null;
      const badge = document.querySelector(`.${BADGE_CLASS}`);
      const anchor = findUnreadAnchor();
      if (badge && anchor) {
        syncLayoutResizeObserver(anchor);
        positionUnreadBadge(badge, anchor);
      }
    });
  }

  function getBadge() {
    if (!isFeatureActive()) {
      removeUnreadBadge();
      return null;
    }

    getOrCreateStyleElement();
    const anchor = findUnreadAnchor();
    if (!anchor) {
      removeUnreadBadge();
      return null;
    }

    let badge = document.querySelector(`body > .${BADGE_CLASS}`);
    if (!badge) {
      badge = document.createElement("button");
      badge.type = "button";
      badge.className = BADGE_CLASS;
      badge.setAttribute("aria-haspopup", "menu");
      badge.setAttribute("aria-expanded", "false");
      badge.setAttribute("aria-controls", MENU_ID);
      badge.addEventListener("click", toggleReadMenu);
      const label = document.createElement("span");
      label.className = BADGE_LABEL_CLASS;
      label.textContent = "Unread";
      const count = document.createElement("span");
      count.className = BADGE_COUNT_CLASS;
      count.textContent = "…";
      badge.append(label, count);
      document.body.append(badge);

      const bodyStyle = getComputedStyle(document.body);
      badge.style.color = bodyStyle.color;
    }
    syncLayoutResizeObserver(anchor);
    applyBadgeState(badge);
    positionUnreadBadge(badge, anchor);
    return badge;
  }

  function applyBadgeState(badge) {
    const count = badge.querySelector(`.${BADGE_COUNT_CLASS}`);
    // Intent：badge 本身位于全页 MutationObserver 的监听范围内。即使数字没有变化，重复设置
    // textContent 也会制造新的 childList 记录，并再次触发 getBadge，形成持续的观察器反馈循环。
    // 只在显示值真正变化时写 DOM，既避免页面首载被微任务阻塞，也减少时间轴滚动时的无效工作。
    if (count && count.textContent !== badgeValue) {
      count.textContent = badgeValue;
    }
    badge.dataset.loading = String(badgeLoading);
    const unavailable = badgeValue === "?";
    badge.title = unavailable ? "Open Better X and select Diagnostics at the bottom right." : "Unread actions";
    const label = unavailable ? "Unread count unavailable." : `${badgeValue} unread posts.`;
    badge.setAttribute("aria-label", `${badgeLoading ? "Calculating unread posts." : label} Open actions.`);
  }

  function renderBadge(value, loading = false) {
    // Intent：X 返回时间轴时会先恢复数据、稍后才重建左侧账号区域。
    // 始终先保存显示状态，即使此刻找不到锚点；后续 getBadge 创建新控件时会自动补写数字，
    // 避免从贴文详情返回主页后只剩空徽标或 loading 圆点。
    badgeValue = String(value);
    badgeLoading = loading;
    getBadge();
    if (openReadMenu) {
      updateReadMenu();
    }
  }

  function closeReadMenu({ restoreFocus = false } = {}) {
    if (!openReadMenu) {
      return;
    }

    const { badge, menu } = openReadMenu;
    openReadMenu = null;
    badge?.setAttribute("aria-expanded", "false");
    menu.remove();
    if (restoreFocus && badge?.isConnected) {
      badge.focus();
    }
  }

  function positionReadMenu() {
    if (!openReadMenu) {
      return;
    }

    const { badge, menu } = openReadMenu;
    if (!badge.isConnected) {
      closeReadMenu();
      return;
    }

    const badgeRect = badge.getBoundingClientRect();
    const menuWidth = menu.offsetWidth || 164;
    const preferredLeft = badge.dataset.layout === "compact"
      ? badgeRect.left
      : badgeRect.right - menuWidth;
    const left = Math.max(8, Math.min(
      window.innerWidth - menuWidth - 8,
      preferredLeft
    ));
    menu.style.left = `${left}px`;
    menu.style.top = `${Math.max(
      8,
      Math.min(window.innerHeight - menu.offsetHeight - 8, badgeRect.bottom + 8)
    )}px`;
  }

  function canJumpToUnread() {
    return isFeatureActive() && session?.done && !session.cancelled && !session.incomplete
      && session.unreadIds.size > 0
      && settingsModel.findHomeTimeline()?.followingTab?.getAttribute("aria-selected") === "true";
  }

  function updateReadMenu() {
    const { jump, markAll } = openReadMenu;
    jump.disabled = !canJumpToUnread();
    markAll.disabled = !session?.newestId || session.cancelled;
  }

  function createMenuOption(label, handler) {
    const option = document.createElement("button");
    option.type = "button";
    option.className = MENU_OPTION_CLASS;
    option.setAttribute("role", "menuitem");
    option.textContent = label;
    option.addEventListener("click", handler);
    return option;
  }

  function showReadMenu(badge) {
    closeReadMenu();

    const menu = document.createElement("div");
    menu.id = MENU_ID;
    menu.className = MENU_CLASS;
    menu.setAttribute("role", "menu");

    const jump = createMenuOption("Jump to next unread", handleJumpToUnread);
    const markAll = createMenuOption("Mark all as read", handleMarkAllRead);
    menu.append(jump, markAll);
    document.body.append(menu);

    // 跟随 X 当前主题，而不是假设操作系统主题与 X 的浅色/深色设置一致。
    const bodyStyle = getComputedStyle(document.body);
    if (bodyStyle.backgroundColor !== "rgba(0, 0, 0, 0)") {
      menu.style.backgroundColor = bodyStyle.backgroundColor;
    }
    menu.style.color = bodyStyle.color;

    openReadMenu = { badge, menu, jump, markAll };
    updateReadMenu();
    badge.setAttribute("aria-expanded", "true");
    positionReadMenu();
    (jump.disabled ? markAll : jump).focus();
  }

  function toggleReadMenu(event) {
    event.preventDefault();
    event.stopPropagation();

    const badge = event.currentTarget;
    if (openReadMenu?.badge === badge) {
      closeReadMenu({ restoreFocus: true });
      return;
    }
    showReadMenu(badge);
  }

  function handleOutsideMenuPointer(event) {
    if (!openReadMenu) {
      return;
    }
    if (openReadMenu.menu.contains(event.target) || openReadMenu.badge.contains(event.target)) {
      return;
    }
    closeReadMenu();
  }

  function handleMenuKeydown(event) {
    if (event.key === "Escape" && openReadMenu) {
      event.preventDefault();
      closeReadMenu({ restoreFocus: true });
    } else if (openReadMenu?.menu.contains(event.target) && ["ArrowUp", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
      const { jump, markAll } = openReadMenu;
      (document.activeElement === jump ? markAll : jump).focus();
    }
  }

  function clearNextPageTimer() {
    if (nextPageTimer !== null) {
      clearTimeout(nextPageTimer);
      nextPageTimer = null;
    }
  }

  function stopPaging() {
    clearNextPageTimer();
    window.dispatchEvent(new CustomEvent(STOP_EVENT));
  }

  function finishExact() {
    if (!session) {
      return;
    }
    session.done = true;
    session.capped = false;
    session.incomplete = false;
    stopPaging();
    renderReadingProgress();
  }

  function finishAtLimit() {
    if (!session) {
      return;
    }
    session.done = true;
    session.capped = true;
    session.incomplete = false;
    // 最后一页可能整批超过上限。固定超出部分，让之后每读一条都能从 100+ 开始扣减。
    session.cappedOverflow = session.unreadIds.size - UNREAD_LIMIT;
    stopPaging();
    renderReadingProgress();
  }

  function responseInfo(detail) {
    // MAIN world 的事件也能由网页派发。诊断只接受已知方法和 HTTP 状态码，
    // 不能把整个 event.detail、请求地址、异常文本或任意字符串写进本地报告。
    const { method, status } = detail || {};
    return {
      method: method === "GET" || method === "POST" ? method : null,
      status: Number.isInteger(status) && status >= 100 && status <= 599 ? status : null
    };
  }

  function tracePage(page, previousSize, ignored = false) {
    // 用本轮分配的数字代替原始游标。同一页若由 X 和扩展先后返回，from 和 next
    // 会相同，第二次的 newPosts 通常为 0。这样能把并发重复响应与游标原地打转区分开。
    // null 表示无游标，0 表示尚未进入本轮分页顺序。忽略的响应只能引用已有序号，
    // 绝不能为了记日志给它的下一页预留位置，否则会再次造成重复游标误判。
    const cursors = session.processedCursors;
    const nextNumber = ignored && page.bottomCursor !== session.expectedCursor ? 0 : cursors.size + 1;
    session.pages.push({
      number: ++session.pageCount,
      elapsedMs: Math.round(performance.now() - session.startedAt),
      source: page.manual ? "extension" : "x",
      replayed: page.replayed,
      ignored,
      method: page.method,
      status: page.status,
      hasGraphQLErrors: page.hasGraphQLErrors,
      from: page.requestCursor ? cursors.get(page.requestCursor) ?? 0 : null,
      next: page.bottomCursor ? cursors.get(page.bottomCursor) ?? nextNumber : null,
      posts: page.entryIds.length,
      newPosts: session.seenIds.size - previousSize
    });
    if (session.pages.length > MAX_DIAGNOSTIC_PAGES) session.pages.shift();
  }

  function activeTimeline() {
    const home = settingsModel.findHomeTimeline();
    const selected = home?.tabs.find((tab) => tab.getAttribute("aria-selected") === "true");
    if (!selected) return "unknown";
    if (selected === home.followingTab) return "following";
    if (selected === home.forYouTab) return "for-you";
    return "custom";
  }

  function saveUnreadDiagnostic(reason, failedRequest) {
    // 只在显示问号时做一次写入，正常浏览与刷新不覆盖故障现场。严禁序列化整个
    // session：它包含已读位置、帖子 ID 和游标。弹窗可复制的报告只取计数与固定枚举。
    const report = {
      at: new Date().toISOString(),
      reason,
      timeline: activeTimeline(),
      failedRequest,
      elapsedMs: Math.round(performance.now() - session.startedAt),
      firstRun: session.isFirstRun,
      seenPosts: session.seenIds.size,
      unreadSoFar: session.unreadIds.size,
      pageCount: session.pageCount,
      pages: session.pages
    };
    try {
      report.version = chrome.runtime?.getManifest?.()?.version ?? null;
      chrome.storage.local.set({ [settingsModel.UNREAD_DIAGNOSTIC_KEY]: report }, () => {
        if (chrome.runtime?.lastError) {
          console.warn("[Better X] Could not save unread diagnostics.");
        }
      });
    } catch {
      // 扩展更新时旧页面可能已失去 storage 权限，仍保留控制台副本。
    }
    console.warn("[Better X] Unread count incomplete", report);
  }

  function finishIncomplete(reason, failedRequest = null) {
    if (!session) {
      return;
    }
    session.done = true;
    session.incomplete = true;
    stopPaging();
    // 没有游标或网络失败时不能把当前累计值冒充精确结果，也不退回显示容易误解的“20+”。
    // 只有真正累计到产品阈值时才显示 100+；其他不完整结果统一用问号提示本轮无法确定。
    renderBadge("?", false);
    saveUnreadDiagnostic(reason, failedRequest);
  }

  function requestNextPage(cursor) {
    if (!session || session.done || session.cancelled || !isFeatureActive()) {
      return;
    }

    if (!cursor) {
      finishIncomplete("missing_cursor");
      return;
    }
    if (session.processedCursors.has(cursor)) {
      finishIncomplete("repeated_cursor");
      return;
    }

    // 定时补页之前 X 可能先返回该页。此时只登记正在等待的位置，收到并采纳响应后才算处理过。
    session.expectedCursor = cursor;
    renderBadge("…", true);
    clearNextPageTimer();
    nextPageTimer = window.setTimeout(() => {
      nextPageTimer = null;
      if (!session || session.done || session.cancelled || !isFeatureActive()) {
        return;
      }
      window.dispatchEvent(new CustomEvent(NEXT_EVENT, {
        detail: {
          cursor,
          remaining: Math.max(1, UNREAD_LIMIT - session.unreadIds.size)
        }
      }));
    }, NEXT_PAGE_DELAY);
  }

  function writeReadState(callback) {
    const boundedReadIds = Array.from(readPostIds).slice(-MAX_STORED_READ_IDS);
    readPostIds = new Set(boundedReadIds);
    chrome.storage.local.set({
      [READ_STATE_KEY]: {
        lastReadId,
        readPostIds: boundedReadIds
      }
    }, callback);
  }

  function scheduleReadStateWrite() {
    window.clearTimeout(persistReadStateTimer);
    persistReadStateTimer = window.setTimeout(() => {
      persistReadStateTimer = null;
      writeReadState();
    }, 120);
  }

  function saveLastReadId(id, callback) {
    lastReadId = normalizeId(id);
    // “全部已读”会把边界直接推进到当前顶部，之前的逐条例外已包含在新边界中，应同步清空。
    readPostIds = new Set();
    window.clearTimeout(persistReadStateTimer);
    persistReadStateTimer = null;
    writeReadState(callback);
  }

  function saveInitialReadBoundary(id) {
    // 首次使用需要保留用户在边界计算期间已经滑过的逐条已读 ID，不能像“全部已读”一样清空列表。
    lastReadId = normalizeId(id);
    window.clearTimeout(persistReadStateTimer);
    persistReadStateTimer = null;
    writeReadState();
  }

  function startSession(page) {
    stopUnreadJump();
    clearNextPageTimer();
    window.dispatchEvent(new CustomEvent(STOP_EVENT));

    session = {
      markerId: lastReadId,
      newestId: null,
      // seenIds 保留分页去重和首次边界所需的完整顺序。未读数只取剩余 ID 集合的大小，
      // 同一条回复在本页、重复串帖和其他标签页里出现多少次都只能扣减一次。
      unreadIds: new Set(),
      seenIds: new Set(),
      expectedCursor: null,
      processedCursors: new Map(),
      startedAt: performance.now(),
      pageCount: 0,
      pages: [],
      done: false,
      cancelled: false,
      capped: false,
      cappedOverflow: 0,
      incomplete: false,
      isFirstRun: !lastReadId
    };

    processPage(page);
  }

  function processPage(page) {
    if (!session || session.done || session.cancelled || !isFeatureActive()) {
      return;
    }

    const previousSize = session.seenIds.size;
    if (!page.isInitial) {
      // 重放缓存首屏时，X 可能正在加载用户当前滚动位置的另一页。若这份响应抢先
      // 参与统计，会错误触发已读边界、100+ 或游标循环。只让当前等待的页推进一次。
      if (!page.requestCursor || page.requestCursor !== session.expectedCursor) {
        tracePage(page, previousSize, true);
        return;
      }
      session.processedCursors.set(page.requestCursor, session.processedCursors.size + 1);
      session.expectedCursor = null;
      // X 已经给出了所需页面，取消扩展对同一页的延迟任务或在途请求，
      // 否则旧请求会占住桥接层唯一的请求位置，导致下一页永远发不出去。
      if (!page.manual) stopPaging();
    }

    // 首屏可能只包含被过滤的推广内容和翻页游标，继续翻页并在首次见到帖子时记录顶部。
    if (!session.newestId && page.entryIds.length) session.newestId = page.entryIds[0];
    let markerFound = false;
    for (const id of page.entryIds) {
      if (session.markerId && id === session.markerId) {
        markerFound = true;
        break;
      }

      if (session.isFirstRun && session.seenIds.size >= UNREAD_LIMIT) {
        // Intent：首次启用没有历史边界。把第 101 条作为已读边界，可让前 100 条形成真实、可持久化的
        // 初始未读区间；后续刷新仍能找到同一边界，而不是每次重新显示 0 或重新选择 100 条。
        session.markerId = id;
        markerFound = true;
        saveInitialReadBoundary(id);
        break;
      }

      if (!session.seenIds.has(id)) {
        session.seenIds.add(id);
        if (!readPostIds.has(id)) {
          session.unreadIds.add(id);
        }
      }
    }

    // Intent：严格遵守“实际进入可视区域才算已读”。页面文章可能先渲染、分页响应稍后才被解析，
    // 因此只补记这些确实被 IntersectionObserver 或视口扫描观察到的 ID；绝不根据时间轴位置
    // 推断并批量标记位于其之前、但没有真正出现在视口中的条目。
    page.entryIds.forEach((id) => {
      if (visiblePostIds.has(id)) {
        markPostRead(id);
      }
    });

    // Intent：找到上次已读边界是最高优先级终止条件。
    // 必须先扫描完整个已返回页面，再判断 100 条上限；因此即使边界位于同一页的第 100 条之后，
    // 仍会显示精确值，并且绝不会为了固定页数继续请求下一页。
    if (markerFound) {
      finishExact();
      return;
    }

    if (!session.isFirstRun && session.unreadIds.size >= UNREAD_LIMIT) {
      finishAtLimit();
      return;
    }

    tracePage(page, previousSize);
    requestNextPage(page.bottomCursor);
  }

  function extractArticlePostId(article) {
    if (!(article instanceof Element)) {
      return null;
    }

    const cardHref = article.parentElement?.getAttribute("data-href");
    const cardId = normalizeId(cardHref?.match(/\/status\/(\d+)(?:[/?#]|$)/)?.[1]);
    if (cardId) {
      return cardId;
    }

    // X 的主推文时间链接位于第一个 User-Name 区域。引用推文也可能包含 /status/ 链接，
    // 所以不能简单取 article 内最后一个或任意 permalink，否则会扣减错误的卡片。
    const userName = article.querySelector('[data-testid="User-Name"]');
    const timestampLink = Array.from(userName?.querySelectorAll('a[href*="/status/"]') || [])
      .find((link) => link.querySelector("time"));
    const fallbackLink = article.querySelector('a[href*="/status/"] time')?.closest("a");
    const href = timestampLink?.getAttribute("href") || fallbackLink?.getAttribute("href") || "";
    return normalizeId(href.match(/\/status\/(\d+)/)?.[1]);
  }

  function mountedPosts() {
    const posts = [];
    document.querySelector("main")?.querySelectorAll(TIMELINE_POST_SELECTOR).forEach((article) => {
      const id = extractArticlePostId(article);
      if (!id) return;
      const rect = article.getBoundingClientRect();
      if (rect.height > 0 && rect.width > 0 && rect.right > 0 && rect.left < window.innerWidth) {
        posts.push({ id, article, rect });
      }
    });
    return posts;
  }

  function stopUnreadJump() {
    if (!unreadJump) return;
    clearTimeout(unreadJump.timer);
    unreadJump.controller.abort();
    unreadJump = null;
    // 自动定位时的相交通知也可能在停止后才派发。丢弃途中记录，
    // 只按停止后的实际视口补扫，避免把滚动途中经过的帖子误记为已读。
    tweetVisibilityObserver?.takeRecords();
    scheduleVisibleArticleScan();
  }

  function selectUnreadJumpTarget(jump) {
    // 一次点击始终从原视口按序找。查找途中可能已经滚过下一条未读，
    // 若按临时视口重新选，就会漏掉它。每次从当前集合选，排除其他标签页刚读过的帖子。
    const pending = Array.from(session.unreadIds);
    const next = pending.find((id) => jump.order.get(id) > jump.current);
    jump.id = next ?? pending.at(-1);
    jump.direction = next ? 1 : -1;
    jump.reversals = 0;
    jump.aligning = false;
    jump.gap = null;
    jump.lastY = window.scrollY;
    jump.movedAt = performance.now();
  }

  function skipMissingUnread(jump) {
    // 只有定位失败的目标按单条已读持久化。沿用同一次跳转和取消监听，
    // 中间不恢复可见性扫描，也不推进“全部已读”边界。
    markPostRead(jump.id);
    if (!session.unreadIds.size) {
      stopUnreadJump();
      return;
    }
    selectUnreadJumpTarget(jump);
  }

  function advanceUnreadJump() {
    const jump = unreadJump;
    if (!jump) return;
    if (!canJumpToUnread() || !session.unreadIds.has(jump.id) || document.hidden) {
      stopUnreadJump();
      return;
    }

    const now = performance.now();
    if (Math.abs(window.scrollY - jump.lastY) >= 1) {
      jump.lastY = window.scrollY;
      jump.movedAt = now;
    }
    // 整次点击共享超时上限。持续滚动超时只能说明查找太久，不能据此清空剩余未读。
    if (now - jump.startedAt >= JUMP_TIMEOUT_MS) {
      stopUnreadJump();
      return;
    }

    // 等待重绘、切换候选和滚动共用一个计时器，停止时由 stopUnreadJump 统一取消。
    jump.timer = window.setTimeout(advanceUnreadJump, JUMP_STEP_MS);

    // X 的虚拟列表会移除屏外帖子，还会复用 article。每步按主帖 ID 重新匹配，
    // 不缓存节点、不用 data-index 估计目标位置（串帖一行可能对应多个 ID）。
    const posts = mountedPosts();
    const stalled = now - jump.movedAt >= JUMP_STALL_MS;
    if (!posts.length) {
      // 虚拟列表可能正在整批重建。没有任何可参照的卡片时等待重绘，
      // 超时也只取消本次跳转，避免把整页未加载误判成连续删帖。
      jump.gap = null;
      if (stalled) stopUnreadJump();
      return;
    }
    const target = posts.find((post) => post.id === jump.id);
    if (target) {
      jump.gap = null;
      // 给向上跳转时重新出现的吸顶栏留白。滚动后等虚拟列表重绘，再核实
      // 目标仍在视口内并高亮新节点，避免把刚刚回收的旧节点当作落点。
      const offset = Math.min(88, window.innerHeight / 4);
      if (!jump.aligning || target.rect.top < 0 || target.rect.top >= window.innerHeight) {
        if (jump.aligning && stalled) {
          stopUnreadJump();
          return;
        }
        jump.aligning = true;
        window.scrollBy({ top: target.rect.top - offset, behavior: "instant" });
        return;
      }
      stopUnreadJump();
      target.article.animate(
        [{ backgroundColor: "rgba(29, 155, 240, 0.18)" }, { backgroundColor: "transparent" }],
        { duration: 1500, easing: "ease-out" }
      );
      return;
    }
    jump.aligning = false;

    // 分页追加内容时浏览器的滚动锚定可能直接把视口推到下一页末尾。
    // 根据本批卡片中顺序最接近目标的 ID 校正方向。重复原帖可能离当前区间很远，
    // 不能只比较第一张卡片；若目标已被删除，也不能在缺口两侧无限来回滚动。
    const position = jump.order.get(jump.id);
    let nearest = null;
    let previous = null;
    let gap = null;
    for (const { id } of posts) {
      const index = jump.order.get(id);
      if (index === undefined) continue;
      const delta = position - index;
      if (nearest === null || Math.abs(delta) < Math.abs(nearest)) nearest = delta;
      // 目标两侧已经按顺序渲染，且至少一侧紧邻目标时，先原地复查，避免在缺口两侧反复滚动。
      // X 可能分批挂载同一串帖，只有同一对相邻卡片持续夹着缺口时才跳过。
      if (previous !== null && previous < position && position < index
        && (previous === position - 1 || index === position + 1)) {
        gap = { before: previous, after: index };
        break;
      }
      previous = index;
    }
    if (gap) {
      if (jump.gap?.before !== gap.before || jump.gap?.after !== gap.after) {
        jump.gap = { ...gap, since: now };
      }
      if (now - jump.gap.since >= JUMP_GAP_MS) {
        skipMissingUnread(jump);
      }
      return;
    }
    jump.gap = null;
    if (nearest !== null && Math.sign(nearest) !== jump.direction) {
      jump.direction = Math.sign(nearest);
      jump.reversals += 1;
    }
    if (jump.reversals > 2 || stalled) {
      skipMissingUnread(jump);
      return;
    }

    // 优先利用 X 已经预渲染的范围快速前进，保留一部分重叠以免越过未挂载的目标。
    // 到分页边缘时小步滚动等待 X 自己加载，不重发接口请求。
    const height = window.innerHeight;
    const available = jump.direction > 0
      ? posts.at(-1).rect.bottom - height
      : -posts[0].rect.top;
    const step = Math.min(3 * height, Math.max(0.8 * height, available));
    window.scrollBy({ top: jump.direction * step, behavior: "instant" });
  }

  function handleJumpToUnread(event) {
    event.preventDefault();
    event.stopPropagation();
    closeReadMenu({ restoreFocus: true });
    if (unreadJump || !canJumpToUnread()) return;

    // 转帖、串帖和置顶帖使数字 ID 的大小不能代表展示顺序。沿用 Following 响应
    // 的去重顺序，优先找当前视口下方的下一条，只剩上方未读时回到最近一条。
    const order = new Map(Array.from(session.seenIds, (id, index) => [id, index]));
    if (session.markerId) order.set(session.markerId, order.size);
    const posts = mountedPosts();
    const above = posts.filter(({ id, rect }) => order.has(id) && rect.top < window.innerHeight);
    const current = above.length ? Math.max(...above.map(({ id }) => order.get(id)))
      : (window.scrollY > 0 ? order.size : -1);
    const controller = new AbortController();
    unreadJump = { order, current, controller, startedAt: performance.now() };
    selectUnreadJumpTarget(unreadJump);
    // 监听用户意图而非 scroll 事件，后者也会被插件自己的瞬时滚动触发。
    for (const type of ["wheel", "touchstart", "pointerdown", "keydown", "pagehide"]) {
      window.addEventListener(type, stopUnreadJump, { capture: true, passive: true, signal: controller.signal });
    }
    document.addEventListener("visibilitychange", stopUnreadJump, { signal: controller.signal });
    advanceUnreadJump();
  }

  function renderReadingProgress() {
    if (!session?.done || session.incomplete) {
      return;
    }

    if (session.capped) {
      renderBadge(`${Math.max(0, session.unreadIds.size - session.cappedOverflow)}+`, false);
      return;
    }
    renderBadge(session.unreadIds.size, false);
  }

  function markPostRead(id) {
    if (!session || session.cancelled || !session.unreadIds.delete(id)) {
      return;
    }

    // 可见帖和跳转时确认缺失的目标共用逐条已读记录，重放时间轴或跨标签页同步时都只扣一次。
    readPostIds.add(id);
    scheduleReadStateWrite();
    renderReadingProgress();
  }

  function handleTweetVisibility(entries) {
    if (unreadJump || !isFeatureActive() || document.visibilityState !== "visible") {
      return;
    }

    entries.forEach((entry) => {
      // 产品语义是“出现过即已读”：不要求停留时间，也不要求达到固定可见比例。
      // IntersectionObserver 的 isIntersecting 能覆盖快速滚动时只露出一部分的推文。
      if (!entry.isIntersecting || entry.intersectionRect.width <= 0 || entry.intersectionRect.height <= 0) {
        return;
      }

      const id = extractArticlePostId(entry.target);
      if (!id) {
        return;
      }
      visiblePostIds.add(id);
      markPostRead(id);
    });
  }

  function observeTweetArticles(root = document) {
    if (!tweetVisibilityObserver) {
      return;
    }

    if (root instanceof Element && root.matches(TIMELINE_POST_SELECTOR)) {
      tweetVisibilityObserver.observe(root);
    }
    root.querySelectorAll(TIMELINE_POST_SELECTOR).forEach((article) => {
      tweetVisibilityObserver.observe(article);
    });
  }

  function normalizePageDetail(detail) {
    if (!detail || !Array.isArray(detail.entryIds)) {
      return null;
    }

    const entryIds = detail.entryIds
      .map(normalizeId)
      .filter((id, index, allIds) => id && allIds.indexOf(id) === index)
      .slice(0, 500);
    return {
      pageId: Number.isFinite(Number(detail.pageId)) ? Number(detail.pageId) : null,
      entryIds,
      bottomCursor: typeof detail.bottomCursor === "string" ? detail.bottomCursor : null,
      requestCursor: typeof detail.requestCursor === "string" ? detail.requestCursor : null,
      manual: detail.manual === true,
      replayed: detail.replayed === true,
      hasGraphQLErrors: detail.hasGraphQLErrors === true,
      ...responseInfo(detail),
      isInitial: Boolean(detail.isInitial)
    };
  }

  function handleTimelinePage(event) {
    const page = normalizePageDetail(event.detail);
    if (!page) {
      return;
    }

    if (!settingsReady || !readStateReady) {
      if (page.isInitial) {
        pendingInitialPage = page;
      }
      return;
    }

    if (!isFeatureActive()) {
      return;
    }

    if (page.isInitial) {
      if (page.pageId !== null && page.pageId === lastInitialPageId && session) {
        return;
      }
      lastInitialPageId = page.pageId;
      startSession(page);
      return;
    }

    processPage(page);
  }

  function handleTimelineError(event) {
    if (session && !session.done && !session.cancelled && isFeatureActive()) {
      const detail = event.detail;
      const reason = detail?.reason;
      finishIncomplete(REQUEST_FAILURES.includes(reason) ? reason : "request_error", {
        ...responseInfo(detail),
        phase: detail?.isInitial === true ? "initial" : "next"
      });
    }
  }

  function stopReadSession() {
    stopUnreadJump();
    session.cancelled = true;
    session.done = true;
    stopPaging();
  }

  function handleMarkAllRead(event) {
    event.preventDefault();
    event.stopPropagation();
    closeReadMenu();

    if (session?.newestId) {
      const readId = session.newestId;
      stopReadSession();
      saveLastReadId(readId, () => renderBadge(0, false));
    }
  }

  function refreshFeature() {
    stopUnreadJump();
    // Intent：MAIN world 的请求桥接无法直接读取 chrome.storage。
    // 由隔离环境在设置变化时明确启停，确保未读功能关闭后不再解析或克隆 X 的时间轴响应。
    window.dispatchEvent(new CustomEvent(
      isCaptureEnabled() ? ENABLE_EVENT : DISABLE_EVENT
    ));

    if (!isFeatureActive()) {
      if (session) {
        session.cancelled = true;
      }
      session = null;
      stopPaging();
      tweetVisibilityObserver?.disconnect();
      removeUnreadBadge();
      return;
    }

    getBadge();
    observeTweetArticles();
    markCurrentlyVisibleArticles();
    if (pendingInitialPage) {
      const page = pendingInitialPage;
      pendingInitialPage = null;
      if (page.pageId !== null) {
        lastInitialPageId = page.pageId;
      }
      startSession(page);
      return;
    }

    // Bridge 可能比 storage 更早看到 X 的首个响应；START 会让它重放最近的初始页。
    window.dispatchEvent(new CustomEvent(START_EVENT));
  }

  function syncReadState({ oldValue, newValue }) {
    const nextMarker = normalizeId(newValue?.lastReadId);
    const nextReadIds = normalizeReadIds(newValue?.readPostIds);
    if (nextMarker !== lastReadId) {
      window.clearTimeout(persistReadStateTimer);
      persistReadStateTimer = null;
    } else if (persistReadStateTimer !== null) {
      // 本页会延迟 120ms 保存。期间另一页写入时，只合并本页尚未保存的增量，
      // 避免覆盖刚读到的回复，也避免把已从 200 条存储上限中淘汰的旧记录加回来。
      const savedIds = normalizeReadIds(oldValue?.readPostIds);
      readPostIds.forEach((id) => {
        if (!savedIds.has(id)) nextReadIds.add(id);
      });
    }
    lastReadId = nextMarker;
    readPostIds = nextReadIds;

    if (!session || session.cancelled) {
      return;
    }
    if (lastReadId && lastReadId === session.newestId) {
      // 另一页对相同的时间轴顶部执行了“全部已读”。
      stopReadSession();
      renderBadge(0, false);
      return;
    }

    // 同步已读 ID 时一并更新当前数字。只更新内存，不回写 storage，避免多页互相触发。
    const before = session.unreadIds.size;
    readPostIds.forEach((id) => session.unreadIds.delete(id));
    if (session.unreadIds.size !== before) {
      renderReadingProgress();
    }
  }

  function handleStorageChange(changes, areaName) {
    if (areaName === "sync" && changes[settingsModel.STORAGE_KEY]) {
      settings = settingsModel.normalizeSettings(changes[settingsModel.STORAGE_KEY].newValue);
      refreshFeature();
      return;
    }

    if (areaName === "local" && changes[READ_STATE_KEY]) {
      syncReadState(changes[READ_STATE_KEY]);
    }
  }

  function markCurrentlyVisibleArticles() {
    if (unreadJump || !isFeatureActive() || document.visibilityState !== "visible") {
      return;
    }

    document.querySelectorAll(TIMELINE_POST_SELECTOR).forEach((article) => {
      const rect = article.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight || rect.right <= 0 || rect.left >= window.innerWidth) {
        return;
      }
      const id = extractArticlePostId(article);
      if (id) {
        visiblePostIds.add(id);
        markPostRead(id);
      }
    });
  }

  function scheduleVisibleArticleScan() {
    if (visibleScanFrame !== null) {
      return;
    }
    visibleScanFrame = window.requestAnimationFrame(() => {
      visibleScanFrame = null;
      markCurrentlyVisibleArticles();
    });
  }

  function startObserver() {
    if (observer || !document.documentElement) {
      return;
    }

    // 卡片刚好贴住视口边缘时，Chrome 可以报告 isIntersecting=true、相交面积为 0。
    // 若阈值也为 0，过滤掉这次通知后，继续滚入可能再无通知。用极小的正阈值区分
    // 贴边和真正露出，哪怕只滚入一个像素也能记为已读，无需每帧扫描整个时间轴。
    tweetVisibilityObserver = new IntersectionObserver(handleTweetVisibility, { threshold: Number.EPSILON });

    observer = new MutationObserver((records) => {
      const externalRecords = records.filter((record) => {
        const targetElement = record.target instanceof Element
          ? record.target
          : record.target.parentElement;
        return !targetElement?.closest(`.${BADGE_CLASS}, .${MENU_CLASS}`);
      });

      // Intent：未读数字、loading 状态和操作菜单都是插件自己管理的节点。
      // 它们的变化不可能新增 X 推文，也不应再次触发全页扫描；完全忽略可以从根源切断观察器反馈。
      if (externalRecords.length === 0) {
        return;
      }

      if (location.pathname !== lastKnownPathname) {
        // Intent：X 的站内导航通过 history API 完成，通常不会触发 popstate。
        // 借助页面本来就会发生的 DOM 重建检测路径变化，离开主页时立即终止分页，返回时重放初始页。
        lastKnownPathname = location.pathname;
        refreshFeature();
        return;
      }

      if (isFeatureActive()) {
        externalRecords.forEach((record) => {
          record.addedNodes.forEach((node) => {
            if (node instanceof Element) {
              observeTweetArticles(node);
            }
          });
        });
        getBadge();
        // X 会复用仍在视口内的 article 节点并替换其内容；此时 IntersectionObserver 不一定重新触发。
        // 在 DOM 变更批次的下一帧补扫当前视口，确保快速滚动和节点复用都不会漏记。
        scheduleVisibleArticleScan();
      }
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      // X 复用卡片容器时可能只改链接，不会触发 IntersectionObserver。
      attributeFilter: ["data-href"]
    });
  }

  function handleUnreadViewportChange() {
    closeReadMenu();
    scheduleBadgePosition();
  }

  function initialize() {
    if (!document.documentElement) {
      document.addEventListener("readystatechange", initialize, { once: true });
      return;
    }

    getOrCreateStyleElement();
    startObserver();
    document.addEventListener("pointerdown", handleOutsideMenuPointer, true);
    document.addEventListener("keydown", handleMenuKeydown);
    window.addEventListener("scroll", handleUnreadViewportChange, { capture: true, passive: true });
    window.addEventListener("resize", handleUnreadViewportChange, { passive: true });
    window.visualViewport?.addEventListener("resize", handleUnreadViewportChange, { passive: true });
    chrome.storage.onChanged.addListener(handleStorageChange);

    chrome.storage.sync.get(
      { [settingsModel.STORAGE_KEY]: settingsModel.DEFAULT_SETTINGS },
      (result) => {
        settings = settingsModel.normalizeSettings(result[settingsModel.STORAGE_KEY]);
        settingsReady = true;
        refreshFeature();
      }
    );
    chrome.storage.local.get({ [READ_STATE_KEY]: null }, (result) => {
      lastReadId = normalizeId(result[READ_STATE_KEY]?.lastReadId);
      readPostIds = normalizeReadIds(result[READ_STATE_KEY]?.readPostIds);
      readStateReady = true;
      refreshFeature();
      markCurrentlyVisibleArticles();
    });
  }

  window.addEventListener(PAGE_EVENT, handleTimelinePage);
  window.addEventListener(ERROR_EVENT, handleTimelineError);
  window.addEventListener("popstate", () => {
    lastKnownPathname = location.pathname;
    refreshFeature();
  });
  document.addEventListener("visibilitychange", markCurrentlyVisibleArticles);
  initialize();
})();
