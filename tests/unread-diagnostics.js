// 在本地 HTTP fixture 上运行：playwright-cli run-code --filename tests/unread-diagnostics.js
async (page) => {
  const fixture = new URL("/tests/x-web-fixture.html?unreadOnLoad=1", page.url());
  const popup = new URL("/popup.html", fixture);
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const count = page.locator(".better-x-unread-count");
  const report = () => page.evaluate(() => unreadDiagnostic);
  const load = async (fault, expected = fault ? "?" : "2") => {
    fixture.searchParams.set("unreadFault", fault);
    await page.goto(fixture.href);
    await page.waitForFunction((value) => document.querySelector(".better-x-unread-count")?.textContent === value,
      expected, { timeout: 5000 });
    return report();
  };
  const checkPrivacy = (data) => {
    assert(!/private|page-2|9876543210987654321|https?:|cursor_type|entryIds|readPostIds|lastReadId/i.test(JSON.stringify(data)),
      "报告泄露了正文、请求参数、游标或帖子 ID");
  };

  await page.setViewportSize({ width: 1400, height: 900 });
  assert(await load("") === null, "正常统计不能写入故障报告");
  for (const [fault, reason, status] of [
    ["http", "http_error", 429], ["network", "network_error", null], ["json", "invalid_json", 200]
  ]) {
    const failure = await load(fault);
    assert(failure.reason === reason && failure.failedRequest.status === status, fault + " 失败原因丢失");
    assert(failure.pageCount === 1 && failure.failedRequest.phase === "next", "请求失败前应已收到首屏");
    assert(failure.failedRequest.method === "GET" && failure.timeline === "following", "请求上下文错误");
    checkPrivacy(failure);
  }

  const missing = await load("missing");
  assert(missing.reason === "missing_cursor" && missing.pages[1].hasGraphQLErrors, "丢失游标时应保留 GraphQL 局部异常标记");
  assert(missing.pages[1].next === null && missing.pages[1].status === 200, "应区分缺少游标与 HTTP 失败");
  checkPrivacy(missing);

  for (const scenario of ["duplicate", "native-first"]) {
    assert(await load(scenario, "2") === null, "重复响应不得生成故障报告");
    assert(await page.evaluate(() => timelineRequests.filter((r) => r.cursor === "private-next").length === 1),
      "同一页先后返回两次时只能推进一次");
  }
  assert(await page.evaluate(() => cancelledBackup), "X 抢先返回时应取消仍在途的扩展补页");
  assert(await load("overlap", "3") === null, "跨位置的乱序响应不能让正常补页中断");
  const manual = await page.evaluate(() => timelineRequests.filter((r) => r.manual));
  assert(manual.map((r) => r.cursor).join() === "page-2,private-3,private-4,private-end"
    && manual.every((r) => r.enableRanking === false), "无新增帖也应继续，且乱序响应不能替换首屏的请求参数");

  const selfLoop = await load("self-loop");
  assert(selfLoop.reason === "repeated_cursor" && selfLoop.pageCount === 2, "游标指向自身时必须终止");
  const loop = await load("loop");
  const [first, next, repeated, last] = loop.pages;
  assert(loop.reason === "repeated_cursor" && loop.pageCount === 4 && last.from === 2 && last.next === 1,
    "真实的多页循环应保留故障日志");
  assert(first.next === 1 && next.from === 1 && next.next === 2 && repeated.from === 1 && repeated.next === 2,
    "跨来源重复分页应使用相同的匿名序号");
  assert(next.source !== repeated.source && next.newPosts === 1 && repeated.newPosts === 0 && repeated.ignored && !last.ignored,
    "报告应标记被忽略的响应，区分真正的游标循环");
  assert(await page.evaluate(() => readState.lastReadId === "110"), "报告写入不得修改已读边界");
  checkPrivacy(loop);

  await page.locator("#custom-list").click();
  await page.evaluate(() => {
    // 不信任页面事件中的附加字段，包括任意 reason、原始错误消息和伪造状态码。
    const send = (type, detail) => window.dispatchEvent(new CustomEvent("better-x:timeline-" + type, { detail }));
    const post = (i) => String(3000 + i);
    for (let i = 0; i < 12; i++) {
      send("page", {
        isInitial: i === 0, pageId: 100 + i, entryIds: [post(i)],
        requestCursor: i ? "private-" + i : null, bottomCursor: "private-" + (i + 1),
        method: "private method", status: 9999
      });
    }
    send("error", { reason: "private reason", message: "private error", status: 9999 });
  });
  const bounded = await report();
  assert(bounded.pages.length === 8 && bounded.pages[0].number === 5 && bounded.pageCount === 12, "仅保留末尾八页");
  assert(bounded.timeline === "custom" && bounded.reason === "request_error" && bounded.failedRequest.status === null,
    "自定义列表或异常字段处理错误");
  checkPrivacy(bounded);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("better-x:timeline-page", {
    detail: { pageId: 999, isInitial: true, entryIds: ["3001", "110"] }
  })));
  assert(await count.textContent() === "1" && (await report()).at === bounded.at, "恢复成功后仍应保留报告");

  // 模拟关闭页面后再打开弹窗，替换测试页剪贴板，避免碰到用户真实剪贴板。
  await page.addInitScript((saved) => {
    if (location.pathname !== "/popup.html") return;
    const listeners = [];
    const mode = new URL(location.href).searchParams.get("storage");
    window.fixtureLocal = { betterXUnreadDiagnostic: saved, betterXUnreadState: { lastReadId: "110" } };
    if (mode === "empty") delete fixtureLocal.betterXUnreadDiagnostic;
    window.chrome.runtime ||= {};
    window.chrome.storage = {
      sync: { get: (defaults, cb) => cb(defaults), set: (_data, cb) => cb() },
      local: {
        get: (key, cb) => {
          if (mode === "error") {
            chrome.runtime.lastError = { message: "fixture failure" };
            cb();
            delete chrome.runtime.lastError;
          } else {
            cb({ [key]: fixtureLocal[key] });
          }
        },
        remove: (key, cb) => {
          const oldValue = fixtureLocal[key];
          delete fixtureLocal[key];
          listeners.forEach((fn) => fn({ [key]: { oldValue } }, "local"));
          cb();
        }
      },
      onChanged: { addListener: (fn) => listeners.push(fn) }
    };
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => {
      if (window.rejectCopy) throw new Error("denied");
      window.copied = text;
    } } });
  }, loop);
  await page.setViewportSize({ width: 380, height: 600 });
  const trigger = page.getByRole("button", { name: "Diagnostics", exact: true });
  const panel = page.locator("#unread-diagnostics");
  const state = page.locator("#diagnostic-state");
  const checkFooter = async () => {
    const [left, right] = await Promise.all([page.locator("#restore-defaults").boundingBox(), trigger.boundingBox()]);
    assert(left && right && Math.abs(left.y - right.y) < 1 && Math.abs(left.x - (380 - right.x - right.width)) < 1
      && right.x > 280 && right.y + right.height <= 600, "诊断入口应和恢复默认设置在页脚同一行，两端对齐");
    assert(await panel.isHidden() && await state.isHidden(), "点击入口之前不能展示报告状态或内容");
  };
  const checkEmpty = async () => {
    assert(await state.isVisible() && await state.textContent() === "No report yet", "没有报告时仍须显示诊断说明");
    assert(await page.locator("#diagnostic-reason").isVisible() && (await page.locator("#diagnostic-reason").textContent()).includes("?"),
      "空状态需要说明何时会生成报告");
    assert(await page.locator("#copy-diagnostic").isHidden() && await page.locator("#clear-diagnostic").isHidden()
      && await page.locator("#diagnostic-report").inputValue() === "", "没有报告时不应显示操作按钮或残留报告");
  };
  await page.goto(popup.href + "?storage=error");
  await trigger.click();
  assert(await state.textContent() === "Unavailable", "本地存储读取失败不能显示为无报告");
  await page.goto(popup.href + "?storage=empty");
  assert((await trigger.boundingBox()).y > 600, "诊断入口不应再出现在时间线设置里");
  await page.locator("#restore-defaults").click();
  assert(await page.locator("#save-status").textContent() === "Saved and applied", "页脚仍应展示设置保存反馈");
  await checkFooter();
  await trigger.click();
  await checkEmpty();
  await page.keyboard.press("Escape");
  await checkFooter();
  await page.goto(popup.href);
  await trigger.scrollIntoViewIfNeeded();
  await checkFooter();
  await trigger.click();
  const box = await panel.boundingBox();
  assert(box && box.y >= 0 && box.y + box.height <= (await trigger.boundingBox()).y && await state.textContent() === "Report saved",
    "报告应完整显示在页脚上方，不能遮挡入口");
  await page.locator("#copy-diagnostic").click();
  const copied = await page.evaluate(() => JSON.parse(window.copied));
  assert(copied.at === loop.at && copied.reason === loop.reason, "复制的不是最后一份失败报告");
  checkPrivacy(copied);
  await page.evaluate(() => { window.rejectCopy = true; });
  await page.locator("#copy-diagnostic").click();
  assert(await page.locator("#diagnostic-report").evaluate((field) =>
    document.activeElement === field && field.selectionStart === 0 && field.selectionEnd === field.value.length),
    "剪贴板拒绝时应选中完整报告");
  await page.locator("#clear-diagnostic").click();
  await checkEmpty();
  await trigger.click();
  await checkFooter();
  assert(await page.evaluate(() =>
    !fixtureLocal.betterXUnreadDiagnostic && fixtureLocal.betterXUnreadState.lastReadId === "110"),
    "清除诊断时不能清除已读进度");
  return { passed: ["HTTP、网络和 JSON 失败", "缺失游标与局部错误", "重复和乱序分页、补页取消、真实游标循环",
    "匿名化与八页上限", "成功后保留", "页脚入口与保存提示、展开及收起", "无报告和读取失败提示", "弹窗复制、拒绝剪贴板时手动复制及独立清除"] };
}
