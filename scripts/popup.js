(function initializePopup() {
  "use strict";

  const settingsModel = globalThis.BetterXSettings;
  const navigationContainer = document.getElementById("navigation-settings");
  const rightContainer = document.getElementById("right-settings");
  const enabledInput = document.getElementById("extension-enabled");
  const hideForYouInput = document.getElementById("hide-for-you");
  const hideTimelineComposerInput = document.getElementById("hide-timeline-composer");
  const restoreButton = document.getElementById("restore-defaults");
  const saveStatus = document.getElementById("save-status");
  const hasExtensionStorage = Boolean(globalThis.chrome?.storage?.sync);

  let currentSettings = settingsModel.normalizeSettings(settingsModel.DEFAULT_SETTINGS);
  let statusTimer = null;

  function createListSetting(item, group) {
    const label = document.createElement("label");
    label.className = "setting";
    label.htmlFor = `${group}-${item.id}`;

    const copy = document.createElement("span");
    copy.className = "setting__copy";

    const name = document.createElement("span");
    name.className = "setting__name";
    name.textContent = item.label;

    const switchContainer = document.createElement("span");
    switchContainer.className = "switch";

    const input = document.createElement("input");
    input.id = `${group}-${item.id}`;
    input.type = "checkbox";
    input.dataset[group === "nav" ? "navId" : "rightId"] = item.id;
    input.setAttribute("aria-label", `显示${item.label}`);

    const track = document.createElement("span");
    track.className = "switch__track";
    track.setAttribute("aria-hidden", "true");

    // Intent：开关列表只呈现入口名称，避免重复、低信息密度的描述拉长整张设置页。
    // 每一项仍通过 aria-label 提供完整的“隐藏 + 名称”语义，不影响辅助技术识别。
    copy.append(name);
    switchContainer.append(input, track);
    label.append(copy, switchContainer);
    return label;
  }

  function renderListSettings(container, items, group) {
    const fragment = document.createDocumentFragment();
    items.forEach((item) => {
      fragment.append(createListSetting(item, group));
    });
    container.replaceChildren(fragment);
  }

  function renderValues() {
    const hiddenNavIds = new Set(currentSettings.hiddenNavItems);
    const hiddenRightIds = new Set(currentSettings.hiddenRightItems);
    enabledInput.checked = currentSettings.enabled;
    // Intent：弹窗中的所有开关统一使用“开启＝显示、关闭＝隐藏”的用户心智。
    // 内容脚本内部仍以 hide/hidden 字段表达 CSS 行为，因此这里只在 UI 边界做一次明确反转，
    // 可保证现有保存状态升级后页面布局不发生意外变化。
    hideForYouInput.checked = !currentSettings.hideForYouTimeline;
    hideTimelineComposerInput.checked = !currentSettings.hideTimelineComposer;
    navigationContainer.querySelectorAll("input[data-nav-id]").forEach((input) => {
      input.checked = !hiddenNavIds.has(input.dataset.navId);
    });
    rightContainer.querySelectorAll("input[data-right-id]").forEach((input) => {
      input.checked = !hiddenRightIds.has(input.dataset.rightId);
    });
    updateDependentControls();
  }

  function updateDependentControls() {
    const disabled = !currentSettings.enabled;
    document.querySelectorAll("[data-dependent-panel]").forEach((panel) => {
      panel.dataset.disabled = String(disabled);
      panel.setAttribute("aria-disabled", String(disabled));
      panel.querySelectorAll("input").forEach((input) => {
        input.disabled = disabled;
      });
    });
  }

  function showStatus(message, state) {
    window.clearTimeout(statusTimer);
    saveStatus.textContent = message;
    saveStatus.dataset.state = state;

    if (state !== "saving") {
      statusTimer = window.setTimeout(() => {
        // Intent：只在保存动作发生后短暂反馈结果，避免弹窗底部长期显示无操作价值的提示文案。
        saveStatus.textContent = "";
        delete saveStatus.dataset.state;
      }, 1800);
    }
  }

  function saveSettings() {
    // Intent：允许设计阶段直接在普通浏览器标签页预览 popup.html；
    // 正式插件环境始终拥有 storage API，这个分支不会改变实际保存行为。
    if (!hasExtensionStorage) {
      showStatus("预览模式，设置未保存", "saving");
      return;
    }

    showStatus("正在保存…", "saving");
    chrome.storage.sync.set(
      { [settingsModel.STORAGE_KEY]: currentSettings },
      () => {
        if (chrome.runtime.lastError) {
          showStatus("保存失败，请重试", "error");
          return;
        }
        showStatus("已保存并立即生效", "saved");
      }
    );
  }

  function handleSettingChange(event) {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    if (input === enabledInput) {
      currentSettings = {
        ...currentSettings,
        enabled: input.checked
      };
      updateDependentControls();
      saveSettings();
      return;
    }

    if (input === hideForYouInput) {
      currentSettings = {
        ...currentSettings,
        hideForYouTimeline: !input.checked
      };
      saveSettings();
      return;
    }

    if (input === hideTimelineComposerInput) {
      currentSettings = {
        ...currentSettings,
        hideTimelineComposer: !input.checked
      };
      saveSettings();
      return;
    }

    const rightId = input.dataset.rightId;
    if (rightId) {
      const hiddenRightIds = new Set(currentSettings.hiddenRightItems);
      if (input.checked) {
        hiddenRightIds.delete(rightId);
      } else {
        hiddenRightIds.add(rightId);
      }

      currentSettings = {
        ...currentSettings,
        hiddenRightItems: settingsModel.RIGHT_ITEMS
          .map((item) => item.id)
          .filter((id) => hiddenRightIds.has(id))
      };
      saveSettings();
      return;
    }

    const navId = input.dataset.navId;
    if (navId) {
      const hiddenNavIds = new Set(currentSettings.hiddenNavItems);
      if (input.checked) {
        hiddenNavIds.delete(navId);
      } else {
        hiddenNavIds.add(navId);
      }

      currentSettings = {
        ...currentSettings,
        hiddenNavItems: settingsModel.NAV_ITEMS
          .map((item) => item.id)
          .filter((id) => hiddenNavIds.has(id))
      };
      saveSettings();
    }
  }

  function restoreDefaults() {
    currentSettings = settingsModel.normalizeSettings(settingsModel.DEFAULT_SETTINGS);
    renderValues();
    saveSettings();
  }

  function loadSettings() {
    if (!hasExtensionStorage) {
      renderValues();
      showStatus("预览模式", "saving");
      return;
    }

    chrome.storage.sync.get(
      { [settingsModel.STORAGE_KEY]: settingsModel.DEFAULT_SETTINGS },
      (result) => {
        if (chrome.runtime.lastError) {
          showStatus("读取设置失败", "error");
          return;
        }

        currentSettings = settingsModel.normalizeSettings(result[settingsModel.STORAGE_KEY]);
        renderValues();
      }
    );
  }

  renderListSettings(rightContainer, settingsModel.RIGHT_ITEMS, "right");
  renderListSettings(navigationContainer, settingsModel.NAV_ITEMS, "nav");
  document.addEventListener("change", handleSettingChange);
  restoreButton.addEventListener("click", restoreDefaults);
  loadSettings();
})();
