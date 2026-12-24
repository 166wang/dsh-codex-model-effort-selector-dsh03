# dsh-codex-model-effort-selector

> A **Codex-desktop-style "model + reasoning effort" selector** for
> [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH):
> replaces the compact model seat button with one Codex-style popover — one entry, two panes.

![version](https://img.shields.io/badge/version-1.3.0--dsh0.3.0-blue?style=flat-square)
![license](https://img.shields.io/badge/license-MIT-green?style=flat-square)
![dsh](https://img.shields.io/badge/DSH-0.3.0--rc.3%2B-5b6ef5?style=flat-square)
![platform](https://img.shields.io/badge/platform-Windows-0078d4?style=flat-square)

> This repo is a **DSH 0.3.0 port + local enhancement** of
> [WanX609/dsh-codex-model-effort-selector](https://github.com/WanX609/dsh-codex-model-effort-selector) v1.2.0,
> not the upstream package. Upstream is based on
> [ABING1111/dsh-codex-model-effort-selector](https://github.com/ABING1111/dsh-codex-model-effort-selector) (MIT) 1.1.2.

**English** · [中文](README.md)

---

## What is this

DSH shows a tiny model button next to the composer. This plugin **takes over** that seat (`priority: -1`) and opens a Codex-style popover with two panes:

| Pane | Content |
|---|---|
| **Reasoning effort** | Pixel-replica Codex slider: evenly spaced stops, one colour per stop, violet star dust on the peak stop |
| **Model list** | Two-level drill-down (provider → models + search), each row with an "N levels" badge |

---

## Changes vs upstream

Repacked for **DSH 0.3.0** (`dsh.client.inject` adds `@deepseek-ai/dsh-api-remotes`, `peerDependencies` narrowed to `^0.3.0-rc.3`), plus:

- **Auto corner button**: when the host (e.g. `dsh-thinking-levels`) publishes an `auto` effort in the model directory, an Auto button appears at the top-right; `auto` is hidden from the slider stops
  - click to enable: the icon turns blue and spins **counter-clockwise** in place; the title shows `Auto`
  - click again to leave Auto: back to the last manually selected stop, the icon stops
  - while Auto is on, the slider knob **stays where you left it** instead of snapping to the default high stop
  - falls back to "restore default" when the host provides no `auto`
- **Persistent (`max`) hidden stop**: keep dragging past Ultra (overshoot + hold 90 ms) to enter Persistent; three layers of drifting star dust; shows the "Consumes usage faster" hint briefly; drag back to Ultra or double-tap to exit
- **⚡ visual toggle, 3 states**: hover label cycles `Standard → Fast → Ultrafast`; changes star-dust speed only, never actual speed or usage
- **Self-drawn tooltip bubbles**: native `title` replaced with `data-tip` + CSS `::after`, so it is not clipped by the popover's `overflow:hidden`
- **Drag moves are batched with rAF** to cut re-renders

> Differences from upstream README: the "faster quota" warning moved from Ultra to Persistent entry; the two-line Fast tooltip does not exist here — only the hover label bubble.

---

## Features

### Reasoning effort pane

- **Evenly spaced stops**, re-laid out from what the model actually publishes
- **One colour per stop**: fill, rail, heading and collapsed button change colour together (blue → violet)
- **Real-time drag**: the knob follows the pointer without snapping, snaps on release; the gesture is owned by `document`, so dragging outside the popover still works
- **Keyboard**: `←/→` or `↑/↓` one stop, `Home`/`End` to the ends
- **Ultra stop**: violet flowing gradient + 22 star-dust particles
- **Particle bloom at the rightmost stop**: 18 motes + soft halo, 0.6–0.9 s
- **⚡ visual toggle**: `Standard / Fast / Ultrafast`, star-dust speed only
- **Auto button**: see above

### Model pane (two levels)

| Level | Content |
|---|---|
| **1** | Provider list; the current model's group has a blue dot on the right |
| **2** | Slides in after clicking a provider: back button + provider title + search + model list |

- Each model row shows an "N levels" badge; models without reasoning are greyed out and show "Unsupported"
- **Search**: case-insensitive, non-contiguous in-order character matching
- **Switching model lands on the middle stop**: `floor(n/2)`; models without levels omit the `reasoningEffort` key entirely
- **Provider failures are listed**, not swallowed
- `Escape` backs out one layer at a time

### Dark mode

- Detects `<body data-ds-dark-theme>` (official signal, not `prefers-color-scheme`) via `MutationObserver`, switches live
- Dark ramp keeps the same hue axis with rising luminance; inset rail and bright knob
- Both palettes are designed against WCAG contrast floors

### Accessibility & robustness

- `role="slider"` + aria values; `aria-expanded` / `aria-haspopup`; `inert` when collapsed
- **Fail-open**: registers no host hooks, emits no events, touches no official classes; if anything is unrecognised it does nothing

---

## Install

### Requirements

- **DSH `0.3.0-rc.3` up to `< 0.4.0`** (this package targets the DSH 0.3.0 slot contract)
- **No build step**: `client.js` is the shipped artifact, hand-written and readable for static audit

### Option 1: DSH Desktop plugin panel (recommended)

1. Copy this directory anywhere on your machine (don't move or delete it after install)
2. DSH Desktop → **Settings → Plugins → Add plugin**
3. Enter the **full path of this directory** (not a zip, not `package.json`)
4. Confirm trust → **Install** → **Enable**
5. If nothing changes, fully quit and reopen DSH Desktop

### Option 2: CLI (non-desktop profiles only)

```powershell
dsh plugin --profile web add link:"<absolute path to this directory>"
dsh --profile web --dump-config    # confirm dsh-codex-model-effort-selector appears
```

---

## Usage

| Action | Result |
|---|---|
| Drag slider / click track | change effort; follows pointer, snaps on release |
| Drag past Ultra and hold | enter Persistent (`max`) / return to Ultra |
| `←/→` `↑/↓` / `Home` `End` | keyboard effort change |
| Click the effort title | go to model list level 1 |
| Click a provider | slide into its model list with search |
| Click a model | switch model and land on the middle stop |
| `Esc` | back out one layer at a time |
| ⚡ | visual toggle: Standard / Fast / Ultrafast |
| Top-right Auto | toggle Auto; spins counter-clockwise while on, slider stays put |

---

## Compatibility & limitations

| Item | Notes |
|---|---|
| DSH | `0.3.0-rc.3`–`0.3.x`; use upstream v1.2.0 for 0.2.x |
| Runtime deps | none (`client.js` is hand-written, zero build, zero third-party code) |
| Theme | follows DSH tokens (`--dsw-*`), falls back to neutral grey + `#4d93f8` |
| Platform | verified on Windows; other platforms untested |

- Depends on the official slot contract; if `conversation.input.model` changes shape the plugin silently does nothing
- **Auto needs the host**: only shown when the host model directory publishes an `auto` effort (e.g. from `dsh-thinking-levels`)
- Model order follows the host directory

---

## Project layout

```
client.js                  shipped browser bundle, hand-written, zero build
index.js                   host-side half, empty — just makes this a cordis node
cordis.patch.yml           inserts this package into the profile composition
package.json               dsh.bundle.patch and dsh.client declarations
locale/{zh,en}.json        plugin title / description in the plugin manager
icon.svg                   plugin icon
README.md / README.en.md   Chinese / English docs
LICENSE                    MIT
```

---

## Credits & license

- Upstream: [WanX609/dsh-codex-model-effort-selector](https://github.com/WanX609/dsh-codex-model-effort-selector) (v1.2.0)
- Earlier source: [ABING1111/dsh-codex-model-effort-selector](https://github.com/ABING1111/dsh-codex-model-effort-selector) (1.1.2, MIT)
- Model list interaction inspired by [Bai-2008/a-better-dsh-codex-effort-slider](https://github.com/Bai-2008/a-better-dsh-codex-effort-slider)
- Host: [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)
- License **MIT** (see [LICENSE](LICENSE))