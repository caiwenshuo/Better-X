# Better X - Control Panel for Twitter

[English](README.md)

一个轻量的 Chrome Manifest V3 插件，用来减少 X 网页版中的干扰内容。

[在 GitHub 查看源码](https://github.com/caiwenshuo/Better-X)

## v0.18.24 功能

- 适配新版 X 的首页、侧栏和帖子组件，并恢复关注流的未读计数。进入帖子详情时沿用列表页的左栏设置。
- 提供插件总开关，可一键暂停或恢复所有页面调整，同时保留各项子设置。
- 隐藏主页的“为你推荐”时间轴，并在需要时自动切换到“正在关注”。
- Home Timeline 中新增 Custom lists 开关，可独立隐藏所有固定到主页的自定义列表标签（如“其他”），不影响 For You 开关；当前列表被隐藏时自动切回 Following，重新显示后恢复全部列表入口。
- Home Timeline 中提供 Following dropdown 开关，默认显示“正在关注”的下拉箭头与排序菜单；关闭后持续隐藏箭头并屏蔽菜单，hover 时也不会重新显示，仍可从其他时间轴正常切回 Following。
- 隐藏其他标签、仅剩“正在关注”后，它会相对整条顶部 bar 居中，不受右侧“+”按钮占位影响。
- 仅剩“正在关注”时移除顶部 Tab 组件中无效的左右翻页箭头，避免 hover 时出现类似返回按钮的控件；仍有可见自定义列表时保留翻页能力。
- 保留自定义列表时，会按实际可视宽度判断是否需要翻页；即使 X 在 hover 时错误启用按钮，只要标签没有溢出就持续隐藏箭头。存在更多标签时保留可用的翻页按钮，窗口缩放后自动重算。
- 可独立隐藏主页时间轴顶部的发帖区域，包括头像、输入框、工具栏和发帖按钮。
- 可独立显示或隐藏主页顶部的 Manage timelines（“+”）按钮，不影响 Following 标题居中与顶部栏滚动行为。
- 可在左侧栏顶部 X Logo 右侧显示带 `Unread` 文字标识的未读数量；数字使用低对比度灰色胶囊，避免像通知警报一样抢占注意力。当浏览器缩放到 110% 或视口较窄触发 X 窄侧栏时，未读控件自动切换为双行紧凑态并居中放在 X Logo 正下方，同时下移左侧导航列表以防压住主时间轴或遮挡图标，切回宽栏后自动还原。首次启用会用第 101 条建立本地边界，形成最多 100 条可递减的初始未读区间；之后找到上次已读位置时显示准确数字，累计 100 条仍未找到时显示 `100+`。推文只要进入可视区域就会立即计为已读，剩余数量实时递减并在本地保留进度；点击该控件后可从英文菜单选择 `Mark all as read`。
- 从贴文详情返回主页时，即使 X 延迟重建左侧账号区域，`Unread` 控件也会恢复最后一次数字，不再退回空徽标或 loading 状态。
- 未读功能或插件总开关关闭时，时间轴桥接不会解析响应内容或追加分页，只保留不含响应数据的 Following 请求模板；未读控件自身的 DOM 变化也不会重新触发全页扫描，避免主页持续 loading。
- 用户在已经打开的 X 页面中开启 Unread count 后，插件会复用此前旁路保存的 Following 请求模板立即初始化计数，无需刷新页面，也不会一直停留在 `…`。
- 未读计数会把转推 API 的内部包装 ID 映射为页面实际显示的原推文 ID；仅当对应推文真正进入可视区域时才逐条扣减，不再根据用户到达的最深位置推断其他条目已经读过。
- 未读计数会排除 X 时间轴响应中的 `promoted-tweet` 广告；即使广告被浏览器去广告插件在渲染前移除，也不会留下无法归零的未读数量。
- 主页时间轴吸顶栏会在向下滚动时收起，在向上滚动或回到页面顶部时重新显示。
- 切换 Following 与自定义列表时，顶部栏保持显示并忽略 X 恢复位置引发的程序滚动；用户下一次主动滚动后恢复自动收起，避免切换标签时上下跳动。
- 独立隐藏左侧导航中的探索、关注推荐、通知、聊天/私信、呼叫（Calls）、Grok、Premium、Money、书签、历史（History）、社群、列表、创作者工作室（Creator Studio）、文章、招聘、个人资料和更多入口。
- Left Navigation 中的 Notifications 下方新增 Notification dot only 子开关（默认关闭）；开启后有未读通知时仅在铃铛右上角显示不含数字的小圆点气泡，并保留 X 原生主题颜色与描边。
- Calls、Money、History、Creator Studio 均提供独立开关；即使 X 因浏览器缩放或窗口高度变化将入口从 More 移回主侧栏，隐藏设置仍会立即生效。这些开关仅控制主侧栏，保留 More 菜单中的访问路径。
- 左侧栏默认仅显示导航图标并隐藏发帖按钮；鼠标进入左栏或键盘焦点位于其中时，统一显示所有文字标签和发帖按钮。在浏览器缩放触发窄侧栏单图标模式时，不再误隐藏导航图标。
- 左下角账号区域仅保留账号菜单的省略号按钮，并与左侧导航图标居中对齐。
- 插件弹窗中的左侧导航选项全部平铺展示，统一随整个弹窗滚动，不再出现卡片内部滚动条。
- 插件弹窗的每个开关项仅显示名称，不再展示重复的辅助描述，设置列表更加紧凑。
- 插件界面统一改为英文单语言，不引入多语言资源或语言切换逻辑。
- 新增 Post Cards 设置，可分别显示或隐藏账号 ID（如 `@dhh`）、认证标志、组织 affiliation 标志、推文右上角的 Ask Grok 按钮和操作栏中的 Share 按钮，并覆盖引用推文中适用的元素。
- 品牌图标改为两片止血贴交叉组成 X：保留黑色圆角底色，以灰白叠层、中央吸收垫和透气孔表达“修复 X”的产品含义，并针对 Chrome 工具栏小尺寸优化。
- 设置页底部的 Contact the Developer 可打开开发者的 X 主页 `@masoncaiws`，下方的 Source code on GitHub 可打开项目源码仓库。
- 独立隐藏右侧搜索框、“有什么新鲜事”“推荐关注的人”卡片，以及右下角 Grok、聊天悬浮按钮。
- 默认隐藏右栏底部的条款、隐私、Cookie、辅助功能等页脚链接及其空白分隔占位，不提供单独开关。
- 右栏首次加载时会先应用隐藏规则再显示，避免已隐藏区域的 loading 骨架闪现。
- 设置通过 `chrome.storage.sync` 保存，可在登录同一 Chrome 账号的设备间同步。
- 设置修改后会立即应用到已经打开的 X 页面，无需刷新。
- 设置弹窗中的内容开关统一为“开启表示显示、关闭表示隐藏”，并使用内容名称作为文案，不再混用“隐藏某项”的反向表达。

默认隐藏“为你推荐”、主页发帖区域、右侧区域的全部五项，以及推文卡片中的账号 ID、认证标志、affiliation 标志和 Ask Grok 按钮；Custom lists、Following dropdown、Manage timelines 与 Share 按钮默认显示，Unread count 与 Notification dot only 默认关闭。左侧导航默认隐藏 Explore、Follow suggestions、Grok、Premium、Communities、Articles 和 Jobs，保留 Notifications、Chat / Messages、Calls、Money、Bookmarks、History、Lists、Creator Studio、Profile 与 More。新增导航开关默认显示，升级时保留用户已有的导航选择。首次安装和点击 “Restore defaults” 都会使用这套配置。

## 本地安装

1. 打开 `chrome://extensions/`。
2. 开启右上角的“开发者模式”。
3. 点击“加载已解压的扩展程序”。
4. 选择本项目目录 `Better-X`。
5. 打开或刷新 `https://x.com/home`，点击工具栏中的插件图标调整设置。

本地修改扩展代码后，请先在 `chrome://extensions/` 中为 Better X 点击“重新加载”，再刷新已打开的 X 页面。仅重新打开设置弹窗或刷新 X 可能仍使用旧的内容脚本，表现为新开关已经出现但页面效果没有更新。

## 项目结构

```text
manifest.json            Chrome 插件清单
popup.html               设置弹窗
scripts/settings.js      设置模型、默认值与 X 元素选择器
scripts/timeline-bridge.js 在 X 页面上下文捕获 Following 分页并按需请求后续页面
scripts/content.js       页面隐藏与时间轴切换逻辑
scripts/unread.js        未读边界、100 条上限和 Following badge
scripts/popup.js         设置界面与存储逻辑
styles/content.css       早于页面绘制生效的右栏首帧保护样式
styles/popup.css         弹窗样式
images/                  插件图标
```

## 权限说明

插件仅申请 `storage` 权限，用于保存设置。内容脚本只在 `x.com` 和 `twitter.com` 上运行，不收集、不上传任何数据。

## 打包

在项目目录执行：

```bash
./scripts/package.sh
```

压缩包会输出到 `dist/better-x-v0.18.24.zip`。
