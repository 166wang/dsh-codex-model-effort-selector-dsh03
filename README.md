# dsh-codex-model-effort-selector

> 给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）用的
> **Codex 桌面版风格「模型 + 推理强度」选择器**：
> 把输入框上那枚紧凑的模型席按钮，换成 Codex 风格的弹层 —— 一个入口，两块面板。

![version](https://img.shields.io/badge/version-1.3.0--dsh0.3.0-blue?style=flat-square)
![license](https://img.shields.io/badge/license-MIT-green?style=flat-square)
![dsh](https://img.shields.io/badge/DSH-0.3.0--rc.3%2B-5b6ef5?style=flat-square)
![platform](https://img.shields.io/badge/platform-Windows-0078d4?style=flat-square)

> 本仓库是 [WanX609/dsh-codex-model-effort-selector](https://github.com/WanX609/dsh-codex-model-effort-selector)
> v1.2.0 的 **DSH 0.3.0 适配 + 本地增强版**，不是上游原包。
> 上游基于 [ABING1111/dsh-codex-model-effort-selector](https://github.com/ABING1111/dsh-codex-model-effort-selector)（MIT）1.1.2。

[English](README.en.md) · **中文**

---

## 目录

- [这是什么](#这是什么)
- [相对上游的改动](#相对上游的改动)
- [功能](#功能)
- [安装](#安装)
- [使用](#使用)
- [兼容性与已知限制](#兼容性与已知限制)
- [项目结构](#项目结构)
- [常见问题](#常见问题)
- [致谢与许可](#致谢与许可)

---

## 这是什么

DSH 输入框上原本只有一枚很小的模型按钮。本插件用 `priority: -1` **接管**它，点开是一个 Codex 风格的弹层，里面是两块面板：

| 面板 | 内容 |
|---|---|
| **推理强度** | 逐像素复刻的 Codex 推理滑条：等距档位、每档一色、最高档亮起紫罗兰星尘 |
| **模型列表** | 按提供方分组的两级下钻列表（provider → 模型 + 搜索），行右侧带「N 档」徽标 |

一个入口同时管两件事，和 Codex 桌面版一致。

---

## 相对上游的改动

本版针对 **DSH 0.3.0** 重打包（`dsh.client.inject` 增加 `@deepseek-ai/dsh-api-remotes`，`peerDependencies` 收到 `^0.3.0-rc.3`），并包含下列本地改造：

- **Auto 角按钮**：当宿主（如 `dsh-thinking-levels`）向模型目录注入 `auto` 档时，弹层右上角出现 Auto 按钮；`auto` 不进滑块档位列表
  - 点击点亮：图标亮蓝并**逆时针**原地旋转，标题显示 `Auto`
  - 再点一次退出 Auto：回到上次手动停的档位，图标停转
  - Auto 期间**滑块旋钮停在原位不动**，不会被拉回默认高档
  - 兼容没有 `auto` 的宿主：此时按钮退化为「恢复默认档位」
- **Persistent（`max`）隐藏档**：任何档位拖到 Ultra 后继续右拖越界并保持 90ms 即进入 Persistent；三层星尘向左流动；
  进入瞬间短暂显示「使用额度消耗更快」提示；再拖到 Ultra 或快速双击退出
- **⚡ 视觉开关三态**：悬停标签循环 `Standard → Fast → Ultrafast`，只改变星尘流动速度，不改变真实速度或用量
- **自绘提示气泡**：原生 `title` 换成 `data-tip` + CSS `::after` 深色圆角气泡，避免被弹层 `overflow:hidden` 裁掉
- **拖动改用 rAF 合并**，减少拖动时的重渲染

> 与上游 README 的差异：上游写的「Ultra 档额度警示」在本版挪到了 Persistent 进入时；上游的「Fast 两行说明浮层」在本版不存在，只有悬停标签气泡。

---

## 功能

### 推理强度面板

- **档位等距排列**：按模型**实际公布**的档位重排，模型有几档就显示几档
- **每档一色**：填充、轨道底色、标题文字、收起态按钮**同步换色**，色相从蓝单调推进到紫罗兰
- **拖动实时跟手**：拖动中旋钮连续跟指针（不吸附），松手才吸附到最近档；手势由 document 持有，拖出弹层再拖回不会中断
- **键盘**：`←/→` 或 `↑/↓` 移动一档，`Home`/`End` 到两端
- **Ultra 档**：轨道切换为紫罗兰流动渐变 + 22 颗星尘粒子
- **抵达最右端 · 粒子绽放**：滑条落到右端那一档的瞬间，旋钮炸开一圈粒子（柔光环 + 18 颗光点），0.6–0.9 秒扩散淡出
- **⚡ 视觉开关**：三态 `Standard / Fast / Ultrafast`，只影响星尘速度，不改变实际速度或用量
- **Auto 按钮**：见[相对上游的改动](#相对上游的改动)

### 模型面板（两级下钻）

| 层级 | 内容 |
|---|---|
| **第一级** | provider 列表；当前模型所在组行右侧带蓝色小圆点 |
| **第二级** | 点 provider 后横向滑入：返回按钮 + provider 标题 + 搜索框 + 该 provider 的模型列表 |

- 每个模型行右侧带「N 档」徽标；不支持推理的模型显示「不支持」并灰化，当前模型显示勾选标记
- **搜索**：大小写不敏感，支持不连续字符按序匹配
- **换模型落在中间档**：`floor(n/2)`；无档位的模型整个不发 `reasoningEffort` 键
- **provider 加载失败会如实列出**：失败行显示「{name} 加载失败：{message}」，而不是一片空白
- `Escape` **逐层退避**：第二级 → 第一级 → 强度面板 → 关闭

### 深色模式

- **主题判定读官方信号**：`<body>` 上的 `data-ds-dark-theme` 属性，`MutationObserver` 订阅，切换即时变色
- 深色表保留同一色相轴，亮度随档位上升；轨道换成内嵌凹槽、旋钮换成亮色圆钮
- 浅色 / 深色两套色板均按 WCAG 对比度下限设计

### 无障碍与稳健性

- `role="slider"` + `aria-valuemin/max/now/valuetext`；弹层 `aria-expanded` / `aria-haspopup`；收起时 `inert`
- **fail-open**：不注册宿主钩子、不发事件、不碰官方 class 与文字；任何一步认不出就什么都不做，官方界面保持原样

---

## 安装

### 前置

- **DSH `0.3.0-rc.3` 及以上、`< 0.4.0`**（本包按 DSH 0.3.0 的 slot 契约适配）
- **无需构建**：`client.js` 就是发布产物，手写、可读，便于静态审计

### 方式一：DSH Desktop 插件面板（推荐）

1. 把本目录复制到本机任意位置（**安装后不要移动或删除**）
2. 打开 DSH Desktop → **设置 → 插件 → 添加插件**
3. 填入**本目录的完整路径**（不是 zip，也不是 `package.json`）
4. 勾选信任确认 → **安装** → **立即启用**
5. 若界面没有变化，完全退出并重开 DSH Desktop

### 方式二：命令行（仅非 desktop profile）

```powershell
dsh plugin --profile web add link:"<本目录的绝对路径>"
dsh --profile web --dump-config    # 确认出现 dsh-codex-model-effort-selector
```

### 升级与卸载

- **升级**：面板里重装 / 重新指向新目录
- **卸载**：面板卸载；手工装的用
  `dsh plugin --profile <profile> remove dsh-codex-model-effort-selector`
- 不要用 `Remove-Item -Recurse` 删 junction（可能顺着链接删掉插件本体）

---

## 使用

**点开**后：

| 操作 | 结果 |
|---|---|
| 拖滑条 / 点轨道 | 改档位；拖动期间连续跟手，松手吸附到最近档 |
| 滑到 Ultra 后继续右拖保持 | 进入 Persistent（`max`）/ 回到 Ultra 区 |
| `←/→` `↑/↓` / `Home` `End` | 键盘改档 |
| 点中间的档位标题 | 翻到模型列表第一级 |
| 点 provider 行 | 横向滑入该 provider 的模型列表（带搜索框） |
| 点某个模型 | 切换模型并回到强度面板，档位落在中间档 |
| `Esc` | 逐层退避：第二级 → 第一级 → 强度面板 → 关闭 |
| ⚡ | 视觉开关：Standard / Fast / Ultrafast |
| 右上角 Auto | 开/关 Auto；Auto 亮起时逆时针旋转，滑块保持原位 |

---

## 兼容性与已知限制

| 项 | 说明 |
|---|---|
| DSH | 适配 `0.3.0-rc.3`–`0.3.x`；0.2.x 请用上游 v1.2.0 |
| 运行时依赖 | 无（`client.js` 手写，零构建、零第三方代码） |
| 主题 | 跟随 DSH 主题令牌（`--dsw-*`），令牌缺失时回退到中性灰 + `#4d93f8` 蓝 |
| 平台 | Windows 实机验证；其余平台未测 |

- **依赖官方 slot 契约**：官方若改动 `conversation.input.model` 的形状，本插件会静默退回「什么都不做」
- **档位由模型决定**：滑条只显示当前模型实际公布的推理强度
- **Auto 依赖宿主**：只有宿主向模型目录注入 `auto` 档时才出现；由 `dsh-thinking-levels` 这类插件提供，本插件只负责显示和提交
- **模型列表顺序以宿主目录为准**：目录没列到的模型，面板里也看不到

---

## 项目结构

```
client.js                  发布产物：浏览器 bundle，手写、零构建、可静态审计
index.js                   宿主半边，空实现 —— 只为让本包成为 cordis 树上的节点
cordis.patch.yml           把本包 insert 进 profile 的组合层
package.json               声明 dsh.bundle.patch 与 dsh.client（含 inject 依赖）
locale/{zh,en}.json        插件在插件管理页里的标题与描述
icon.svg                   插件图标（蓝→紫对角渐变 + 白色闪电）
README.md / README.en.md   中文 / 英文说明
LICENSE                    MIT
```

---

## 常见问题

**装完没反应？**
先完全退出并重开 DSH Desktop。还不行就检查插件详情页有没有报错行 —— 清单有问题（例如 BOM）会让整包被丢弃。

**Auto 按钮点了没反应 / 不显示？**
Auto 需要宿主模型目录里存在 `auto` 档（通常来自 `dsh-thinking-levels` 插件）；没有时按钮会变成「恢复默认档位」。

**面板说「宿主没有列出任何 provider」？**
宿主的模型目录是空的，不是插件的问题：去 DSH 设置 → 模型 / 账号看有没有可用 provider。

**滑条显示的档位和我预期的不一样？**
滑条只显示当前模型实际公布的档位；模型没提供推理元数据时会写「此模型未提供推理强度」。

---

## 致谢与许可

- 上游仓库：[WanX609/dsh-codex-model-effort-selector](https://github.com/WanX609/dsh-codex-model-effort-selector)（v1.2.0）
- 更早来源：[ABING1111/dsh-codex-model-effort-selector](https://github.com/ABING1111/dsh-codex-model-effort-selector)（1.1.2，MIT）
- 模型列表的交互参照 [Bai-2008/a-better-dsh-codex-effort-slider](https://github.com/Bai-2008/a-better-dsh-codex-effort-slider) 的两级下钻实现
- 原版几何与配色以 Codex 桌面版录屏为第一手依据
- 目标宿主是 [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)
- 许可 **MIT**（见 [LICENSE](LICENSE)）；闪电标 / 雪弗龙为手绘路径，粒子层与全部 CSS 均为手写

---

## 来源

本仓库基于 `WanX609/dsh-codex-model-effort-selector` v1.2.0（其本身基于 `ABING1111` 1.1.2），
针对 DSH 0.3.0 适配并叠加本地增强（Auto 角按钮、Persistent 隐藏档、⚡ 三态、自绘提示气泡等）。