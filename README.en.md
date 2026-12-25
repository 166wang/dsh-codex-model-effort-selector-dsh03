# dsh-codex-model-effort-selector

> A **Codex-desktop-style "model + reasoning effort" selector** for
> [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH):
> replaces the compact model seat button with one Codex-style popover — one entry, two panes:
> one for **reasoning effort** (slider), one for **model switching** (provider-grouped list + search).

![version](https://img.shields.io/badge/version-1.3.0--dsh0.3.0-blue?style=flat-square)
![license](https://img.shields.io/badge/license-MIT-green?style=flat-square)
![dsh](https://img.shields.io/badge/DSH-0.3.0--rc.3%2B-5b6ef5?style=flat-square)
![platform](https://img.shields.io/badge/platform-Windows-0078d4?style=flat-square)
![deps](https://img.shields.io/badge/runtime%20deps-0-brightgreen?style=flat-square)

> **Fork note**: this repo is a **DSH 0.3.0 port + local enhancement** of
> [WanX609/dsh-codex-model-effort-selector](https://github.com/WanX609/dsh-codex-model-effort-selector) v1.2.0,
> not the upstream package. Upstream is based on
> [ABING1111/dsh-codex-model-effort-selector](https://github.com/ABING1111/dsh-codex-model-effort-selector) (MIT) 1.1.2.

**English** · [中文](README.md)

![Real UI preview](docs/images/hero.png)

![Drag from Off to Persistent ∞ in one motion](docs/images/effort-levels.png)

![Auto corner button, three-state toggle and two-level model list](docs/images/features.png)

---

## Contents

- [What is this](#what-is-this)
- [Changes vs upstream](#changes-vs-upstream)
- [How each control works](#how-each-control-works)
  - [1. Effort slider](#1-effort-slider)
  - [2. Persistent (∞ / max) hidden stop](#2-persistent--max-hidden-stop)
  - [3. ⚡ three-state visual toggle](#3--three-state-visual-toggle)
  - [4. Auto corner button (optional, host-dependent)](#4-auto-corner-button-optional-host-dependent)
  - [5. Model list (two levels)](#5-model-list-two-levels)
- [Animations vs real behaviour](#animations-vs-real-behaviour)
- [Controls at a glance](#controls-at-a-glance)
- [Install](#install)
- [Compatibility & known limits](#compatibility--known-limits)
- [FAQ](#faq)
- [Credits & license](#credits--license)

---

## What is this

DSH shows a tiny model button next to the composer. This plugin **takes over** that seat (`priority: -1`) and opens a Codex-style popover with two panes:

| Pane | Content |
|---|---|
| **Reasoning effort** | Codex-style slider: evenly spaced stops, one colour per stop, violet star dust on the peak stop; supports the Persistent hidden stop beyond Ultra |
| **Model list** | Two-level drill-down (provider → models + search), each row with an "N levels" badge |

Plus three corner controls: the **⚡ visual toggle** (top-left), the **Auto button** (top-right, when the host publishes an `auto` effort), and clicking the effort heading to open the model list.

---

## Changes vs upstream

Repacked for **DSH 0.3.0** (`dsh.client.inject` adds `@deepseek-ai/dsh-api-remotes`, `peerDependencies` narrowed to `^0.3.0-rc.3`), plus:

| Change | In one line |
|---|---|
| **Auto corner button** | Top-right button takes over `auto`; click to toggle, spins counter-clockwise, slider stays put |
| **Persistent (`max`) hidden stop** | Drag past Ultra to enter ∞; really submits the `max` effort |
| **⚡ three-state visual toggle** | Cycles `Standard / Fast / Ultrafast`, changes star-dust speed only |
| **Self-drawn tooltip bubbles** | Native `title` replaced with `data-tip` + CSS `::after` dark rounded bubble |
| **rAF-batched dragging** | Drag moves merged via `requestAnimationFrame` to cut re-renders |

**Differences from the upstream README (stated honestly)**:
- The "Consumes usage faster" warning moved from Ultra to **Persistent (∞)** entry;
- The two-line Fast tooltip (`1.5x speed` / `uses more`) **does not exist** here — only the hover label bubble showing `Standard / Fast / Ultrafast`.

---

## How each control works

### 1. Effort slider

- **Stops come from the model**: evenly spaced over what the current model actually publishes (`Off / Minimal / Low / Medium / High / Ultra / Persistent`).
- **One colour per stop**: fill, rail, heading and collapsed label switch colour together (blue → violet).
- **Drag**: the knob follows the pointer continuously without snapping; it snaps on release. The gesture is owned by `document`, so dragging outside the popover still works. Pressing the knob scales it to 1.16× (pure press feedback).
- **Keyboard**: `←/→` or `↑/↓` one stop, `Home` / `End` to the ends.
- **Ultra stop**: violet flowing gradient + 22 star-dust particles (decoration only).
- **Particle bloom at the rightmost stop**: on landing on the rightmost stop, a ring of 18 motes + soft halo bursts for 0.6–0.9 s; only when arriving from another stop, never on opening the popover.

### 2. Persistent (∞ / `max`) hidden stop

- **How to enter**: after reaching Ultra, keep dragging right; overshoot and hold for about **90 ms** to enter Persistent (`max`).
- **On entry**: the rail stays violet and three sparse star-dust layers drift right → left; the "Consumes usage faster" hint shows briefly, then the heading returns to `Persistent`.
- **A real stop**: the effort submitted to the model is `max`, not just an animation.
- **How to leave**: drag back to Ultra, or double-tap while in Persistent to return to Ultra (or the default stop if the model has no `xhigh`).

### 3. ⚡ three-state visual toggle

- **Where**: top-left corner of the popover.
- **Cycle**: each click cycles `Standard → Fast → Ultrafast → Standard`; hover shows a self-drawn bubble with the current state name.
- **What it does**: changes star-dust flow speed only (two sets of CSS variables), **never actual speed or usage**, and never the submitted effort.

### 4. Auto corner button (optional, host-dependent)

- **Where & look**: top-right corner. Idle icon is ↺; when Auto is on the icon turns blue and **spins counter-clockwise in place** (`-360deg`), the heading shows `Auto`, and the collapsed label shows `Auto` too.
- **Where `auto` comes from**: `auto` is not created by this plugin — the host plugin (e.g. `dsh-thinking-levels`) injects it into the model directory. This plugin only displays and submits it; `auto` is hidden from the slider stops.
- **When `dsh-thinking-levels` is installed**:
  1. **Click once to enable Auto**: `pickAuto()` selects `auto.id` and submits it; the icon turns blue and spins counter-clockwise; heading shows `Auto`; **the slider knob stays where you left it** (`shownEffort` remembers your last manual stop via `lastShownRef`, or falls back to the model default — it is never dragged back to the default high stop).
  2. **Click again to leave Auto**: returns to your last manual stop (`lastShownRef`); the icon stops and restores its colour; dragging works normally again.
  3. On the host side, `dsh-thinking-levels` schedules `low / high / max` from recent tool-call history (local rules only; `auto` itself is never sent to the API).
- **When `dsh-thinking-levels` is not installed / not enabled**:
  - there is no `auto` in the model directory, so the button **does not light up and does not spin**;
  - clicking ↺ falls back to **"restore default effort"** (`resetToDefault()`) without error;
  - everything else (slider, ⚡, model list) works normally.
- **Load-order note**: if `dsh-thinking-levels` is installed but Auto is temporarily missing, fully quit and reopen DSH.

### 5. Model list (two levels)

| Level | Content |
|---|---|
| **1** | Provider list; the current model's group has a blue dot on the right |
| **2** | Slides in after clicking a provider: back button + provider title + search + model list |

- Each model row shows an "N levels" badge; models without reasoning are greyed out and show "Unsupported"; the current model is checked.
- **Search**: case-insensitive, non-contiguous in-order character matching.
- **Switching model lands on the middle stop**: `floor(n/2)`; models without levels omit the `reasoningEffort` key entirely.
- **Provider failures are listed**, e.g. `{name} failed to load: {message}`.
- `Escape` backs out one layer at a time: level 2 → level 1 → effort pane → close.

---

## Animations vs real behaviour

| Visual / animation | Trigger | Changes real behaviour? | Notes |
|---|---|---|---|
| ⚡ three states (Standard / Fast / Ultrafast) | Click ⚡ | **No** | Star-dust speed only; effort, speed and usage unchanged |
| Star-dust particles (22) | Ultra stop | No | Decoration |
| Violet flowing gradient | Ultra / Persistent | No | Decoration |
| Particle bloom (18 motes + halo) | Landing on the rightmost stop | No | Pure feedback; not triggered when opening on that stop |
| Knob scales to 1.16× | Pressing the knob | No | Feedback, `transform` only |
| Persistent three-layer star dust | Entering ∞ | No | Decoration; but the submitted effort really is `max` |
| "Consumes usage faster" hint | Entering Persistent | Hint only | Tells you that `max` is active |
| Auto icon spins counter-clockwise + turns blue | Auto on | No | Status indicator; the submitted value really is `auto` |
| Tooltip bubble (`data-tip`) | Hover / focus on controls with `data-tip` | No | Text only |

---

## Controls at a glance

| Action | Result |
|---|---|
| Drag slider / click track | Change effort; follows pointer, snaps on release |
| Drag past Ultra and hold | Enter Persistent (`max`); drag back or double-tap to exit |
| `←/→` `↑/↓` / `Home` `End` | Keyboard effort change |
| Click ⚡ | Cycle `Standard / Fast / Ultrafast` |
| Click top-right Auto | Toggle Auto (blue + counter-clockwise spin / stop and restore last manual stop) |
| Click effort heading | Go to model list level 1 |
| Click a provider | Slide into its model list (with search) |
| Click a model | Switch model, back to effort pane, land on the middle stop |
| `Esc` | Back out one layer at a time |

---

## Install

### Requirements

- **DSH `0.3.0-rc.3` up to `< 0.4.0`**
- To use **Auto**, also install the host plugin `dsh-thinking-levels` (optional; without it Auto degrades to "restore default")
- **No build step**: `client.js` is the shipped artifact, hand-written and readable

### Option 1: DSH Desktop plugin panel (recommended)

1. Clone/download this repo anywhere on your machine (don't move or delete it after install)
2. DSH Desktop → **Settings → Plugins → Add plugin**
3. Enter the **full path of this directory** (not a zip, not `package.json`)
4. Confirm trust → **Install** → **Enable**
5. If nothing changes, fully quit and reopen DSH Desktop (hot reload usually applies immediately)

### Option 2: CLI (non-desktop profiles only)

```powershell
dsh plugin --profile web add link:"<absolute path to this directory>"
dsh --profile web --dump-config    # confirm dsh-codex-model-effort-selector appears
```

---

## Compatibility & known limits

| Item | Notes |
|---|---|
| DSH | `0.3.0-rc.3`–`0.3.x`; for DSH 0.2.x use upstream v1.2.0 |
| Runtime deps | none (`client.js` is hand-written, zero build, zero third-party code) |
| Theme | follows DSH tokens (`--dsw-*`), falls back to neutral grey + `#4d93f8` |
| Platform | verified on Windows; other platforms untested |

- Depends on the official slot contract: if `conversation.input.model` changes shape, the plugin silently does nothing
- **Auto needs the host**: only meaningful when the host model directory publishes an `auto` effort; otherwise it degrades to restore-default
- Model order follows the host directory
- Upstream v1.2.0's two-line Fast tooltip and Ultra-specific quota warning do not exist in this build (see above)

---

## FAQ

**Nothing happens after install?**
Fully quit and reopen DSH Desktop; check the plugin details page for an error row (a BOM in the manifest makes the host drop the whole package).

**Auto button does nothing / is missing?**
Make sure `dsh-thinking-levels` is installed and enabled; without it the button only acts as "restore default effort". Restart DSH if it is installed but still missing.

**Does ⚡ affect speed or quota?**
No — it only changes star-dust animation speed; the submitted effort and request parameters stay identical.

**The panel says "host listed no providers"?**
The host model directory is empty; check DSH Settings → Models / Account for an available provider.

**The slider shows different stops than I expect?**
It only shows what the current model publishes; models without reasoning metadata show "This model provides no reasoning effort levels".

---

## Credits & license

- Upstream: [WanX609/dsh-codex-model-effort-selector](https://github.com/WanX609/dsh-codex-model-effort-selector) (v1.2.0)
- Earlier source: [ABING1111/dsh-codex-model-effort-selector](https://github.com/ABING1111/dsh-codex-model-effort-selector) (1.1.2, MIT)
- Model list interaction inspired by [Bai-2008/a-better-dsh-codex-effort-slider](https://github.com/Bai-2008/a-better-dsh-codex-effort-slider)
- Host: [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)
- License **MIT** (see [LICENSE](LICENSE))

## Origin

Based on `WanX609/dsh-codex-model-effort-selector` v1.2.0 (itself based on `ABING1111` 1.1.2), ported to DSH 0.3.0 with local enhancements (Auto corner button, Persistent hidden stop, ⚡ three-state toggle, self-drawn tooltip bubbles, rAF-batched drag).
