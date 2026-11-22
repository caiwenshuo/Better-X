// Intent：覆盖“Following + 自定义列表均已显示，但 hover 时禁用箭头重新出现”的回归。
// 在 Playwright CLI 中打开本项目的本地 HTTP 页面后执行：
// playwright-cli run-code --filename tests/timeline-scroll-controls.js
async (page) => {
  const fixture = new URL("/tests/content-fixture.html?scenario=feature-off&customLists=1", page.url());
  await page.goto(fixture.href);
  const passed = [];
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const previous = page.locator("#timeline-previous-button");
  const next = page.locator("#timeline-next-button");
  const apply = async (patch) => page.evaluate((patch) => {
    globalThis.__fixtureSettings = { ...globalThis.__fixtureSettings, ...patch };
    globalThis.__storageChangeListeners.forEach((listener) => {
      listener({ betterXSettings: { newValue: globalThis.__fixtureSettings } }, "sync");
    });
  }, patch);
  const setButtonState = async (previousDisabled, nextDisabled, ariaOnly = false) => {
    await page.evaluate(({ previousDisabled, nextDisabled, ariaOnly }) => {
      [["timeline-previous-button", previousDisabled], ["timeline-next-button", nextDisabled]]
        .forEach(([id, disabled]) => {
          const button = document.getElementById(id);
          button.disabled = !ariaOnly && disabled;
          button.setAttribute("aria-disabled", String(disabled));
        });
    }, { previousDisabled, nextDisabled, ariaOnly });
  };
  const expectButtons = async (previousVisible, nextVisible) => {
    assert(await previous.isVisible() === previousVisible, "上一个按钮的可见性错误");
    assert(await next.isVisible() === nextVisible, "下一个按钮的可见性错误");
  };

  await page.getByRole("tab", { name: "Following", exact: true }).hover();
  assert(await page.getByRole("tab", { name: "其他", exact: true }).isVisible(), "自定义列表不应被隐藏");
  await expectButtons(false, false);
  assert(await page.locator(".better-x-centered-tabs-layout").count() === 0,
    "保留多个标签时不应套用单 Tab 布局");
  passed.push("多个标签保留时，hover 也不显示禁用箭头");

  // 真实页面会在没有溢出的情况下把按钮重新启用；仍应以实际宽度为准。
  await setButtonState(false, false);
  await expectButtons(false, false);
  passed.push("实际没有溢出时，即使 X 错误启用按钮也持续隐藏");

  // 构造真正的横向溢出，验证需要翻页时不会把有效入口一并移除。
  await page.evaluate(() => {
    const list = document.getElementById("home-timeline-tabs");
    for (let index = 0; index < 8; index += 1) {
      const presentation = document.createElement("div");
      presentation.setAttribute("role", "presentation");
      const tab = document.createElement("div");
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", "false");
      tab.style.minWidth = "160px";
      tab.textContent = `Overflow list ${index}`;
      presentation.append(tab);
      list.append(presentation);
    }
  });
  await next.waitFor({ state: "visible" });

  // Intent：只改变原生按钮的状态，不发出设置或节点更新，验证 CSS 能随 X 的滚动边界立即生效。
  await setButtonState(true, false);
  await expectButtons(false, true);
  await setButtonState(false, false);
  await expectButtons(true, true);
  await setButtonState(false, true);
  await expectButtons(true, false);
  await setButtonState(true, false, true);
  await expectButtons(false, true);
  await setButtonState(true, true, true);
  await expectButtons(false, false);
  passed.push("保留可用箭头，并支持 disabled 与 aria-disabled 的即时变化");

  await setButtonState(false, false);
  await page.locator("#timeline-sticky-header").evaluate(header => { header.style.width = "2400px"; });
  await previous.waitFor({ state: "hidden" });
  await expectButtons(false, false);
  await page.locator("#timeline-sticky-header").evaluate(header => { header.style.width = "640px"; });
  await next.waitFor({ state: "visible" });
  await expectButtons(true, true);
  await setButtonState(true, true, true);
  passed.push("标签栏宽度改变时自动重算，空间充足时隐藏、再次溢出时恢复");

  await page.evaluate(() => {
    const previous = document.getElementById("timeline-previous-button");
    const wrapper = previous.parentElement;
    wrapper.replaceWith(wrapper.cloneNode(true));
    const navigation = document.getElementById("home-timeline-tabs").closest("nav");
    navigation.className = "fixture-native-hover-navigation";
    const unrelated = document.createElement("nav");
    unrelated.setAttribute("role", "navigation");
    unrelated.innerHTML = '<div data-testid="ScrollSnap-prevButtonWrapper"><button id="unrelated-previous" disabled>Unrelated previous</button></div>';
    document.querySelector("main").append(unrelated);
  });
  await expectButtons(false, false);
  assert(await page.locator("#unrelated-previous").isVisible(), "误伤其他 ScrollSnap 导航");
  passed.push("动态重建及 className 重写后仍有效，其他导航不受影响");

  await apply({ hideForYouTimeline: false, hideCustomListTimelines: false });
  await expectButtons(false, false);
  await apply({ hideForYouTimeline: true, hideCustomListTimelines: true });
  await setButtonState(false, false);
  await expectButtons(false, false);
  assert(await page.locator(".better-x-centered-tabs-layout").count() === 1, "单 Tab 居中未保留");
  passed.push("规则独立于标签开关，单 Tab 居中行为保留");

  await apply({ enabled: false });
  await expectButtons(true, true);
  await apply({ enabled: true });
  await expectButtons(false, false);
  await page.evaluate(() => {
    history.pushState({}, "", "/fixture/status/1");
    document.body.append(document.createComment("leave home"));
  });
  await previous.waitFor({ state: "visible" });
  await expectButtons(true, true);
  passed.push("关闭插件或离开主页时完整恢复原生控件");
  return { passed };
}
