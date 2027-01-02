(function initializePopup() {
  "use strict";

  const settingsModel = globalThis.BetterXSettings;
  const navigationContainer = document.getElementById("navigation-settings");
  const rightContainer = document.getElementById("right-settings");
  const postContainer = document.getElementById("post-settings");
  const enabledInput = document.getElementById("extension-enabled");
  const hideForYouInput = document.getElementById("hide-for-you");
  const hideCustomListTimelinesInput = document.getElementById("hide-custom-list-timelines");
  const hideFollowingDropdownInput = document.getElementById("hide-following-dropdown");
  const hideTimelineComposerInput = document.getElementById("hide-timeline-composer");
  const hideTimelineManageButtonInput = document.getElementById("hide-timeline-manage-button");
  const showUnreadCountInput = document.getElementById("show-unread-count");
  const diagnosticKey = settingsModel.UNREAD_DIAGNOSTIC_KEY;
  const diagnosticState = document.getElementById("diagnostic-state");
  const diagnosticReason = document.getElementById("diagnostic-reason");
  const diagnosticDetails = document.getElementById("diagnostic-details");
  const diagnosticTime = document.getElementById("diagnostic-time");
  const diagnosticReport = document.getElementById("diagnostic-report");
  const diagnosticStatus = document.getElementById("diagnostic-status");
  const restoreButton = document.getElementById("restore-defaults");
  const saveStatus = document.getElementById("save-status");
  const hasExtensionStorage = Boolean(globalThis.chrome?.storage?.sync);

  let notificationDotOnlyInput = null;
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
    const datasetKey = {
      nav: "navId",
      right: "rightId",
      post: "postId"
    }[group];
    input.dataset[datasetKey] = item.id;
    input.setAttribute("aria-label", `Show ${item.label}`);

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

  function createNotificationDotSetting() {
    const label = document.createElement("label");
    label.className = "setting setting--sub";
    label.htmlFor = "notification-dot-only";

    const copy = document.createElement("span");
    copy.className = "setting__copy";

    const name = document.createElement("span");
    name.className = "setting__name";
    name.textContent = "Notification dot only";

    const switchContainer = document.createElement("span");
    switchContainer.className = "switch";

    const input = document.createElement("input");
    input.id = "notification-dot-only";
    input.type = "checkbox";
    input.dataset.setting = "notificationDotOnly";
    input.setAttribute("aria-label", "Show notification dot without count");
    notificationDotOnlyInput = input;

    const track = document.createElement("span");
    track.className = "switch__track";
    track.setAttribute("aria-hidden", "true");

    copy.append(name);
    switchContainer.append(input, track);
    label.append(copy, switchContainer);
    return label;
  }

  function renderListSettings(container, items, group) {
    const fragment = document.createDocumentFragment();
    items.forEach((item) => {
      fragment.append(createListSetting(item, group));
      // Intent：紧跟在左侧导航的 Notifications 入口下方展示其气泡样式子开关，
      // 保持相关设置就近归属，同时不影响原有 NAV_ITEMS 的显隐数据结构。
      if (group === "nav" && item.id === "notifications") {
        fragment.append(createNotificationDotSetting());
      }
    });
    container.replaceChildren(fragment);
  }

  function renderValues() {
    const hiddenNavIds = new Set(currentSettings.hiddenNavItems);
    const hiddenRightIds = new Set(currentSettings.hiddenRightItems);
    const hiddenPostIds = new Set(currentSettings.hiddenPostItems);
    enabledInput.checked = currentSettings.enabled;
    // Intent：弹窗中的所有开关统一使用“开启＝显示、关闭＝隐藏”的用户心智。
    // 内容脚本内部仍以 hide/hidden 字段表达 CSS 行为，因此这里只在 UI 边界做一次明确反转，
    // 可保证现有保存状态升级后页面布局不发生意外变化。
    hideForYouInput.checked = !currentSettings.hideForYouTimeline;
    hideCustomListTimelinesInput.checked = !currentSettings.hideCustomListTimelines;
    hideFollowingDropdownInput.checked = !currentSettings.hideFollowingDropdown;
    hideTimelineComposerInput.checked = !currentSettings.hideTimelineComposer;
    hideTimelineManageButtonInput.checked = !currentSettings.hideTimelineManageButton;
    showUnreadCountInput.checked = currentSettings.showUnreadCount;
    if (notificationDotOnlyInput) {
      notificationDotOnlyInput.checked = currentSettings.notificationDotOnly;
    }
    navigationContainer.querySelectorAll("input[data-nav-id]").forEach((input) => {
      input.checked = !hiddenNavIds.has(input.dataset.navId);
    });
    rightContainer.querySelectorAll("input[data-right-id]").forEach((input) => {
      input.checked = !hiddenRightIds.has(input.dataset.rightId);
    });
    postContainer.querySelectorAll("input[data-post-id]").forEach((input) => {
      input.checked = !hiddenPostIds.has(input.dataset.postId);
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
      showStatus("Preview mode — settings aren't saved", "saving");
      return;
    }

    showStatus("Saving…", "saving");
    chrome.storage.sync.set(
      { [settingsModel.STORAGE_KEY]: currentSettings },
      () => {
        if (chrome.runtime.lastError) {
          showStatus("Couldn't save. Try again.", "error");
          return;
        }
        showStatus("Saved and applied", "saved");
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

    if (input === hideCustomListTimelinesInput) {
      currentSettings = {
        ...currentSettings,
        hideCustomListTimelines: !input.checked
      };
      saveSettings();
      return;
    }

    if (input === hideFollowingDropdownInput) {
      currentSettings = {
        ...currentSettings,
        hideFollowingDropdown: !input.checked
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

    if (input === hideTimelineManageButtonInput) {
      currentSettings = {
        ...currentSettings,
        hideTimelineManageButton: !input.checked
      };
      saveSettings();
      return;
    }

    if (input === showUnreadCountInput) {
      currentSettings = {
        ...currentSettings,
        showUnreadCount: input.checked
      };
      saveSettings();
      return;
    }

    if (input === notificationDotOnlyInput) {
      currentSettings = {
        ...currentSettings,
        notificationDotOnly: input.checked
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

    const postId = input.dataset.postId;
    if (postId) {
      const hiddenPostIds = new Set(currentSettings.hiddenPostItems);
      if (input.checked) {
        hiddenPostIds.delete(postId);
      } else {
        hiddenPostIds.add(postId);
      }

      currentSettings = {
        ...currentSettings,
        hiddenPostItems: settingsModel.POST_ITEMS
          .map((item) => item.id)
          .filter((id) => hiddenPostIds.has(id))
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

  function renderDiagnostic(report, readFailed = false) {
    // 只更新浮层内容，页脚入口始终保持相同的文字和样式。区分无报告和读取失败，方便排查。
    diagnosticDetails.hidden = !report;
    diagnosticStatus.textContent = "";
    diagnosticReport.value = report ? JSON.stringify(report, null, 2) : "";
    if (!report) {
      diagnosticState.textContent = readFailed ? "Unavailable" : "No report yet";
      diagnosticReason.textContent = readFailed
        ? "Couldn’t read local storage. Reopen Better X to try again."
        : "When Unread shows “?”, Better X saves a report here on this device.";
      diagnosticTime.textContent = "";
      return;
    }

    diagnosticState.textContent = "Report saved";
    const messages = {
      missing_cursor: "The timeline had no next page marker.",
      repeated_cursor: "The same page marker appeared twice.",
      http_error: `The timeline request failed (HTTP ${report.failedRequest?.status}).`,
      network_error: "The timeline request failed before a response arrived.",
      invalid_json: "The timeline response was not valid JSON.",
      response_error: "The timeline response could not be read."
    };
    diagnosticReason.textContent =
      messages[report.reason] || "The unread count could not be completed.";
    diagnosticTime.textContent = `Last failure · ${new Date(report.at).toLocaleString()}`;
  }

  function initializeDiagnostics() {
    if (!globalThis.chrome?.storage?.local) {
      renderDiagnostic(null, true);
      return;
    }

    // 故障记录与设置分开读取，成功加载新时间线后也能查看上次报告。
    chrome.storage.local.get(diagnosticKey, (data) => {
      if (chrome.runtime.lastError) renderDiagnostic(null, true);
      else renderDiagnostic(data[diagnosticKey]);
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes[diagnosticKey]) {
        renderDiagnostic(changes[diagnosticKey].newValue);
      }
    });

    document.getElementById("copy-diagnostic").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(diagnosticReport.value);
        diagnosticStatus.textContent = "Report copied.";
      } catch {
        // 剪贴板不可用时允许手动复制，无需为诊断功能额外申请权限。
        diagnosticReport.focus();
        diagnosticReport.select();
        diagnosticStatus.textContent = "Report selected. Use your keyboard to copy.";
      }
    });
    document.getElementById("clear-diagnostic").addEventListener("click", () => {
      chrome.storage.local.remove(diagnosticKey, () => {
        if (chrome.runtime.lastError) {
          diagnosticStatus.textContent = "Could not clear the report. Try again.";
        }
      });
    });
  }

  function loadSettings() {
    if (!hasExtensionStorage) {
      renderValues();
      showStatus("Preview mode", "saving");
      return;
    }

    chrome.storage.sync.get(
      { [settingsModel.STORAGE_KEY]: settingsModel.DEFAULT_SETTINGS },
      (result) => {
        if (chrome.runtime.lastError) {
          showStatus("Couldn't load settings", "error");
          return;
        }

        currentSettings = settingsModel.normalizeSettings(result[settingsModel.STORAGE_KEY]);
        renderValues();
      }
    );
  }

  renderListSettings(rightContainer, settingsModel.RIGHT_ITEMS, "right");
  renderListSettings(postContainer, settingsModel.POST_ITEMS, "post");
  renderListSettings(navigationContainer, settingsModel.NAV_ITEMS, "nav");
  document.addEventListener("change", handleSettingChange);
  restoreButton.addEventListener("click", restoreDefaults);
  loadSettings();
  initializeDiagnostics();
})();
