/**
 * Codex model + reasoning-effort selector — client (web) bundle.
 *
 * Replaces DSH's compact `conversation.input.model` seat with a Codex-style
 * popover that holds two panes:
 *
 *   - `models` — the provider-grouped model list (Codex list styling)
 *   - `effort` — the pixel-replica reasoning-effort slider
 *
 * Every geometry value in `CSS` was measured frame-by-frame from the original
 * Codex desktop recording (93 frames); see `docs/codex-reasoning-slider-spec.md`.
 * The recording was captured at 1.385x, so CSS px = recorded px / 1.385.
 *
 * Written by hand against the documented host API:
 *   ctx.slots            — `conversation.input.model` seat
 *   ctx.modelDirectories — session-scoped catalog + `select()`
 *   ctx.sessions         — subagent address check
 *   ctx.locale           — dictionaries
 *
 * No host hooks are registered and no events are emitted, so the plugin stays
 * fail-open: if any anchor is missing it renders nothing instead of breaking the
 * composer.
 */

window.__ModuleLoader__.load({
  id: 'dsh-codex-model-effort-selector',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useLayoutEffect, useRef, useSyncExternalStore, useMemo } = React;

    const NS = 'dsh-codex-model-effort-selector';
    const P = 'cmes';   // class prefix

    /* ------------------------------------------------------------------ *
     * Copy
     * ------------------------------------------------------------------ */
    /* Both dictionaries must carry an identical key set. Effort labels live
     * here too, so the ladder re-localises live when the user switches
     * language — no reload, no remount. */
    const zh = {
      choose: '选择模型', effort: '推理强度', reset: '重置为默认',
      model: '切换模型', back: '返回',
      fasterQuota: '使用额度消耗更快',
      loading: '正在加载模型', empty: '没有可用模型',
      unsupported: '此模型未提供推理强度', retry: '重试',
      busy: '正在切换', failed: '切换失败',
      unavailable: '此会话不能切换模型',
      search: '搜索模型', noMatch: '没有匹配的模型', clear: '清除搜索',
      'effort.off': 'Off', 'effort.minimal': 'Minimal', 'effort.low': 'Low',
      'effort.medium': 'Medium', 'effort.high': 'High', 'effort.xhigh': 'Ultra',
      'effort.max': 'Persistent'
    };
    const en = {
      choose: 'Select model', effort: 'Reasoning effort', reset: 'Reset to default',
      model: 'Switch model', back: 'Back',
      fasterQuota: 'Consumes usage faster',
      loading: 'Loading models', empty: 'No available models',
      unsupported: 'This model provides no reasoning effort levels', retry: 'Retry',
      busy: 'Switching', failed: 'Selection failed',
      unavailable: 'Model selection unavailable',
      search: 'Search models', noMatch: 'No matching models', clear: 'Clear search',
      'effort.off': 'Off', 'effort.minimal': 'Minimal', 'effort.low': 'Low',
      'effort.medium': 'Medium', 'effort.high': 'High', 'effort.xhigh': 'Ultra',
      'effort.max': 'Persistent'
    };

    /* Which ids map onto the localised labels above. */
    const EFFORT_KEY = {
      off: 'effort.off', none: 'effort.off', minimal: 'effort.minimal',
      low: 'effort.low', medium: 'effort.medium', mid: 'effort.medium',
      high: 'effort.high', xhigh: 'effort.xhigh', 'extra-high': 'effort.xhigh',
      max: 'effort.max', ultra: 'effort.max'
    };
    /* The "Ultra" tier: the one stop that turns the rail violet and raises the
     * quota warning. Keyed on the id, exactly like the original app, so a
     * 3-level model (light/high) never fakes an Ultra stop. */
    const PEAK_IDS = ['max', 'ultra'];
    const isPeakId = id => PEAK_IDS.includes(String(id ?? '').toLowerCase().trim());
    const isAutoId = id => String(id ?? '').toLowerCase().trim() === 'auto';

    /* ------------------------------------------------------------------ *
     * Per-effort palette.
     *
     * Every value clears three WCAG floors, verified by `test/palette.mjs`,
     * SEPARATELY PER THEME (the shipped dark card #2a2b2e and the light card
     * #f8f9fa composite differ by ~13:1 in luminance, so no single ramp can
     * serve both — see the disjoint luminance windows in docs/ARCHITECTURE.md):
     *   A. fill vs the unfilled rail                      >= 2.5
     *   B. knob vs fill                                   >= 2.2
     *   C. heading ink vs card                            >= 4.5  — AA body text
     *
     * `minimal` cannot be a genuinely light blue in LIGHT mode: anything
     * lighter than ~#4a8ef8 drops below floor A against the pale rail and
     * washes out. The "low energy" feel therefore comes from ink + saturation,
     * not from lightness.
     *
     * `off` is deliberately neutral slate — a closed level must not look
     * energised, and it must not be mistakable for the pale-violet Ultra.
     * ------------------------------------------------------------------ */
    /* The ramp is ordered by HUE, not by lightness: 216.6deg -> 263.9deg,
     * blue drifting to violet as effort rises. Luminance is deliberately NOT
     * monotonic — violet is inherently darker than blue at equal saturation,
     * so demanding a darkening ramp would force `max` to desaturate toward
     * pink and stop reading as "Ultra". `max` is instead the most luminous of
     * the violet pair, which suits a peak level.
     * All fills clear >= 2.5 against the unfilled rail. */
    const EFFORT_FILL = {
      off: '#8a8a8f', minimal: '#4a8ef8', low: '#3a83f7', medium: '#4a72f2',
      high: '#5f5ce8', xhigh: '#7b48e8', max: '#914ef6'
    };
    const EFFORT_INK = {
      off: '#707073', minimal: '#2b62bd', low: '#2f6fd0', medium: '#3a55b8',
      high: '#4a3fc0', xhigh: '#6a35c8', max: '#8b46ee'
    };
    /* ------------------------------------------------------------------ *
     * Dark palette — solved per level against the SHIPPED dark surfaces
     * (`@deepseek-ai/dsh-client-ui-theme`, v0.2.0-rc.2):
     *   card  = --dsw-specific-menu #43454a73 over page #151517 -> #2a2b2e
     *   card token fallback = --dsw-alias-bg-layer-2            -> #2c2c2e
     *   card upper bound    = --dsw-alias-bg-layer-3            -> #353638
     *   rail  = --dsw-alias-bg-layer-1 (an inset groove)        -> #232324
     *   knob  = --dsw-alias-label-primary (a bright puck)       -> #f9fafb
     * Ink is checked against the LIGHTEST surface (#353638) so it clears 4.5
     * everywhere the component can be painted.
     *
     * The ramp keeps the light palette's HUE axis (216 -> 264deg, blue to
     * violet) but inverts the energy reading: in light mode effort read as a
     * deepening ink, while on a dark card darker ink means LESS visible, so
     * relative luminance now rises 0.245 -> 0.383 as effort climbs. Fills stay
     * below the knob's luminance so the knob still reads against the fill, and
     * inks stay above every dark surface so the level name never disappears.
     * ------------------------------------------------------------------ */
    const EFFORT_FILL_DARK = {
      off: '#737378', minimal: '#3684ff', low: '#448dff', medium: '#6e90ff',
      high: '#928fff', xhigh: '#b18dff', max: '#bd91ff'
    };
    const EFFORT_INK_DARK = {
      off: '#a9a9ae', minimal: '#73a9ff', low: '#76aafe', medium: '#8ba7ff',
      high: '#a4a2ff', xhigh: '#bc9cff', max: '#c39bff'
    };
    /* Unknown ids fall between `low` and `high` so a custom level still reads. */
    const FILL_FALLBACK = '#3a83f7';
    const INK_FALLBACK = '#2f6fd0';
    const FILL_FALLBACK_DARK = '#448dff';
    const INK_FALLBACK_DARK = '#76aafe';

    /** Which ladder bucket an effort id belongs to (for the palette). */
    function effortBucket(id) {
      const k = String(id ?? '').toLowerCase().trim();
      if (['off', 'none', '关闭', '无'].includes(k)) return 'off';
      if (k === 'minimal') return 'minimal';
      if (k === 'low') return 'low';
      if (k === 'medium' || k === 'mid') return 'medium';
      if (k === 'high') return 'high';
      if (k === 'xhigh' || k === 'extra-high') return 'xhigh';
      if (k === 'max' || k === 'ultra') return 'max';
      return null;
    }
    function fillFor(id, dark) {
      const b = effortBucket(id);
      if (b) return (dark ? EFFORT_FILL_DARK : EFFORT_FILL)[b];
      return dark ? FILL_FALLBACK_DARK : FILL_FALLBACK;
    }
    function inkFor(id, dark) {
      const b = effortBucket(id);
      if (b) return (dark ? EFFORT_INK_DARK : EFFORT_INK)[b];
      return dark ? INK_FALLBACK_DARK : INK_FALLBACK;
    }
    /** Mix a hex colour toward another by `t` (0..1). Used for the rail track. */
    function mixHex(a, b, t) {
      const pa = [1, 3, 5].map(i => parseInt(a.substr(i, 2), 16));
      const pb = [1, 3, 5].map(i => parseInt(b.substr(i, 2), 16));
      const out = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
      return '#' + out.map(v => v.toString(16).padStart(2, '0')).join('');
    }
    /* self-test: a non-linear mix would silently break the track's floor A */
    if (mixHex('#000000', '#ffffff', 0.5) !== '#808080') {
      throw new Error('mixHex self-test failed: the tint is not linear');
    }

    /* ------------------------------------------------------------------ *
     * Theme — dark mode detection.
     *
     * DSH signals the active palette by toggling `data-ds-dark-theme` on
     * `<body>` (the boot script sets it before any plugin runs, and the
     * shipped palette keys every dark token off that same attribute), so the
     * attribute — NOT `prefers-color-scheme` — is the authoritative signal:
     * the user can pick "dark" while the OS is light, and the media query
     * would then disagree with the palette actually in force.
     *
     * `useSyncExternalStore` keeps the reactive contract explicit: the store
     * notifies subscribers through a MutationObserver, so flipping the theme
     * in settings re-colours the popover live, with no reload.
     * ------------------------------------------------------------------ */
    const RAIL_BASE_LIGHT = '#e8e7e8';   // measured from the original recording
    const RAIL_BASE_DARK = '#232324';    // --dsw-alias-bg-layer-1 (inset groove)
    /* 22% of the level colour tinted over the rail base — the same mix the
     * light theme always used, just over a theme-correct base. */
    const TRACK_TINT = 0.22;

    function isDarkNow() {
      try {
        return typeof document !== 'undefined'
          && document.body != null
          && document.body.hasAttribute('data-ds-dark-theme') === true;
      } catch (e) { return false; }
    }
    function subscribeTheme(notify) {
      if (typeof MutationObserver === 'undefined' || typeof document === 'undefined'
        || document.body == null) return () => {};
      const mo = new MutationObserver(notify);
      mo.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] });
      return () => mo.disconnect();
    }
    /** Reactive dark-mode flag for the component tree. */
    function useDarkTheme() {
      return useSyncExternalStore(subscribeTheme, isDarkNow, () => false);
    }
    /** The rail's un-filled base colour for the active theme. */
    function railBase(dark) {
      return dark ? RAIL_BASE_DARK : RAIL_BASE_LIGHT;
    }
    /** Tinted track: the base mixed 22% toward the current level's fill. */
    function trackFor(fill, dark) {
      return mixHex(railBase(dark), fill, TRACK_TINT);
    }

    /** Localised label for an effort; falls back to the model's own name. */
    function effortLabel(effort, t) {
      if (!effort) return '';
      const key = EFFORT_KEY[String(effort.id).toLowerCase()];
      if (key) {
        const translated = t(key);
        // locale lookup echoes the key back when it is missing
        if (translated && translated !== key) return translated;
      }
      return effort.name || effort.id;
    }

    /* LOCAL PATCH: 档位只读取模型目录中声明的档位列表，不再做固定投影。
     * 配置键 id（off/low/high/xhigh/max）由适配器按 reasoningEfforts 的值映射为
     * 上游 API 参数；插件只透传选中的 id，不自行改值。max 仅用于隐藏 ∞ 模式。 */
    const DEFAULT_EFFORT_ID = 'high';
    const PERSISTENT_EFFORT_ID = 'max';
    const CUSTOM_TIER_IDS = ['off', 'low', 'high', 'xhigh', 'max'];
    function declaredEfforts(model) {
      const list = Array.isArray(model?.reasoning?.efforts) ? model.reasoning.efforts : [];
      const seen = new Set();
      const out = [];
      for (const entry of list) {
        if (!entry || typeof entry.id !== 'string' || entry.id.length === 0) continue;
        if (seen.has(entry.id)) continue;
        seen.add(entry.id);
        out.push({ id: entry.id, name: entry.name || entry.id });
      }
      /* 二元开关型模型：把“关”类档位挪到第一位，避免左“开”右“关”颠倒。 */
      const OFF_RE = /^(off|none|disabled?|关闭|关|无|禁用)$/i;
      const offIdx = out.findIndex(e => OFF_RE.test(String(e.id).trim()) || OFF_RE.test(String(e.name).trim()));
      if (offIdx > 0) {
        const [offEntry] = out.splice(offIdx, 1);
        out.unshift(offEntry);
      }
      return out;
    }
    function hasEffort(efforts, id) {
      return typeof id === 'string' && efforts.some(e => e.id === id);
    }
    function defaultEffortFor(model, efforts) {
      const declared = model?.reasoning?.defaultEffort;
      if (hasEffort(efforts, declared)) return declared;
      return hasEffort(efforts, DEFAULT_EFFORT_ID) ? DEFAULT_EFFORT_ID : undefined;
    }
    function normalEfforts(all) {
      return all.filter(e => e.id !== PERSISTENT_EFFORT_ID);
    }
    function isCustomTierSet(efforts) {
      return efforts.length === CUSTOM_TIER_IDS.length
        && CUSTOM_TIER_IDS.every(id => hasEffort(efforts, id));
    }
    /* ∞ 需要在 Ultra 已提交并稳定后，再单独、刻意地向右拖出。
     * 240ms arm、12px 右移、16px 越界、90ms 保持都只是触发条件；
     * 满足后立即锁定并提交 max，不存在进入动画或延迟激活。 */
    const PERSISTENT_ARM_DELAY_MS = 240;
    const PERSISTENT_OVERSHOOT_PX = 16;
    const PERSISTENT_RIGHT_TRAVEL_PX = 12;
    const PERSISTENT_OVERSHOOT_HOLD_MS = 90;
    /* ∞ 进入提示：Persistent 标题下先短暂显示额度提示，再切回模型名。 */
    const PERSISTENT_HINT_MS = 1200;

    /* ------------------------------------------------------------------ *
     * Geometry — measured from the original recording.
     *
     * Verified cross-checks (recorded px -> CSS px, ratio 1.385):
     *   card height    144 -> 104.0   |  rail top    91 -> 65.7
     *   rail height     36 ->  26.0   |  rail width 346 -> 249.8
     *   knob diameter   40 ->  28.9   |  dot diameter 5 ->   3.6
     *   list row pitch  42.6 -> 30.8  |  list font   14 ->  10.1 cap
     * ------------------------------------------------------------------ */
    const CSS = `
.${P}-root{position:relative;display:inline-flex;min-width:0;font-family:var(--dsw-font-family);font-size:14px;letter-spacing:0}
.${P}-root *{box-sizing:border-box;corner-shape:round}
.${P}-root button{font:inherit;cursor:pointer;border:0;background:transparent;color:inherit}

/* ---------- trigger (collapsed seat) ---------- */
.${P}-trigger{display:inline-flex;align-items:center;gap:5px;max-width:250px;height:28px;padding:0 7px;border-radius:8px;color:var(--dsw-alias-label-caption);font-size:13px!important}
.${P}-trigger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.${P}-trigger:disabled{cursor:default;opacity:.55}
.${P}-trigger:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
.${P}-iconSmall{width:14px;height:14px;flex:none}
.${P}-boltWrap{position:relative;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:none;overflow:hidden;pointer-events:none;user-select:none}
.${P}-boltBase{display:block;width:16px;height:16px;fill:currentColor;stroke:currentColor;stroke-width:.7;stroke-linejoin:round}
.${P}-triggerBolt{width:14px;height:16px;flex:none;color:var(--dsw-alias-label-primary);pointer-events:none}
.${P}-triggerBolt .${P}-boltBase{width:14px;height:16px}
.${P}-boltShine{position:absolute;inset:0;pointer-events:none;background:linear-gradient(110deg,transparent 34%,rgba(255,255,255,.95) 50%,transparent 66%);background-size:260% 100%;background-repeat:no-repeat;background-position:200% 0;mix-blend-mode:screen;opacity:.9;animation:${P}-boltFlow 1.15s linear infinite;will-change:background-position;-webkit-mask-position:center;mask-position:center;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-size:contain;mask-size:contain}
@keyframes ${P}-boltFlow{0%{background-position:200% 0}100%{background-position:-160% 0}}
/* The caption is the ONLY part allowed to shrink: the model name truncates with
   an ellipsis while the level keeps its (two) characters. They used to share one
   truncating box, so with a long model name the level slid past the ellipsis
   and disappeared. */
.${P}-caption{flex:0 1 auto;display:var(--dsh-composer-model-text-display,inline);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.${P}-triggerEffort{flex:none;display:var(--dsh-composer-model-text-display,inline);white-space:nowrap;color:var(--${P}-ink,var(--dsw-alias-label-caption));transition:color .2s ease}
.${P}-compact{display:var(--dsh-composer-model-icon-display,none)}
.${P}-chev{width:12px;height:12px;flex:none;color:var(--dsw-alias-label-caption);transition:transform .12s ease}
.${P}-trigger[aria-expanded=true] .${P}-chev{transform:rotate(180deg)}

/* ---------- popover ---------- */
.${P}-popover{position:fixed;bottom:var(--${P}-bottom,40px);left:var(--${P}-left,12px);width:var(--${P}-w,272px);max-width:calc(100vw - 24px);height:var(--${P}-height,104px);max-height:calc(100vh - var(--${P}-bottom,40px) - 12px);padding:0;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2));border-radius:14px;box-shadow:var(--dsw-elevation-panel);backdrop-filter:var(--dsw-menu-backdrop-filter);z-index:1100;overflow:hidden;transform-origin:bottom left;transition:opacity .18s ease,transform .18s ease,height .2s cubic-bezier(.2,.8,.2,1),visibility 0s}
.${P}-popover.closed{opacity:0;pointer-events:none;visibility:hidden;transform:scale(.98);transition-delay:0s,0s,0s,.18s}
.${P}-popover.peak{--dsw-elevation-stroke-color:rgba(145,78,246,.28)}

/* ---------- panes ---------- */
.${P}-pane{position:absolute;left:0;right:0;bottom:0;opacity:1;transform:translateY(0);transition:opacity .14s ease,transform .2s ease,visibility 0s}
.${P}-pane.hidden{opacity:0;pointer-events:none;visibility:hidden;transform:translateY(5px);transition-delay:0s,0s,.14s}

/* ---------- effort pane ---------- */
.${P}-main{height:104px}
.${P}-tool{position:absolute;top:7px;width:28px;height:28px;display:flex;align-items:center;justify-content:center;padding:0;border-radius:8px;color:var(--dsw-alias-label-caption)}
.${P}-tool:hover{background:var(--dsw-alias-interactive-bg-hover)}
.${P}-reset{right:7px}
.${P}-tool.active{color:var(--${P}-accent,#3989f6)}
.${P}-tool.active svg{animation:${P}-spin 1.8s linear infinite;transform-origin:50% 50%}
@keyframes ${P}-spin{from{transform:rotate(0deg)}to{transform:rotate(-360deg)}}
.${P}-tool svg{width:16px;height:16px}
.${P}-decoBolt{position:absolute;left:7px;top:7px;width:28px;height:28px;display:flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-caption);pointer-events:auto;cursor:pointer;user-select:none;overflow:visible;border-radius:8px}
.${P}-decoBolt:hover{background:var(--dsw-alias-interactive-bg-hover)}
.${P}-decoBolt.active{color:var(--${P}-accent,#3989f6)}
.${P}-decoBolt .${P}-boltShine{inset:6px}
.${P}-popover.persistent .${P}-decoBolt{color:var(--${P}-ink,#9b6cff)}
.${P}-popover [data-tip]:not([data-tip=""])::after{content:attr(data-tip);position:absolute;left:auto;right:0;top:calc(100% + 6px);transform:translateY(-2px);padding:4px 8px;border-radius:7px;background:rgba(28,28,30,.95);color:#f2f2f3;font-size:11px;line-height:1.4;white-space:nowrap;pointer-events:none;opacity:0;box-shadow:0 4px 14px rgba(0,0,0,.28);transition:opacity .14s ease,transform .14s ease;z-index:30}
.${P}-popover [data-tip]:not([data-tip=""]):hover::after{opacity:1;transform:translateY(0)}
.${P}-decoBolt[data-tip]:not([data-tip=""])::after{left:calc(100% + 8px);right:auto;top:50%;transform:translate(-2px,-50%)}
.${P}-decoBolt[data-tip]:not([data-tip=""]):hover::after{transform:translate(0,-50%)}
.${P}-modelLink{position:absolute;left:43px;right:43px;top:8px;height:42px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2px 4px;border-radius:5px;transition:opacity .2s ease}
.${P}-modelLink:hover{background:var(--dsw-alias-interactive-bg-hover)}
.${P}-heading{display:flex;gap:3px;justify-content:center;align-items:center;max-width:100%;height:20px;color:var(--${P}-ink,#3989e9);font-size:14px;line-height:20px;white-space:nowrap;transition:color .2s ease}
.${P}-heading svg{width:10px;height:10px;color:var(--dsw-alias-label-caption)}
.${P}-modelName{display:inline-flex;align-items:center;gap:3px;max-width:100%;height:18px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.${P}-modelName .${P}-iconSmall{width:10px;height:10px;color:var(--dsw-alias-label-caption)}
.${P}-heading.persistentTitle{justify-content:center;font-weight:600;color:#8b46ee}
.${P}-popover.peak .${P}-heading{color:#8b46ee}
.${P}-persistentNote{display:flex;justify-content:center;align-items:center;gap:4px;max-width:100%;height:16px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.${P}-persistentModelLine{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:0;max-width:100%}
.${P}-persistentModelName{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.${P}-persistentChev{flex:none;color:var(--dsw-alias-label-caption);font-size:12px;line-height:18px}

/* ---------- rail (the measured slider) ----------
   The track itself is tinted toward the current level's fill, so the rail
   reads as "this level" even where it is not yet filled. The fill and track
   colours are stamped per level by the component, over the theme's own rail
   base (measured #e8e7e8 in light, the inset #232324 groove in dark). */
.${P}-rail{position:absolute;left:12px;right:12px;top:65px;height:26px;border-radius:16px;background:var(--${P}-track,#e8e7e8);touch-action:none;cursor:pointer;transition:background .25s ease}
/* GRAB AREA — the visible knob is 30px tall while the track is only 26px, so
   the knob's 2px overhang used to be a dead zone: pointer-events:none on the
   puck meant a press there hit the PANE, no pointerdown reached the rail and the
   drag never started. That is worst at the far-right stop, where the knob is the
   only target left on the track ("按住无法滑动"). Fixed STRUCTURALLY, by
   widening the track's own hit box: this transparent pad covers the whole
   overhang (and 4px more on each side). Because it is a box of the rail, hit
   tests land on the rail itself.
   The knob deliberately stays pointer-events:none: the pad already covers
   everything the knob overhangs, and keeping the puck transparent to input
   means the event TARGET never changes while the value slides under the
   cursor — one stable target for the whole gesture, which is exactly what
   keeps a drag from being interrupted part-way. */
.${P}-rail::before{content:"";position:absolute;inset:-6px -3px;border-radius:20px}
.${P}-rail:focus-visible{outline:2px solid var(--dsw-focus-ring-color,#3989e9);outline-offset:2px}
.${P}-fill,.${P}-sparks{position:absolute;inset:0 auto 0 0;width:calc((100% - 30px)*var(--${P}-pos,0) + 15px);border-radius:13px 0 0 13px;overflow:hidden;pointer-events:none;transition:width .18s cubic-bezier(.2,.8,.2,1)}
.${P}-fill{background:var(--${P}-fill,#3a83f7);transition:width .18s cubic-bezier(.2,.8,.2,1),background .25s ease}
.${P}-popover.peak .${P}-fill{background:var(--${P}-peakGradient,linear-gradient(90deg,#3b83f6 0%,#3b82f6 10%,#3d7bf3 20%,#4c75f4 30%,#6473fa 40%,#8d80fc 50%,#9375fd 55%,#9d78fd 60%,#a779fe 65%,#a476fe 70%,#9e73fe 75%,#9166fe 80%,#845af9 85%,#7d55f6 93%,#7448ee 100%));background-size:155% 100%;animation:${P}-colorflow 3.8s ease-in-out infinite alternate}
.${P}-popover.peak .${P}-fill::before{content:"";position:absolute;inset:-10px -40px;background:linear-gradient(100deg,transparent 18%,#ffffff08 35%,#ffffff30 48%,#ffffff06 66%,transparent 84%);animation:${P}-shimmer 4.5s ease-in-out infinite alternate}
@keyframes ${P}-colorflow{from{background-position:0 0}to{background-position:100% 0}}
@keyframes ${P}-shimmer{from{transform:translateX(-45%)}to{transform:translateX(45%)}}
.${P}-popover.persistent{--dsw-elevation-stroke-color:rgba(88,28,135,.55)}
.${P}-popover.persistent .${P}-rail{background:linear-gradient(90deg,#1a0c36 0%,#27124f 42%,#311765 72%,#211044 100%)}
/* Clean deep-purple base restored after the white sweep was removed. There are
   no aurora pseudo-layers or light bands. The two halves of the gradient are
   identical, so one full background-position cycle is seamless: 0% -> 100%
   moves the oversized gradient LEFT by exactly one of those halves. */
.${P}-popover.persistent .${P}-fill{background:linear-gradient(90deg,#260d52 0%,#3a197a 12%,#55289f 25%,#3c1b7c 38%,#260d52 50%,#3a197a 62%,#55289f 75%,#3c1b7c 88%,#260d52 100%);background-size:200% 100%;box-shadow:inset 0 0 0 1px rgba(167,139,250,.1);will-change:background-position;transition:none;animation:${P}-persistentBaseFlow 22s linear infinite}
.${P}-popover.persistent .${P}-fill::before,.${P}-popover.persistent .${P}-fill::after{content:none}
@keyframes ${P}-persistentBaseFlow{from{background-position:0% 0}to{background-position:100% 0}}
.${P}-dot{position:absolute;top:11px;left:calc((100% - 30px)*var(--${P}-tick,0) + 15px);width:4px;height:4px;margin-left:-2px;border-radius:50%;background:var(--${P}-dot,#b6b6b8);pointer-events:none;transition:background .18s ease,opacity .18s ease,transform .14s ease}
/* a passed tick sits ON the fill, so it takes the knob's own colour: that is
   the one surface guaranteed to read against every level's fill in both
   themes (the light knob is white, the dark knob is #f9fafb). */
.${P}-dot.passed{background:var(--${P}-dotPassed,rgba(255,255,255,.55))}
.${P}-dot.hovered{transform:scale(1.75)}
.${P}-popover.peak .${P}-dot{opacity:0}
.${P}-popover.persistent .${P}-dot{opacity:0}
.${P}-sparks{opacity:0;transition:width .18s cubic-bezier(.2,.8,.2,1),opacity .25s ease}
.${P}-popover.peak .${P}-sparks{opacity:1}
.${P}-dust{position:absolute;left:0;top:0;bottom:0;width:calc((100% - 30px)*var(--${P}-pos,0));border-radius:13px 0 0 13px;overflow:hidden;pointer-events:none;z-index:1;transition:width .18s cubic-bezier(.2,.8,.2,1)}
.${P}-dust::before,.${P}-dust::after{content:"";position:absolute;inset:0;pointer-events:none;background-repeat:repeat;will-change:transform,opacity}
/* Off/Low/High with ⚡ on: stars are clipped to the filled range, ending at the knob's left edge. */
.${P}-popover:not(.persistent):not(.peak) .${P}-dust::before{inset:0 auto 0 0;width:calc(100% + 96px);background-image:radial-gradient(circle at 7px 7px,rgba(255,255,255,.96) 0 1px,transparent 1.2px),radial-gradient(circle at 20px 18px,rgba(221,214,254,.86) 0 .85px,transparent 1.05px),radial-gradient(circle at 36px 9px,rgba(255,255,255,.92) 0 .95px,transparent 1.15px),radial-gradient(circle at 64px 13px,rgba(255,255,255,.9) 0 .9px,transparent 1.1px),radial-gradient(circle at 90px 9px,rgba(255,255,255,.84) 0 .8px,transparent 1px);background-size:96px 26px;background-repeat:repeat;opacity:.94;animation:${P}-dustFlow var(--dustA,4.2s) linear infinite}
.${P}-popover:not(.persistent):not(.peak) .${P}-dust::after{display:block;content:"";position:absolute;inset:0 auto 0 0;width:calc(100% + 128px);background-image:radial-gradient(circle at 16px 6px,rgba(255,255,255,.9) 0 .85px,transparent 1.05px),radial-gradient(circle at 40px 19px,rgba(221,214,254,.75) 0 .75px,transparent .95px),radial-gradient(circle at 94px 22px,rgba(233,216,255,.7) 0 .7px,transparent .9px),radial-gradient(circle at 116px 8px,rgba(255,255,255,.85) 0 .8px,transparent 1px);background-size:128px 26px;background-repeat:repeat;animation:${P}-dustFlowB var(--dustB,6.0s) linear infinite,${P}-dustTwinkle var(--dustT,3.4s) ease-in-out infinite alternate}
@keyframes ${P}-dustFlow{from{transform:translate3d(-96px,0,0)}to{transform:translate3d(0,0,0)}}
@keyframes ${P}-dustFlowB{from{transform:translate3d(-128px,0,0)}to{transform:translate3d(0,0,0)}}
@keyframes ${P}-dustTwinkle{from{opacity:.35}to{opacity:.95}}
/* Persistent: sparse, seamless interior microdust streams move RIGHT -> LEFT.
   No orbiters or capsule path. Extra-wide tiled layers keep coverage continuous
   while translated; the dust itself ends exactly at the knob's LEFT edge. */
/* Persistent star field: THREE clipped layers, all drifting RIGHT -> LEFT.
 *   near  = the dust element's own background: brightest micro-glow, fastest
 *   mid   = ::before, the main star field
 *   far   = ::after, the smallest dimmest motes, slowest of the three
 * All three stay slower than nothing — the 22s deep-purple base flow below
 * remains the slowest mover, keeping the background/stars differential.
 * Speeds (px/s): near ≈18.8 > mid ≈17.5 > far ≈15.4 > base ≈12. */
.${P}-popover.persistent .${P}-dust{width:calc(100% - 30px);border-radius:16px 0 0 16px;transition:none;background-image:radial-gradient(circle at 14px 7px,rgba(255,255,255,.9) 0 1.3px,transparent 1.7px),radial-gradient(circle at 44px 19px,rgba(237,233,254,.62) 0 1.05px,transparent 1.45px),radial-gradient(circle at 72px 11px,rgba(255,255,255,.78) 0 1.15px,transparent 1.55px),radial-gradient(circle at 104px 21px,rgba(233,216,255,.6) 0 1px,transparent 1.4px),radial-gradient(circle at 128px 5px,rgba(255,255,255,.84) 0 1.2px,transparent 1.6px),radial-gradient(circle at 150px 15px,rgba(245,243,255,.58) 0 .95px,transparent 1.35px);background-size:160px 26px;background-repeat:repeat;animation:${P}-persistentStarFlowC 8.5s linear infinite}
.${P}-popover.persistent .${P}-dust::before,.${P}-popover.persistent .${P}-dust::after{inset:0 auto 0 0;height:100%;background-repeat:repeat;will-change:transform,opacity}
.${P}-popover.persistent .${P}-dust::before{width:calc(100% + 192px);background-image:radial-gradient(circle at 12px 5px,rgba(255,255,255,.86) 0 .8px,transparent 1px),radial-gradient(circle at 26px 13px,rgba(255,255,255,.62) 0 .75px,transparent 1px),radial-gradient(circle at 37px 17px,rgba(221,214,254,.7) 0 .7px,transparent .95px),radial-gradient(circle at 66px 9px,rgba(245,243,255,.82) 0 .85px,transparent 1.05px),radial-gradient(circle at 92px 21px,rgba(255,255,255,.72) 0 .7px,transparent .95px),radial-gradient(circle at 110px 23px,rgba(233,213,255,.55) 0 .7px,transparent .95px),radial-gradient(circle at 124px 4px,rgba(233,213,255,.68) 0 .7px,transparent .95px),radial-gradient(circle at 153px 14px,rgba(255,255,255,.84) 0 .85px,transparent 1.05px),radial-gradient(circle at 178px 7px,rgba(221,214,254,.7) 0 .7px,transparent .95px);background-size:192px 26px;animation:${P}-persistentStarFlow 11s linear infinite,${P}-persistentStarTwinkle 5.8s ease-in-out infinite alternate}
.${P}-popover.persistent .${P}-dust::after{width:calc(100% + 224px);background-image:radial-gradient(circle at 20px 20px,rgba(221,214,254,.62) 0 .65px,transparent .9px),radial-gradient(circle at 58px 6px,rgba(255,255,255,.76) 0 .75px,transparent .95px),radial-gradient(circle at 80px 24px,rgba(255,255,255,.5) 0 .6px,transparent .85px),radial-gradient(circle at 101px 16px,rgba(237,233,254,.66) 0 .65px,transparent .9px),radial-gradient(circle at 147px 10px,rgba(255,255,255,.78) 0 .8px,transparent 1px),radial-gradient(circle at 176px 2px,rgba(221,214,254,.55) 0 .65px,transparent .9px),radial-gradient(circle at 199px 22px,rgba(221,214,254,.6) 0 .65px,transparent .9px);background-size:224px 26px;animation:${P}-persistentStarFlowB 14.5s linear -7s infinite,${P}-persistentStarTwinkleB 7s ease-in-out -2s infinite alternate}
@keyframes ${P}-persistentStarFlow{0%{transform:translate3d(0,0,0)}25%{transform:translate3d(-48px,-.8px,0)}50%{transform:translate3d(-96px,0,0)}75%{transform:translate3d(-144px,.8px,0)}100%{transform:translate3d(-192px,0,0)}}
@keyframes ${P}-persistentStarFlowB{0%{transform:translate3d(0,0,0)}25%{transform:translate3d(-56px,.6px,0)}50%{transform:translate3d(-112px,0,0)}75%{transform:translate3d(-168px,-.6px,0)}100%{transform:translate3d(-224px,0,0)}}
/* near layer: the dust element itself cannot transform (it is the clipper),
 * so its tile slides via background-position: one 160px tile per cycle. */
@keyframes ${P}-persistentStarFlowC{from{background-position:0 0}to{background-position:-160px 0}}
@keyframes ${P}-persistentStarTwinkle{from{opacity:.55}to{opacity:.86}}
@keyframes ${P}-persistentStarTwinkleB{from{opacity:.42}to{opacity:.72}}
.${P}-sp{position:absolute;width:3px;height:3px;border-radius:50%;background:#fff;opacity:var(--b,1);transform:scale(var(--b,1));animation:${P}-drift var(--dur,3s) linear infinite;animation-delay:var(--delay,0s)}
@keyframes ${P}-drift{0%{left:-4%;opacity:0}6%{opacity:var(--b,1)}94%{opacity:var(--b,1)}100%{left:104%;opacity:0}}

/* ---------- arrival bloom ----------
   Reaching the far-right stop fires a ONE-SHOT burst of motes out of the knob,
   the way the original app does at Ultra. Measured from the recording
   (523px capture / 1.468 = CSS px): six violet motes leave the knob edge at
   r≈19px, sit at r≈33px one frame later, r≈44px the frame after, and are gone
   by the third — so the whole flourish lives ~0.5s and never loops.
   Two shape facts are taken from the measurement, not invented:
     • every mote fanned LEFTWARD (angles ±100°..±175°). That is what fits —
       the knob parks against the card's right edge, so a full circle would be
       half-clipped — and it is why the burst reads as coming OUT of the track;
     • the motes travel further horizontally (rx≈44px) than vertically
       (ry≈22px), matching the measured ellipse.
   Per-mote offsets and lifetimes are stamped inline from buildBloom, so the
   burst is deterministic and a re-render never reshuffles a burst in flight. */
.${P}-bloom{position:absolute;left:calc(100% - 15px);top:13px;width:0;height:0;pointer-events:none;z-index:3}
.${P}-bp{position:absolute;left:0;top:0;width:var(--sz,4px);height:var(--sz,4px);margin-top:calc(var(--sz,4px) * -0.5);margin-left:calc(var(--sz,4px) * -0.5);border-radius:50%;background:var(--${P}-mote,#c9a9fb);box-shadow:0 0 6px var(--${P}-mote,#c9a9fb);opacity:0;animation:${P}-burst var(--bd,.62s) cubic-bezier(.15,.72,.25,1) var(--bdel,0s) 1 both}
@keyframes ${P}-burst{
  0%{opacity:0;transform:translate(var(--x0,0px),var(--y0,0px)) scale(.4)}
  18%{opacity:var(--bmax,.95)}
  100%{opacity:0;transform:translate(var(--x1,0px),var(--y1,0px)) scale(.5)}
}
/* one soft ring rides out with the motes: it is what makes the burst read as a
   bloom rather than as scattered dots */
.${P}-halo{position:absolute;left:0;top:0;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:radial-gradient(circle,var(--${P}-mote,#c9a9fb) 0%,transparent 66%);opacity:0;animation:${P}-haloRing .5s ease-out 1 both}
@keyframes ${P}-haloRing{0%{opacity:.55;transform:scale(.24)}100%{opacity:0;transform:scale(1.55)}}
.${P}-knob{position:absolute;left:calc((100% - 30px)*var(--${P}-pos,0));top:-2px;width:30px;height:30px;border-radius:50%;background:var(--${P}-knob,var(--dsw-alias-bg-layer-2,#f8f8f8));box-shadow:var(--dsw-elevation-panel),0 1px 3px var(--${P}-knobShadow,rgba(0,0,0,.10));border:.5px solid var(--dsw-alias-border-l1,rgba(0,0,0,.07));pointer-events:none;z-index:2;display:flex;align-items:center;justify-content:center;transform:scale(1);transform-origin:50% 50%;transition:left .18s cubic-bezier(.2,.8,.2,1),transform .34s cubic-bezier(.34,1.56,.64,1)}
.${P}-popover.persistent .${P}-rail .${P}-knob{left:calc((100% - 34px)*var(--${P}-pos,1));top:-4px;width:34px;height:34px;transform:scale(1);background:#ffffff;border-color:rgba(139,92,246,.16);box-shadow:0 0 0 1px rgba(167,139,250,.14),0 4px 10px rgba(17,8,40,.28),0 1px 3px rgba(17,8,40,.2);transition:none;flex-shrink:0}
.${P}-knobSymbol{display:block;line-height:0;user-select:none}
/* ---------- ∞ entry flourish (one-shot, visual only) ----------
 * Q-bounce: the WHOLE capsule scales 1 → 1.028 → 0.995 → 1 in 0.36s.
 * Transform-only, so no layout reads shift and the lock/copy/commit path is
 * untouched. The sheen is a faint translucent film (muted violet→lavender mix,
 * peak alpha .16) that crosses the capsule RIGHT -> LEFT, clipped to the rail;
 * it starts at the right edge and must clear the whole
 * track (band width 55% + 282% of that ≈ 155% travel) before the layer is
 * unmounted at ~520ms. z-index:1 puts it above the fill/dust, below the knob. */
.${P}-popover.persistent .${P}-rail.${P}-fxEntry{transform-origin:50% 50%;animation:${P}-jelly .36s ease-out 1 both}
@keyframes ${P}-jelly{0%{transform:scale(1)}40%{transform:scale(1.028)}70%{transform:scale(.995)}100%{transform:scale(1)}}
.${P}-sheen{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;z-index:1}
.${P}-sheen::before{content:"";position:absolute;top:0;bottom:0;left:100%;width:55%;background:linear-gradient(to left,rgba(139,92,246,0) 0%,rgba(126,104,214,.05) 16%,rgba(171,152,238,.09) 36%,rgba(226,220,246,.16) 52%,rgba(171,152,238,.11) 68%,rgba(126,104,214,.06) 86%,rgba(139,92,246,0) 100%);transform:translateX(0);will-change:transform;animation:${P}-sheenSweep .42s cubic-bezier(.25,.6,.35,1) 0s 1 both}
@keyframes ${P}-sheenSweep{from{transform:translateX(0)}to{transform:translateX(-282%)}}
/* PRESS / RELEASE DEFORMATION.
   Holding the knob swells it; letting go springs it back through the overshoot
   curve above. Scale ONLY — no halo ring, no shadow bloom — so the press reads
   as the knob being picked up rather than as a glow lighting up. The transform
   origin is the knob's own centre, so the silhouette grows symmetrically about
   the value it points at and its layout box — the thing the finger-drag maths
   reads — never moves. */
.${P}-rail.dragging .${P}-knob{transform:scale(1.16)}
/* while dragging, the knob must track the pointer with NO left transition and
   NO snapping — snapping happens on release. The transform transition stays so
   the press itself still deforms smoothly. */
.${P}-rail.dragging .${P}-knob{transition:transform .14s cubic-bezier(.2,.9,.3,1.2)}
.${P}-rail.dragging .${P}-fill,.${P}-rail.dragging .${P}-dust{transition:none}
.${P}-rail.dragging{cursor:grabbing}
.${P}-noeffort{position:absolute;top:65px;left:12px;right:12px;text-align:center;font-size:12px;line-height:26px;color:var(--dsw-alias-label-secondary)}
@media (prefers-reduced-motion:reduce){
  .${P}-sp{animation-duration:calc(var(--dur,3s) * 2.6)}
  .${P}-boltShine{animation:none;opacity:0}
  .${P}-popover.peak .${P}-fill,.${P}-popover.persistent .${P}-fill{animation:none}
  .${P}-popover.peak .${P}-fill::before{animation:none;opacity:0}
  .${P}-dust::before,.${P}-dust::after{animation:none}
  .${P}-popover.peak .${P}-sp{animation:none;opacity:.45}
  /* the arrival burst is pure decoration; collapse it instead of slowing it,
     because a slow radial burst reads as a rendering glitch */
  .${P}-bp{animation-duration:.01s;animation-delay:0s}
  .${P}-halo{animation-duration:.01s}
  /* the press keeps a smaller, transition-free swell: motion without movement */
  .${P}-rail.dragging .${P}-knob{transform:scale(1.06);transition:none}
  /* ∞ entry flourish is pure decoration: no Q-bounce, stars freeze on their
     current tile (all three layers), sheen never appears */
  .${P}-popover.persistent .${P}-rail.${P}-fxEntry{animation:none}
  .${P}-popover.persistent .${P}-dust{animation:none}
  .${P}-sheen{display:none}
}

/* ---------- model pane: two-level drill-down ----------
   Page 1 lists providers (each with the currently selected model name on the
   right + a chevron); clicking one slides page 2 in — that provider's models
   with a search box and a back button. This replaces the earlier
   collapsible-group list, which had a contradictory open/closed state model.
   Geometry follows the reference implementation (panel 272 wide, provider row
   41, model row 39, list max-height 252). */
/* Issue 2 fix: the pane is anchored with bottom:0 but no top, so its height is
   content-driven. That made the models pane's height:100% resolve to auto, the
   whole flex chain lost its definite height, and a long provider list simply
   overflowed the popover and got clipped with nothing to scroll. Pinning top:0
   gives the pane a definite height so min-height:0 on the descendants can
   actually hand the leftover space to the row list. */
.${P}-models{top:0;height:100%;padding:10px;overflow:hidden;display:flex;flex-direction:column}
.${P}-viewport{position:relative;overflow:hidden;transition:height .3s cubic-bezier(.32,.72,.28,1);flex:1 1 auto;min-height:0}
/* Each page is a full-height flex column so its inner list can scroll.
   Without this the page is content-sized and the LAST row gets clipped by the
   viewport's overflow:hidden with no way to scroll to it (issue 2). */
.${P}-page{position:absolute;top:0;left:0;width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;transition:transform .3s cubic-bezier(.32,.72,.28,1)}
.${P}-page.slot1{transform:translateX(0)}
.${P}-page.slot2{transform:translateX(100%)}
.${P}-viewport.view2 .${P}-page.slot1{transform:translateX(-100%)}
.${P}-viewport.view2 .${P}-page.slot2{transform:translateX(0)}
.${P}-sec{flex:none;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-tertiary,#9aa0ab);padding:4px 8px 8px}
/* page 1's provider list needs its OWN scroller: the reference learned that a
   clipped provider row is unreachable because page 1 has no scroll container. */
.${P}-rows{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 2px 4px}
.${P}-row{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;background:transparent;border:0;color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:1.5;padding:10px;border-radius:10px;cursor:pointer;text-align:left;user-select:none}
.${P}-row:hover,.${P}-row:focus-visible{background:var(--dsw-alias-interactive-bg-hover);outline:none}
/* Issue 1: a small blue dot marks the provider that holds the CURRENT model,
   so the active group is visible without opening every provider. It is the
   second item (after the name), so it sits at the right end of the row. */
.${P}-rowDot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--${P}-accent,#3a83f7);box-shadow:0 0 0 3px var(--${P}-accentHalo,rgba(58,131,247,.16))}
/* The provider row is name + dot + chevron: the name absorbs the free space,
   which pushes the dot and the chevron to the right edge. */
.${P}-rowName{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.${P}-rowChev{width:11px;height:11px;flex:none;color:var(--dsw-alias-label-tertiary,#9aa0ab)}
.${P}-head{flex:none;display:flex;align-items:center;gap:6px;padding:2px 4px 8px}
.${P}-back{width:26px;height:26px;flex:none;display:grid;place-items:center;background:transparent;border:0;border-radius:8px;color:var(--dsw-alias-label-tertiary,#9aa0ab);cursor:pointer}
.${P}-back:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.${P}-back svg{width:12px;height:12px}
.${P}-title{font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.${P}-search{flex:none;display:flex;align-items:center;gap:8px;margin:0 4px 6px;padding:7px 10px;background:var(--dsw-alias-bg-layer-3,var(--dsw-alias-interactive-bg-hover));border-radius:10px}
.${P}-search svg{width:13px;height:13px;flex:none;color:var(--dsw-alias-label-caption,#7c8290)}
.${P}-search input{flex:1 1 auto;min-width:0;background:transparent;border:0;outline:0;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}
.${P}-list{flex:1 1 auto;min-height:0;overflow-y:auto;max-height:252px;overscroll-behavior:contain;padding:0 2px 4px}
.${P}-model{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;background:transparent;border:0;color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:1.5;padding:9px 10px;border-radius:9px;cursor:pointer;text-align:left;user-select:none}
.${P}-model:hover,.${P}-model:focus-visible{background:var(--dsw-alias-interactive-bg-hover);outline:none}
.${P}-model .${P}-modelName{display:flex;align-items:center;gap:6px;min-width:0}
.${P}-modelName>span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.${P}-model.na .${P}-modelName>span:first-child{color:var(--dsw-alias-label-tertiary,#9aa0ab)}
.${P}-cnt{flex:none;font-size:10.5px;color:var(--dsw-alias-label-caption,#7c8290);background:var(--dsw-alias-interactive-bg-hover);border-radius:6px;padding:1px 6px}
.${P}-model.na .${P}-cnt{color:var(--dsw-alias-state-warn-label,#6b5b4a)}
.${P}-ck{width:15px;height:15px;flex:none;color:var(--dsw-alias-label-primary);opacity:0}
.${P}-model.sel .${P}-ck{opacity:1}
.${P}-empty{color:var(--dsw-alias-label-tertiary,#9aa0ab);font-size:13px;padding:14px 10px;text-align:center}
.${P}-failure{border-radius:8px;background:var(--dsw-alias-interactive-bg-hover-danger,rgba(229,72,77,.12));color:var(--dsw-alias-state-error-primary,#e5484d);font-size:12px;line-height:1.6;padding:4px 8px;margin:0 2px 3px;word-break:break-word}
.${P}-sr{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

/* ---------- dark theme ----------
   DSH toggles data-ds-dark-theme on <body>; only the static chrome below
   needs a palette swap, because the fills, inks and track are stamped per
   level in JS from the EFFORT_*_DARK tables. Surfaces, borders and labels
   already come from --dsw-alias-* tokens, which flip on their own.
   Values follow the shipped dark tokens:
     label-primary #f9fafb | business #7aaaff | bg-layer-1 #232324 */
body[data-ds-dark-theme] .${P}-root{
  /* the knob becomes a bright puck: the token it inherits in dark (#2c2c2e)
     would be near-identical to the #232324 track and would vanish */
  --${P}-knob:#f9fafb;
  --${P}-knobShadow:rgba(0,0,0,.45);
  /* a passed tick matches the knob, so it reads on every dark fill */
  --${P}-dotPassed:#f9fafb;
  /* accents lift to the shipped dark business/peak hues */
  --${P}-accent:#7aaaff;
  --${P}-accentPeak:#c39bff;
  --${P}-accentHalo:rgba(122,170,255,.20);
  /* the quota shimmer sweeps a LIGHT band on a dark card: the light theme's
     dark band would dip below the card contrast and vanish */
  --${P}-warnHi:#c39bff;
  --${P}-warnLo:#f3e6ff;
  /* the Ultra gradient keeps its hue arc but every stop clears the track */
  --${P}-peakGradient:linear-gradient(90deg,#3e89ff 0%,#438bff 10%,#518dff 20%,#668bff 30%,#7c8aff 40%,#9386ff 50%,#a084ff 55%,#a785ff 60%,#b085ff 65%,#b087ff 70%,#af8bff 75%,#ae8fff 80%,#ae91ff 85%,#af95ff 93%,#b296fe 100%);
  /* Ultra's elevation stroke reads at dark contrast */
  --dsw-elevation-stroke-color:rgba(176,133,255,.45);
}
`;

    /* ------------------------------------------------------------------ *
     * Icons (hand-drawn paths; no third-party assets)
     * ------------------------------------------------------------------ */
    const ICON = {
      chevron: 'm9 18 6-6-6-6',
      down: 'm6 9 6 6 6-6',
      check: 'm20 6-11 11-5-5',
      reset: 'M3 11a9 9 0 1 1 2.6 7M3 4v7h7',
      close: 'M6 6l12 12M18 6L6 18',
      search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4',
      model: 'M12 3 3 8l9 5 9-5-9-5ZM3 12l9 5 9-5M3 16l9 5 9-5',
      boltDeco: 'M14.4 2Q16 .2 15.8 2.5L15.1 8.5H20.5Q22 8.5 21 9.8L10.7 21.7Q9 23.4 9.2 21.2L10 14.2H4.2Q2.6 14.2 3.6 12.9L14.4 2Z'
    };
    function icon(name, cls) {
      return h('svg', {
        className: cls || `${P}-icon`, viewBox: '0 0 24 24', 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.7,
        strokeLinecap: 'round', strokeLinejoin: 'round'
      }, h('path', { d: ICON[name] || ICON.chevron }));
    }
    const BOLT_MASK = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${ICON.boltDeco}"/></svg>`)}")`;
    /* Decorative bolt: SVG + a masked white sheen sweeping across only the bolt
     * shape. When opts.onClick is given it is a pure visual toggle button;
     * it never touches effort/model/request state. */
    function boltDeco(cls, opts) {
      const interactive = Boolean(opts && opts.onClick);
      const props = {
        className: `${P}-boltWrap${cls ? ` ${cls}` : ''}${interactive && opts.active ? ' active' : ''}`,
        'aria-hidden': interactive ? undefined : true,
      };
      if (interactive) {
        props.type = 'button';
        props['aria-pressed'] = Boolean(opts.active);
        props['aria-label'] = opts.label || 'Toggle sparkle';
        props['data-tip'] = opts.label || '';
        props.onClick = opts.onClick;
      }
      return h(interactive ? 'button' : 'span', props,
        icon('boltDeco', `${P}-boltBase`),
        h('span', {
          className: `${P}-boltShine`,
          style: { WebkitMaskImage: BOLT_MASK, maskImage: BOLT_MASK }
        }));
    }

    /* ------------------------------------------------------------------ *
     * Sparkle dust — deterministic (no Math.random), so re-renders never
     * reshuffle. Phase uses a low-discrepancy sequence; height is a separate
     * hash so dots never queue into a diagonal.
     * ------------------------------------------------------------------ */
    const PHI = 0.6180339887498949;
    function hash01(n) {
      const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    }
    function buildSparkles(count) {
      const out = [];
      for (let i = 0; i < count; i++) {
        const b = 0.5 + 0.5 * hash01(i * 7 + 3);
        out.push({
          key: i,
          top: (16 + 64 * ((i * 0.7548776662466927) % 1)).toFixed(1) + '%',
          b: b.toFixed(2),
          dur: (1.6 + 2.4 * hash01(i * 3 + 11)).toFixed(2) + 's',
          delay: (-(i * PHI % 1) * 4).toFixed(2) + 's'
        });
      }
      return out;
    }

    /* ------------------------------------------------------------------ *
     * Arrival bloom — the one-shot burst fired when the knob lands on the
     * far-right stop. Same determinism rules as the dust above: a hash picks
     * every angle, radius, size and lifetime, so a re-render mid-burst cannot
     * reshuffle it and two sessions render the identical flourish.
     *
     * Geometry follows the measurement (see the CSS block): motes start at the
     * knob's edge, die at rx≈44px / ry≈22px, are 3-5px across, and fan
     * leftward-only so the burst stays inside the card at every width.
     * ------------------------------------------------------------------ */
    const BLOOM_COUNT = 18;
    function buildBloom(count) {
      const out = [];
      for (let i = 0; i < count; i++) {
        /* Fan the motes across the LEFT half-plane only (the knob parks against
           the card's right edge, so a full circle would be half-clipped), and
           push them away from the pure-horizontal band: a mote that travels
           straight left is drawn over the vivid fill and disappears, while one
           that climbs or dips lands on the card's pale surface and reads.
           Alternating sides keeps the burst symmetric like the recording. */
        const side = i % 2 === 0 ? 1 : -1;                  // +1 down, -1 up
        const t = hash01(i * 5 + 2);
        const deg = side > 0
          ? 108 + 56 * t                                    // 108..164 down-left
          : 180 + (72 - 56 * t);                            // 196..252 up-left
        const ang = deg * Math.PI / 180;
        const near = 9 + 5 * hash01(i * 11 + 7);            // leaves the knob edge
        const far = 0.72 + 0.55 * hash01(i * 17 + 3);       // share of the reach
        const rx = 34 + 12 * hash01(i * 23 + 13);           // 34..46px across
        const ry = 20 + 9 * hash01(i * 29 + 19);            // 20..29px up/down
        out.push({
          key: i,
          x0: (Math.cos(ang) * near).toFixed(1) + 'px',
          y0: (Math.sin(ang) * near).toFixed(1) + 'px',
          x1: (Math.cos(ang) * rx * far).toFixed(1) + 'px',
          y1: (Math.sin(ang) * ry * far).toFixed(1) + 'px',
          sz: (3.4 + 2.6 * hash01(i * 31 + 5)).toFixed(1) + 'px',
          bmax: (0.70 + 0.30 * hash01(i * 37 + 23)).toFixed(2),
          bd: (0.6 + 0.3 * hash01(i * 41 + 11)).toFixed(2) + 's',
          bdel: (0.05 * hash01(i * 43 + 17)).toFixed(3) + 's'
        });
      }
      return out;
    }

    /* ================================================================== *
     * Selector component
     * ================================================================== */
    /* The `renderSlot` prop is deliberately NOT used here.
     *
     * `renderSlot('conversation.input.model.label', …)` is only legal for an
     * entry that DECLARES that child slot, and that child belongs to the
     * shipped `@deepseek-ai/dsh-client-ui-model-selection` entry. Declaring it
     * here as well is what killed the official registration and made the model
     * selector disappear from the composer when this plugin was switched off
     * (incident 20). The renderer only builds a `renderSlot` binding for an
     * entry that declares children, so with no `children` in our registration
     * the prop is simply absent — which is exactly what we want. */
    function Selector({ directory, load, select, available, locked, t, sessionId }) {
      const state = useSyncExternalStore(
        fn => directory.subscribe(fn),
        () => directory.getSnapshot()
      );

      const [open, setOpen] = useState(false);
      const [present, setPresent] = useState(false);
      const [pane, setPane] = useState('effort');
      const [preview, setPreview] = useState(null);
      const [hovered, setHovered] = useState(-1);
      const [dragging, setDragging] = useState(false);
      const [error, setError] = useState('');
      const [busy, setBusy] = useState(false);
      const [query, setQuery] = useState('');
      const [highlight, setHighlight] = useState(0);
      /* Bumped when the knob ARRIVES on the far-right stop. Used as the bloom
       * layer's React key, so each arrival remounts it and the CSS animation
       * replays from zero instead of resuming a finished one. */
      const [bloom, setBloom] = useState(0);
      /* Two-level drill-down (replaces the old collapsible-group list).
       * `view` is 1 (provider list) or 2 (that provider's models). */
      const [view, setView] = useState(1);
      const [subProvider, setSubProvider] = useState(null);
      /* ⚡ is a pure visual toggle for Off/Low/High stardust; never touches effort. */
      const [sparkleOn, setSparkleOn] = useState(false);
      const [sparkleFast, setSparkleFast] = useState(false);
      /* ∞ 进入提示：进入 Persistent 的瞬间显示一次 t('fasterQuota')，
       * 约 1.2s 后自动切回模型名；退出 ∞ 清理计时器，可重复触发。 */
      const [persistentHintOn, setPersistentHintOn] = useState(false);
      const persistentHintTimerRef = useRef(null);
      /* ∞ 入场动效（一次性）：仅在 非∞→∞ 的边沿置 true，~0.5s 后自动收起。
       * 纯视觉叠加（Q 弹 + 右→左扫光），不参与提交/锁定/文案/发送。 */
      const [persistentFxOn, setPersistentFxOn] = useState(false);
      const persistentFxTimerRef = useRef(null);

      const rootRef = useRef(null);
      const popupRef = useRef(null);
      const railRef = useRef(null);
      const triggerRef = useRef(null);
      const searchRef = useRef(null);
      const previewRef = useRef(null);
      const dragRef = useRef(false);
      /* which pointerId owns the active drag (multi-pointer safety) */
      const pointerRef = useRef(null);
      const busyRef = useRef(false);
      const pendingRef = useRef(null);
      const mountedRef = useRef(true);
      const latest = useRef({});
      const migrateRef = useRef(null);
      const persistentTriggeredRef = useRef(false);
      const ultraArmedRef = useRef(false);
      const ultraArmTimerRef = useRef(null);
      const ultraGestureRef = useRef(null);
      const persistentOvershootTimerRef = useRef(null);
      const lastPersistTapRef = useRef(0);
      const lastShownRef = useRef(null);
      /* The index the popover last showed, so the bloom fires on the ARRIVAL
       * transition only — not on every render that happens to sit at the end. */
      const seenIndexRef = useRef(null);

      /* ---------- derive catalog state ---------- */
      const selection = state.pending || state.current;
      const groups = state.groups || [];
      const group = groups.find(g => g.id === selection?.provider);
      const model = group?.models.find(m => m.id === selection?.model);
      const allEfforts = declaredEfforts(model);
      const efforts = normalEfforts(allEfforts).filter(e => !isAutoId(e.id));
      const persistentEffort = allEfforts.find(e => e.id === PERSISTENT_EFFORT_ID);
      const realEffort = selection?.reasoningEffort ?? model?.reasoning?.defaultEffort;
      const validEffort = hasEffort(allEfforts, realEffort) ? realEffort : undefined;
      const savedEffort = allEfforts.length ? (validEffort ?? defaultEffortFor(model, allEfforts)) : realEffort;
      const persistent = savedEffort === PERSISTENT_EFFORT_ID && hasEffort(allEfforts, PERSISTENT_EFFORT_ID);
      const effortsKey = allEfforts.map(e => e.id).join('\u0001');
      const displayed = persistent ? PERSISTENT_EFFORT_ID : (preview ?? savedEffort);
      if (!isAutoId(displayed) && efforts.some(e => e.id === displayed)) lastShownRef.current = displayed;
      const shownEffort = (!isAutoId(displayed) && efforts.some(e => e.id === displayed)) ? displayed : ((lastShownRef.current && efforts.some(e => e.id === lastShownRef.current)) ? lastShownRef.current : (defaultEffortFor(model, efforts) ?? (efforts[0]?.id ?? displayed)));
      const paintId = isAutoId(displayed) ? shownEffort : displayed;
      const index = persistent ? Math.max(0, efforts.length - 1) : Math.max(0, efforts.findIndex(e => e.id === shownEffort));
      const fraction = persistent ? 1 : (efforts.length > 1 ? index / (efforts.length - 1) : 0);
      /* 恢复原版行为：普通最后一档（Ultra/xhigh）走 peak 流光；∞ 使用独立 persistent 深紫星点样式，不套用 peak。 */
      const isLastStop = !persistent && efforts.length > 1 && index === efforts.length - 1;
      const peak = !persistent && !isAutoId(displayed) && (isPeakId(displayed) || isLastStop);
      /* Stardust visibility: Off/Low/High only when ⚡ visual toggle is on;
       * Ultra keeps its original peak particles; Persistent always gets sparse stars. */
      const showDust = persistent || (sparkleOn && !persistent && !peak);
      /* Per-theme palette: every fill/ink/track value below is picked for the
       * active theme, so a live theme switch re-colours without a remount. */
      const dark = useDarkTheme();
      const modelName = model?.name || selection?.model || t('choose');
      const disabled = Boolean(locked || !available);
      const canPersist = hasEffort(allEfforts, PERSISTENT_EFFORT_ID);
      const ultraId = efforts.length ? efforts[efforts.length - 1].id : undefined;
      /* A preview of Ultra is NOT confirmation. The actual selection must be
       * committed, settled, not busy/dragging, and visible for a short quiet
       * interval before a second right-drag can arm Persistent. */
      const ultraStable = Boolean(open && canPersist && !disabled && !persistent
        && !dragging && !busy && preview === null && ultraId
        && savedEffort === ultraId && selection?.reasoningEffort === ultraId);
      const sparkles = useMemo(() => buildSparkles(22), []);
      const bloomMotes = useMemo(() => buildBloom(BLOOM_COUNT), []);
      latest.current = {
        open: present, peak, persistent, ultraStable, pane, efforts, index, savedEffort,
        view, selection, disabled, canPersist, commit, unlockPersistent
      };

      /* ---------- effects ---------- */
      useEffect(() => { if (available) load(); }, [available, load]);

      useLayoutEffect(() => {
        if (open) { setPresent(true); return; }
        const timer = setTimeout(() => setPresent(false), 180);
        return () => clearTimeout(timer);
      }, [open]);

      useEffect(() => {
        mountedRef.current = true;
        return () => {
          mountedRef.current = false;
          if (ultraArmTimerRef.current) clearTimeout(ultraArmTimerRef.current);
          if (persistentOvershootTimerRef.current) clearTimeout(persistentOvershootTimerRef.current);
        };
      }, []);

      /* Arm only a genuinely confirmed Ultra. Clicking or dragging to Ultra
       * starts this quiet interval; it never starts Persistent directly. */
      useEffect(() => {
        ultraArmedRef.current = false;
        if (ultraArmTimerRef.current) {
          clearTimeout(ultraArmTimerRef.current);
          ultraArmTimerRef.current = null;
        }
        if (!ultraStable) return;
        ultraArmTimerRef.current = setTimeout(() => {
          ultraArmTimerRef.current = null;
          if (mountedRef.current && latest.current.ultraStable) ultraArmedRef.current = true;
        }, PERSISTENT_ARM_DELAY_MS);
        return () => {
          if (ultraArmTimerRef.current) {
            clearTimeout(ultraArmTimerRef.current);
            ultraArmTimerRef.current = null;
          }
        };
      }, [ultraStable, sessionId, selection?.provider, selection?.model, ultraId]);

      /* ∞ 提示定时：进入 Persistent 显示 fasterQuota 提示，到点切回模型名。
       * 离开 ∞（解锁/切换模型/卸载）时 cleanup 清定时器并复位。 */
      useEffect(() => {
        if (!persistent) {
          if (persistentHintTimerRef.current) {
            clearTimeout(persistentHintTimerRef.current);
            persistentHintTimerRef.current = null;
          }
          setPersistentHintOn(false);
          return;
        }
        setPersistentHintOn(true);
        persistentHintTimerRef.current = setTimeout(() => {
          persistentHintTimerRef.current = null;
          if (mountedRef.current) setPersistentHintOn(false);
        }, PERSISTENT_HINT_MS);
        return () => {
          if (persistentHintTimerRef.current) {
            clearTimeout(persistentHintTimerRef.current);
            persistentHintTimerRef.current = null;
          }
        };
      }, [persistent]);

      /* ∞ 入场动效定时：进入 ∞ 的同一帧挂上 fx 标记与扫光层，
       * ~520ms（覆盖 0.36s Q 弹 + 0.47s 扫光）后摘除；退出 ∞ 立即清理。
       * 依赖只有 [persistent]，persistent 保持 true 的重渲染不会重播。 */
      useEffect(() => {
        if (!persistent) {
          setPersistentFxOn(false);
          return;
        }
        setPersistentFxOn(true);
        persistentFxTimerRef.current = setTimeout(() => {
          persistentFxTimerRef.current = null;
          if (mountedRef.current) setPersistentFxOn(false);
        }, 520);
        return () => {
          if (persistentFxTimerRef.current) {
            clearTimeout(persistentFxTimerRef.current);
            persistentFxTimerRef.current = null;
          }
        };
      }, [persistent]);

      /* ARRIVAL BLOOM — fires on the transition INTO the far-right stop while
       * the popover is open. A drag, a track click, `End`, or the reset button
       * all funnel through `index`, so every route to the end blooms exactly
       * once. Opening the popover already parked at the end must NOT bloom,
       * which is why the first observed index of each open is only recorded. */
      useEffect(() => {
        if (!open) { seenIndexRef.current = null; return; }
        if (seenIndexRef.current === null) { seenIndexRef.current = index; return; }
        const arrived = index === efforts.length - 1 && seenIndexRef.current !== index;
        seenIndexRef.current = index;
        if (arrived) setBloom(n => n + 1);
      }, [index, open, efforts.length]);

      /* THE GESTURE IS OWNED BY THE DOCUMENT, not by the rail.
       *
       * Pointer capture alone is not a reliable owner: it is dropped whenever
       * the capturing element is replaced, the press starts a native drag or a
       * text selection, the pointer leaves the window, or the browser decides to
       * take the gesture away (all of which fire `pointercancel` /
       * `lostpointercapture`). When that happens the rail simply stops hearing
       * `pointermove` and the drag freezes mid-way — reported as "按住拖到一半
       * 就变成无法选中".
       *
       * So while a drag is live we listen on the DOCUMENT in the capture phase.
       * Capture-phase listeners on the document see every pointer event
       * regardless of capture retargeting, so the drag keeps tracking the
       * pointer even if the rail itself never receives the event. The rail's own
       * handler becomes hover-only (the drag branch returns early), so each
       * pointermove is applied exactly once. */
      useEffect(() => {
        if (!dragging) return;
        const owns = e => pointerRef.current === null || e.pointerId === pointerRef.current;
        let pendingX = null;
        let moveRaf = 0;
        const flushMove = () => {
          moveRaf = 0;
          if (pendingX !== null && dragRef.current) { const x = pendingX; pendingX = null; applyPointer(x); }
        };
        const move = e => {
          if (!owns(e) || !dragRef.current) return;
          pendingX = e.clientX;
          if (!moveRaf) moveRaf = requestAnimationFrame(flushMove);
        };
        const up = e => { if (owns(e) && dragRef.current) finish(e); };
        const cancel = e => { if (owns(e) && dragRef.current) cancelDrag(); };
        /* A release outside the window never reaches the document; focus loss is
         * the only signal we get, and the gesture must not stay latched. */
        const blur = () => { if (dragRef.current) finish(); };
        document.addEventListener('pointermove', move, true);
        document.addEventListener('pointerup', up, true);
        document.addEventListener('pointercancel', cancel, true);
        window.addEventListener('blur', blur);
        return () => {
          document.removeEventListener('pointermove', move, true);
          document.removeEventListener('pointerup', up, true);
          document.removeEventListener('pointercancel', cancel, true);
          window.removeEventListener('blur', blur);
          if (moveRaf) cancelAnimationFrame(moveRaf);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [dragging]);

      /* LOCAL PATCH: 「更快消耗使用额度」提示已移除，这里不再变暗弹层 */
      function showEffort(id) {
        previewRef.current = id;
        setPreview(id);
      }

      async function commit(next) {
        if (disabled || !next) return;
        /* BUG FIX (issue 6, deeper cause): a second commit while one was in
         * flight was silently DROPPED (`if busyRef.current return`), so a fast
         * drag-then-release could leave the UI showing a level that was never
         * submitted. Instead we coalesce: remember the newest intent and run it
         * once the current request settles, so the last choice always wins. */
        pendingRef.current = next;
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        try {
          while (pendingRef.current) {
            const want = pendingRef.current;
            pendingRef.current = null;
            const result = await select(want);
            if (result && !result.ok) throw new Error(result.error?.message || t('failed'));
            if (result === undefined) throw new Error(t('unavailable'));
          }
        } catch (cause) {
          pendingRef.current = null;
          if (mountedRef.current) setError(cause?.message || t('failed'));
        } finally {
          busyRef.current = false;
          if (mountedRef.current) {
            setBusy(false);
            setPreview(null);
            previewRef.current = null;
          }
        }
      }

      /* LOCAL PATCH: 旧会话可能残留不再声明的档位（如 medium/ultra/fast/auto）。
       * 自定义五档模型当前值不在声明列表中、或任意模型残留 max 但该模型未声明 max 时，
       * 提交默认 high 一次，使会话 model/selection 与界面显示同步。有效选择不动。 */
      useEffect(() => {
        if (!selection || disabled) return;
        if (hasEffort(allEfforts, selection.reasoningEffort)) { migrateRef.current = null; return; }
        const needsMigration = isCustomTierSet(allEfforts)
          || selection.reasoningEffort === PERSISTENT_EFFORT_ID;
        if (!needsMigration) return;
        const target = defaultEffortFor(model, allEfforts);
        if (target === undefined) return;
        const key = `${sessionId}|${selection.provider}|${selection.model}|${selection.reasoningEffort ?? ''}|${effortsKey}|${target}`;
        if (migrateRef.current === key) return;
        migrateRef.current = key;
        void commit({ provider: selection.provider, model: selection.model, reasoningEffort: target });
      }, [sessionId, selection?.provider, selection?.model, selection?.reasoningEffort, disabled, effortsKey, model?.reasoning?.defaultEffort]);

      function chooseEffort(id) {
        if (!selection || disabled || !hasEffort(allEfforts, id)) return;
        showEffort(id);
        if (id !== validEffort) void commit({ ...selection, reasoningEffort: id });
        else { previewRef.current = null; setPreview(null); }
      }

      /* 默认档位固定为 high；模型未声明 high 时仅在声明列表中找 defaultEffort，
       * 找不到就不提交，不猜测、不取中间档。 */
      function defaultStopId() {
        if (!allEfforts.length) return undefined;
        return defaultEffortFor(model, allEfforts);
      }

      function clearPersistentOvershoot() {
        if (persistentOvershootTimerRef.current) {
          clearTimeout(persistentOvershootTimerRef.current);
          persistentOvershootTimerRef.current = null;
        }
      }

      function cancelPersistentEntry() {
        clearPersistentOvershoot();
        if (ultraArmTimerRef.current) {
          clearTimeout(ultraArmTimerRef.current);
          ultraArmTimerRef.current = null;
        }
        ultraArmedRef.current = false;
        ultraGestureRef.current = null;
        persistentTriggeredRef.current = false;
      }

      /* 越界保持计时满足后直接锁定：只通过既有的 commit → select 提交 max，
       * 不建立进入动画、预览档位或延时激活。宿主同步写入的 pending 会让
       * 同一轮渲染进入 persistent；成功后保持 max，失败则由宿主状态回退。 */
      function startPersistentEntry() {
        clearPersistentOvershoot();
        ultraGestureRef.current = null;
        if (ultraArmTimerRef.current) {
          clearTimeout(ultraArmTimerRef.current);
          ultraArmTimerRef.current = null;
        }
        ultraArmedRef.current = false;
        persistentTriggeredRef.current = false;
        const currentSelection = latest.current.selection;
        if (!mountedRef.current || !currentSelection || latest.current.disabled || !latest.current.canPersist) {
          previewRef.current = null;
          setPreview(null);
          return;
        }
        persistentTriggeredRef.current = true;
        setPersistentFxOn(true);
        if (persistentFxTimerRef.current) clearTimeout(persistentFxTimerRef.current);
        persistentFxTimerRef.current = setTimeout(() => { persistentFxTimerRef.current = null; if (mountedRef.current) setPersistentFxOn(false); }, 520);
        previewRef.current = null;
        setPreview(null);
        liveRef.current = 1;
        paintLive(1);
        void latest.current.commit({ ...currentSelection, reasoningEffort: PERSISTENT_EFFORT_ID });
      }

      function resetToDefault() {
        if (disabled) return;
        cancelPersistentEntry();
        lastPersistTapRef.current = 0;
        const id = defaultStopId();
        if (id === undefined) return;      // nothing to reset to (no levels)
        chooseEffort(id);
      }

      function pickAuto() {
        if (disabled) return;
        if (isAutoId(savedEffort)) {
          cancelPersistentEntry();
          lastPersistTapRef.current = 0;
          const back = (lastShownRef.current && efforts.some(e => e.id === lastShownRef.current))
            ? lastShownRef.current
            : (defaultEffortFor(model, efforts) ?? (efforts[0]?.id ?? null));
          if (back) { chooseEffort(back); return; }
          resetToDefault();
          return;
        }
        const auto = allEfforts.find(e => isAutoId(e.id));
        if (!auto) { resetToDefault(); return; }
        cancelPersistentEntry();
        lastPersistTapRef.current = 0;
        chooseEffort(auto.id);
      }

      /* 解锁隐藏 ∞：回到默认 high（必须已在当前模型声明中）。 */
      function unlockPersistent() {
        cancelPersistentEntry();
        lastPersistTapRef.current = 0;
        dragRef.current = false;
        pointerRef.current = null;
        setDragging(false);
        previewRef.current = null;
        setPreview(null);
        if (!selection || disabled) return;
        const target = defaultEffortFor(model, allEfforts);
        if (target !== undefined && target !== validEffort) {
          void commit({ ...selection, reasoningEffort: target });
        }
      }

      /* 双击 / 快速点两下退出 Persistent：回到 Ultra (xhigh)；若模型无 xhigh 则回默认档。 */
      function exitPersistentToUltra() {
        cancelPersistentEntry();
        lastPersistTapRef.current = 0;
        dragRef.current = false;
        pointerRef.current = null;
        setDragging(false);
        previewRef.current = null;
        setPreview(null);
        if (!selection || disabled) return;
        const target = hasEffort(allEfforts, 'xhigh') ? 'xhigh' : defaultEffortFor(model, allEfforts);
        if (target !== undefined && target !== validEffort) {
          void commit({ ...selection, reasoningEffort: target });
        }
      }

      function chooseModel(providerId, nextModel) {
        if (disabled || busyRef.current) return;
        const same = selection?.provider === providerId && selection?.model === nextModel.id;
        /* 切换模型时：同模型保持当前有效档位；新模型默认 high（必须已声明）。
         * 模型没有任何声明档位时不发送 reasoningEffort。 */
        const levels = declaredEfforts(nextModel);
        const id = same && hasEffort(levels, savedEffort)
          ? savedEffort
          : defaultEffortFor(nextModel, levels);
        setPane('effort');
        setView(1);
        setSubProvider(null);
        setQuery('');
        setPreview(null);
        previewRef.current = null;
        cancelPersistentEntry();
        lastPersistTapRef.current = 0;
        void commit({
          provider: providerId, model: nextModel.id,
          ...(id === undefined ? {} : { reasoningEffort: id })
        });
      }

      function close() {
        cancelDrag();
        setOpen(false);
        setQuery('');
        /* BUG FIX (issue 2): the pane must be reset on close. The popover's
         * height is driven by `--${P}-height`, which is 104px for the effort
         * pane but the (taller) list height for the model pane. Leaving
         * `pane === 'models'` meant reopening animated the height from the list
         * height back down to 104px — the visible "panel retracts from above"
         * flicker. Resetting here also matches the original app, which always
         * opens on the effort pane. The drill-down state resets with it. */
        setPane('effort');
        setView(1);
        setSubProvider(null);
        setHighlight(0);
        triggerRef.current?.focus({ preventScroll: true });
      }

      /* ---------- positioning + outside click + Escape ---------- */
      useLayoutEffect(() => {
        if (!open) return;
        let frame = 0;
        let anchorX = null;
        let lockedLeft = null;
        function outside(event) {
          if (!rootRef.current?.contains(event.target)) close();
        }
        function escape(event) {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          /* Escape backs out one layer at a time, matching the reference:
           * page 2 -> page 1 -> effort pane -> closed.
           * 在 ∞ 状态下先解锁并回到默认 High，不关闭弹层。 */
          if (latest.current.pane === 'models') {
            if (latest.current.view === 2) { goBack(); }
            else { setPane('effort'); setQuery(''); }
          } else if (latest.current.persistent) {
            latest.current.unlockPersistent?.();
          } else close();
        }
        function align() {
          const trigger = triggerRef.current?.getBoundingClientRect();
          const popup = popupRef.current;
          const root = rootRef.current;
          if (!trigger || !popup || !root) return;
          /* An ancestor can apply CSS `zoom` (the DSH desktop scales the whole app
           * to the display DPI, and a UI-scale setting does the same). Inside that
           * zoomed subtree `left`/`bottom` are read in LAYOUT px, while every
           * getBoundingClientRect() reports RENDERED px — feeding a rendered value
           * straight back into the stylesheet multiplies the offset by the zoom
           * factor and throws the panel past the right edge of the window. Measure
           * the ratio, divide, then verify against the final rect instead of
           * trusting the arithmetic. */
          /* Measure the zoom on the ROOT, not on the popover: the popover carries
           * its own closed-state `scale(.98)`, which would corrupt the ratio. */
          const layoutWidth = root.offsetWidth || 0;
          const scale = layoutWidth > 0 ? root.getBoundingClientRect().width / layoutWidth : 1;
          const safeScale = scale > 0 ? scale : 1;
          const margin = 12;
          const vw = Math.max(320, window.innerWidth);
          const vh = Math.max(240, window.innerHeight);
          /* The panel is `position:fixed` inside the (possibly zoomed) subtree, so the
           * only trustworthy goal is where it must land in WINDOW px: centred on the
           * trigger and inside the window. Solve for it instead of trusting either the
           * zoom ratio or a single arithmetic pass — measure, correct, repeat. */
          const desiredWidth = Math.min(272 * safeScale, vw - margin * 2);
          if (lockedLeft === null) {
            lockedLeft = Math.max(margin, Math.min(((trigger.left + trigger.right) / 2) - desiredWidth / 2, vw - desiredWidth - margin));
          }
          const wantLeft = lockedLeft;
          const wantBottom = Math.max(margin, vh - trigger.top + 12 * safeScale);
          root.style.setProperty(`--${P}-w`, `${desiredWidth / safeScale}px`);
          let leftVar = wantLeft / safeScale;
          let bottomVarWrite = wantBottom / safeScale;
          root.style.setProperty(`--${P}-left`, `${leftVar}px`);
          root.style.setProperty(`--${P}-bottom`, `${bottomVarWrite}px`);
          for (let i = 0; i < 3; i += 1) {
            const r = popup.getBoundingClientRect();
            /* Re-anchor on the width actually rendered: the zoom guess may be off. */
            const target = lockedLeft;
            const dx = target - r.left;
            const dy = (vh - wantBottom) - r.bottom;
            if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) break;
            leftVar += dx / safeScale;
            bottomVarWrite += dy / safeScale;
            root.style.setProperty(`--${P}-left`, `${leftVar}px`);
            root.style.setProperty(`--${P}-bottom`, `${bottomVarWrite}px`);
          }
        }
        function resized() {
          cancelAnimationFrame(frame);
          const until = performance.now() + 500;
          const settle = () => { align(); if (performance.now() < until) frame = requestAnimationFrame(settle); };
          frame = requestAnimationFrame(settle);
        }
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape, true);
        window.addEventListener('resize', resized);
        document.addEventListener('scroll', align, true);
        align();
        return () => {
          document.removeEventListener('pointerdown', outside);
          document.removeEventListener('keydown', escape, true);
          window.removeEventListener('resize', resized);
          document.removeEventListener('scroll', align, true);
          cancelAnimationFrame(frame);
        };
      }, [open]);

      /* focus the search box when the model pane opens */
      useLayoutEffect(() => {
        if (open && pane === 'models' && searchRef.current) searchRef.current.focus({ preventScroll: true });
      }, [open, pane]);

      /* ---------- rail pointer math (shared by knob / fill / dots) ---------- */
      /* The knob centre travels over [15, width-15], so a pointer maps to a
       * 0..1 fraction over that same inset span. */
      function fractionAt(clientX) {
        const box = railRef.current?.getBoundingClientRect();
        if (!box || box.width <= 30) return 0;
        return Math.max(0, Math.min(1, (clientX - box.left - 15) / (box.width - 30)));
      }
      function nearestIndex(clientX) {
        if (efforts.length < 2) return 0;
        /* A missing/non-numeric coordinate can only mean "no pointer position";
         * resolving it to the CURRENT stop keeps every caller on the ladder. */
        if (!Number.isFinite(clientX)) return Math.max(0, index);
        return Math.round(fractionAt(clientX) * (efforts.length - 1));
      }
      /* Pixel position of the knob centre for a continuous fraction. */
      function knobX(frac) {
        const box = railRef.current?.getBoundingClientRect();
        if (!box) return 15;
        return 15 + frac * (box.width - 30);
      }
      /* Fill width in px: ends exactly at the knob centre. */
      function fillW(frac) {
        return knobX(frac);
      }

      /* During a drag the knob tracks the pointer continuously (no snapping);
       * the value snaps only on release. Both the knob and the fill derive from
       * ONE unitless variable, `--${P}-pos` (0..1), which is also what React
       * writes on every render.
       *
       * IMPORTANT (issue 3): `paintLive` writes a RAW fraction. If the release
       * lands on the same level that was already previewed, React BAILS OUT of
       * re-rendering (same state), so nothing rewrites the variable and the knob
       * would stay parked wherever the pointer stopped. `snapLive` therefore
       * always writes the snapped fraction back before we commit, so the knob
       * provably settles on a stop even when React has nothing new to render. */
      const liveRef = useRef(null);

      function paintLive(frac) {
        const rail = railRef.current;
        if (!rail) return;
        rail.style.setProperty(`--${P}-pos`, String(frac));
      }

      /** Fraction of a given stop index (the value the ladder snaps to). */
      function stopFraction(i) {
        return efforts.length > 1 ? i / (efforts.length - 1) : 0;
      }

      /** Force the knob onto a stop, bypassing React's bail-out. */
      function snapLive(i) {
        const rail = railRef.current;
        if (!rail) return;
        rail.style.setProperty(`--${P}-pos`, String(stopFraction(i)));
      }

      /* ONE place applies a pointer position to the rail. Called by the press
       * and by the document-level move listener below, so both routes produce
       * exactly the same value (continuous, no snapping while down). */
      function applyPointer(clientX) {
        if (persistentTriggeredRef.current || persistent) return;
        const gesture = ultraGestureRef.current;
        if (gesture) gesture.clientX = clientX;
        const box = railRef.current?.getBoundingClientRect();
        const frac = fractionAt(clientX);
        liveRef.current = frac;
        paintLive(frac);
        const i = Math.round(frac * (efforts.length - 1));
        const id = efforts[i]?.id;
        if (id && id !== previewRef.current) showEffort(id);
        /* 任意档位拖到 Ultra 后继续右拉越界并保持 90ms 即进入 Persistent，
         * 不再要求从 Ultra 起步。仍须向右移动至少 12px、越过右端 16px，
         * 并稳定保持 90ms；回移或提前松手都会取消，
         * 防止边界抖动/惯性误触。 */
        const rightCenter = box ? box.right - 15 : Infinity;
        const overshoot = clientX - rightCenter;
        const atUltra = i === efforts.length - 1 && frac >= 1;
        const canPersist = hasEffort(allEfforts, PERSISTENT_EFFORT_ID);
        const deliberate = atUltra && canPersist && Boolean(gesture)
          && clientX - gesture.startX >= PERSISTENT_RIGHT_TRAVEL_PX
          && overshoot >= PERSISTENT_OVERSHOOT_PX;
        if (deliberate && !persistentOvershootTimerRef.current) {
          const expected = gesture;
          persistentOvershootTimerRef.current = setTimeout(() => {
            persistentOvershootTimerRef.current = null;
            if (!dragRef.current || ultraGestureRef.current !== expected) return;
            if (expected.clientX - expected.startX < PERSISTENT_RIGHT_TRAVEL_PX
              || expected.clientX < rightCenter + PERSISTENT_OVERSHOOT_PX) return;
            startPersistentEntry();
          }, PERSISTENT_OVERSHOOT_HOLD_MS);
        } else if (!deliberate) clearPersistentOvershoot();
      }

      function pointerDown(event) {
        if (persistent) {
          /* 单击锁定无操作；双击/快速点两下退出 Persistent 到 Ultra。 */
          const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
          const lastTap = lastPersistTapRef.current;
          if (lastTap && now - lastTap <= 350) {
            lastPersistTapRef.current = 0;
            event.preventDefault();
            exitPersistentToUltra();
          } else {
            lastPersistTapRef.current = now;
          }
          return;
        }
        /* Deliberately NOT gated on `busyRef`. An in-flight commit must never
         * make the rail ungrabbable — that was a large part of the "sometimes
         * I cannot grab it" symptom. Commits coalesce, so a drag started during
         * one simply supersedes it. Only a genuinely non-interactive rail
         * (disabled session / single level) refuses the gesture. */
        if (disabled || efforts.length < 2) return;
        persistentTriggeredRef.current = false;
        clearPersistentOvershoot();
        /* Capture arming BEFORE this new drag changes preview/dragging state. */
        ultraGestureRef.current = {
          armed: ultraArmedRef.current && previewRef.current === null
            && !busyRef.current && savedEffort === ultraId,
          startX: event.clientX,
          clientX: event.clientX
        };
        /* Suppress the browser's own press-drag defaults (text selection, native
         * drag-and-drop). Those default actions are what fire `pointercancel`
         * and silently kill a drag mid-gesture — the "拖动中途变成无法选中" bug. */
        event.preventDefault();
        railRef.current?.focus({ preventScroll: true });
        /* Pointer capture is a convenience, NOT the mechanism: the gesture is
         * owned by the document listener below, so losing capture (or never
         * being granted it) can no longer strand a drag. */
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* non-fatal */ }
        dragRef.current = true;
        pointerRef.current = event.pointerId;
        setDragging(true);
        setHovered(-1);
        applyPointer(event.clientX);
      }

      /* Hover feedback only. The drag branch lives in the document listener, so
       * a moved pointer is applied exactly once per event. */
      function pointerMove(event) {
        if (dragRef.current || persistent) return;
        /* BUG FIX: this used to pass the EVENT OBJECT where a clientX was
         * expected, so the mapping was NaN and the "you are near this tick"
         * highlight never fired at all. Pass the coordinate. */
        const i = nearestIndex(event.clientX);
        const box = railRef.current?.getBoundingClientRect();
        if (!box) return;
        const tickX = box.left + 15 + i / Math.max(1, efforts.length - 1) * (box.width - 30);
        setHovered(Math.abs(event.clientX - tickX) < 10 && i !== index ? i : -1);
      }

      function finish(event) {
        if (!dragRef.current) return;
        clearPersistentOvershoot();
        ultraGestureRef.current = null;
        const wasTriggered = persistentTriggeredRef.current;
        /* 手势已结束：即使宿主异步更新或拒绝提交，也不能让旧手势的锁存
         * 屏蔽后续普通拖动。已发出的 max 仍不撤回。 */
        persistentTriggeredRef.current = false;
        dragRef.current = false;
        pointerRef.current = null;
        setDragging(false);
        liveRef.current = null;
        if (wasTriggered || latest.current.persistent) {
          /* 保持最右端，直到以宿主真实 pending/current 为准的渲染到达；
           * 已发出的 max 不因松手、取消或关闭而撤回。 */
          snapLive(Math.max(0, efforts.length - 1));
          previewRef.current = null;
          setPreview(null);
          return;
        }
        /* Issue 3: snap the knob onto the nearest stop. Writing the snapped
         * fraction here is what guarantees the knob SETTLES — relying on
         * React's next render is not enough, because releasing on the level
         * that was already previewed produces identical state and React bails
         * out without rewriting the variable. The CSS transition animates it.
         *
         * A pointerup WITHOUT coordinates (a synthesised release, a lost
         * capture, a programmatic settle) must resolve to the stop the knob is
         * already on. `nearestIndex(NaN)` would return NaN and `snapLive(NaN)`
         * would write `--${P}-pos: NaN`, which makes the knob's `left:calc(...)`
         * invalid and throws the knob across the track. */
        const known = event != null && Number.isFinite(event.clientX);
        const i = known ? nearestIndex(event.clientX) : index;
        snapLive(i);
        const target = efforts[i] ?? efforts[index];
        if (target) chooseEffort(target.id);
      }

      /* A cancelled drag rolls back to the last COMMITTED level (not a commit).
       * The knob must land on that stop too, for the same bail-out reason. */
      function cancelDrag() {
        if (!dragRef.current) return;
        clearPersistentOvershoot();
        ultraGestureRef.current = null;
        const wasTriggered = persistentTriggeredRef.current;
        persistentTriggeredRef.current = false;
        dragRef.current = false;
        pointerRef.current = null;
        setDragging(false);
        liveRef.current = null;
        if (wasTriggered || latest.current.persistent) {
          /* pointercancel 只结束手势；max 已在 90ms 门槛满足时同步提交，
           * 这里不撤回请求，也不把预览假作 max。 */
          snapLive(Math.max(0, efforts.length - 1));
          previewRef.current = null;
          setPreview(null);
          return;
        }
        previewRef.current = null;
        setPreview(null);
        snapLive(index);
      }

      function keyDown(event) {
        if (persistent) return;
        let next = index;
        if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next++;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next--;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = efforts.length - 1;
        else return;
        event.preventDefault();
        const i = Math.max(0, Math.min(efforts.length - 1, next));
        /* Keyboard moves already land on a stop, but snap explicitly so the
         * same bail-out cannot leave a stale position behind. */
        snapLive(i);
        const target = efforts[i];
        if (target) chooseEffort(target.id);
      }

      /* ---------- model pane: two-level drill-down ---------- */
      const modelCount = groups.reduce((n, g) => n + g.models.length, 0);

      /* The provider whose models page 2 is showing (null on page 1). */
      const activeProvider = subProvider === null
        ? null
        : groups.find(g => g.id === subProvider) ?? null;

      /* Page 2's rows, filtered by the query. Matching is the same
       * case-insensitive ordered-subsequence rule the shipped selector uses. */
      const providerModels = useMemo(() => {
        if (!activeProvider) return [];
        const q = query.trim().toLowerCase();
        if (!q) return activeProvider.models;
        return activeProvider.models.filter(m => {
          const name = (m.name || m.id).toLowerCase();
          if (name.includes(q)) return true;
          let i = 0;
          for (const ch of name) if (ch === q[i]) i++;
          return i === q.length;
        });
      }, [activeProvider, query]);

      /* Page 1 is a plain provider list; nothing to filter there. */
      const flatModels = useMemo(
        () => (activeProvider
          ? providerModels.map(m => ({ group: activeProvider, model: m }))
          : []),
        [activeProvider, providerModels]
      );

      function enterProvider(gid) {
        setSubProvider(gid);
        setQuery('');
        setHighlight(0);
        setView(2);
      }
      function goBack() {
        setView(1);
        setSubProvider(null);
        setQuery('');
        setHighlight(0);
      }

      useEffect(() => { setHighlight(0); }, [query, pane, view]);

      function modelKeyDown(event) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          if (!flatModels.length) return;
          const delta = event.key === 'ArrowDown' ? 1 : -1;
          setHighlight(prev => (prev + delta + flatModels.length) % flatModels.length);
        } else if (event.key === 'Enter') {
          event.preventDefault();
          const entry = flatModels[highlight];
          if (entry) chooseModel(entry.group.id, entry.model);
        } else if (event.key === 'Home') {
          event.preventDefault(); setHighlight(0);
        } else if (event.key === 'End') {
          event.preventDefault(); setHighlight(flatModels.length - 1);
        }
      }

      /* ---------- render ---------- */
      const autoEntry = allEfforts.find(e => isAutoId(e.id));
      const currentLabel = persistent
        ? (effortLabel(persistentEffort || { id: PERSISTENT_EFFORT_ID, name: 'Persistent' }, t) || 'Persistent')
        : (isAutoId(displayed) ? (effortLabel(autoEntry || { id: 'auto', name: 'Auto' }, t) || 'Auto') : (efforts.length ? (effortLabel(efforts[index], t) || t('effort')) : ''));
      const triggerLabel = persistent
        ? (effortLabel(persistentEffort || { id: PERSISTENT_EFFORT_ID, name: 'Persistent' }, t) || 'Persistent')
        : (isAutoId(savedEffort) ? (effortLabel(autoEntry || { id: 'auto', name: 'Auto' }, t) || 'Auto') : effortLabel(efforts.find(e => e.id === savedEffort), t));
      const status = error || (state.status === 'error' ? t('failed') : '');

      /* Height is computed from the rows actually rendered, so the popover fits
       * its content and shrinks while searching. Constants mirror the CSS
       * (provider row 41, model row 39, list cap 252, page-2 head 36, search 40,
       * empty block 48) — the reference implementation learned the hard way that
       * a stale row height clips the last row with no way to scroll back. */
      const ROW_H = 41, MODEL_H = 39, LIST_MAX_H = 252, LIST_PAD_B = 4;
      const HEAD_H = 36, SEARCH_H = 40, EMPTY_H = 48, SEC_H = 30, PAD = 20;
      const noticeRows = (state.failures?.length ?? 0);
      const noticeH = noticeRows > 0
        ? Math.min(noticeRows, 4) * 30 + (groups.length === 0 ? 8 : 4)
        : (groups.length === 0 ? EMPTY_H : 0);

      let menuHeight;
      if (view !== 2 || !activeProvider) {
        menuHeight = PAD + Math.max(44, SEC_H + groups.length * ROW_H + noticeH);
      } else {
        const n = providerModels.length;
        const listH = n === 0
          ? EMPTY_H + LIST_PAD_B
          : Math.min(n * MODEL_H + LIST_PAD_B, LIST_MAX_H);
        menuHeight = PAD + Math.max(44, HEAD_H + SEARCH_H + listH);
      }

      /* Issue 2: cap the requested height to the space actually available above
       * the trigger, so a long provider list scrolls INSIDE the panel instead of
       * overflowing the window. `--cmes-bottom` is the very variable the
       * positioning effect writes, so this tracks the real anchor. */
      const bottomVar = rootRef.current
        ? parseFloat(getComputedStyle(rootRef.current).getPropertyValue(`--${P}-bottom`)) || 40
        : 40;
      /* `--cmes-bottom` is written in layout px, so convert the window height the
       * same way; otherwise a zoomed app over-reports the room above the trigger. */
      const rootNow = rootRef.current;
      const scaleNow = rootNow && rootNow.offsetWidth > 0
        ? rootNow.getBoundingClientRect().width / rootNow.offsetWidth
        : 1;
      const roomAbove = typeof window === 'undefined'
        ? Infinity
        : Math.max(120, (scaleNow > 0 ? window.innerHeight / scaleNow : window.innerHeight) - bottomVar - 24);
      const cappedHeight = Math.min(menuHeight, roomAbove);

      const classes = [
        `${P}-popover`,
        !open ? 'closed' : '',
        peak ? 'peak' : '',
        persistent ? 'persistent' : '',
      ].filter(Boolean).join(' ');

      /* --- model pane: page 1 (providers) + page 2 (that provider's models) --- */
      const providerNodes = groups.map(g => {
        const isCurrent = selection?.provider === g.id;
        return h('button', {
          key: `p-${g.id}`,
          className: `${P}-row`,
          type: 'button',
          'aria-expanded': view === 2 && subProvider === g.id,
          onClick: () => enterProvider(g.id)
        },
          /* Issue 1: blue dot marks the provider that owns the current model.
           * It sits at the RIGHT end of the row (just before the chevron), so
           * it lands where the eye scans for row status. The provider's
           * currently selected model name used to sit there too; it is
           * deliberately gone (the second level already shows it), leaving
           * name + dot + chevron. */
          h('span', { className: `${P}-rowName` }, g.name),
          h('span', { className: `${P}-rowDot`, hidden: !isCurrent, 'aria-hidden': true }),
          icon('chevron', `${P}-rowChev`));
      });

      /* Failures are surfaced, not swallowed: after taking over the seat, the
       * shipped selector's per-provider failure list is ours to report too. */
      const noticeNodes = [];
      if (noticeRows > 0) {
        (state.failures || []).slice(0, 4).forEach((f, i) => {
          noticeNodes.push(h('div', {
            key: `f-${i}`, className: `${P}-failure`,
            title: f.message
          }, `${f.name} 加载失败：${f.message}`));
        });
      } else if (groups.length === 0) {
        noticeNodes.push(h('div', { key: 'empty', className: `${P}-empty` },
          state.status === 'loading' ? t('loading') : t('empty')));
      }

      const modelNodes = providerModels.map(m => {
        const entry = flatModels.findIndex(x => x.model.id === m.id);
        const selected = selection?.provider === activeProvider?.id && selection?.model === m.id;
        const levelCount = normalEfforts(declaredEfforts(m)).length;
        return h('button', {
          key: `m-${m.id}`,
          className: `${P}-model${selected ? ' sel' : ''}${levelCount ? '' : ' na'}${entry === highlight ? ' hovered' : ''}`,
          type: 'button',
          role: 'menuitemradio',
          'aria-checked': selected,
          disabled: busy,
          title: levelCount ? `${levelCount} 档` : '该模型不支持推理等级',
          onMouseEnter: () => setHighlight(entry),
          onClick: () => chooseModel(activeProvider.id, m)
        },
          h('span', { className: `${P}-modelName` },
            /* The catalog model name, rendered directly. We do NOT route this
             * through `renderSlot('conversation.input.model.label', …)`: that
             * child slot is declared by the shipped model-selection entry, and
             * claiming it here is what made the official selector disappear
             * when this plugin was switched off (incident 20). */
            h('span', null, m.name || m.id),
            h('span', { className: `${P}-cnt` }, levelCount ? `${levelCount} 档` : '不支持')),
          icon('check', `${P}-ck`));
      });
      if (activeProvider && !modelNodes.length) {
        modelNodes.push(h('div', { key: 'empty', className: `${P}-empty` }, t('noMatch')));
      }

      const modelsView = h('div', {
        className: `${P}-pane ${P}-models${pane !== 'models' ? ' hidden' : ''}`,
        role: 'menu', 'aria-label': t('model'),
        inert: pane !== 'models' ? '' : undefined,
        onKeyDown: modelKeyDown
      },
        h('div', {
          className: `${P}-viewport${view === 2 ? ' view2' : ''}`,
          'aria-hidden': false
        },
          /* page 1 — providers (own scroller so a long list is reachable) */
          h('div', { className: `${P}-page slot1` },
            h('div', { className: `${P}-sec` }, t('model')),
            h('div', { className: `${P}-rows` }, ...providerNodes, ...noticeNodes)),

          /* page 2 — models of the chosen provider */
          h('div', {
            className: `${P}-page slot2`,
            inert: view !== 2 ? '' : undefined
          },
            h('div', { className: `${P}-head` },
              h('button', {
                type: 'button', className: `${P}-back`,
                'aria-label': t('back'), title: t('back'),
                onClick: goBack
              }, icon('chevron', `${P}-iconSmall`)),
              h('span', { className: `${P}-title` },
                activeProvider ? activeProvider.name : '')),
            h('label', { className: `${P}-search` },
              icon('search', `${P}-iconSmall`),
              h('input', {
                ref: searchRef, type: 'text', value: query,
                placeholder: t('search'), 'aria-label': t('search'),
                spellCheck: false,
                onChange: e => setQuery(e.target.value)
              })),
            h('div', { className: `${P}-list` }, ...modelNodes))));

      /* --- effort pane --- */
      const effortView = h('div', {
        className: `${P}-pane ${P}-main${pane !== 'effort' ? ' hidden' : ''}`,
        inert: pane !== 'effort' ? '' : undefined
      },

        h('button', {
          className: `${P}-modelLink${persistent ? ' persistent' : ''}`, onClick: () => setPane('models'),
          'aria-label': t('model'), 'data-tip': modelName
        },
          h('span', { className: `${P}-heading${persistent ? ' persistentTitle' : ''}`, style: (peak || persistent) ? { color: '#8b46ee' } : undefined },
            currentLabel || t('choose')),
          persistent
            ? h('span', { className: `${P}-persistentNote` },
                h('span', { className: `${P}-persistentModelLine` },
                  h('span', { className: `${P}-persistentModelName` },
                    persistentHintOn ? t('fasterQuota') : modelName),
                  persistentHintOn ? null
                    : h('span', { className: `${P}-persistentChev` }, '>')))
            : h('span', { className: `${P}-modelName` }, modelName, icon('chevron', `${P}-iconSmall`))),

        /* ⚡ pure visual toggle: only toggles stardust for Off/Low/High. */
        boltDeco(`${P}-decoBolt`, {
          active: sparkleOn,
          onClick: () => {
            if (!sparkleOn) { setSparkleOn(true); setSparkleFast(false); }
            else if (!sparkleFast) { setSparkleFast(true); }
            else { setSparkleOn(false); setSparkleFast(false); }
          },
          label: sparkleOn ? (sparkleFast ? 'Ultrafast' : 'Fast') : 'Standard'
        }),

        h('button', {
          className: `${P}-tool ${P}-reset${isAutoId(savedEffort) ? ' active' : ''}`,
          /* disabled only when there is genuinely nothing to reset to: the old
           * `!model?.reasoning` test left the button enabled-but-inert for the
           * common "efforts but no declared default" provider */
          disabled: busy || efforts.length === 0,
          'aria-label': 'Auto', 'data-tip': 'Auto',
          onClick: pickAuto
        }, icon('reset')),

        efforts.length
          ? h('div', {
              className: `${P}-rail${dragging ? ' dragging' : ''}${persistent ? ' persistent' : ''}${persistentFxOn ? ` ${P}-fxEntry` : ''}`,
              ref: railRef,
              /* Per-level colouring (issue 3): the fill, the heading ink and
               * the dots derive from the CURRENT level, so every stop reads as
               * its own colour instead of only Ultra being special. The
               * un-filled track base is fixed and does not change with the level. */
              style: {
                [`--${P}-fill`]: fillFor(paintId, dark),
                [`--${P}-track`]: railBase(dark),
                [`--${P}-ink`]: inkFor(paintId, dark),
                [`--${P}-dot`]: 'var(--dsw-alias-label-caption,#b6b6b8)',
                /* the bloom's motes are the CURRENT level's colour lifted
                 * toward white — for Ultra that lands on the measured
                 * #ceb0fa-ish violet without a second hard-coded table */
                [`--${P}-mote`]: mixHex(fillFor(paintId, dark), '#ffffff', dark ? 0.30 : 0.42),
                /* one unitless fraction drives both knob and fill */
                [`--${P}-pos`]: fraction
              },
              role: 'slider', tabIndex: 0,
              'aria-label': t('effort'),
              'aria-valuemin': 0, 'aria-valuemax': efforts.length - 1,
              'aria-valuenow': index, 'aria-valuetext': currentLabel,
              'aria-disabled': busy || disabled,
              onPointerDown: pointerDown, onPointerMove: pointerMove,
              onPointerUp: finish, onPointerCancel: cancelDrag,
              onLostPointerCapture: () => { /* capture loss is not a cancel */ },
              onPointerLeave: () => setHovered(-1),
              onKeyDown: keyDown
            },
              h('div', { className: `${P}-fill` }),
              showDust ? h('div', { className: `${P}-dust`, 'aria-hidden': true, style: (sparkleFast && !persistent && !peak) ? { '--dustA': '1.6s', '--dustB': '1.9s', '--dustT': '2.2s' } : undefined }) : null,
              /* ∞ 入场薄膜：仅在入场动效窗口内挂载，Q 弹的同时从右端向左端
               * 单向掠过一层若隐若现的半透明薄膜，裁剪在胶囊内部，扫完即卸载。 */
              persistentFxOn ? h('span', { className: `${P}-sheen`, 'aria-hidden': true }) : null,
              ...efforts.map((effort, i) => h('i', {
                key: effort.id,
                className: `${P}-dot${i <= index ? ' passed' : ''}${hovered === i ? ' hovered' : ''}`,
                style: { [`--${P}-tick`]: efforts.length > 1 ? i / (efforts.length - 1) : 0 }
              })),
              h('div', { className: `${P}-sparks` },
                ...sparkles.map(s => h('i', {
                  key: s.key, className: `${P}-sp`,
                  style: { top: s.top, [`--b`]: s.b, [`--dur`]: s.dur, [`--delay`]: s.delay }
                }))),
              /* the arrival bloom: keyed on the arrival counter, so mounting a
               * new key restarts every mote's animation from 0% */
              bloom
                ? h('div', {
                    key: `bloom-${bloom}`, className: `${P}-bloom`, 'aria-hidden': true
                  },
                    h('i', { className: `${P}-halo` }),
                    ...bloomMotes.map(m => h('i', {
                      key: m.key, className: `${P}-bp`,
                      style: {
                        [`--x0`]: m.x0, [`--y0`]: m.y0,
                        [`--x1`]: m.x1, [`--y1`]: m.y1,
                        [`--sz`]: m.sz, [`--bmax`]: m.bmax,
                        [`--bd`]: m.bd, [`--bdel`]: m.bdel
                      }
                    })))
                : null,
              h('div', { className: `${P}-knob` },
                /* ∞ 符号 = 单条横向流线 path（横放 8 字 / Mobius 丝带）：
                 * 从中心 (12,6) 出发绕左环回中心、再绕右环回中心，两环在
                 * (12,6) 真实交叉成 X，整线连续闭合——不是两个圆/椭圆并排
                 * （杜绝 OO/竖8 退化）。viewBox 0 0 24 12 紧贴路径，显式
                 * 18×9（≈白钮 34px 的一半，醒目不缩点），stroke 2px #3b236b
                 * 写死在 path 上。水平放置无旋转：交叉点即 SVG 正中 (12,6)，
                 * 左右两环关于中心镜像对称、大小一致，重心正。 */
                persistent ? h('svg', {
                  className: `${P}-knobSymbol`, 'aria-hidden': true,
                  viewBox: '0 0 24 12', width: 18, height: 9, fill: 'none',
                  preserveAspectRatio: 'xMidYMid meet',
                  style: { display: 'block', flexShrink: 0 }
                },
                  h('path', {
                    d: 'M12 6C10.2 2.6 7.8 1.4 5.6 1.9C3.1 2.5 1.8 4.3 1.8 6C1.8 7.7 3.1 9.5 5.6 10.1C7.8 10.6 10.2 9.4 12 6C13.8 2.6 16.2 1.4 18.4 1.9C20.9 2.5 22.2 4.3 22.2 6C22.2 7.7 20.9 9.5 18.4 10.1C16.2 10.6 13.8 9.4 12 6Z',
                    stroke: '#3b236b', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round'
                  })) : null))
          : h('div', { className: `${P}-noeffort` }, t('unsupported')));

      return h('div', { className: `${P}-root`, ref: rootRef },
        h('style', null, CSS),

        h('button', {
          /* 恢复原版：Ultra 保持原有 peak 样式；∞ 额外带 persistent 标记。 */
          className: `${P}-trigger${isPeakId(savedEffort) || (efforts.length > 1 && efforts[efforts.length - 1].id === savedEffort) ? ' peak' : ''}${persistent ? ' persistent' : ''}`,
          ref: triggerRef, disabled,
          'aria-label': `${modelName} ${triggerLabel}`.trim(),
          'aria-expanded': open, 'aria-haspopup': 'dialog', 'aria-busy': busy,
          /* the collapsed seat also shows the level colour (issue 3) */
          style: { [`--${P}-ink`]: inkFor(savedEffort, dark) },
          onClick: () => {
            if (open) close();
            else { setPane(model ? 'effort' : 'models'); setOpen(true); load(); }
          }
        },
          /* 底部输入栏的 ⚡ 是面板内闪电开关的镜像装饰：仅 sparkleOn 时显示，
           * 纯状态展示，不改变档位、不发送额外参数。 */
          sparkleOn ? boltDeco(`${P}-triggerBolt`) : null,
          h('span', { className: `${P}-compact` }, icon('model')),
          /* The model name and the effort are SEPARATE flex children on purpose.
           * They used to share one truncating box, so a long model name pushed
           * the level label past the ellipsis and it vanished entirely.
           * Splitting them lets the NAME be the part that truncates while the
           * level stays legible: it is two characters, and it is the thing the
           * user came to read. `--dsh-composer-model-text-display` still hides
           * both together in the host's icon-only compact mode. */
          h('span', { className: `${P}-caption` },
            /* The catalog model name, rendered directly.
             *
             * This used to go through `renderSlot('conversation.input.model.label', …)`
             * so the shipped "1017" badge would decorate it. That child slot is
             * declared by the SHIPPED model-selection entry, and a child slot may
             * be declared by only ONE entry — declaring it here as well is what
             * threw the official registration away and made the model selector
             * vanish from the composer when this plugin was switched off
             * (incident 20). The badge is decoration; the selector itself is
             * the feature, so the selector wins. */
            modelName),
          triggerLabel
            ? h('span', { className: `${P}-triggerEffort` }, triggerLabel)
            : null,
          icon('down', `${P}-chev`)),

        h('section', {
          className: classes, ref: popupRef, role: 'dialog',
          'aria-label': pane === 'models' ? t('model') : t('effort'),
          'aria-hidden': !open, inert: !open ? '' : undefined,
          style: {
            [`--${P}-height`]: `${pane === 'models' ? cappedHeight : 104}px`,
            /* the heading ink is stamped here so the effort pane's title picks
             * up the current level's colour */
            [`--${P}-ink`]: inkFor(paintId, dark)
          }
        },
          modelsView,
          effortView,
          busy ? h('div', { className: `${P}-sr`, role: 'status' }, t('busy')) : null,
          status ? h('div', { className: `${P}-status`, role: 'alert', style: { position: 'absolute', left: 12, right: 12, bottom: 6, color: 'var(--dsw-alias-state-error-primary)' } },
            h('span', null, status)) : null));
    }

    /* ================================================================== *
     * Plugin
     * ================================================================== */
    return {
      /* `remote` / `remote.session` are NOT optional here, and they are not
       * "already provided by modelDirectories".
       *
       * `ctx.modelDirectories.directoryFor(sessionId)` is implemented by the
       * shipped `ModelDirectoryResolver`, whose `directoryFor()` reaches for
       * `this.ctx.remote.session`. Cordis validates that access against the
       * CALLER's inject list, not the service's own — so calling directoryFor()
       * from a plugin that has not itself injected `remote.session` throws:
       *
       *   slot entry crashed in 'conversation.input.model':
       *   Error: cannot get property "remote.session" without inject
       *
       * The throw happens inside the seat's `inject(sessionId)`, i.e. on every
       * render of the composer seat, which takes the entry down and leaves the
       * popover unopenable. The shipped selector declares exactly these two, so
       * we mirror its contract. */
      inject: ['slots', 'modelDirectories', 'sessions', 'locale', 'remote', 'remote.session', 'remote.models', 'remote.subagents'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }));
        ctx.slots.inject('conversation.input.model', () => ctx.slots.register({
          name: 'conversation.input.model',
          locale: NS,
          /* NO `children` HERE — AND THAT IS DELIBERATE. See incident 20.
           *
           * `conversation.input.model.label` is a CHILD SLOT, and a child slot
           * may be declared by exactly ONE entry: the registry throws
           * `slot "..." is already declared (by ...)` for the second declarer
           * (SlotCore.register, shipped in dsh-web-frontend's bundle).
           *
           * The shipped `@deepseek-ai/dsh-client-ui-model-selection` declares
           * that child. So does this plugin — and whoever registers SECOND
           * throws. We register first (this package is a dynamic bundle with
           * `immediately: true`), which means the SHIPPED entry's registration
           * threw and it never reached the ledger. The seat was therefore held
           * by this plugin alone, and when the plugin was switched off the
           * seat became EMPTY: the model selector vanished from the composer
           * and the official one could not come back, because it had never
           * been registered in the first place.
           *
           * Declaring the child is also what made the renderer hand us a
           * `renderSlot` binding (the renderer only builds it when the entry
           * declares children, and it authorizes only keys in THIS entry's own
           * children table). We do not own that child — the shipped entry owns
           * it — so we must not declare it, and we must not call `renderSlot`
           * for it. We render the catalog model name directly instead.
           *
           * The cost is the shipped "1017" badge, which decorates the model
           * name: while this plugin holds the seat, the badge is not drawn.
           * That is a cosmetic loss, and it is the only outcome that keeps the
           * official selector alive across an uninstall. */
          priority: -1,
          inject(sessionId) {
            const directory = ctx.modelDirectories.directoryFor(sessionId);
            const available = ctx.sessions.subagentAddress(sessionId) === undefined;
            return {
              available,
              sessionId,
              directory: directory.store,
              load: () => { if (available) directory.load().catch(() => {}); },
              select: sel => (available ? directory.select(sel) : Promise.resolve(undefined))
            };
          }
        }, Selector));
      }
    };
  }
});
