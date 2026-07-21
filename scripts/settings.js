(function exposeSettingsModel(globalScope) {
  "use strict";

  const STORAGE_KEY = "betterXSettings";

  // Intent：同时保留 data-testid 与固定 href 两类选择器。
  // X 偶尔会更换其中一种属性，两条识别路径可以降低界面更新后功能失效的概率。
  const NAV_ITEMS = Object.freeze([
    {
      id: "explore",
      label: "探索",
      description: "搜索与热门内容",
      selectors: ['[data-testid="AppTabBar_Explore_Link"]', 'a[href="/explore"]']
    },
    {
      id: "connect",
      label: "关注推荐",
      description: "推荐关注的账号",
      selectors: ['[data-testid="AppTabBar_Follow_Link"]', 'a[href="/i/connect_people"]']
    },
    {
      id: "notifications",
      label: "通知",
      description: "互动与系统通知",
      selectors: ['[data-testid="AppTabBar_Notifications_Link"]', 'a[href^="/notifications"]']
    },
    {
      id: "messages",
      label: "私信",
      description: "聊天与消息",
      selectors: ['[data-testid="AppTabBar_DirectMessage_Link"]', 'a[href="/i/chat"]', 'a[href="/messages"]']
    },
    {
      id: "grok",
      label: "Grok",
      description: "AI 助手入口",
      selectors: ['a[href="/i/grok"]']
    },
    {
      id: "premium",
      label: "Premium",
      description: "订阅服务入口",
      selectors: ['[data-testid="premium-hub-tab"]', 'a[href^="/i/premium"]']
    },
    {
      id: "bookmarks",
      label: "书签",
      description: "已收藏的帖子",
      selectors: ['a[href="/i/bookmarks"]']
    },
    {
      id: "communities",
      label: "社群",
      description: "加入的社区",
      selectors: ['[data-testid="AppTabBar_Communities_Link"]', 'a[href^="/i/communities"]']
    },
    {
      id: "lists",
      label: "列表",
      description: "自定义账号列表",
      selectors: ['[data-testid="AppTabBar_Lists_Link"]', 'a[href$="/lists"]', 'a[href="/i/lists"]']
    },
    {
      id: "articles",
      label: "文章",
      description: "长文章编辑入口",
      selectors: ['a[href="/compose/articles"]']
    },
    {
      id: "jobs",
      label: "招聘",
      description: "X Jobs 入口",
      selectors: ['a[href^="/jobs"]']
    },
    {
      id: "profile",
      label: "个人资料",
      description: "自己的个人主页",
      selectors: ['[data-testid="AppTabBar_Profile_Link"]']
    },
    {
      id: "more",
      label: "更多",
      description: "更多功能菜单",
      selectors: ['[data-testid="AppTabBar_More_Menu"]']
    }
  ]);

  const RIGHT_ITEMS = Object.freeze([
    {
      id: "searchBox",
      label: "搜索框",
      description: "右侧搜索入口"
    },
    {
      id: "whatsHappening",
      label: "有什么新鲜事",
      description: "热门趋势卡片"
    },
    {
      id: "whoToFollow",
      label: "推荐关注的人",
      description: "账号推荐卡片"
    },
    {
      id: "grokDrawer",
      label: "Grok 按钮",
      description: "右下角 AI 悬浮入口"
    },
    {
      id: "chatDrawer",
      label: "聊天按钮",
      description: "右下角聊天悬浮入口"
    }
  ]);

  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    hideForYouTimeline: true,
    // 发帖区域是用户主动创作的入口，新开关默认关闭，避免更新插件后未经选择就改变主页布局。
    hideTimelineComposer: false,
    hiddenNavItems: Object.freeze(["explore", "connect", "grok", "premium"]),
    // 新增设置默认保持显示，避免版本升级后未经用户选择就改变已有页面布局。
    hiddenRightItems: Object.freeze([])
  });

  const supportedNavIds = new Set(NAV_ITEMS.map((item) => item.id));
  const supportedRightIds = new Set(RIGHT_ITEMS.map((item) => item.id));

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

    return {
      // Intent：旧版本的已保存设置没有 enabled 字段；升级后应保持插件继续启用，避免行为突然改变。
      enabled: typeof candidate.enabled === "boolean"
        ? candidate.enabled
        : DEFAULT_SETTINGS.enabled,
      hideForYouTimeline: typeof candidate.hideForYouTimeline === "boolean"
        ? candidate.hideForYouTimeline
        : DEFAULT_SETTINGS.hideForYouTimeline,
      hideTimelineComposer: typeof candidate.hideTimelineComposer === "boolean"
        ? candidate.hideTimelineComposer
        : DEFAULT_SETTINGS.hideTimelineComposer,
      hiddenNavItems,
      hiddenRightItems
    };
  }

  globalScope.BetterXSettings = Object.freeze({
    STORAGE_KEY,
    NAV_ITEMS,
    RIGHT_ITEMS,
    DEFAULT_SETTINGS,
    normalizeSettings
  });
})(globalThis);
