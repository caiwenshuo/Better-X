(function installTimelineBridge() {
  "use strict";

  if (window.__betterXTimelineBridgeInstalled) {
    return;
  }
  window.__betterXTimelineBridgeInstalled = true;

  const PAGE_EVENT = "better-x:timeline-page";
  const ENABLE_EVENT = "better-x:timeline-capture-enable";
  const DISABLE_EVENT = "better-x:timeline-capture-disable";
  const START_EVENT = "better-x:timeline-start";
  const NEXT_EVENT = "better-x:timeline-request-next";
  const STOP_EVENT = "better-x:timeline-stop";
  const ERROR_EVENT = "better-x:timeline-error";
  // 新版 Relay 请求在操作名末尾加 Query，且可能发往 api.x.com。
  // 只识别 Following 操作，避免把并行请求的算法推荐流计入未读。
  const HOME_TIMELINE_PATTERN = /\/graphql\/[^/]+\/HomeLatestTimeline(?:Query)?(?:\/|$)/;
  const MAX_REQUEST_COUNT = 100;
  const originalFetch = window.fetch.bind(window);
  const OriginalXMLHttpRequest = window.XMLHttpRequest;

  let latestRequestTemplate = null;
  let initialRequestTemplate = null;
  let lastInitialPage = null;
  let pageSequence = 0;
  let manualRequestController = null;
  let bridgeEnabled = false;

  function emit(name, detail) {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  }

  function isHomeTimelineUrl(value) {
    try {
      return HOME_TIMELINE_PATTERN.test(new URL(String(value), location.href).pathname);
    } catch (_error) {
      return false;
    }
  }

  function getFetchInputUrl(input) {
    if (input && typeof input.url === "string") {
      return input.url;
    }
    return String(input);
  }

  function parseJson(value) {
    if (typeof value !== "string" || !value.trim()) {
      return null;
    }

    try {
      return JSON.parse(value);
    } catch (_error) {
      return null;
    }
  }

  function readVariables(url, bodyJson) {
    try {
      const urlVariables = new URL(url, location.href).searchParams.get("variables");
      const parsedUrlVariables = parseJson(urlVariables);
      if (parsedUrlVariables && typeof parsedUrlVariables === "object") {
        return parsedUrlVariables;
      }
    } catch (_error) {
      // POST 请求未必包含 query 参数，继续从请求体读取。
    }

    if (!bodyJson || typeof bodyJson !== "object") {
      return {};
    }

    if (bodyJson.variables && typeof bodyJson.variables === "object") {
      return bodyJson.variables;
    }

    return parseJson(bodyJson.variables) || {};
  }

  function cloneHeaders(headers) {
    try {
      return Array.from(new Headers(headers || undefined).entries());
    } catch (_error) {
      return [];
    }
  }

  async function describeFetchRequest(input, init) {
    let request;
    try {
      request = new Request(input, init);
    } catch (_error) {
      return null;
    }

    if (!isHomeTimelineUrl(request.url)) {
      return null;
    }

    let bodyText = "";
    if (request.method !== "GET" && request.method !== "HEAD") {
      try {
        bodyText = await request.clone().text();
      } catch (_error) {
        bodyText = typeof init?.body === "string" ? init.body : "";
      }
    }

    const bodyJson = parseJson(bodyText);
    const variables = readVariables(request.url, bodyJson);
    return {
      url: request.url,
      method: request.method,
      headers: cloneHeaders(request.headers),
      bodyText,
      bodyJson,
      variables,
      isInitial: !variables.cursor,
      requestCursor: typeof variables.cursor === "string" ? variables.cursor : null
    };
  }

  function unwrapTweetResult(result) {
    let current = result;
    for (let depth = 0; depth < 4 && current && typeof current === "object"; depth += 1) {
      if (typeof current.rest_id === "string") {
        return current;
      }
      current = current.tweet || current.result;
    }
    return null;
  }

  function isPromotedItem(itemContent) {
    return itemContent?.promoted_metadata != null || itemContent?.promotedMetadata != null;
  }

  function extractItemId(itemContent) {
    if (isPromotedItem(itemContent)) {
      return null;
    }
    const result = unwrapTweetResult(itemContent?.tweet_results?.result);
    if (!result) {
      return null;
    }

    // Intent：Following API 中的转推条目以“转推动作”的包装 Tweet 作为 result，
    // 但 X 卡片展示并链接到 retweeted_status_result 中的原推文。若保存包装 ID，
    // IntersectionObserver 之后永远只能读到原推文 ID，造成已浏览的转推一直残留在未读数中。
    // 这里只展开 retweet，不展开 quoted_status_result；引用推文的主卡片仍然是外层推文。
    const retweetedResult = unwrapTweetResult(
      result.legacy?.retweeted_status_result?.result
        || result.retweeted_status_result?.result
        || result.retweeted_status_results?.result
        || result.legacy?.retweeted_status_results?.result
    );
    const displayedResult = retweetedResult || result;
    return /^\d+$/.test(displayedResult.rest_id || "")
      ? displayedResult.rest_id
      : null;
  }

  function extractEntryIds(entry) {
    const entryId = String(entry?.entry_id || entry?.entryId || "");
    const content = entry?.content;
    // 旧版 URT 以 itemContent 包装帖子，新版 Relay 则使用 content。
    const itemContent = content?.content || content?.itemContent;
    // Intent：X 会把 promoted-tweet 广告混在 Following 时间轴响应中，但广告可能被 X Premium、
    // 广告拦截器或其他扩展在渲染前移除。若把它们计入未读，页面将永远没有对应 article 能进入
    // 可视区并完成扣减。未读进度只统计普通时间轴内容，因此在响应解析边界直接排除广告条目。
    if (/^promoted-tweet-/.test(entryId) || isPromotedItem(itemContent)) {
      return [];
    }

    const ids = [];
    const directId = extractItemId(itemContent);
    if (directId) {
      ids.push(directId);
    }

    const moduleItems = Array.isArray(content?.items) ? content.items : [];
    moduleItems.forEach((moduleItem) => {
      const item = moduleItem?.item || moduleItem;
      const id = extractItemId(item?.content || item?.itemContent);
      if (id) {
        ids.push(id);
      }
    });

    // Intent：仅把 entryId 作为主推文缺少 tweet_results 时的回退。
    // 不递归扫描整个响应，避免把引用推文、推荐卡片中的推文误计为新的时间轴条目。
    if (ids.length === 0) {
      const fallbackMatch = entryId.match(/^tweet-(\d+)$/);
      if (fallbackMatch) {
        ids.push(fallbackMatch[1]);
      }
    }

    return ids;
  }

  function collectTimelineEntries(value, result, visited) {
    if (!value || typeof value !== "object" || visited.has(value)) {
      return;
    }
    visited.add(value);

    if (Array.isArray(value.entries)) {
      value.entries.forEach((entry) => result.push(entry));
    }
    if ((value.__typename || value.type) === "TimelineAddToModule") {
      result.push({ content: { items: value.module_items || value.moduleItems } });
    }

    Object.values(value).forEach((child) => {
      if (child && typeof child === "object") {
        collectTimelineEntries(child, result, visited);
      }
    });
  }

  function findBottomCursor(value, visited = new Set()) {
    if (!value || typeof value !== "object" || visited.has(value)) {
      return null;
    }
    visited.add(value);

    if ((value.cursor_type || value.cursorType) === "Bottom" && typeof value.value === "string") {
      return value.value;
    }

    for (const child of Object.values(value)) {
      const cursor = findBottomCursor(child, visited);
      if (cursor) {
        return cursor;
      }
    }
    return null;
  }

  function parseTimelinePage(payload, requestMeta, manual) {
    if (!payload || typeof payload !== "object") {
      return null;
    }

    const entries = [];
    collectTimelineEntries(payload, entries, new Set());
    const seenIds = new Set();
    const entryIds = [];
    entries.forEach((entry) => {
      extractEntryIds(entry).forEach((id) => {
        if (!seenIds.has(id)) {
          seenIds.add(id);
          entryIds.push(id);
        }
      });
    });

    const bottomCursor = findBottomCursor(payload);
    if (entryIds.length === 0 && !bottomCursor) {
      return null;
    }

    return {
      pageId: ++pageSequence,
      entryIds,
      bottomCursor,
      requestCursor: requestMeta?.requestCursor || null,
      isInitial: Boolean(requestMeta?.isInitial),
      manual: Boolean(manual)
    };
  }

  function publishPage(payload, requestMeta, manual) {
    const page = parseTimelinePage(payload, requestMeta, manual);
    if (!page) {
      return;
    }

    if (page.isInitial) {
      lastInitialPage = page;
    }
    emit(PAGE_EVENT, page);
  }

  window.fetch = function betterXFetch(input, init) {
    if (!isHomeTimelineUrl(getFetchInputUrl(input))) {
      return originalFetch(input, init);
    }

    // Intent：先把 X 的原请求交给原生 fetch，再旁路读取元数据，确保 Request 的所有权和
    // body 生命周期始终由页面优先。未读关闭时只保存 Following 请求模板，不克隆或解析响应；
    // 用户在已打开页面中稍后开启开关时，可复用模板补取首屏，而无需强制刷新整个 X 页面。
    const responsePromise = originalFetch(input, init);
    const metadataPromise = describeFetchRequest(input, init);

    responsePromise.then(async (response) => {
      // 在等待请求元数据前克隆响应。新版 Relay 收到 fetch 结果后会立即读 body，
      // 若先 await，页面可能已经占用原响应流，导致开启未读的用户漏掉首屏。
      const responseCopy = bridgeEnabled ? response.clone() : null;
      const requestMeta = await metadataPromise;
      if (!requestMeta) {
        return;
      }

      latestRequestTemplate = requestMeta;
      if (requestMeta.isInitial) {
        initialRequestTemplate = requestMeta;
      }
      if (!bridgeEnabled) {
        return;
      }
      if (!responseCopy) {
        if (requestMeta.isInitial && !lastInitialPage) {
          requestInitialPage();
        }
        return;
      }
      try {
        const payload = await responseCopy.json();
        if (bridgeEnabled) {
          publishPage(payload, requestMeta, false);
        }
      } catch (_error) {
        // X 偶尔会中断或返回非 JSON 响应；不能让计数功能改变页面原请求的结果。
      }
    }).catch(() => {
      // 原生 fetch 的错误仍由调用方处理，这里只放弃旁路观察。
    });

    return responsePromise;
  };

  if (OriginalXMLHttpRequest) {
    const originalOpen = OriginalXMLHttpRequest.prototype.open;
    const originalSetRequestHeader = OriginalXMLHttpRequest.prototype.setRequestHeader;
    const originalSend = OriginalXMLHttpRequest.prototype.send;

    OriginalXMLHttpRequest.prototype.open = function betterXOpen(method, url, ...rest) {
      let resolvedUrl;
      try {
        resolvedUrl = new URL(String(url), location.href).href;
      } catch (_error) {
        resolvedUrl = String(url);
      }
      this.__betterXRequest = {
        method: String(method || "GET").toUpperCase(),
        url: resolvedUrl,
        headers: []
      };
      return originalOpen.call(this, method, url, ...rest);
    };

    OriginalXMLHttpRequest.prototype.setRequestHeader = function betterXSetRequestHeader(name, value) {
      if (this.__betterXRequest) {
        this.__betterXRequest.headers.push([String(name), String(value)]);
      }
      return originalSetRequestHeader.call(this, name, value);
    };

    OriginalXMLHttpRequest.prototype.send = function betterXSend(body) {
      const captured = this.__betterXRequest;
      if (captured && isHomeTimelineUrl(captured.url)) {
        const bodyText = typeof body === "string" ? body : "";
        const bodyJson = parseJson(bodyText);
        const variables = readVariables(captured.url, bodyJson);
        const requestMeta = {
          ...captured,
          bodyText,
          bodyJson,
          variables,
          isInitial: !variables.cursor,
          requestCursor: typeof variables.cursor === "string" ? variables.cursor : null
        };
        latestRequestTemplate = requestMeta;
        if (requestMeta.isInitial) {
          initialRequestTemplate = requestMeta;
        }

        if (bridgeEnabled) {
          this.addEventListener("load", () => {
            try {
              const payload = this.responseType === "json"
                ? this.response
                : JSON.parse(this.responseText);
              publishPage(payload, requestMeta, false);
            } catch (_error) {
              // 与 fetch 分支相同，只观察可解析的时间轴响应。
            }
          }, { once: true });
        }
      }

      return originalSend.call(this, body);
    };
  }

  function updateRequestVariables(template, cursor, requestedCount) {
    const count = Math.max(1, Math.min(
      MAX_REQUEST_COUNT,
      Number.isFinite(Number(requestedCount)) ? Number(requestedCount) : MAX_REQUEST_COUNT,
      Number.isFinite(Number(template.variables?.count))
        ? Number(template.variables.count)
        : MAX_REQUEST_COUNT
    ));
    const nextVariables = {
      ...template.variables,
      cursor,
      count
    };

    if (template.method === "GET" || template.method === "HEAD") {
      const nextUrl = new URL(template.url, location.href);
      nextUrl.searchParams.set("variables", JSON.stringify(nextVariables));
      return {
        url: nextUrl.href,
        body: undefined,
        variables: nextVariables
      };
    }

    const nextBody = template.bodyJson && typeof template.bodyJson === "object"
      ? { ...template.bodyJson }
      : {};
    nextBody.variables = typeof nextBody.variables === "string"
      ? JSON.stringify(nextVariables)
      : nextVariables;
    return {
      url: template.url,
      body: JSON.stringify(nextBody),
      variables: nextVariables
    };
  }

  async function requestNextPage(cursor, requestedCount) {
    if (manualRequestController || !latestRequestTemplate) {
      return;
    }

    const request = updateRequestVariables(latestRequestTemplate, cursor, requestedCount);
    const requestMeta = {
      ...latestRequestTemplate,
      url: request.url,
      bodyText: request.body || "",
      variables: request.variables,
      isInitial: false,
      requestCursor: cursor
    };
    const controller = new AbortController();
    manualRequestController = controller;

    try {
      // Intent：复用 X 自己刚刚发出的请求模板，而不是硬编码经常变化的 GraphQL query id、
      // features 或鉴权头。使用原始 fetch 可避免我们的观察器把这次手动分页再次当成页面原请求。
      const response = await originalFetch(request.url, {
        method: latestRequestTemplate.method,
        headers: latestRequestTemplate.headers,
        body: request.body,
        credentials: "include",
        signal: controller.signal
      });
      if (!response.ok) {
        throw new Error(`Timeline request failed with ${response.status}`);
      }
      const payload = await response.json();
      publishPage(payload, requestMeta, true);
    } catch (error) {
      if (error?.name !== "AbortError") {
        emit(ERROR_EVENT, { message: "Unable to load the next timeline page." });
      }
    } finally {
      if (manualRequestController === controller) {
        manualRequestController = null;
      }
    }
  }

  async function requestInitialPage() {
    if (manualRequestController || !initialRequestTemplate || lastInitialPage) {
      return;
    }

    const template = initialRequestTemplate;
    const controller = new AbortController();
    manualRequestController = controller;
    // 后续分页必须沿用与这次首屏一致的 query、features 和鉴权头，不能继续使用用户在关闭期间
    // 可能滚动到的旧分页模板，否则 cursor 虽然正确，响应快照却可能不属于同一条时间轴。
    latestRequestTemplate = template;

    try {
      const response = await originalFetch(template.url, {
        method: template.method,
        headers: template.headers,
        body: template.method === "GET" || template.method === "HEAD"
          ? undefined
          : template.bodyText || undefined,
        credentials: "include",
        signal: controller.signal
      });
      if (!response.ok) {
        throw new Error(`Initial timeline request failed with ${response.status}`);
      }
      const payload = await response.json();
      publishPage(payload, template, true);
    } catch (error) {
      if (error?.name !== "AbortError") {
        emit(ERROR_EVENT, { message: "Unable to initialize unread posts." });
      }
    } finally {
      if (manualRequestController === controller) {
        manualRequestController = null;
      }
    }
  }

  window.addEventListener(START_EVENT, () => {
    if (bridgeEnabled && lastInitialPage) {
      emit(PAGE_EVENT, lastInitialPage);
    }
  });

  window.addEventListener(NEXT_EVENT, (event) => {
    if (!bridgeEnabled) {
      return;
    }
    const cursor = event.detail?.cursor;
    const remaining = Number(event.detail?.remaining);
    if (typeof cursor !== "string" || !cursor || cursor.length > 2048) {
      return;
    }
    if (!Number.isFinite(remaining) || remaining < 1 || remaining > MAX_REQUEST_COUNT) {
      return;
    }
    requestNextPage(cursor, remaining);
  });

  window.addEventListener(STOP_EVENT, () => {
    manualRequestController?.abort();
    manualRequestController = null;
  });

  window.addEventListener(ENABLE_EVENT, () => {
    const wasEnabled = bridgeEnabled;
    bridgeEnabled = true;
    if (!wasEnabled && !lastInitialPage && initialRequestTemplate) {
      requestInitialPage();
    }
  });

  window.addEventListener(DISABLE_EVENT, () => {
    bridgeEnabled = false;
    manualRequestController?.abort();
    manualRequestController = null;
    latestRequestTemplate = null;
    lastInitialPage = null;
  });
})();
