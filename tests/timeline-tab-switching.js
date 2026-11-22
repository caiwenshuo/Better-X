// Intent：覆盖时间轴切换触发程序滚动时，顶部栏误播放收起/恢复动画造成的上下跳动。
// 在 Playwright CLI 中打开本项目的本地 HTTP 页面后执行：
// playwright-cli run-code --filename tests/timeline-tab-switching.js
async (page) => {
  const fixture = new URL("/tests/content-fixture.html?scenario=feature-off&customLists=1&restoreTabScroll=1", page.url());
  await page.goto(fixture.href);
  const passed = [];
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const sampleSwitch = async (name) => {
    await page.evaluate(() => {
      globalThis.__headerMotionSamples = [];
      globalThis.__headerMotionDone = new Promise(resolve => {
        let frames = 0;
        const sample = () => {
          const header = document.getElementById("timeline-sticky-header");
          globalThis.__headerMotionSamples.push({
            top: header.getBoundingClientRect().top,
            hidden: header.classList.contains("better-x-auto-hide-header-hidden")
          });
          if (++frames < 35) requestAnimationFrame(sample);
          else resolve(globalThis.__headerMotionSamples);
        };
        requestAnimationFrame(sample);
      });
    });
    await page.getByRole("tab", { name, exact: true }).click();
    const samples = await page.evaluate(() => globalThis.__headerMotionDone);
    const largestMovement = Math.max(...samples.map(sample => Math.abs(sample.top)));
    assert(largestMovement < 1 && samples.every(sample => !sample.hidden),
      `切换 ${name} 时顶部栏跳动 ${largestMovement.toFixed(2)}px`);
    assert(await page.getByRole("tab", { name, exact: true }).getAttribute("aria-selected") === "true",
      `${name} 未正常选中`);
    assert(await page.evaluate(() => window.scrollY) === 0, "程序滚动未回到顶部");
    return largestMovement;
  };

  const movements = [];
  for (const name of ["其他", "Following", "Tech", "Following"]) {
    movements.push({ tab: name, maximumMovement: await sampleSwitch(name) });
  }
  passed.push("连续切换四次，程序滚动全过程中顶部栏均无位移");

  // 必须继续保留真实阅读时的自动收起，避免通过永久关闭滚动效果掩盖切换问题。
  await page.mouse.move(900, 500);
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(() => document.getElementById("timeline-sticky-header")
    .classList.contains("better-x-auto-hide-header-hidden"));
  assert(await page.locator("#timeline-sticky-header").getAttribute("data-better-x-header-navigation") === null,
    "用户开始滚动后未退出导航状态");
  await page.mouse.wheel(0, -300);
  await page.waitForFunction(() => {
    const header = document.getElementById("timeline-sticky-header");
    return !header.classList.contains("better-x-auto-hide-header-hidden")
      && Math.abs(header.getBoundingClientRect().top) < 1;
  });
  passed.push("真实滚轮向下仍收起，向上或回到顶部仍恢复");

  const apply = async (patch) => page.evaluate((patch) => {
    globalThis.__fixtureSettings = { ...globalThis.__fixtureSettings, ...patch };
    globalThis.__storageChangeListeners.forEach(listener => {
      listener({ betterXSettings: { newValue: globalThis.__fixtureSettings } }, "sync");
    });
  }, patch);
  await sampleSwitch("其他");
  await apply({ enabled: false });
  assert(await page.locator("[data-better-x-header-navigation]").count() === 0,
    "暂停插件后仍残留导航保护状态");
  await apply({ enabled: true });
  await sampleSwitch("Following");
  await page.evaluate(() => {
    history.pushState({}, "", "/fixture/status/1");
    document.body.append(document.createComment("leave home"));
  });
  await page.waitForFunction(() => !document.querySelector("[data-better-x-header-navigation]"));
  passed.push("暂停插件及离开主页时完整清理导航状态");
  return { passed, movements };
}
