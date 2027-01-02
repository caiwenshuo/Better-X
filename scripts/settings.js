(function exposeSettingsModel(globalScope) {
  "use strict";

  const STORAGE_KEY = "betterXSettings";
  // 诊断只在本机保存。独立于同步设置和阅读进度，清除报告不会重置已读位置。
  const UNREAD_DIAGNOSTIC_KEY = "betterXUnreadDiagnostic";
  // 新版 X 的品牌链接在首页由 div 包裹，在帖子详情页由 h1 包裹。
  // 按品牌链接和导航的相对位置识别同一个左栏，避免站内切换后失去导航过滤和折叠样式。
  const WEB_LOGO_LINK_SELECTOR = 'a[aria-label="X"][href="/home"]';
  const WEB_RAIL_SELECTOR = `div:has(> * > ${WEB_LOGO_LINK_SELECTOR}):has(> div > nav)`;
  const WEB_NAVIGATION_SELECTOR = `${WEB_RAIL_SELECTOR} > div > nav`;
  const WEB_RAIL_LOGO_SELECTOR = `${WEB_RAIL_SELECTOR} > * > ${WEB_LOGO_LINK_SELECTOR}`;
  // 新版 X 把帖子外层的 role 从 link 改成 article，串帖还在列表项内多套了一层容器。
  // 继续观察实际帖子正文所在的 article，并排除嵌在其他 article 内的引用卡片，
  // 避免用户只看见引用时，就把时间轴中单独出现的原帖误记为已读。
  const TIMELINE_POST_SELECTOR = [
    'article[data-testid="tweet"]',
    'li[data-index] > [role="link"][data-href*="/status/"] > article',
    'li[data-index] [role="article"][data-href*="/status/"] > article:not(article *)'
  ].join(", ");

  // 隐藏时间轴和跳转未读必须认出同一个 Following 标签，避免在自定义清单中滚动。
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

  // Intent：同时保留 data-testid 与固定 href 两类选择器。
  // X 偶尔会更换其中一种属性，两条识别路径可以降低界面更新后功能失效的概率。
  const NAV_ITEMS = Object.freeze([
    {
      id: "explore",
      label: "Explore",
      description: "Search and trending content",
      selectors: ['[data-testid="AppTabBar_Explore_Link"]', 'a[href="/explore"]']
    },
    {
      id: "connect",
      label: "Follow suggestions",
      description: "Suggested accounts to follow",
      selectors: ['[data-testid="AppTabBar_Follow_Link"]', 'a[href="/i/connect_people"]']
    },
    {
      id: "notifications",
      label: "Notifications",
      description: "Interactions and system notifications",
      selectors: ['[data-testid="AppTabBar_Notifications_Link"]', 'a[href^="/notifications"]']
    },
    {
      id: "messages",
      // Intent：X 已将私信入口改名为 Chat；保留 messages ID，避免升级时丢失用户已有的隐藏设置。
      label: "Chat / Messages",
      description: "Chats and direct messages",
      selectors: ['[data-testid="AppTabBar_DirectMessage_Link"]', 'a[href="/i/chat"]', 'a[href="/messages"]']
    },
    {
      id: "calls",
      label: "Calls",
      description: "Audio and video calls",
      selectors: ['[data-testid="AppTabBar_Calls_Link"]', 'a[href="/i/calls"]']
    },
    {
      id: "grok",
      label: "Grok",
      description: "AI assistant entry point",
      selectors: ['a[href="/i/grok"]']
    },
    {
      id: "premium",
      label: "Premium",
      description: "Subscription entry point",
      selectors: ['[data-testid="premium-hub-tab"]', 'a[href^="/i/premium"]']
    },
    {
      id: "money",
      label: "Money",
      description: "X Money entry point",
      selectors: ['a[href="/i/money"]']
    },
    {
      id: "bookmarks",
      label: "Bookmarks",
      description: "Saved posts",
      selectors: ['a[href="/i/bookmarks"]']
    },
    {
      id: "history",
      label: "History",
      description: "Previously viewed posts",
      selectors: ['a[href="/i/history"]']
    },
    {
      id: "communities",
      label: "Communities",
      description: "Joined communities",
      selectors: ['[data-testid="AppTabBar_Communities_Link"]', 'a[href^="/i/communities"]']
    },
    {
      id: "lists",
      label: "Lists",
      description: "Custom account lists",
      selectors: ['[data-testid="AppTabBar_Lists_Link"]', 'a[href$="/lists"]', 'a[href="/i/lists"]']
    },
    {
      id: "creatorStudio",
      label: "Creator Studio",
      description: "Creator tools and monetization",
      selectors: ['a[href="/i/jf/creators/studio"]']
    },
    {
      id: "articles",
      label: "Articles",
      description: "Long-form article editor",
      selectors: ['a[href="/compose/articles"]']
    },
    {
      id: "jobs",
      label: "Jobs",
      description: "X Jobs entry point",
      selectors: ['a[href^="/jobs"]']
    },
    {
      id: "profile",
      label: "Profile",
      description: "Your profile",
      selectors: ['[data-testid="AppTabBar_Profile_Link"]', 'a:has(svg[data-icon="icon-person"])']
    },
    {
      id: "more",
      label: "More",
      description: "More features menu",
      selectors: ['[data-testid="AppTabBar_More_Menu"]', 'button:has(svg[data-icon="icon-more-dots-hor-circle"])']
    }
  ]);

  const RIGHT_ITEMS = Object.freeze([
    {
      id: "searchBox",
      label: "Search bar",
      description: "Sidebar search entry point"
    },
    {
      id: "whatsHappening",
      label: "What's happening",
      description: "Trending topics card"
    },
    {
      id: "whoToFollow",
      label: "Who to follow",
      description: "Account suggestions card"
    },
    {
      id: "grokDrawer",
      label: "Grok button",
      description: "Floating AI entry point"
    },
    {
      id: "chatDrawer",
      label: "Chat button",
      description: "Floating chat entry point"
    }
  ]);

  const POST_ITEMS = Object.freeze([
    {
      id: "accountId",
      label: "ID (@username)",
      description: "Account ID shown next to the display name"
    },
    {
      id: "verifiedBadge",
      label: "Verified badge",
      description: "X account verification badge"
    },
    {
      id: "affiliationBadge",
      label: "Affiliation badge",
      description: "Organization affiliation badge"
    },
    {
      id: "grokButton",
      label: "Ask Grok button",
      description: "Grok actions on posts"
    },
    {
      id: "shareButton",
      label: "Share button",
      description: "Share action under posts"
    }
  ]);

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    hideForYouTimeline: true,
    // Intent：新增的列表开关默认保留主页已固定的自定义列表，升级后由用户独立决定是否隐藏。
    hideCustomListTimelines: false,
    // Intent：排序菜单默认可用；升级与恢复默认值时均保留“正在关注”的下拉入口。
    hideFollowingDropdown: false,
    hideTimelineComposer: true,
    // 管理时间线属于可选操作入口；新增设置默认保持显示，由用户主动关闭后再隐藏。
    hideTimelineManageButton: false,
    // 未读计数会额外读取 Following 分页，因此默认关闭，由用户明确开启后才启动。
    showUnreadCount: false,
    // Intent：通知图标默认保留 X 原生带数字的未读气泡；开启后改为仅显示不含数字的小圆点气泡。
    notificationDotOnly: false,
    // Intent：默认仅保留高频的互动与个人入口，让首次安装和“Restore defaults”都得到用户确认过的精简导航。
    // 新增的 Calls、Money、History、Creator Studio 默认显示，由用户按需关闭；升级时也保留已有导航选择。
    hiddenNavItems: Object.freeze([
      "explore",
      "connect",
      "grok",
      "premium",
      "communities",
      "articles",
      "jobs"
    ]),
    // Intent：右栏和推文装饰默认全部收起，避免页面首次加载时先出现干扰内容或其 loading 占位。
    hiddenRightItems: Object.freeze([
      "searchBox",
      "whatsHappening",
      "whoToFollow",
      "grokDrawer",
      "chatDrawer"
    ]),
    hiddenPostItems: Object.freeze([
      "accountId",
      "verifiedBadge",
      "affiliationBadge",
      "grokButton"
    ])
  });

  const supportedNavIds = new Set(NAV_ITEMS.map((item) => item.id));
  const supportedRightIds = new Set(RIGHT_ITEMS.map((item) => item.id));
  const supportedPostIds = new Set(POST_ITEMS.map((item) => item.id));

  function normalizeItemIds(candidateIds, supportedIds, defaultIds) {
    return Array.isArray(candidateIds)
      ? candidateIds.filter((id, index, allIds) => (
        supportedIds.has(id) && allIds.indexOf(id) === index
      ))
      : [...defaultIds];
  }

  function normalizeSettings(value) {
    const candidate = value && typeof value === "object" ? value : {};
    const hiddenNavItems = normalizeItemIds(
      candidate.hiddenNavItems,
      supportedNavIds,
      DEFAULT_SETTINGS.hiddenNavItems
    );
    const hiddenRightItems = normalizeItemIds(
      candidate.hiddenRightItems,
      supportedRightIds,
      DEFAULT_SETTINGS.hiddenRightItems
    );
    const hiddenPostItems = normalizeItemIds(
      candidate.hiddenPostItems,
      supportedPostIds,
      DEFAULT_SETTINGS.hiddenPostItems
    );

    return {
      // Intent：旧版本的已保存设置没有 enabled 字段；升级后应保持插件继续启用，避免行为突然改变。
      enabled: typeof candidate.enabled === "boolean"
        ? candidate.enabled
        : DEFAULT_SETTINGS.enabled,
      hideForYouTimeline: typeof candidate.hideForYouTimeline === "boolean"
        ? candidate.hideForYouTimeline
        : DEFAULT_SETTINGS.hideForYouTimeline,
      hideCustomListTimelines: typeof candidate.hideCustomListTimelines === "boolean"
        ? candidate.hideCustomListTimelines
        : DEFAULT_SETTINGS.hideCustomListTimelines,
      hideFollowingDropdown: typeof candidate.hideFollowingDropdown === "boolean"
        ? candidate.hideFollowingDropdown
        : DEFAULT_SETTINGS.hideFollowingDropdown,
      hideTimelineComposer: typeof candidate.hideTimelineComposer === "boolean"
        ? candidate.hideTimelineComposer
        : DEFAULT_SETTINGS.hideTimelineComposer,
      hideTimelineManageButton: typeof candidate.hideTimelineManageButton === "boolean"
        ? candidate.hideTimelineManageButton
        : DEFAULT_SETTINGS.hideTimelineManageButton,
      showUnreadCount: typeof candidate.showUnreadCount === "boolean"
        ? candidate.showUnreadCount
        : DEFAULT_SETTINGS.showUnreadCount,
      notificationDotOnly: typeof candidate.notificationDotOnly === "boolean"
        ? candidate.notificationDotOnly
        : DEFAULT_SETTINGS.notificationDotOnly,
      hiddenNavItems,
      hiddenRightItems,
      hiddenPostItems
    };
  }

  globalScope.BetterXSettings = Object.freeze({
    STORAGE_KEY,
    UNREAD_DIAGNOSTIC_KEY,
    WEB_RAIL_SELECTOR,
    WEB_NAVIGATION_SELECTOR,
    WEB_RAIL_LOGO_SELECTOR,
    TIMELINE_POST_SELECTOR,
    findHomeTimeline,
    NAV_ITEMS,
    RIGHT_ITEMS,
    POST_ITEMS,
    DEFAULT_SETTINGS,
    normalizeSettings
  });
})(globalThis);
