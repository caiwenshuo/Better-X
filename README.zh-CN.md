<div align="center">

<img src="images/icon-128.png" width="96" height="96" alt="Better X 图标">

# Better X

**让 X 更安静、更专注。** 隐藏 x.com 上的算法推荐流、侧栏杂讯和各种干扰元素，每一项都可以单独开关。

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/libefbadfaooliicphbjhapddegkkejd?label=Chrome%20Web%20Store&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/better-x-control-panel-fo/libefbadfaooliicphbjhapddegkkejd)
[![Users](https://img.shields.io/chrome-web-store/users/libefbadfaooliicphbjhapddegkkejd)](https://chromewebstore.google.com/detail/better-x-control-panel-fo/libefbadfaooliicphbjhapddegkkejd)
![Manifest V3](https://img.shields.io/badge/manifest-v3-blue)
![Permissions: storage only](https://img.shields.io/badge/permissions-storage%20only-brightgreen)
[![License: MIT](https://img.shields.io/badge/license-MIT-yellow)](LICENSE)

[安装](#安装) · [功能](#功能) · [隐私](#隐私) · [参与贡献](#参与贡献) · [许可证](#许可证) · [反馈问题](https://github.com/caiwenshuo/Better-X/issues) · [English](README.md)

<img src="docs/before-after.png" width="800" alt="使用 Better X 前后的 X 主页对比：为你推荐、发帖框、趋势、推荐关注和大部分侧栏入口都被移除">

</div>

---

## 为什么用 Better X？

X 网页版不断加入各种抢注意力的内容：算法推荐的“为你推荐”、趋势卡片、关注推荐、Grok、Premium 推广，还有越来越多的徽章。Better X 可以把这些都去掉，只留下按时间排序的“正在关注”。

- **默认使用“正在关注”**：隐藏“为你推荐”，X 切换时间轴时自动切回“正在关注”。
- **细粒度控制**：30 多个开关，按 X 的页面布局分组。
- **即时生效**：设置修改后立即作用于已打开的 X 页面；右栏规则在首帧绘制前生效，刷新时隐藏的内容不会闪现。
- **保护隐私**：只申请 `storage` 权限，不含任何统计代码，也不连接任何服务器。
- **轻量**：纯 JavaScript 和 CSS，无需构建，没有运行时依赖。

## 功能

设置弹窗按 X 的页面区域分组。**开关打开表示显示，关闭表示隐藏。**

### Home Timeline（主页时间轴）

| 设置 | 作用 |
| --- | --- |
| For You | 算法推荐时间轴。关闭后 Better X 会让你停留在 Following。 |
| Custom lists | 固定到主页的自定义列表标签。隐藏当前所在的列表时自动切回 Following。 |
| Following dropdown | Following 标签上的排序箭头和菜单。 |
| Post composer | 主页顶部的发帖框。 |
| Manage timelines | 标签栏右侧的 **+** 按钮。 |
| Unread count | X Logo 旁的 **Unread** 徽标统计“正在关注”里尚未看过的帖子，最多显示 `100+`，不计推广帖。点击徽标可选择 **Jump to next unread**（跳转到下一条未读）或 **Mark all as read**（全部已读）。 |

在“正在关注”中，**Jump to next unread** 优先查找当前位置下方的未读帖。如果未读帖都在上方，就回到最近的一条。按 **Esc** 或手动滚动可停止跳转。自动跳转时，沿途滑过的帖子保持未读，停下时屏幕内的帖子计为已读。手动滚动时，帖子一进入屏幕就计为已读。

**如果 Unread 显示 `?`**，说明本次统计中途停止。打开浏览器工具栏的 Better X，滚动到底部，点击与 **Restore defaults** 同行的右下角 **Diagnostics**，即可查看故障时间和原因。**No report yet** 表示本机暂无报告。**Copy report** 可复制报告，**Clear report** 只删除报告，不影响已读位置。刷新或关闭 X 后，报告仍会保留，直到再次出现问号或手动清除。

此外，Better X 会自动整理时间轴顶部，无需设置：

- 吸顶栏在向下滚动时收起，向上滚动时重新出现。
- 只剩 Following 一个标签时，标题居中，左右翻页箭头隐藏。

### Left Navigation（左侧导航）

- 可分别显示或隐藏 Explore、Follow suggestions、Notifications、Chat / Messages、Calls、Grok、Premium、Money、Bookmarks、History、Communities、Lists、Creator Studio、Articles、Jobs、Profile 和 More。
- **Notification dot only** 把铃铛上的未读数字换成一个小圆点。
- 左栏默认只显示图标；鼠标悬停或键盘焦点进入左栏时，显示文字标签和发帖按钮。
- 这些设置在帖子详情页和 X 的窄侧栏布局中同样生效，例如浏览器缩放到 110% 时。

### Right Sidebar（右侧栏）

- 可分别显示或隐藏搜索框、What's happening、Who to follow，以及悬浮的 Grok 和 Chat 按钮。
- 页脚链接（条款、隐私、Cookie 等）始终隐藏。

### Post Cards（帖子卡片）

- 可分别显示或隐藏 `@用户名`、认证徽章、组织 affiliation 徽章、**Ask Grok** 按钮和 **Share** 按钮，引用帖子中同样生效。

### 通用

- 总开关可一键暂停所有调整，同时保留各项设置。
- 设置通过 `chrome.storage.sync` 在多台设备间同步。
- **Restore defaults** 会把所有设置恢复为下面的默认值。

<details>
<summary><b>默认设置</b></summary>

| 区域 | 默认隐藏 | 默认显示 |
| --- | --- | --- |
| Home Timeline | For You、发帖框 | Custom lists、Following dropdown、Manage timelines |
| Left Navigation | Explore、Follow suggestions、Grok、Premium、Communities、Articles、Jobs | Notifications、Chat / Messages、Calls、Money、Bookmarks、History、Lists、Creator Studio、Profile、More |
| Right Sidebar | 搜索框、What's happening、Who to follow、Grok 按钮、Chat 按钮 | 无 |
| Post Cards | `@用户名`、认证徽章、affiliation 徽章、Ask Grok | Share |
| 可选功能 | | Unread count 和 Notification dot only 默认**关闭** |

以后版本新增的导航开关默认显示，升级时保留你已有的选择。

</details>

## 安装

### Chrome 应用商店（推荐）

从 [Chrome 应用商店](https://chromewebstore.google.com/detail/better-x-control-panel-fo/libefbadfaooliicphbjhapddegkkejd)安装。Chrome 以及其他支持 Chrome 应用商店扩展的 Chromium 浏览器（如 Edge、Brave、Arc）都可以使用。

### 从源码安装

1. 克隆仓库。

   ```bash
   git clone https://github.com/caiwenshuo/Better-X.git
   ```

2. 打开 `chrome://extensions/`，开启右上角的“开发者模式”。
3. 点击“加载已解压的扩展程序”，选择 `Better-X` 目录。
4. 打开 [x.com/home](https://x.com/home)，点击工具栏中的 Better X 图标调整设置。

## 隐私

Better X 不收集、不上传任何个人数据。

- **权限**：只申请 `storage`，内容脚本只在 `x.com` 和 `twitter.com` 上运行。
- **存储的数据**：设置保存在 Chrome 同步存储中。开启 **Unread count** 后，还会在本机保存一个已读位置标记和最多 200 个帖子 ID。
- **故障报告**只在本机保存最近一次问号的原因、时间、扩展版本、时间轴类型、计数和最后 8 次分页响应的摘要。报告用本轮序号替代翻页游标，不包含帖子 ID、正文、账号、网址或请求头，也不会自动上传。
- **网络请求**：开启 **Unread count** 后，Better X 可能会**直接向 X** 请求 Following 时间轴的后续页面，以找到上次的已读位置。这些响应只在内存中处理，不会保存或发送到其他地方。

详见 [PRIVACY.md](PRIVACY.md)。

## 参与贡献

欢迎提交问题反馈和 Pull Request。X 经常调整页面结构，因此“某个功能失效了”这类反馈尤其有价值。

### 反馈问题

请[创建 issue](https://github.com/caiwenshuo/Better-X/issues)，并附上：

- `chrome://extensions/` 中显示的 Better X 版本、浏览器及其缩放比例。
- 出现问题的页面，例如主页、帖子详情或个人主页。
- 截图；如果可以，再附上 DevTools 中相关的元素结构。

### 开发环境

只需要 Chrome。项目没有构建步骤，直接修改源码后重新加载扩展即可。

1. 按[从源码安装](#从源码安装)的步骤加载仓库。
2. 修改代码后，先在 `chrome://extensions/` 中为 Better X 点击“重新加载”，**再刷新已打开的 X 页面**。只重新打开弹窗时，页面中运行的仍是旧的内容脚本。

### 工作原理

```text
manifest.json               MV3 清单：storage 权限，匹配 x.com / twitter.com
scripts/timeline-bridge.js  在页面 MAIN world 中于 document_start 运行，为 Unread count 捕获 Following 请求
scripts/settings.js         设置模型、默认值、规范化逻辑和 X 元素选择器
scripts/content.js          应用显示规则、切换时间轴、处理顶部栏和侧栏行为
scripts/unread.js           维护未读边界和 100 条上限，并渲染未读徽标
styles/content.css          在首帧绘制前生效的样式，避免隐藏内容闪现
popup.html, scripts/popup.js, styles/popup.css   设置弹窗
docs/                       README 用图（不打进扩展包）
tests/                      HTML fixture 和 Playwright 回归测试脚本
```

设置统一保存在 `chrome.storage.sync` 的 `betterXSettings` 键下。内容脚本监听存储变化，因此已打开的页面无需刷新即可更新。

### 开发约定

- **选择器**：X 元素选择器统一放在 `scripts/settings.js`。尽量同时提供 `data-testid` 选择器和 `href` 或结构上的备用选择器，避免 X 改动一处就导致功能失效。
- **设置 ID**：不要修改已有的设置 ID。例如 **Chat / Messages** 仍使用 `messages`，以便升级后保留用户的设置。
- **新增设置**：在 `DEFAULT_SETTINGS` 中添加默认值，并在规范化逻辑中处理该设置。
- **新增文件**：需要随扩展发布的新文件要加入 `scripts/package.sh` 的文件列表，打包脚本只包含列出的文件。
- **界面文案**：弹窗文案使用英文，开关以它控制的元素命名。
- **测试**：修复回归问题时，在 `tests/` 中补充对应的 fixture 场景。

### 运行测试

测试是基于本地 HTML fixture 的 [Playwright CLI](https://github.com/microsoft/playwright-cli) 脚本。fixture 模拟 X 的页面结构，并加载真实的内容脚本。

```bash
# 1. 在仓库根目录启动本地服务。
python3 -m http.server 8765

# 2. 在另一个终端中打开 fixture 页面。
npx --package @playwright/cli playwright-cli open http://localhost:8765/tests/x-web-fixture.html

# 3. 运行测试脚本。每个脚本会输出通过的检查项，失败时抛出错误。
npx --package @playwright/cli playwright-cli run-code --filename tests/x-web-compatibility.js
npx --package @playwright/cli playwright-cli run-code --filename tests/unread-diagnostics.js
npx --package @playwright/cli playwright-cli run-code --filename tests/unread-jump.js
npx --package @playwright/cli playwright-cli run-code --filename tests/unread-zoom-layout.js
npx --package @playwright/cli playwright-cli run-code --filename tests/timeline-scroll-controls.js
npx --package @playwright/cli playwright-cli run-code --filename tests/timeline-tab-switching.js

# 4. 关闭浏览器。
npx --package @playwright/cli playwright-cli close
```

fixture 无法覆盖 X 的所有变化，提交 PR 前请再到 [x.com](https://x.com) 上实际验证一遍。

### 打包

```bash
./scripts/package.sh
```

脚本按 `manifest.json` 中的版本号生成 `dist/better-x-v<version>.zip`，可直接上传到 Chrome 应用商店。

## 支持

Better X 由 [@masoncaiws](https://x.com/masoncaiws) 开发和维护。如果它让你的 X 体验变好了，欢迎在[应用商店留下评价](https://chromewebstore.google.com/detail/better-x-control-panel-fo/libefbadfaooliicphbjhapddegkkejd)，或给仓库点个 Star。

Better X 与 X Corp. 无关联，也未获其认可。

## 许可证

Better X 基于 [MIT 许可证](LICENSE) 开源。
