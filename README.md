# dsh-codex-model-effort-selector

> 给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）用的
> **Codex 桌面版风格「模型 + 推理强度」选择器**：
> 把输入框上那枚紧凑的模型席按钮，换成 Codex 风格的弹层 —— 一个入口，两块面板：
> 一块管**推理强度**（滑条），一块管**模型切换**（按 provider 分组的列表 + 搜索）。

![version](https://img.shields.io/badge/version-1.3.0--dsh0.3.0-blue?style=flat-square)
![license](https://img.shields.io/badge/license-MIT-green?style=flat-square)
![dsh](https://img.shields.io/badge/DSH-0.3.0--rc.3%2B-5b6ef5?style=flat-square)
![platform](https://img.shields.io/badge/platform-Windows-0078d4?style=flat-square)
![deps](https://img.shields.io/badge/runtime%20deps-0-brightgreen?style=flat-square)

> **Fork 说明**：本仓库是 [WanX609/dsh-codex-model-effort-selector](https://github.com/WanX609/dsh-codex-model-effort-selector)
> v1.2.0 的 **DSH 0.3.0 适配 + 本地增强版**，不是上游原包。上游基于
> [ABING1111/dsh-codex-model-effort-selector](https://github.com/ABING1111/dsh-codex-model-effort-selector)（MIT）1.1.2。

[English](README.en.md) · **中文**

![真实界面预览](docs/images/hero.png)

![从 Off 一把拖到 Persistent ∞](docs/images/effort-levels.png)

![Auto 角按钮、闪电三态与两级模型列表](docs/images/features.png)

---

## 目录

- [这是什么](#这是什么)
- [相对原版改了什么](#相对原版改了什么)
- [逐项操作逻辑](#逐项操作逻辑)
  - [1. 推理强度滑条](#1-推理强度滑条)
  - [2. Persistent（∞ / max）隐藏档](#2-persistent-max-隐藏档)
  - [3. ⚡ 三态视觉开关](#3--三态视觉开关)
  - [4. Auto 角按钮（可选，依赖宿主插件）](#4-auto-角按钮可选依赖宿主插件)
  - [5. 模型列表（两级下钻）](#5-模型列表两级下钻)
- [动画与真实行为对照表](#动画与真实行为对照表)
- [操作一览](#操作一览)
- [安装](#安装)
- [兼容性与已知限制](#兼容性与已知限制)
- [常见问题](#常见问题)
- [致谢与许可](#致谢与许可)

---

## 这是什么

DSH 输入框上原本只有一枚很小的模型按钮。本插件用 `priority: -1` **接管**它，点开是一个 Codex 风格的弹层，里面是两块面板：

| 面板 | 内容 |
|---|---|
| **推理强度** | Codex 风格滑条：等距档位、每档一色、最高档亮起紫罗兰星尘；支持远超 Ultra 的 Persistent 隐藏档 |
| **模型列表** | 按 provider 分组的两级下钻列表（provider → 模型 + 搜索），行右侧带「N 档」徽标 |

另有三个角上的控件：**⚡ 视觉开关**（左上角）、**Auto 按钮**（右上角，宿主提供 `auto` 档时）、以及点击档位标题进入模型列表。

---

## 相对原版改了什么

本版针对 **DSH 0.3.0** 重打包（`dsh.client.inject` 增加 `@deepseek-ai/dsh-api-remotes`，`peerDependencies` 收到 `^0.3.0-rc.3`），并做了下列本地改造：

| 改动 | 一句话说明 |
|---|---|
| **Auto 角按钮** | 右上角按钮接管 `auto` 档；点击开关、逆时针旋转、滑块保持原位 |
| **Persistent（`max`）隐藏档** | Ultra 之后再往右拖可进入 ∞，真实提交 `max` 档 |
| **⚡ 三态视觉开关** | `Standard / Fast / Ultrafast` 循环，只改星尘速度 |
| **自绘提示气泡** | 原生 `title` 换成 `data-tip` + CSS `::after` 深色圆角气泡 |
| **拖动 rAF 合并** | 拖动时用 `requestAnimationFrame` 合并移动，减少重渲染 |

**与原版 README 的差异（如实说明）**：
- 原版的「Ultra 档额度警示」在本版挪到了 **Persistent（∞）** 进入时显示；
- 原版的「Fast 两行说明浮层（1.5 倍速 / 用量更多）」在本版**不存在**，只有悬停时显示 `Standard / Fast / Ultrafast` 文字气泡。

---

## 逐项操作逻辑

### 1. 推理强度滑条

- **档位来源**：按当前模型**实际公布**的档位等距排列，模型有几档显示几档（`Off / Minimal / Low / Medium / High / Ultra / Persistent`）。
- **每档一色**：填充、轨道底色、标题文字、收起态按钮同步换色，蓝 → 紫。
- **拖动**：拖动中旋钮连续跟指针、不吸附；松手才吸附到最近档。手势由 `document` 持有，拖出弹层再拖回不会断。按住旋钮会放大到 1.16 倍（纯按压反馈）。
- **键盘**：`←/→` 或 `↑/↓` 移动一档，`Home` / `End` 到两端。
- **Ultra 档**：轨道切换为紫罗兰流动渐变 + 22 颗星尘粒子（纯装饰）。
- **抵达最右端 · 粒子绽放**：滑条落到右端那一档的瞬间，旋钮炸开一圈粒子（柔光环 + 18 颗光点），0.6–0.9 秒扩散淡出；只在「从别的档位落到右端」时触发。

### 2. Persistent（∞ / `max`）隐藏档

- **怎么进**：把滑条拖到 Ultra 后**继续往右拖**，越界并保持约 **90ms** 即进入 Persistent（`max` 档）。
- **进入时**：轨道保持紫罗兰，出现三层稀疏星尘（向右 → 向左流动）；进入瞬间短暂显示「使用额度消耗更快」提示，随后切回 `Persistent` 标题。
- **这是真实档位**：提交给模型的是 `max`，不是纯动画。
- **怎么退**：拖回 Ultra 区，或在 Persistent 下快速双击退出回 Ultra（无 `xhigh` 时回默认档）。

### 3. ⚡ 三态视觉开关

- **位置**：弹层左上角。
- **循环**：点一下依次切换 `Standard → Fast → Ultrafast → Standard`；悬停显示自绘气泡，内容为当前状态名。
- **作用**：只改变星尘流动速度（档 1 / 档 2 两套 CSS 变量），**不改变实际速度或用量**，也不改提交的档位。

### 4. Auto 角按钮（可选，依赖宿主插件）

- **位置与外观**：弹层右上角。闲置时是 ↺ 图标；Auto 点亮时图标变蓝并**逆时针原地旋转**（`-360deg`），标题显示 `Auto`，收起态标签也显示 `Auto`。
- **`auto` 从哪来**：`auto` 不是本插件造的，而是宿主插件（如 `dsh-thinking-levels`）注入模型目录的档位。本插件只负责显示与提交，`auto` 不出现在滑块档位列表中。
- **装了 `dsh-thinking-levels` 时**：
  1. **点一下进 Auto**：`pickAuto()` 选中 `auto.id` 并提交；图标亮蓝、逆时针旋转、标题 `Auto`；**滑块旋钮停在原位不动**（`shownEffort` 记住你上次手动档位 `lastShownRef`，或回落模型默认档，不会被拉回默认高档）。
  2. **再点一下退出 Auto**：回到上次手动档位（`lastShownRef`），图标停转、恢复原色；之后拖动滑块正常。
  3. 宿主侧 `dsh-thinking-levels` 会根据最近工具调用历史在 `low / high / max` 间自动调度（纯本地规则，`auto` 本身不发给 API）。
- **没装或没启用 `dsh-thinking-levels` 时**：
  - 模型目录里没有 `auto` 档，按钮**不会点亮、不会旋转**；
  - 点 ↺ 退化为「**恢复默认档位**」（`resetToDefault()`），不报错；
  - 其余功能（滑块、⚡、模型列表）完全正常。
- **加载顺序提示**：装了 `dsh-thinking-levels` 但 Auto 暂时不显示时，完全退出并重开 DSH 一般会恢复。

### 5. 模型列表（两级下钻）

| 层级 | 内容 |
|---|---|
| **第一级** | provider 列表；当前模型所在组行右侧带蓝色小圆点 |
| **第二级** | 点 provider 后横向滑入：返回按钮 + provider 标题 + 搜索框 + 该 provider 的模型列表 |

- 每个模型行右侧带「N 档」徽标；不支持推理的模型灰化并显示「不支持」；当前模型有勾选标记。
- **搜索**：大小写不敏感，支持不连续字符按序匹配。
- **换模型落在中间档**：`floor(n/2)`；无档位的模型完全省略 `reasoningEffort` 键。
- **provider 加载失败如实列出**：失败行显示 `{name} 加载失败：{message}`。
- `Escape` 逐层退避：第二级 → 第一级 → 强度面板 → 关闭。

---

## 动画与真实行为对照表

| 视觉 / 动画 | 触发条件 | 是否改变真实行为 | 说明 |
|---|---|---|---|
| ⚡ 三态（Standard / Fast / Ultrafast） | 点 ⚡ 循环 | **否** | 只改星尘流动速度，不改速度、用量或档位 |
| 星尘粒子（22 颗） | Ultra 档 | 否 | 纯装饰 |
| 轨道紫罗兰流动渐变 | Ultra / Persistent | 否 | 纯装饰 |
| 粒子绽放（18 颗光点 + 柔光环） | 滑条落到最右端档位的瞬间 | 否 | 纯视觉反馈，打开弹层本来就在右端不触发 |
| 按压旋钮放大 1.16 倍 | 按住旋钮 | 否 | 交互反馈，仅 `transform` |
| Persistent 三层星尘 | 拖入 ∞ | 否 | 纯装饰；但进入后提交的档位确实是 `max` |
| 「使用额度消耗更快」提示 | 进入 Persistent 瞬间 | 仅提示 | 提示你正在用 `max` 档 |
| Auto 图标逆时针旋转 + 变蓝 | Auto 点亮时 | 否 | 状态指示；真正提交的是 `auto` |
| 提示气泡（data-tip） | 悬停/聚焦带 `data-tip` 的控件 | 否 | 纯说明 |

---

## 操作一览

| 操作 | 结果 |
|---|---|
| 拖滑条 / 点轨道 | 改档位；拖动连续跟手，松手吸附最近档 |
| 滑到 Ultra 后继续右拖并保持 | 进入 Persistent（`max`）；拖回或双击退出 |
| `←/→` `↑/↓` / `Home` `End` | 键盘改档 |
| 点 ⚡ | 切换 `Standard / Fast / Ultrafast` 视觉档 |
| 点右上角 Auto | 开/关 Auto（亮蓝逆时针转 / 停转回上次手动档） |
| 点档位标题 | 进入模型列表第一级 |
| 点 provider 行 | 滑入该 provider 模型列表（带搜索） |
| 点某个模型 | 切换模型并回到强度面板，档位落中间档 |
| `Esc` | 逐层退避：第二级 → 第一级 → 强度面板 → 关闭 |

---

## 安装

### 前置

- **DSH `0.3.0-rc.3` 及以上、`< 0.4.0`**
- 想用 **Auto** 档需另装宿主插件 `dsh-thinking-levels`（不装也能用，Auto 退化为恢复默认）
- **无需构建**：`client.js` 就是发布产物，手写可读

### 方式一：DSH Desktop 插件面板（推荐）

1. 把仓库克隆/下载到本机任意位置（**安装后不要移动或删除**）
2. DSH Desktop → **设置 → 插件 → 添加插件**
3. 填入**本目录的完整路径**（不是 zip，也不是 `package.json`）
4. 勾选信任 → **安装** → **立即启用**
5. 没变化再完全退出并重开 DSH Desktop（热重载多数情况直接生效）

### 方式二：命令行（仅非 desktop profile）

```powershell
dsh plugin --profile web add link:"<本目录的绝对路径>"
dsh --profile web --dump-config    # 确认出现 dsh-codex-model-effort-selector
```

### 升级与卸载

- **升级**：面板里重装 / 重新指向新目录
- **卸载**：面板卸载；手工装的用 `dsh plugin --profile <profile> remove dsh-codex-model-effort-selector`
- 不要用 `Remove-Item -Recurse` 删 junction（可能顺着链接删掉插件本体）

---

## 兼容性与已知限制

| 项 | 说明 |
|---|---|
| DSH | 适配 `0.3.0-rc.3`–`0.3.x`；DSH 0.2.x 请用上游 v1.2.0 |
| 运行时依赖 | 无（`client.js` 手写，零构建、零第三方代码） |
| 主题 | 跟随 DSH 主题令牌（`--dsw-*`），缺失时回退中性灰 + `#4d93f8` |
| 平台 | Windows 实机验证；其余平台未测 |

- **依赖官方 slot 契约**：官方若改动 `conversation.input.model` 形状，本插件静默退回「什么都不做」
- **Auto 依赖宿主**：只有宿主模型目录里有 `auto` 档时才有实际作用，否则退化为恢复默认
- **模型列表顺序以宿主目录为准**
- 上游 v1.2.0 的 Fast 两行说明浮层与 Ultra 独立额度警示在本版不存在（见前文说明）

---

## 常见问题

**装完没反应？**
先完全退出并重开 DSH Desktop；再检查插件详情页有没有报错行（清单 BOM 会导致整包被丢弃）。

**Auto 按钮点了没反应 / 没出现？**
先确认装了并启用了 `dsh-thinking-levels`；没装时按钮只作「恢复默认档位」用。装了仍不显示就重启 DSH。

**⚡ 会影响速度或额度吗？**
不会。它只改星尘动画速度，提交的档位和请求参数完全不变。

**面板说「宿主没有列出任何 provider」？**
宿主的模型目录是空的，不是插件问题：去 DSH 设置 → 模型 / 账号看有无可用 provider。

**滑条显示的档位和我预期的不一样？**
滑条只显示当前模型实际公布的档位；模型没有推理元数据时会显示「此模型未提供推理强度」。

---

## 致谢与许可

- 上游仓库：[WanX609/dsh-codex-model-effort-selector](https://github.com/WanX609/dsh-codex-model-effort-selector)（v1.2.0）
- 更早来源：[ABING1111/dsh-codex-model-effort-selector](https://github.com/ABING1111/dsh-codex-model-effort-selector)（1.1.2，MIT）
- 模型列表交互参照 [Bai-2008/a-better-dsh-codex-effort-slider](https://github.com/Bai-2008/a-better-dsh-codex-effort-slider)
- 目标宿主：[deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)
- 许可 **MIT**（见 [LICENSE](LICENSE)）

## 来源

基于 `WanX609/dsh-codex-model-effort-selector` v1.2.0（其本身基于 `ABING1111` 1.1.2），针对 DSH 0.3.0 适配并叠加本地增强（Auto 角按钮、Persistent 隐藏档、⚡ 三态、自绘提示气泡、rAF 拖动）。
