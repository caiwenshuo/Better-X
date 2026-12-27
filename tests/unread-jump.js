// 在本地 HTTP fixture 上运行：playwright-cli run-code --filename tests/unread-jump.js
async (page) => {
  await page.setViewportSize({ width: 1400, height: 700 });
  const fixture = new URL("/tests/x-web-fixture.html?unreadOnLoad=1", page.url());
  const badge = page.locator(".better-x-unread-badge");
  const jump = page.getByRole("menuitem", { name: "Jump to next unread" });
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const waitForCount = (count) => page.waitForFunction(
    (value) => document.querySelector(".better-x-unread-count")?.textContent === value,
    String(count), { timeout: 10000 }
  );
  const load = async () => {
    await page.goto(fixture.href);
    await waitForCount(2);
    await page.waitForFunction(() => readState.readPostIds.includes("120"));
  };
  const go = async () => {
    await badge.click();
    await jump.click();
  };
  const startLongJump = async () => {
    const start = await page.evaluate(() => scrollY);
    await go();
    await page.waitForFunction((from) => scrollY > from, start);
  };
  const assertStopped = async () => {
    // 跨过分页延迟和缺口复查时间，直接确认取消后没有残留滚动。
    const stopped = await page.evaluate(() => scrollY);
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 450)));
    assert(await page.evaluate(() => scrollY) === stopped, "取消后仍有残留滚动");
  };
  const atTarget = async (selector) => {
    const rect = await page.locator(selector).boundingBox();
    assert(rect && rect.y >= 56 && rect.y < 200, selector + " 未定位到吸顶栏下方");
  };

  await load();
  await badge.click();
  assert(await jump.evaluate((button) => document.activeElement === button), "菜单默认焦点应在跳转操作上");
  await page.keyboard.press("Enter");
  await waitForCount(1);
  await atTarget("#repost");
  await go();
  await waitForCount(0);
  await atTarget("#legacy-post");
  await badge.click();
  assert(await jump.isDisabled(), "已读完时不应跳转");
  await page.keyboard.press("Escape");

  // 从第 3 张卡片直接读起，如果下面没有未读，应能回到上方漏掉的第 2 张。
  await load();
  await page.locator("#legacy-post").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await waitForCount(1);
  await go();
  await waitForCount(0);
  await atTarget("#repost");

  await load();
  await page.locator("#custom-list").click();
  await badge.click();
  assert(await jump.isDisabled(), "不应在自定义清单中滚动关注流");
  await page.keyboard.press("Escape");

  // 复现真实首页的分布：192 条里仅 155～170（不含 165）未读。X 每次只挂载
  // 视口周围几张卡片，到达底部后异步加载下一页。第 155 条是同一行里的第二条回复。
  const virtualFeed = async () => {
    await load();
    await page.evaluate(() => {
      const list = document.getElementById("timeline");
      const height = 700;
      const ids = Array.from({ length: 192 }, (_, i) => String(10001 + i));
      const readPostIds = ids.filter((_, i) => i < 154 || i === 164 || i >= 170);
      applyFixtureReadState({ lastReadId: "110", readPostIds });
      // 禁止测试页末尾的回复框成为滚动锚点，否则即使按 Esc 后不再滚动，
      // 浏览器也会因追加内容一直追到列表底部。下面只在目标所在页显式模拟一次越过。
      document.documentElement.style.overflowAnchor = "none";
      list.style.cssText = "position:relative;padding:0";
      let loaded = 20;
      let loading = false;
      const draw = () => {
        const first = Math.max(0, Math.floor(-list.getBoundingClientRect().top / height));
        list.style.height = loaded * height + "px";
        const rows = [];
        for (let i = Math.max(0, first - 3); i < Math.min(first + 5, loaded); i++) {
          if (i === 154) continue;
          const row = document.createElement("li");
          row.dataset.index = String(i);
          row.style.cssText = "position:absolute;width:100%;top:" + (i * height) + "px";
          for (const id of i === 153 ? [ids[153], ids[154]] : [ids[i]]) {
            const card = document.createElement("div");
            card.setAttribute("role", "article");
            card.dataset.href = "/writer/status/" + id;
            const article = document.createElement("article");
            article.id = "post-" + id;
            article.style.height = height + "px";
            article.textContent = id;
            card.append(article);
            row.append(card);
          }
          rows.push(row);
        }
        list.replaceChildren(...rows);
        if (!loading && loaded < ids.length && first + 2 >= loaded) {
          loading = true;
          setTimeout(() => {
            loaded = Math.min(ids.length, loaded + 20);
            loading = false;
            draw();
            if (loaded === 160) window.scrollTo(0, document.documentElement.scrollHeight);
          }, 120);
        }
      };
      draw();
      window.addEventListener("scroll", draw);
      window.dispatchEvent(new CustomEvent("better-x:timeline-page", {
        detail: { pageId: 999, isInitial: true, entryIds: [...ids, "110"] }
      }));
    });
    await waitForCount(15);
  };

  await virtualFeed();
  await startLongJump();
  await page.keyboard.press("Escape");
  await assertStopped();
  await waitForCount(15);
  await go();
  await waitForCount(14);
  await atTarget("#post-10155");
  await page.waitForFunction(() => readState.readPostIds.length === 178);
  assert(await page.evaluate(() => readState.readPostIds.at(-1) === "10155"
    && readState.lastReadId === "110" && timelineRequests.length === 2),
    "只能记录落点处的回复，不能移动边界或发起新的接口请求");

  for (let n = 156, remaining = 14; n <= 170; n++) {
    if (n === 165) continue;
    await go();
    await waitForCount(--remaining);
    await atTarget("#post-" + (10000 + n));
  }
  await page.waitForFunction(() => readState.readPostIds.length === 192);
  assert(await page.evaluate(() => readState.lastReadId === "110"), "逐条跳转读完也不能触发全部已读");

  await virtualFeed();
  await startLongJump();
  const beforeWheel = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 20);
  await page.waitForFunction((y) => scrollY !== y, beforeWheel);
  await assertStopped();
  await waitForCount(15);
  await startLongJump();
  await page.evaluate(() => applyFixtureReadState({
    ...readState, readPostIds: [...readState.readPostIds, "10155"]
  }));
  await assertStopped();
  await waitForCount(14);
  await startLongJump();
  await page.evaluate(() => applyFixtureSettings({ showUnreadCount: false }));
  await assertStopped();
  assert(await badge.count() === 0, "关闭功能时应停止跳转并移除徽标");

  // 两个目标在接口中连续出现，页面却都没有渲染。一次点击应直接落在 118，
  // 已挂载但仍在下方的 115 必须保留未读。记录整个跳转期间的提示，防止短暂闪现。
  await load();
  await page.evaluate(() => {
    window.jumpNotices = [];
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.matches?.('[role="status"], [role="alert"], .better-x-unread-jump-status')) {
            window.jumpNotices.push(node.textContent);
          }
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
    window.replayFollowing = (pageId) => window.dispatchEvent(new CustomEvent("better-x:timeline-page", {
      detail: { pageId, isInitial: true, entryIds: ["120", "119", "117", "118", "115", "110"] }
    }));
    replayFollowing(901);
  });
  await waitForCount(4);
  await go();
  await waitForCount(1);
  await atTarget("#repost");
  await page.waitForFunction(() => readState.readPostIds.includes("118"));
  assert(await page.evaluate(() => readState.readPostIds.join(",") === "120,119,117,118"
    && readState.lastReadId === "110" && jumpNotices.length === 0 && timelineRequests.length === 2),
    "应静默逐条保存缺失目标和落点，不能改变已读边界、发起额外请求或误读后面的帖子");
  await page.evaluate(() => replayFollowing(902));
  await waitForCount(1);
  await go();
  await waitForCount(0);
  await atTarget("#legacy-post");

  // 在下方读完后向上回找，缺失的 116 后面应接着找 118。
  await load();
  await page.locator("#legacy-post").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForFunction(() => readState.readPostIds.includes("115"));
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("better-x:timeline-page", {
    detail: { pageId: 903, isInitial: true, entryIds: ["120", "118", "116", "115", "110"] }
  })));
  await waitForCount(2);
  await go();
  await waitForCount(0);
  await atTarget("#repost");
  await page.waitForFunction(() => readState.readPostIds.includes("116"));

  // 目标可能只是比两侧的卡片晚挂载，不能立即跳过，更不能在 Esc 取消时扣减。
  await load();
  await page.evaluate(() => {
    window.delayedRow = document.getElementById("second-row");
    delayedRow.remove();
  });
  await go();
  await page.keyboard.press("Escape");
  await assertStopped();
  await waitForCount(2);
  await go();
  await page.evaluate(() => setTimeout(() => document.getElementById("third-row").before(delayedRow), 100));
  await waitForCount(1);
  await atTarget("#repost");
  assert(await page.evaluate(() => !readState.readPostIds.includes("115")), "不能跳过稍后出现的目标");

  // 最后一条缺失，页面只有引用卡片。到达列表末端后应静默收尾，不移动已读边界。
  await load();
  await page.evaluate(() => {
    document.getElementById("third-row").remove();
    applyFixtureReadState({ ...readState, readPostIds: ["120", "118"] });
  });
  await waitForCount(1);
  await go();
  await waitForCount(0);
  await page.waitForFunction(() => readState.readPostIds.includes("115"));
  assert(await page.evaluate(() => readState.lastReadId === "110"
    && !document.querySelector('[role="status"], [role="alert"]')), "最后一条跳过后应静默结束");
  await badge.click();
  assert(await jump.isDisabled(), "最后一条跳过后不能再次跳转");

  return { passed: [
    "键盘跳转、转帖、排除引用", "回找上方漏读、无未读及其他列表禁用",
    "跨 100 屏虚拟列表定位串帖回复并从 15 跳到 0", "Esc、滚轮、跨页已读和关闭功能均可停止",
    "连续缺失时静默记为已读并继续、向上回找、延迟挂载、取消与末尾缺失"
  ] };
}
