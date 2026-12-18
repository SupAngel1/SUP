window.__ModuleLoader__.load({
  id: 'dsh-pond-data-studio',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useMemo, useRef, useCallback, useSyncExternalStore } = React;
    let ReactDOM = null;
    try { ReactDOM = require('react-dom'); } catch { ReactDOM = null; }

    // -------------------------------------------------------------------------
    // Locale: follow the host language service; fall back to Chinese.
    // -------------------------------------------------------------------------
    const DEFAULT_LOCALE = 'zh-CN';
    let activeLocale = DEFAULT_LOCALE;
    const localeListeners = new Set();

    function normalizeLocale(value) {
      if (typeof value !== 'string') return null;
      const tag = value.trim().toLowerCase();
      if (!tag) return null;
      if (tag === 'en' || tag.startsWith('en-') || tag.startsWith('en_')) return 'en';
      if (tag === 'zh' || tag.startsWith('zh-') || tag.startsWith('zh_')) return 'zh-CN';
      return null;
    }

    function setActiveLocale(value) {
      const next = normalizeLocale(value) || DEFAULT_LOCALE;
      if (next === activeLocale) return;
      activeLocale = next;
      for (const listener of localeListeners) listener();
    }

    function subscribeLocale(listener) {
      localeListeners.add(listener);
      return () => localeListeners.delete(listener);
    }

    function useActiveLocale() {
      return useSyncExternalStore(subscribeLocale, () => activeLocale, () => activeLocale);
    }

    function T(locale, zh, en) {
      return locale === 'en' ? en : zh;
    }

    function readLocaleFromContext(ctx) {
      try {
        const service = ctx?.get?.('locale');
        const snapshot = typeof service?.getSnapshot === 'function'
          ? service.getSnapshot()
          : typeof service?.getLocale === 'function'
            ? service.getLocale()
            : null;
        return normalizeLocale(snapshot?.active ?? snapshot?.id ?? snapshot?.locale ?? snapshot);
      } catch {
        return null;
      }
    }

    function installLocale(ctx) {
      const attach = (localeCtx) => localeCtx.effect(() => {
        let disposed = false;
        let unsubscribe = null;
        const sync = () => {
          if (!disposed) setActiveLocale(readLocaleFromContext(localeCtx) || DEFAULT_LOCALE);
        };
        try {
          const service = localeCtx.get?.('locale');
          if (typeof service?.subscribe === 'function') unsubscribe = service.subscribe(sync);
          else if (typeof localeCtx.on === 'function') unsubscribe = localeCtx.on('locale/change', sync);
        } catch {
          unsubscribe = null;
        }
        sync();
        return () => {
          disposed = true;
          try { if (typeof unsubscribe === 'function') unsubscribe(); } catch { /* ignore */ }
          setActiveLocale(DEFAULT_LOCALE);
        };
      }, 'pond-data: locale subscription');
      try {
        if (typeof ctx.inject === 'function') ctx.inject(['locale'], attach);
        else attach(ctx);
      } catch { /* locale is optional */ }
    }

    // -------------------------------------------------------------------------
    // Design tokens, global classes, formatting and API helpers.
    // -------------------------------------------------------------------------
    const C = {
      bgBase: 'var(--dsw-alias-bg-base)',
      layer1: 'var(--dsw-alias-bg-layer-1)',
      layer2: 'var(--dsw-alias-bg-layer-2)',
      overlay: 'var(--dsw-alias-bg-overlay)',
      border1: 'var(--dsw-alias-border-l1)',
      border2: 'var(--dsw-alias-border-l2)',
      text: 'var(--dsw-alias-label-primary)',
      muted: 'var(--dsw-alias-label-secondary)',
      brand: 'var(--dsw-alias-brand-primary)',
      error: 'var(--dsw-alias-state-error-primary)',
      ok: 'var(--dsw-alias-state-success-primary)',
      warn: 'var(--dsw-alias-state-warn-primary)',
      idle: 'var(--dsw-alias-state-idle-primary)',
    };

    const POND_COLORS = [C.brand, C.ok, C.warn, C.error, C.idle];
    const AGENT_HISTORY_RETENTION_MS = 3 * 24 * 60 * 60 * 1000;
    const AGENT_HISTORY_LIMIT = 1000;
const CULTURE_MODE_OPTIONS = [
  { id: 'white', zh: '白虾模式', en: 'White shrimp' },
  { id: 'polyculture', zh: '沼虾套白虾', en: 'Macro + white shrimp' },
  { id: 'macro', zh: '沼虾模式', en: 'Macro shrimp' },
];
const CULTURE_MODE_IDS = CULTURE_MODE_OPTIONS.map((option) => option.id);

function pondCultureMode(pond) {
  if (CULTURE_MODE_IDS.includes(pond?.cultureMode)) return pond.cultureMode;
  const white = Number(pond?.whiteShrimpWan) || 0;
  const macro = Number(pond?.macroShrimpWan) || 0;
  if (white > 0 && macro > 0) return 'polyculture';
  if (macro > 0) return 'macro';
  return 'white';
}

function pondComparisonDensity(pond) {
  const readDensity = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  };
  const mode = pondCultureMode(pond);
  if (mode === 'polyculture') {
    const white = readDensity(pond.whiteDensity);
    const macro = readDensity(pond.macroDensity);
    if (white === null && macro === null) return null;
    return (white ?? 0) + (macro ?? 0);
  }
  return readDensity(pond.stockingDensity);
}

function cultureModeLabel(locale, mode) {
  const option = CULTURE_MODE_OPTIONS.find((item) => item.id === mode);
  return option ? T(locale, option.zh, option.en) : T(locale, '白虾模式', 'White shrimp');
}

    const CSS = `
.pond-ui { font-family: inherit; color: var(--dsw-alias-label-primary); color-scheme: inherit; }
.pond-ui *, .pond-ui *::before, .pond-ui *::after { box-sizing: border-box; }
.pond-ui button, .pond-ui input, .pond-ui select, .pond-ui textarea { font: inherit; }
.pond-ui input, .pond-ui select, .pond-ui textarea { color: inherit; }
.pond-root { position: relative; height: 100%; width: 100%; min-height: 0; display: flex; flex-direction: column; background: var(--dsw-alias-bg-base); overflow: hidden; }
.pond-header { flex: 0 0 auto; padding: 20px 24px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); }
.pond-header-main { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.pond-title { margin: 0; font-size: 20px; line-height: 1.35; font-weight: 650; letter-spacing: .01em; }
.pond-subtitle { margin: 4px 0 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.pond-header-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.pond-tabs { display: flex; gap: 22px; margin-top: 14px; overflow-x: auto; scrollbar-width: none; }
.pond-tabs::-webkit-scrollbar { display: none; }
.pond-tab { appearance: none; border: 0; border-bottom: 2px solid transparent; background: transparent; padding: 9px 0 11px; font-size: 13px; font-weight: 500; color: var(--dsw-alias-label-secondary); cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; }
.pond-tab:hover { color: var(--dsw-alias-label-primary); }
.pond-tab[aria-selected="true"] { color: var(--dsw-alias-label-primary); border-bottom-color: var(--dsw-alias-brand-primary); font-weight: 600; }
.pond-tab-count { min-width: 18px; padding: 0 5px; height: 18px; border-radius: 9px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; display: inline-flex; align-items: center; justify-content: center; }
.pond-content { flex: 1 1 auto; min-height: 0; overflow: auto; }
.pond-content-inner { width: 100%; max-width: 1380px; margin: 0 auto; padding: 20px 24px 32px; display: flex; flex-direction: column; gap: 16px; }
.pond-content-with-fab .pond-content-inner { padding-bottom: 88px; }
.pond-card { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; padding: 16px; min-width: 0; }
.pond-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
.pond-card-title { margin: 0; font-size: 14px; font-weight: 600; }
.pond-card-desc { margin: 4px 0 0; font-size: 12px; color: var(--dsw-alias-label-secondary); line-height: 1.5; }
.pond-card-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pond-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
.pond-kpi { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; padding: 14px 16px; min-width: 0; }
.pond-kpi-label { font-size: 12px; color: var(--dsw-alias-label-secondary); margin: 0; }
.pond-kpi-value { font-size: 23px; line-height: 1.25; font-weight: 650; margin: 6px 0 0; letter-spacing: -.01em; overflow-wrap: anywhere; }
.pond-kpi-sub { font-size: 12px; color: var(--dsw-alias-label-secondary); margin: 5px 0 0; line-height: 1.45; }
.pond-btn { appearance: none; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); height: 32px; padding: 0 12px; border-radius: 8px; font-size: 13px; font-weight: 500; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; white-space: nowrap; transition: background .12s ease, border-color .12s ease, opacity .12s ease; text-decoration: none; }
.pond-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.pond-btn:disabled { opacity: .5; cursor: default; }
.pond-btn-primary { background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary)); border-color: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary)); color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-label-primary-inverted)); font-weight: 600; }
.pond-btn-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover, color-mix(in srgb, var(--dsw-alias-brand-primary) 88%, var(--dsw-alias-label-primary))); opacity: 1; }
.pond-btn-ghost { border-color: transparent; background: transparent; }
.pond-btn-ghost:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.pond-btn-danger { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 38%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent); }
.pond-btn-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 13%, transparent); }
.pond-btn-sm { height: 26px; padding: 0 8px; font-size: 12px; border-radius: 6px; }
.pond-icon { width: 16px; height: 16px; display: block; flex: 0 0 auto; }
.pond-input, .pond-select, .pond-textarea { width: 100%; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); border-radius: 8px; height: 34px; padding: 0 10px; font-size: 13px; outline: none; min-width: 0; }
.pond-textarea { height: auto; min-height: 70px; padding: 8px 10px; resize: vertical; line-height: 1.5; }
.pond-input:focus, .pond-select:focus, .pond-textarea:focus { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.pond-input::placeholder, .pond-textarea::placeholder { color: var(--dsw-alias-label-secondary); opacity: .75; }
.pond-input[readonly] { color: var(--dsw-alias-label-secondary); }
.pond-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.pond-field-label { font-size: 12px; font-weight: 500; color: var(--dsw-alias-label-secondary); }
.pond-field-hint { font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }
.pond-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.pond-form-grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.pond-form-grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.pond-field-span { grid-column: 1 / -1; }
.pond-badge { display: inline-flex; align-items: center; justify-content: center; padding: 1px 7px; min-height: 20px; border-radius: 999px; font-size: 11px; font-weight: 600; line-height: 1.5; white-space: nowrap; border: 1px solid transparent; }
.pond-badge[data-tone="danger"] { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); }
.pond-badge[data-tone="warn"] { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); }
.pond-badge[data-tone="ok"] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); }
.pond-badge[data-tone="idle"] { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l1); }
.pond-toolbar { display: flex; align-items: flex-end; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.pond-toolbar .pond-field { flex: 0 1 160px; }
.pond-toolbar .pond-search { flex: 1 1 210px; }
.pond-toolbar-end { margin-left: auto; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pond-table-wrap { overflow-x: auto; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; max-width: 100%; }
.pond-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.pond-table th { text-align: left; font-size: 11.5px; font-weight: 600; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); padding: 9px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); white-space: nowrap; position: sticky; top: 0; z-index: 1; }
.pond-table td { padding: 8px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); vertical-align: top; line-height: 1.45; }
.pond-table tr:last-child td { border-bottom: 0; }
.pond-table tbody tr:hover { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 55%, transparent); }
.pond-table-num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pond-table th.pond-table-num { text-align: right; }
.pond-table-nowrap { white-space: nowrap; }
.pond-table-actions { white-space: nowrap; }
.pond-table-actions .pond-btn + .pond-btn { margin-left: 4px; }
.pond-muted { color: var(--dsw-alias-label-secondary); }
.pond-small { font-size: 12px; }
.pond-nowrap { white-space: nowrap; }
.pond-cell-clip { max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pond-pagination { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 10px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.pond-page-actions { display: flex; gap: 6px; align-items: center; }
.pond-empty { padding: 28px 16px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.6; }
.pond-empty-title { font-size: 14px; color: var(--dsw-alias-label-primary); font-weight: 600; margin-bottom: 4px; }
.pond-insights { display: flex; flex-direction: column; gap: 10px; }
.pond-insight { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 10px; background: var(--dsw-alias-bg-layer-2); border: 1px solid transparent; }
.pond-insight[data-tone="danger"] { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, var(--dsw-alias-bg-layer-1)); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 22%, transparent); }
.pond-insight[data-tone="warn"] { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, var(--dsw-alias-bg-layer-1)); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 22%, transparent); }
.pond-insight[data-tone="info"] { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.pond-insight-body { flex: 1 1 auto; min-width: 0; }
.pond-insight-title { font-size: 13px; font-weight: 600; margin: 0; line-height: 1.5; }
.pond-insight-detail { font-size: 12px; color: var(--dsw-alias-label-secondary); margin: 3px 0 0; line-height: 1.6; }
.pond-severity { font-size: 11px; font-weight: 700; padding: 2px 6px; border-radius: 6px; flex: 0 0 auto; margin-top: 1px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l2); }
.pond-severity[data-severity="P0"] { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent); }
.pond-severity[data-severity="P1"] { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 35%, transparent); }
.pond-severity[data-severity="P2"] { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, transparent); }
.pond-content-with-insight-dock .pond-content-inner { padding-bottom: calc(var(--pond-insight-dock-height, 88px) + 32px); }
.pond-insight-dock { position: absolute; left: 20px; bottom: 20px; z-index: 30; display: flex; align-items: flex-end; pointer-events: none; max-width: min(380px, calc(100vw - 40px)); }
.pond-insight-dock-shell { pointer-events: auto; width: min(360px, calc(100vw - 40px)); border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 80%, transparent); border-radius: 12px; background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 96%, transparent); box-shadow: 0 8px 24px color-mix(in srgb, var(--dsw-alias-label-primary) 14%, transparent); backdrop-filter: blur(10px); padding: 9px 12px; display: flex; flex-direction: column; gap: 7px; }
.pond-insight-dock-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.pond-insight-dock-title-wrap { display: flex; align-items: center; gap: 6px; min-width: 0; }
.pond-insight-dock-title { margin: 0; font-size: 12.5px; font-weight: 650; white-space: nowrap; }
.pond-insight-dock-count { font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.pond-insight-dock-controls { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
.pond-insight-dock-summary { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.pond-insight-dock-badges { display: flex; flex-wrap: wrap; gap: 5px; }
.pond-insight-dock-badge { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 600; line-height: 1.5; white-space: nowrap; }
.pond-insight-dock-badge[data-severity="P0"] { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 32%, transparent); }
.pond-insight-dock-badge[data-severity="P1"] { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 32%, transparent); }
.pond-insight-dock-badge[data-severity="P2"] { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, transparent); }
.pond-insight-dock-top { display: flex; align-items: flex-start; gap: 5px; margin: 0; min-width: 0; font-size: 11.5px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }
.pond-insight-dock-top-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pond-insight-dock-list { pointer-events: auto; border-top: 1px solid var(--dsw-alias-border-l1); padding-top: 8px; max-height: min(42vh, 300px); overflow: auto; }
.pond-insight-dock-list:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; border-radius: 8px; }
.pond-insight-dock-empty { font-size: 11.5px; color: var(--dsw-alias-label-secondary); line-height: 1.45; }
.pond-insight-dock-shell { cursor: grab; touch-action: none; user-select: none; }
.pond-insight-dock[data-dragging="true"] .pond-insight-dock-shell { cursor: grabbing; }
.pond-insight-dock-list { cursor: auto; touch-action: pan-y; user-select: text; }
.pond-fab { position: absolute; right: 20px; bottom: 20px; z-index: 45; display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary)) 50%, var(--dsw-alias-border-l2)); background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary)); color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-label-primary-inverted)); box-shadow: 0 8px 24px color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent); cursor: grab; touch-action: none; user-select: none; font-family: inherit; font-size: 13px; font-weight: 600; }
.pond-fab:hover { background: var(--dsw-alias-button-primary-hover, color-mix(in srgb, var(--dsw-alias-brand-primary) 88%, var(--dsw-alias-label-primary))); opacity: 1; }
.pond-fab:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 3px; }
.pond-fab:active, .pond-fab-dragging { cursor: grabbing; }
.pond-agent-body { padding: 12px 20px 18px; display: flex; flex-direction: column; gap: 12px; min-height: 0; }
.pond-agent-log { display: flex; flex-direction: column; gap: 10px; min-height: min(340px, 40vh); max-height: min(66vh, 620px); overflow-y: auto; padding: 2px 4px 2px 2px; }
.pond-agent-msg { display: flex; }
.pond-agent-msg[data-role="user"] { justify-content: flex-end; }
.pond-agent-msg[data-role="assistant"] { justify-content: flex-start; }
.pond-agent-bubble { max-width: 92%; min-width: 0; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; padding: 9px 11px; background: var(--dsw-alias-bg-layer-1); }
.pond-agent-msg[data-role="user"] .pond-agent-bubble { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1)); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, var(--dsw-alias-border-l1)); }
.pond-agent-msg[data-tone="error"] .pond-agent-bubble { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 6%, var(--dsw-alias-bg-layer-1)); }
.pond-agent-msg[data-tone="error"] .pond-agent-msg-text { color: var(--dsw-alias-state-error-primary); }
.pond-agent-msg-text { font-size: 13px; line-height: 1.65; white-space: pre-wrap; overflow-wrap: anywhere; }
.pond-agent-details { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--dsw-alias-border-l1); font-size: 11.5px; line-height: 1.6; color: var(--dsw-alias-label-secondary); display: flex; flex-direction: column; gap: 3px; }
.pond-agent-chart { margin-top: 10px; padding: 10px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
.pond-agent-chart-title { font-size: 12px; font-weight: 650; color: var(--dsw-alias-label-primary); margin-bottom: 6px; }
.pond-agent-chart .pond-chart-legend { margin-bottom: 4px; font-size: 11px; gap: 10px; }
.pond-agent-doc { margin-top: 10px; padding: 9px 10px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.pond-agent-doc-main { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1 1 auto; }
.pond-agent-doc-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pond-agent-doc-title { margin: 0; font-size: 12.5px; font-weight: 650; line-height: 1.4; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.pond-agent-doc-meta { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.pond-agent-doc .pond-btn { flex: 0 0 auto; }
.pond-agent-doc-preview { margin-top: 6px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); overflow: hidden; }
.pond-agent-doc-preview > summary { cursor: pointer; padding: 7px 10px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); user-select: none; }
.pond-agent-doc-content { margin: 0; padding: 8px 10px 10px; max-height: 260px; overflow: auto; border-top: 1px solid var(--dsw-alias-border-l1); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--dsw-alias-label-primary); }
.pond-agent-composer { display: flex; align-items: flex-end; gap: 8px; }
.pond-agent-input { flex: 1 1 auto; min-height: 48px; height: auto; resize: none; }
.pond-agent-typing { display: inline-flex; align-items: center; gap: 5px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.pond-agent-typing-dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; animation: pond-agent-pulse 1.2s ease-in-out infinite; }
.pond-agent-typing-dot:nth-child(2) { animation-delay: .15s; }
.pond-agent-typing-dot:nth-child(3) { animation-delay: .3s; }
@keyframes pond-agent-pulse { 0%, 80%, 100% { opacity: .25; } 40% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .pond-agent-typing-dot { animation: none; opacity: .65; } }
.pond-chart-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.pond-chart-wrap { position: relative; width: 100%; }
.pond-chart-svg { display: block; width: 100%; height: auto; overflow: visible; }
.pond-chart-tooltip { position: absolute; top: 6px; z-index: 2; pointer-events: none; background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; padding: 7px 9px; font-size: 11px; line-height: 1.55; box-shadow: 0 4px 16px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent); min-width: 120px; max-width: 260px; }
.pond-chart-tooltip-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.pond-chart-legend { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; font-size: 12px; color: var(--dsw-alias-label-secondary); margin-bottom: 8px; }
.pond-chart-legend-item { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.pond-chart-swatch { width: 10px; height: 10px; border-radius: 3px; flex: 0 0 auto; }
.pond-chart-empty { padding: 36px 12px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 12.5px; }
.pond-modal-backdrop { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 20px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 32%, transparent); }
.pond-modal { width: min(680px, 100%); max-height: min(88vh, 900px); overflow: auto; background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l2); border-radius: 14px; box-shadow: 0 18px 60px color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent); }
.pond-modal-sm { width: min(460px, 100%); }
.pond-modal-lg { width: min(960px, 100%); max-height: min(92vh, 960px); }
.pond-modal-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 18px 20px 0; }
.pond-modal-title { margin: 0; font-size: 16px; font-weight: 650; }
.pond-modal-body { padding: 14px 20px 20px; display: flex; flex-direction: column; gap: 14px; }
.pond-modal-foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; padding-top: 2px; }
.pond-form-error { padding: 8px 10px; border-radius: 8px; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 1.5; }
.pond-banner { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 10px; font-size: 12.5px; line-height: 1.55; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
.pond-banner[data-tone="danger"] { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-layer-1)); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 25%, transparent); }
.pond-banner[data-tone="success"] { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, var(--dsw-alias-bg-layer-1)); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 25%, transparent); }
.pond-banner[data-tone="warn"] { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, var(--dsw-alias-bg-layer-1)); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, transparent); }
.pond-toast { position: fixed; right: 20px; bottom: 20px; z-index: 1100; display: flex; align-items: flex-start; gap: 8px; max-width: min(420px, calc(100vw - 40px)); padding: 10px 12px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-overlay); box-shadow: 0 8px 28px color-mix(in srgb, var(--dsw-alias-label-primary) 20%, transparent); font-size: 12.5px; line-height: 1.5; }
.pond-toast[data-tone="danger"] { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 42%, transparent); }
.pond-toast[data-tone="success"] { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 42%, transparent); }
.pond-select-inline { width: auto; min-width: 140px; }
.pond-filter-check { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); height: 34px; white-space: nowrap; }
.pond-filter-check input { accent-color: var(--dsw-alias-brand-primary); width: 14px; height: 14px; }
.pond-pond-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr)); gap: 12px; }
.pond-pond-card { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.pond-pond-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
.pond-pond-name { margin: 0; font-size: 16px; font-weight: 650; }
.pond-farm-card { cursor: pointer; transition: border-color .12s ease, background .12s ease; text-align: left; }
.pond-farm-card:hover { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, var(--dsw-alias-border-l1)); }
.pond-farm-name-button { appearance: none; border: 0; background: transparent; padding: 0; margin: 0; font-family: inherit; font-size: 16px; font-weight: 650; line-height: 1.35; color: var(--dsw-alias-label-primary); cursor: pointer; text-align: left; }
.pond-farm-name-button:hover { text-decoration: underline; }
.pond-farm-name-button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; border-radius: 4px; }
.pond-farm-note { font-size: 12px; color: var(--dsw-alias-label-secondary); line-height: 1.55; overflow-wrap: anywhere; }
.pond-farm-meta { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 14px; }
.pond-farm-kpi-label { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.pond-farm-kpi-value { font-size: 18px; font-weight: 650; margin-top: 2px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.pond-farm-summary { padding: 10px 12px; border-radius: 10px; background: var(--dsw-alias-bg-layer-2); display: flex; gap: 8px; align-items: flex-start; font-size: 12px; line-height: 1.55; }
.pond-farm-footer { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: auto; }
.pond-farm-source { font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.pond-add-farm { border-style: dashed; align-items: center; justify-content: center; min-height: 190px; cursor: pointer; background: transparent; color: var(--dsw-alias-label-secondary); gap: 8px; }
.pond-add-farm:hover:not(:disabled) { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, transparent); }
.pond-breadcrumb { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 12px; padding: 0; margin: 0 0 6px; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
.pond-breadcrumb:hover { color: var(--dsw-alias-label-primary); }
.pond-meta-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 14px; }
.pond-meta-label { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.pond-meta-value { font-size: 13px; font-variant-numeric: tabular-nums; margin-top: 2px; overflow-wrap: anywhere; }
.pond-file-drop { border: 1px dashed var(--dsw-alias-border-l2); border-radius: 12px; padding: 18px; background: var(--dsw-alias-bg-layer-2); display: flex; flex-direction: column; gap: 10px; }
.pond-file-drop[data-drag="true"] { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-2)); }
.pond-radio-row { display: flex; flex-direction: column; gap: 10px; }
.pond-radio { display: inline-flex; gap: 8px; align-items: flex-start; font-size: 12.5px; line-height: 1.5; cursor: pointer; }
.pond-radio input { accent-color: var(--dsw-alias-brand-primary); margin-top: 3px; flex: 0 0 auto; }
.pond-import-actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.pond-loading { height: 100%; display: flex; flex-direction: column; gap: 12px; align-items: center; justify-content: center; padding: 40px; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.pond-spinner { width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--dsw-alias-border-l2); border-top-color: var(--dsw-alias-brand-primary); animation: pond-spin .9s linear infinite; }
@keyframes pond-spin { to { transform: rotate(360deg); } }
.pond-divider { height: 1px; background: var(--dsw-alias-border-l1); margin: 2px 0; }
.pond-dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px 18px; margin: 0; }
.pond-dl dt { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.pond-dl dd { margin: 2px 0 0; font-size: 13px; overflow-wrap: anywhere; }
.pond-inline-actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
@media (max-width: 1050px) { .pond-chart-grid { grid-template-columns: 1fr; } }
@media (max-width: 680px) {
  .pond-header { padding: 16px 16px 0; }
  .pond-content-inner { padding: 16px; }
  .pond-form-grid, .pond-form-grid-3, .pond-form-grid-4, .pond-meta-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .pond-toolbar .pond-field { flex: 1 1 140px; }
  .pond-title { font-size: 18px; }
  .pond-radio-row { gap: 12px; }
  .pond-insight-dock { left: 12px; bottom: 58px; max-width: calc(100vw - 24px); }
  .pond-insight-dock-shell { width: min(340px, calc(100vw - 24px)); }
  .pond-fab { right: 12px; bottom: 12px; height: 38px; padding: 0 12px; font-size: 12.5px; }
  .pond-content-with-fab .pond-content-inner { padding-bottom: 80px; }
  .pond-content-with-insight-dock .pond-content-inner { padding-bottom: calc(var(--pond-insight-dock-height, 88px) + 72px); }
}
@media (max-width: 520px) {
  .pond-form-grid, .pond-form-grid-3, .pond-form-grid-4, .pond-meta-grid { grid-template-columns: 1fr; }
}
`;

    function installStyles() {
      if (typeof document === 'undefined' || !document.head) return () => {};
      const style = document.createElement('style');
      style.dataset.pondDataStudio = 'true';
      style.textContent = CSS;
      document.head.appendChild(style);
      return () => style.remove();
    }

    async function api(action, params, locale) {
      let response;
      try {
        response = await window.fetch('/pond-data/api', {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ ...(params || {}), action, locale: locale || activeLocale }),
        });
      } catch {
        throw new Error(T(locale || activeLocale, '无法连接 DSH 本地服务，请确认应用仍在运行。', 'Cannot reach the local DSH service. Make sure the app is still running.'));
      }
      let payload = null;
      try { payload = await response.json(); } catch { payload = null; }
      if (!response.ok || !payload || payload.ok !== true) {
        const base = payload && payload.error ? payload.error : `HTTP ${response.status}`;
        if (response.status === 404) {
          throw new Error(T(locale || activeLocale, `插件接口尚未可用（${base}）。请确认“养殖数据工作台”插件已启用，然后刷新页面。`, `The plugin API is unavailable (${base}). Make sure Pond data studio is enabled, then refresh the page.`));
        }
        throw new Error(base);
      }
      return payload.data;
    }

    function fmtNum(value, digits = 1) {
      if (value === null || value === undefined || value === '') return '—';
      const number = Number(value);
      if (!Number.isFinite(number)) return '—';
      return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(number);
    }

    function fmtDateShort(date) {
      return date ? String(date).slice(5).replace('-', '/') : '—';
    }

    function dateGapDays(a, b) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(a || '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b || ''))) return null;
      const [ay, am, ad] = String(a).split('-').map(Number);
      const [by, bm, bd] = String(b).split('-').map(Number);
      return Math.abs(Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000;
    }

    function cultureDayFromStocking(stockingDate, date) {
      const gap = dateGapDays(stockingDate, date);
      if (gap === null || String(date) < String(stockingDate)) return null;
      return gap + 1;
    }

    function pruneAgentMessages(messages, now = Date.now()) {
      if (!Array.isArray(messages)) return [];
      const cutoff = now - AGENT_HISTORY_RETENTION_MS;
      return messages
        .filter((message) => (
          message
          && (message.role === 'user' || message.role === 'assistant')
          && typeof message.text === 'string'
          && typeof message.createdAt === 'number'
          && Number.isFinite(message.createdAt)
          && message.createdAt >= cutoff
        ))
        .slice(-AGENT_HISTORY_LIMIT);
    }

    function localDateString(date = new Date()) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }

    function formatDateTime(iso, locale) {
      if (!iso) return '—';
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return '—';
      try {
        return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'zh-CN', {
          year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
        }).format(date);
      } catch {
        return date.toLocaleString();
      }
    }

    function statusLabel(locale, level) {
      if (level === 'danger') return T(locale, '风险', 'Risk');
      if (level === 'warn') return T(locale, '关注', 'Watch');
      if (level === 'ok') return T(locale, '正常', 'Normal');
      return '—';
    }

    function statusTone(level) {
      if (level === 'danger') return 'danger';
      if (level === 'warn') return 'warn';
      if (level === 'ok') return 'ok';
      return 'idle';
    }

    function modeLabel(locale, mode) {
      if (mode === 'seed') return T(locale, '内置示例', 'Built-in sample');
      if (mode === 'replace') return T(locale, '覆盖导入', 'Replaced');
      if (mode === 'merge') return T(locale, '合并导入', 'Merged');
      return '—';
    }

    function feedBrandsEntries(brands) {
      return Object.entries(brands || {});
    }

    function formatBrands(brands) {
      return feedBrandsEntries(brands).map(([name, amount]) => `${name}=${fmtNum(amount, 2)}`).join(' ');
    }

    function parseBrandsText(text, locale) {
      const source = String(text || '').trim();
      if (!source) return { ok: true, brands: {} };
      const brands = {};
      for (const part of source.split(/[,，;；\n]+/)) {
        const item = part.trim();
        if (!item) continue;
        const match = item.match(/^(.+?)\s*[=＝:：]\s*([0-9]+(?:\.[0-9]+)?)$/);
        if (!match) {
          return {
            ok: false,
            error: T(locale || activeLocale, `“${item}” 格式应为 品牌=数量`, `“${item}” should use brand=amount`),
          };
        }
        const name = match[1].trim();
        const amount = Number(match[2]);
        if (!name || !Number.isFinite(amount) || amount < 0) {
          return {
            ok: false,
            error: T(locale || activeLocale, `“${item}” 的数量无效`, `“${item}” has an invalid amount`),
          };
        }
        if (amount > 0) brands[name] = amount;
      }
      return { ok: true, brands };
    }

    function numberFromField(value, label, { required = false, min = 0, max = Infinity, locale = activeLocale } = {}) {
      const text = String(value ?? '').trim();
      if (text === '') {
        if (required) throw new Error(T(locale, `${label}不能为空`, `${label} is required`));
        return null;
      }
      const number = Number(text);
      if (!Number.isFinite(number)) throw new Error(T(locale, `${label}必须是数字`, `${label} must be a number`));
      if (number < min) throw new Error(T(locale, `${label}不能小于 ${min}`, `${label} must be at least ${min}`));
      if (number > max) throw new Error(T(locale, `${label}不能大于 ${max}`, `${label} must be at most ${max}`));
      return number;
    }

    function downloadText(fileName, text, mime) {
      const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function csvCell(value) {
      const text = value === null || value === undefined ? '' : String(value);
      if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
      return text;
    }

    function toCsv(headers, rows) {
      return `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
    }

    function importSummaryText(locale, result) {
      if (!result) return '';
      const added = result.added || {};
      const updated = result.updated || {};
      if (result.mode === 'seed') {
        return T(locale,
          `已恢复内置示例数据：塘口 ${added.ponds || 0} 个、投喂 ${added.feed || 0} 条、水质 ${added.water || 0} 条。`,
          `Built-in sample restored: ${added.ponds || 0} ponds, ${added.feed || 0} feed rows, ${added.water || 0} water samples.`);
      }
      if (result.mode === 'replace') {
        return T(locale,
          `已覆盖导入：塘口 ${added.ponds || 0} 个、投喂 ${added.feed || 0} 条、水质 ${added.water || 0} 条。`,
          `Replaced with import: ${added.ponds || 0} ponds, ${added.feed || 0} feed rows, ${added.water || 0} water samples.`);
      }
      return T(locale,
        `合并导入完成：新增塘口 ${added.ponds || 0} 个、投喂 ${added.feed || 0} 条、水质 ${added.water || 0} 条；更新塘口 ${updated.ponds || 0} 个、投喂 ${updated.feed || 0} 条、水质 ${updated.water || 0} 条。`,
        `Merge complete: added ${added.ponds || 0} ponds, ${added.feed || 0} feed rows, ${added.water || 0} water samples; updated ${updated.ponds || 0} ponds, ${updated.feed || 0} feed rows, ${updated.water || 0} water samples.`);
    }

    function previewMessageText(locale, preview) {
      if (!preview) return '';
      const added = preview.added || {};
      const updated = preview.updated || {};
      const current = preview.current || {};
      const next = preview.next || {};
      if (preview.mode === 'replace') {
        return T(locale,
          `将清空当前 ${current.ponds || 0} 个塘口、${current.feed || 0} 条投喂、${current.water || 0} 条水质记录，并写入文件中的 ${next.ponds || 0} 个塘口、${next.feed || 0} 条投喂、${next.water || 0} 条水质记录。此操作不可撤销。`,
          `This will clear the current ${current.ponds || 0} ponds, ${current.feed || 0} feed records and ${current.water || 0} water records, then load ${next.ponds || 0} ponds, ${next.feed || 0} feed records and ${next.water || 0} water records from the file. This cannot be undone.`);
      }
      return T(locale,
        `将合并导入：新增塘口 ${added.ponds || 0} 个、投喂 ${added.feed || 0} 条、水质 ${added.water || 0} 条；更新塘口 ${updated.ponds || 0} 个、投喂 ${updated.feed || 0} 条、水质 ${updated.water || 0} 条。未匹配的现有记录会保留；匹配记录只覆盖新文件中有值的字段，新文件缺测的字段保留旧值。`,
        `This will merge: add ${added.ponds || 0} ponds, ${added.feed || 0} feed records and ${added.water || 0} water records; update ${updated.ponds || 0} ponds, ${updated.feed || 0} feed records and ${updated.water || 0} water records. Unmatched existing records stay; matching records only take non-empty fields from the new file, and missing fields keep their old values.`);
    }

    // -------------------------------------------------------------------------
    // Small shared UI building blocks.
    // -------------------------------------------------------------------------
    function Icon({ name, size = 16 }) {
      const common = {
        viewBox: '0 0 16 16', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
        className: 'pond-icon', style: size === 16 ? undefined : { width: size, height: size },
      };
      switch (name) {
        case 'refresh':
          return h('svg', common, h('path', { d: 'M13.2 6.2A5.5 5.5 0 1 0 13 10.8' }), h('path', { d: 'M13.5 2.7v3.8H9.7' }));
        case 'upload':
          return h('svg', common, h('path', { d: 'M8 10.5V2.8' }), h('path', { d: 'M5 5.6 8 2.7l3 2.9' }), h('path', { d: 'M2.8 10.2v2.2c0 .5.4.9.9.9h8.6c.5 0 .9-.4.9-.9v-2.2' }));
        case 'download':
          return h('svg', common, h('path', { d: 'M8 2.8v7.7' }), h('path', { d: 'M5 7.7 8 10.6l3-2.9' }), h('path', { d: 'M2.8 10.2v2.2c0 .5.4.9.9.9h8.6c.5 0 .9-.4.9-.9v-2.2' }));
        case 'plus':
          return h('svg', common, h('path', { d: 'M8 3v10M3 8h10' }));
        case 'edit':
          return h('svg', common, h('path', { d: 'M10.8 2.9 13.1 5.2 5.9 12.4l-3.1.6.6-3.1 7.4-7Z' }), h('path', { d: 'M9.5 4.2l2.3 2.3' }));
        case 'search':
          return h('svg', common, h('circle', { cx: 7, cy: 7, r: 4.2 }), h('path', { d: 'M10.2 10.2 13.6 13.6' }));
        case 'spark':
          return h('svg', common, h('path', { d: 'M8 2.1 9.4 5.8 13.1 7.2 9.4 8.6 8 12.3 6.6 8.6 2.9 7.2 6.6 5.8 8 2.1Z' }), h('path', { d: 'M12.8 10.4v3.2M11.2 12h3.2' }));
        case 'grip':
          return h('svg', common, [[5.3, 4], [10.7, 4], [5.3, 8], [10.7, 8], [5.3, 12], [10.7, 12]].map(([cx, cy]) => h('circle', {
            key: `${cx}-${cy}`, cx, cy, r: 1.05, fill: 'currentColor', stroke: 'none',
          })));
        case 'document':
          return h('svg', common,
            h('path', { d: 'M4 2.4h5.2l3.3 3.3v7.9H4Z' }),
            h('path', { d: 'M9.2 2.4v3.3h3.3' }),
            h('path', { d: 'M6 8.2h4.2M6 10.6h4.2' }));
        case 'assistant':
          return h('svg', common,
            h('path', { d: 'M3.1 3.1h9.8a1 1 0 0 1 1 1v5.8a1 1 0 0 1-1 1H7.2L4.2 13.4v-2.5H3.1a1 1 0 0 1-1-1V4.1a1 1 0 0 1 1-1Z' }),
            h('path', { d: 'M8 4.8l.7 1.5 1.5.7-1.5.7L8 9.2l-.7-1.5-1.5-.7 1.5-.7L8 4.8Z', fill: 'currentColor', stroke: 'none' }));
        case 'trash':
          return h('svg', common, h('path', { d: 'M3 4.5h10' }), h('path', { d: 'M6 4.5V3.2c0-.4.3-.7.7-.7h2.6c.4 0 .7.3.7.7v1.3' }), h('path', { d: 'M4.5 4.5l.6 8.1c0 .5.4.9.9.9h4c.5 0 .9-.4.9-.9l.6-8.1' }), h('path', { d: 'M6.8 7v3.8M9.2 7v3.8' }));
        case 'close':
          return h('svg', common, h('path', { d: 'M4 4l8 8M12 4l-8 8' }));
        case 'left':
          return h('svg', common, h('path', { d: 'M10 3.2 5.2 8l4.8 4.8' }));
        case 'right':
          return h('svg', common, h('path', { d: 'M6 3.2 10.8 8 6 12.8' }));
        case 'check':
          return h('svg', common, h('path', { d: 'M3 8.4l3.1 3.1L13 4.8' }));
        case 'alert':
          return h('svg', common, h('path', { d: 'M8 2.3 14 13H2L8 2.3Z' }), h('path', { d: 'M8 6.2v3.2' }), h('circle', { cx: 8, cy: 11.2, r: .6, fill: 'currentColor', stroke: 'none' }));
        case 'download-circle':
          return h('svg', common, h('circle', { cx: 8, cy: 8, r: 5.7 }), h('path', { d: 'M8 5v5.4' }), h('path', { d: 'M5.8 8.4 8 10.6l2.2-2.2' }));
        case 'reset':
          return h('svg', common, h('path', { d: 'M3.2 8a4.8 4.8 0 1 0 1.5-3.5' }), h('path', { d: 'M3 2.8v3.1h3.1' }));
        default:
          return null;
      }
    }

    function Button({ variant = 'default', size = 'md', icon, children, className, ...rest }) {
      const classes = ['pond-btn'];
      if (variant === 'primary') classes.push('pond-btn-primary');
      else if (variant === 'ghost') classes.push('pond-btn-ghost');
      else if (variant === 'danger') classes.push('pond-btn-danger');
      if (size === 'sm') classes.push('pond-btn-sm');
      if (className) classes.push(className);
      return h('button', { type: 'button', className: classes.join(' '), ...rest }, icon ? h(Icon, { name: icon }) : null, children);
    }

    function Badge({ tone = 'idle', children }) {
      return h('span', { className: 'pond-badge', 'data-tone': tone }, children);
    }

    function Field({ label, hint, children, className }) {
      return h('label', { className: `pond-field${className ? ` ${className}` : ''}` },
        label ? h('span', { className: 'pond-field-label' }, label) : null,
        children,
        hint ? h('span', { className: 'pond-field-hint' }, hint) : null);
    }

    function Portal({ children }) {
      if (ReactDOM && typeof ReactDOM.createPortal === 'function' && typeof document !== 'undefined' && document.body) {
        return ReactDOM.createPortal(children, document.body);
      }
      return children;
    }

    function ModalShell({ title, onClose, children, size = 'md' }) {
      const dialogRef = useRef(null);
      const closeRef = useRef(onClose);
      closeRef.current = onClose;
      useEffect(() => {
        const previous = typeof document !== 'undefined' ? document.activeElement : null;
        const node = dialogRef.current;
        const focusFirst = () => {
          if (!node) return;
          const preferred = node.querySelector('[data-autofocus]');
          const target = preferred || node.querySelector('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
          if (target && typeof target.focus === 'function') target.focus();
        };
        const timer = window.setTimeout(focusFirst, 0);
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            closeRef.current?.();
            return;
          }
          if (event.key !== 'Tab' || !node) return;
          const items = Array.from(node.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
            .filter((element) => element.offsetParent !== null);
          if (!items.length) { event.preventDefault(); return; }
          const first = items[0];
          const last = items[items.length - 1];
          if (event.shiftKey && (document.activeElement === first || document.activeElement === node)) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
          window.clearTimeout(timer);
          document.removeEventListener('keydown', onKeyDown, true);
          if (previous && previous !== document.body && previous.isConnected && typeof previous.focus === 'function') {
            previous.focus();
            return;
          }
          const fallback = document.querySelector('.pond-root .pond-tabs [role="tab"][aria-selected="true"]')
            || document.querySelector('.pond-root .pond-header .pond-btn-primary')
            || document.querySelector('.pond-root .pond-btn-primary');
          if (fallback && typeof fallback.focus === 'function') fallback.focus();
        };
      }, []);
      return h(Portal, null,
        h('div', {
          className: 'pond-ui pond-modal-backdrop',
          onMouseDown: (event) => { if (event.target === event.currentTarget) closeRef.current?.(); },
        },
        h('div', {
          ref: dialogRef,
          className: `pond-modal${size === 'sm' ? ' pond-modal-sm' : size === 'lg' ? ' pond-modal-lg' : ''}`,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': title,
          tabIndex: -1,
        },
        h('div', { className: 'pond-modal-head' },
          h('h2', { className: 'pond-modal-title' }, title),
          h('button', {
            type: 'button',
            className: 'pond-btn pond-btn-ghost pond-btn-sm',
            'aria-label': T(activeLocale, '关闭', 'Close'),
            onClick: () => closeRef.current?.(),
          }, h(Icon, { name: 'close' }))),
        children)));
    }

    function ConfirmDialog({ request, onClose }) {
      const locale = useActiveLocale();
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      async function confirm() {
        if (busy) return;
        setBusy(true);
        setError('');
        try {
          await request.onConfirm();
          onClose();
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setBusy(false);
        }
      }
      return h(ModalShell, { title: request.title || T(locale, '确认操作', 'Confirm'), onClose: busy ? () => {} : onClose, size: 'sm' },
        h('div', { className: 'pond-modal-body' },
          h('div', { className: 'pond-small', style: { lineHeight: 1.65 } }, request.message || ''),
          error ? h('div', { className: 'pond-form-error', role: 'alert' }, error) : null,
          h('div', { className: 'pond-modal-foot' },
            h(Button, { 'data-autofocus': true, disabled: busy, onClick: onClose }, T(locale, '取消', 'Cancel')),
            h(Button, { variant: request.tone === 'danger' ? 'danger' : 'primary', disabled: busy, onClick: confirm }, busy ? T(locale, '处理中…', 'Working…') : (request.confirmLabel || T(locale, '确认', 'Confirm'))))));
    }

    function niceScale(maxValue) {
      const tickCount = 5;
      if (!Number.isFinite(maxValue) || maxValue <= 0) {
        return { max: 1, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1] };
      }
      const rough = maxValue / tickCount;
      const magnitude = 10 ** Math.floor(Math.log10(rough));
      const normalized = rough / magnitude;
      let step;
      if (normalized <= 1) step = magnitude;
      else if (normalized <= 2) step = 2 * magnitude;
      else if (normalized <= 2.5) step = 2.5 * magnitude;
      else if (normalized <= 5) step = 5 * magnitude;
      else step = 10 * magnitude;
      const max = Math.ceil((maxValue - 1e-9) / step) * step;
      const ticks = [];
      for (let value = 0; value <= max + step * 1e-6; value += step) {
        ticks.push(Number(value.toFixed(10)));
      }
      return { max, ticks };
    }

    function LineChart({ dates, series, locale, yUnit, formatY, thresholds = [], emptyText, ariaLabel }) {
      const [hover, setHover] = React.useState(null);
      const safeDates = Array.isArray(dates) ? dates : [];
      const safeSeries = Array.isArray(series) ? series : [];
      const usableSeries = safeSeries.filter((item) => Array.isArray(item.values) && item.values.some((value) => Number.isFinite(value)));
      const usableThresholds = (thresholds || []).filter((item) => Number.isFinite(item.value));
      const hasData = safeDates.length > 0 && usableSeries.length > 0;
      if (!hasData) {
        return h('div', { className: 'pond-chart-empty' }, emptyText || T(locale, '暂无图表数据', 'No chart data yet'));
      }

      const W = 820;
      const H = 260;
      const pad = { left: 54, right: 16, top: 16, bottom: 34 };
      const plotW = W - pad.left - pad.right;
      const plotH = H - pad.top - pad.bottom;
      const allValues = usableSeries.flatMap((item) => item.values).filter((value) => Number.isFinite(value));
      const maxValue = Math.max(...allValues, ...usableThresholds.map((item) => item.value), 0);
      const scale = niceScale(maxValue);
      const n = safeDates.length;
      const xAt = (index) => (n <= 1 ? pad.left + plotW / 2 : pad.left + (index / (n - 1)) * plotW);
      const yAt = (value) => pad.top + plotH - (Math.max(0, value) / scale.max) * plotH;
      const yFormat = formatY || ((value) => fmtNum(value, value >= 100 ? 0 : 2));
      const tickIndices = [];
      if (n <= 7) {
        for (let index = 0; index < n; index += 1) tickIndices.push(index);
      } else {
        const last = n - 1;
        for (let step = 0; step < 7; step += 1) {
          const index = Math.round((step * last) / 6);
          if (!tickIndices.includes(index)) tickIndices.push(index);
        }
      }

      function onMouseMove(event) {
        const rect = event.currentTarget.getBoundingClientRect();
        if (!rect.width || n === 0) return;
        const svgX = ((event.clientX - rect.left) / rect.width) * W;
        const clamped = Math.max(pad.left, Math.min(pad.left + plotW, svgX));
        const index = n <= 1 ? 0 : Math.round(((clamped - pad.left) / plotW) * (n - 1));
        setHover(Math.max(0, Math.min(n - 1, index)));
      }

      const hoverX = hover === null ? null : xAt(hover);
      const tooltip = hover === null ? null : h('div', {
        className: 'pond-chart-tooltip',
        style: {
          left: `${(hoverX / W) * 100}%`,
          transform: hoverX > W * 0.64 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)',
        },
      },
      h('div', { style: { fontWeight: 600, marginBottom: 3 } }, safeDates[hover]),
      usableSeries.map((item) => h('div', { key: item.key, className: 'pond-chart-tooltip-row' },
        h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 5, color: C.muted } },
          h('span', { className: 'pond-chart-swatch', style: { background: item.color } }),
          item.name),
        h('span', { style: { fontVariantNumeric: 'tabular-nums' } }, fmtNum(item.values[hover], 2)))));

      return h('div', null,
        h('div', { className: 'pond-chart-legend' },
          usableSeries.map((item) => h('span', { key: item.key, className: 'pond-chart-legend-item' },
            h('span', { className: 'pond-chart-swatch', style: { background: item.color } }),
            item.name))),
        h('div', { className: 'pond-chart-wrap' },
          h('svg', {
            viewBox: `0 0 ${W} ${H}`,
            className: 'pond-chart-svg',
            role: 'img',
            'aria-label': ariaLabel || T(locale, '折线图', 'Line chart'),
            onMouseMove,
            onMouseLeave: () => setHover(null),
          },
          h('title', null, ariaLabel || T(locale, '折线图', 'Line chart')),
          yUnit ? h('text', { x: pad.left, y: 11, fontSize: 10, fill: C.muted }, yUnit) : null,
          scale.ticks.map((tick) => {
            const y = yAt(tick);
            return h('g', { key: `y-${tick}` },
              h('line', { x1: pad.left, x2: W - pad.right, y1: y, y2: y, stroke: C.border1, strokeWidth: 1, vectorEffect: 'non-scaling-stroke' }),
              h('text', { x: pad.left - 8, y: y + 3.5, fontSize: 10.5, fill: C.muted, textAnchor: 'end' }, yFormat(tick)));
          }),
          tickIndices.map((index) => h('g', { key: `x-${index}` },
            h('line', {
              x1: xAt(index), x2: xAt(index), y1: pad.top, y2: pad.top + plotH,
              stroke: C.border1, strokeWidth: 1, strokeDasharray: '2 5', opacity: .55, vectorEffect: 'non-scaling-stroke',
            }),
            h('text', { x: xAt(index), y: H - 10, fontSize: 10.5, fill: C.muted, textAnchor: 'middle' }, fmtDateShort(safeDates[index])))),
          usableThresholds.map((item, index) => {
            if (item.value > scale.max) return null;
            const y = yAt(item.value);
            return h('g', { key: `threshold-${index}` },
              h('line', {
                x1: pad.left, x2: W - pad.right, y1: y, y2: y, stroke: item.color, strokeWidth: 1,
                strokeDasharray: '4 4', opacity: .75, vectorEffect: 'non-scaling-stroke',
              }),
              item.label ? h('text', {
                x: W - pad.right - 2, y: y - 4, fontSize: 10, fill: item.color, textAnchor: 'end',
              }, item.label) : null);
          }),
          usableSeries.map((item) => {
            const segments = [];
            let current = [];
            let previousIndex = null;
            safeDates.forEach((date, index) => {
              const value = item.values[index];
              if (!Number.isFinite(value)) return;
              if (previousIndex !== null) {
                const gap = dateGapDays(safeDates[previousIndex], date);
                if (gap !== null && gap > 14) {
                  if (current.length) segments.push(current);
                  current = [];
                }
              }
              current.push([xAt(index), yAt(value)]);
              previousIndex = index;
            });
            if (current.length) segments.push(current);
            const validPoints = segments.flat();
            const markerRadius = validPoints.length > 80 ? 1.5 : 2.1;
            return h('g', { key: item.key },
              segments.map((segment, segmentIndex) => (segment.length > 1 ? h('polyline', {
                key: segmentIndex,
                points: segment.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' '),
                fill: 'none', stroke: item.color, strokeWidth: 1.8,
                strokeLinejoin: 'round', strokeLinecap: 'round', vectorEffect: 'non-scaling-stroke',
              }) : null)),
              validPoints.map(([x, y], index) => h('circle', {
                key: index, cx: x, cy: y, r: markerRadius, fill: item.color, stroke: C.layer1, strokeWidth: 1,
              })));
          }),
          hoverX !== null ? h('g', null,
            h('line', {
              x1: hoverX, x2: hoverX, y1: pad.top, y2: pad.top + plotH,
              stroke: C.muted, strokeWidth: 1, opacity: .55, vectorEffect: 'non-scaling-stroke',
            }),
            usableSeries.map((item) => {
              const value = item.values[hover];
              if (!Number.isFinite(value)) return null;
              return h('circle', {
                key: item.key, cx: hoverX, cy: yAt(value), r: 3.4,
                fill: item.color, stroke: C.overlay, strokeWidth: 1.6,
              });
            })) : null),
          tooltip));
    }

    function KpiCard({ label, value, sub }) {
      return h('div', { className: 'pond-kpi' },
        h('p', { className: 'pond-kpi-label' }, label),
        h('p', { className: 'pond-kpi-value' }, value),
        sub ? h('p', { className: 'pond-kpi-sub' }, sub) : null);
    }

    function EmptyState({ title, description, action }) {
      return h('div', { className: 'pond-empty' },
        title ? h('div', { className: 'pond-empty-title' }, title) : null,
        description ? h('div', null, description) : null,
        action ? h('div', { style: { marginTop: 12 } }, action) : null);
    }

    function usePagedList(items, page, pageSize) {
      const pages = Math.max(1, Math.ceil(items.length / pageSize));
      const safePage = Math.max(1, Math.min(page, pages));
      const start = (safePage - 1) * pageSize;
      const rows = items.slice(start, start + pageSize);
      return { pages, safePage, start, rows };
    }

    function Pagination({ locale, page, pages, total, onPage }) {
      return h('div', { className: 'pond-pagination' },
        h('span', null, T(locale, `共 ${total} 条 · 第 ${page} / ${pages} 页`, `${total} records · page ${page} of ${pages}`)),
        h('div', { className: 'pond-page-actions' },
          h(Button, { size: 'sm', variant: 'ghost', icon: 'left', disabled: page <= 1, onClick: () => onPage(page - 1) }, T(locale, '上一页', 'Previous')),
          h(Button, { size: 'sm', variant: 'ghost', icon: 'right', disabled: page >= pages, onClick: () => onPage(page + 1) }, T(locale, '下一页', 'Next'))));
    }

    function OverviewTab({ workspace, analysis, locale, navigate, onAddPond }) {
      const [feedPondId, setFeedPondId] = useState('all');
      const [waterPondId, setWaterPondId] = useState('');
      const ponds = analysis.ponds;
      const summary = analysis.summary;
      const cultureDayItems = ponds.map((pond) => ({
        name: pond.name,
        days: Number.isFinite(pond.cultureDays) ? pond.cultureDays : null,
      }));
      const validCultureDays = cultureDayItems.map((item) => item.days).filter(Number.isFinite);
      const minCultureDays = validCultureDays.length ? Math.min(...validCultureDays) : null;
      const maxCultureDays = validCultureDays.length ? Math.max(...validCultureDays) : null;
      const cultureDayRange = minCultureDays === null
        ? '—'
        : minCultureDays === maxCultureDays
          ? T(locale, `${minCultureDays} 天`, `${minCultureDays} days`)
          : T(locale, `${minCultureDays}–${maxCultureDays} 天`, `${minCultureDays}–${maxCultureDays} days`);
      const cultureDayList = cultureDayItems.length
        ? cultureDayItems.map((item) => T(
          locale,
          `${item.name} ${item.days === null ? '—' : `${item.days} 天`}`,
          `${item.name} ${item.days === null ? '—' : `${item.days} days`}`,
        )).join(' · ')
        : T(locale, '暂无塘口', 'No ponds');

      const pondIndex = useMemo(() => new Map(ponds.map((pond, index) => [pond.id, index])), [ponds]);
      const colorFor = useCallback(
        (pondId) => POND_COLORS[(pondIndex.get(pondId) || 0) % POND_COLORS.length],
        [pondIndex],
      );
      const feedRows = workspace.data.feed;
      const feedPondIds = useMemo(
        () => (feedPondId === 'all' ? ponds.map((pond) => pond.id) : [feedPondId]),
        [feedPondId, ponds],
      );
      const feedDates = useMemo(() => {
        const ids = new Set(feedPondIds);
        return [...new Set(feedRows.filter((row) => ids.has(row.pondId)).map((row) => row.date))].sort();
      }, [feedPondIds, feedRows]);
      const feedSeries = useMemo(() => {
        const ids = new Set(feedPondIds);
        return ponds
          .filter((pond) => ids.has(pond.id))
          .map((pond) => {
            const byDate = new Map();
            for (const row of feedRows) {
              if (row.pondId === pond.id) byDate.set(row.date, (byDate.get(row.date) || 0) + (Number(row.totalJin) || 0));
            }
            return {
              key: pond.id,
              name: pond.name,
              color: colorFor(pond.id),
              values: feedDates.map((date) => (byDate.has(date) ? byDate.get(date) : null)),
            };
          });
      }, [colorFor, feedDates, feedPondIds, feedRows, ponds]);

      const defaultWaterPondId = useMemo(() => {
        const risky = ponds.find((pond) => pond.water.dangerSamples > 0);
        if (risky) return risky.id;
        const watching = ponds.find((pond) => pond.water.watchSamples > 0);
        if (watching) return watching.id;
        return ponds.find((pond) => pond.water.count > 0)?.id || '';
      }, [ponds]);
      const effectiveWaterPondId = ponds.some((pond) => pond.id === waterPondId) ? waterPondId : defaultWaterPondId;
      const waterPond = ponds.find((pond) => pond.id === effectiveWaterPondId) || null;
      const waterPondOptions = ponds.filter((pond) => pond.water.count > 0);
      const waterRows = useMemo(
        () => (waterPond ? workspace.data.water.filter((row) => row.pondId === waterPond.id) : []),
        [waterPond, workspace.data.water],
      );
      const waterDates = useMemo(() => [...new Set(waterRows.map((row) => row.date))].sort(), [waterRows]);
      const waterSeries = useMemo(() => {
        if (!waterPond || !waterDates.length) return [];
        const dailyMax = (field) => {
          const map = new Map();
          for (const row of waterRows) {
            const value = row[field];
            if (typeof value !== 'number' || !Number.isFinite(value)) continue;
            map.set(row.date, map.has(row.date) ? Math.max(map.get(row.date), value) : value);
          }
          return waterDates.map((date) => (map.has(date) ? map.get(date) : null));
        };
        return [
          { key: 'ammonia', name: T(locale, '氨氮', 'Ammonia'), color: C.error, values: dailyMax('ammonia') },
          { key: 'nitrite', name: T(locale, '亚盐', 'Nitrite'), color: C.warn, values: dailyMax('nitrite') },
        ];
      }, [locale, waterDates, waterPond, waterRows]);
      const thresholds = analysis.thresholds || {};
      const feedThresholds = [
        {
          value: thresholds.ammonia?.danger ?? 0.5,
          color: C.error,
          label: T(locale, `氨氮危险 ${fmtNum(thresholds.ammonia?.danger ?? 0.5, 2)}`, `Ammonia danger ${fmtNum(thresholds.ammonia?.danger ?? 0.5, 2)}`),
        },
        {
          value: thresholds.nitrite?.danger ?? 0.3,
          color: C.warn,
          label: T(locale, `亚盐危险 ${fmtNum(thresholds.nitrite?.danger ?? 0.3, 2)}`, `Nitrite danger ${fmtNum(thresholds.nitrite?.danger ?? 0.3, 2)}`),
        },
      ];
      if (!ponds.length) {
        return h('div', { className: 'pond-card' },
          h(EmptyState, {
            title: T(locale, '还没有塘口，先添加一口塘', 'No ponds yet; add one first'),
            description: T(locale, '直接添加塘口档案后，就可以在这里查看分析，并在「投喂记录」「水质记录」中手工录入数据。已有 .base 文件时，也可以在「导入 / 备份」中批量导入。', 'Add a pond profile to see its analysis here and enter feed and water records manually. If you already have a .base file, you can batch-import it under Import / backup.'),
            action: h('div', { className: 'pond-inline-actions', style: { justifyContent: 'center' } },
            h(Button, { variant: 'primary', icon: 'plus', onClick: onAddPond }, T(locale, '添加塘口', 'Add pond')),
              h(Button, { icon: 'upload', onClick: () => navigate('import') }, T(locale, '导入已有文件（备用）', 'Import existing file (backup)'))),
          }));
      }

      return h(React.Fragment, null,
        h('div', { className: 'pond-kpis' },
          h(KpiCard, {
            label: T(locale, '塘口 / 水面', 'Ponds / area'),
            value: T(locale, `${summary.pondCount} 口`, `${summary.pondCount} ponds`),
            sub: T(locale, `${fmtNum(summary.totalAreaMu, 2)} 亩 · 亩均密度 ${fmtNum(summary.stockingDensityPerMu, 2)} 万尾/亩`, `${fmtNum(summary.totalAreaMu, 2)} mu · density per mu ${fmtNum(summary.stockingDensityPerMu, 2)} ×10k/mu`),
          }),
          h(KpiCard, {
            label: T(locale, '放养总量', 'Stocking'),
            value: T(locale, `${fmtNum(summary.totalStockingWan, 2)} 万尾`, `${fmtNum(summary.totalStockingWan, 2)} ×10k`),
            sub: T(locale, `白虾 ${fmtNum(summary.totalWhiteWan, 2)} · 沼虾 ${fmtNum(summary.totalMacroWan, 2)} 万尾`, `White ${fmtNum(summary.totalWhiteWan, 2)} · Macro ${fmtNum(summary.totalMacroWan, 2)} ×10k`),
          }),
          h(KpiCard, {
            label: T(locale, '累计投喂', 'Total feed'),
            value: T(locale, `${fmtNum(summary.totalFeedJin, 1)} 斤`, `${fmtNum(summary.totalFeedJin, 1)} jin`),
            sub: T(locale, `${summary.totalFeedPositiveDays} 塘·天 · 日均 ${fmtNum(summary.avgDailyFeedJin, 2)} 斤`, `${summary.totalFeedPositiveDays} pond-days · avg ${fmtNum(summary.avgDailyFeedJin, 2)} jin`),
          }),
          h(KpiCard, {
            label: T(locale, '养殖天数', 'Culture days'),
            value: cultureDayRange,
            sub: T(locale, `截至今日 · ${cultureDayList}`, `As of today · ${cultureDayList}`),
          })),

        h('div', { className: 'pond-chart-grid' },
          h('section', { className: 'pond-card' },
            h('div', { className: 'pond-card-head' },
              h('div', null,
                h('h2', { className: 'pond-card-title' }, T(locale, '日投喂量走势', 'Daily feed trend')),
                h('p', { className: 'pond-card-desc' }, T(locale, '单位：斤/天。没有记录的日期不绘制数据点；超过 14 天的断档会断开折线。', 'Unit: jin/day. Dates without records have no marker; gaps longer than 14 days break the line.'))),
              h('div', { className: 'pond-card-tools' },
                h('select', {
                  className: 'pond-select pond-select-inline',
                  value: feedPondId,
                  'aria-label': T(locale, '选择投喂走势塘口', 'Choose pond for feed trend'),
                  onChange: (event) => setFeedPondId(event.target.value),
                },
                h('option', { value: 'all' }, T(locale, '全部塘口', 'All ponds')),
                ponds.map((pond) => h('option', { key: pond.id, value: pond.id }, pond.name))))),
            h(LineChart, {
              dates: feedDates,
              series: feedSeries,
              locale,
              yUnit: T(locale, '斤/天', 'jin/day'),
              formatY: (value) => fmtNum(value, value >= 100 ? 0 : 1),
              emptyText: T(locale, '暂无投喂数据', 'No feed data yet'),
              ariaLabel: T(locale, '日投喂量走势图', 'Daily feed trend chart'),
            })),
          h('section', { className: 'pond-card' },
            h('div', { className: 'pond-card-head' },
              h('div', null,
                h('h2', { className: 'pond-card-title' }, T(locale, '氨氮与亚盐趋势', 'Ammonia and nitrite trend')),
                h('p', { className: 'pond-card-desc' }, T(locale, `单位：mg/L。同一天多次检测时取最大值。虚线为危险线：氨氮 ${fmtNum(thresholds.ammonia?.danger ?? 0.5, 2)}、亚盐 ${fmtNum(thresholds.nitrite?.danger ?? 0.3, 2)}；预警参考线：氨氮 ${fmtNum(thresholds.ammonia?.warn ?? 0.2, 2)}、亚盐 ${fmtNum(thresholds.nitrite?.warn ?? 0.1, 2)}。`, `Unit: mg/L; daily maximum when sampled more than once. Dashed lines are danger thresholds: ammonia ${fmtNum(thresholds.ammonia?.danger ?? 0.5, 2)}, nitrite ${fmtNum(thresholds.nitrite?.danger ?? 0.3, 2)}; watch references: ammonia ${fmtNum(thresholds.ammonia?.warn ?? 0.2, 2)}, nitrite ${fmtNum(thresholds.nitrite?.warn ?? 0.1, 2)}.`))),
              h('div', { className: 'pond-card-tools' },
                h('select', {
                  className: 'pond-select pond-select-inline',
                  value: effectiveWaterPondId,
                  disabled: !waterPondOptions.length,
                  'aria-label': T(locale, '选择水质趋势塘口', 'Choose pond for water trend'),
                  onChange: (event) => setWaterPondId(event.target.value),
                },
                waterPondOptions.length
                  ? waterPondOptions.map((pond) => h('option', { key: pond.id, value: pond.id }, pond.name))
                  : h('option', { value: '' }, T(locale, '暂无水质记录', 'No water records'))))),
            h(LineChart, {
              dates: waterDates,
              series: waterSeries,
              locale,
              thresholds: waterPond ? feedThresholds : [],
              yUnit: T(locale, 'mg/L', 'mg/L'),
              formatY: (value) => fmtNum(value, value >= 10 ? 0 : 2),
              emptyText: T(locale, '当前塘口暂无水质记录', 'No water records for this pond'),
              ariaLabel: T(locale, '氨氮与亚盐趋势图', 'Ammonia and nitrite trend chart'),
            }))),

        h('section', { className: 'pond-card' },
          h('div', { className: 'pond-card-head' },
            h('div', null,
              h('h2', { className: 'pond-card-title' }, T(locale, '塘口对比', 'Pond comparison')),
              h('p', { className: 'pond-card-desc' }, T(locale, '投喂合计按四餐求和；放苗密度为全塘合计（白虾/沼虾模式取放苗密度，沼虾套白虾取白虾密度 + 沼虾密度）；养殖天数从放苗日期算到今天（放苗当天为第 1 天）。', 'Feed is the sum of four meals; stocking density is the whole-pond total (the mode density for single-species ponds, and white + macro density for polyculture); culture days are counted from the stocking date to today (stocking day is day 1).'))),
            h('div', { className: 'pond-card-tools' },
              h(Button, { size: 'sm', variant: 'ghost', onClick: () => navigate('feed') }, T(locale, '投喂记录', 'Feed records')),
              h(Button, { size: 'sm', variant: 'ghost', onClick: () => navigate('water') }, T(locale, '水质记录', 'Water records')),
              h(Button, { size: 'sm', variant: 'ghost', onClick: () => navigate('ponds') }, T(locale, '塘口档案', 'Pond profiles')))),
          h('div', { className: 'pond-table-wrap' },
            h('table', { className: 'pond-table' },
              h('thead', null, h('tr', null,
                h('th', { scope: 'col' }, T(locale, '塘口', 'Pond')),
                h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '面积(亩)', 'Area (mu)')),
                h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '放苗密度', 'Stocking density')),
                h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '养殖天数', 'Culture days')),
                h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '累计投喂(斤)', 'Total feed (jin)')))),
              h('tbody', null, ponds.map((pond) => h('tr', { key: pond.id },
                h('td', { className: 'pond-nowrap', style: { fontWeight: 600 } }, pond.name),
                h('td', { className: 'pond-table-num' }, fmtNum(pond.areaMu, 2)),
                h('td', { className: 'pond-table-num' }, fmtNum(pondComparisonDensity(pond), 2)),
                h('td', { className: 'pond-table-num' }, pond.cultureDays !== null && pond.cultureDays !== undefined ? String(pond.cultureDays) : '—'),
                h('td', { className: 'pond-table-num' }, fmtNum(pond.feed.totalJin, 1)))))))),

        h('div', { className: 'pond-small pond-muted' },
          T(locale,
            `数据来源：${workspace.source?.baseName || '—'}${workspace.source?.fileName ? `（${workspace.source.fileName}）` : ''} · 最近导入 ${formatDateTime(workspace.source?.importedAt, locale)}`,
            `Source: ${workspace.source?.baseName || '—'}${workspace.source?.fileName ? ` (${workspace.source.fileName})` : ''} · last import ${formatDateTime(workspace.source?.importedAt, locale)}`)));
    }

    const insightDockPositions = new Map();

    function InsightsDock({ insights, locale, farmId }) {
      const [expanded, setExpanded] = useState(false);
      const [position, setPosition] = useState(() => (farmId && insightDockPositions.get(farmId)) || null);
      const [dragging, setDragging] = useState(false);
      const shellRef = useRef(null);
      const dockRef = useRef(null);
      const dragRef = useRef(null);
      const movedRef = useRef(false);
      const items = Array.isArray(insights) ? insights : [];
      const severityCounts = ['P0', 'P1', 'P2', 'P3']
        .map((severity) => [severity, items.filter((item) => item.severity === severity).length])
        .filter(([, count]) => count > 0);
      const topInsight = items[0] || null;

      function clampDock(left, top) {
        const dock = dockRef.current;
        const root = dock && dock.closest ? dock.closest('.pond-root') : null;
        if (!dock || !root) return { left, top };
        const margin = 8;
        const maxLeft = Math.max(margin, root.clientWidth - dock.offsetWidth - margin);
        const maxTop = Math.max(margin, root.clientHeight - dock.offsetHeight - margin);
        return {
          left: Math.min(Math.max(left, margin), maxLeft),
          top: Math.min(Math.max(top, margin), maxTop),
        };
      }

      function startDrag(event) {
        if (event.button !== undefined && event.button !== 0) return;
        if (dragRef.current) return;
        const target = event.target;
        if (target && target.closest && target.closest('button, a, input, textarea, select, [role="region"]')) return;
        const dock = dockRef.current;
        const root = dock && dock.closest ? dock.closest('.pond-root') : null;
        if (!dock || !root) return;
        const rootRect = root.getBoundingClientRect();
        const dockRect = dock.getBoundingClientRect();
        dragRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          startLeft: dockRect.left - rootRect.left,
          startTop: dockRect.top - rootRect.top,
          left: dockRect.left - rootRect.left,
          top: dockRect.top - rootRect.top,
        };
        movedRef.current = false;
        setDragging(true);
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Pointer capture is best-effort; dragging still works with the pointer over the panel.
        }
      }

      function moveDrag(event) {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!movedRef.current && Math.hypot(dx, dy) >= 4) movedRef.current = true;
        if (!movedRef.current) return;
        event.preventDefault();
        const next = clampDock(drag.startLeft + dx, drag.startTop + dy);
        drag.left = next.left;
        drag.top = next.top;
        const dock = dockRef.current;
        if (dock) {
          dock.style.left = `${next.left}px`;
          dock.style.top = `${next.top}px`;
          dock.style.right = 'auto';
          dock.style.bottom = 'auto';
        }
      }

      function rememberPosition(next) {
        setPosition(next);
        if (farmId) insightDockPositions.set(farmId, next);
      }

      function endDrag(event) {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        try {
          event.currentTarget.releasePointerCapture(event.pointerId);
        } catch {
          // Ignore a capture that was already released.
        }
        dragRef.current = null;
        setDragging(false);
        if (movedRef.current) rememberPosition({ left: drag.left, top: drag.top });
      }

      function handleLostPointerCapture() {
        const drag = dragRef.current;
        if (!drag) return;
        dragRef.current = null;
        setDragging(false);
        if (movedRef.current) rememberPosition({ left: drag.left, top: drag.top });
      }

      useEffect(() => {
        setPosition((farmId && insightDockPositions.get(farmId)) || null);
      }, [farmId]);

      useEffect(() => {
        if (!items.length && expanded) setExpanded(false);
      }, [items.length, expanded]);

      useEffect(() => {
        const shell = shellRef.current;
        const root = shell && shell.closest ? shell.closest('.pond-root') : null;
        if (!shell || !root) return undefined;
        const clampCurrent = () => {
          setPosition((previous) => {
            if (!previous) return previous;
            const next = clampDock(previous.left, previous.top);
            return next.left === previous.left && next.top === previous.top ? previous : next;
          });
        };
        const updateHeight = () => {
          root.style.setProperty('--pond-insight-dock-height', `${Math.ceil(shell.getBoundingClientRect().height)}px`);
          clampCurrent();
        };
        updateHeight();
        const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateHeight) : null;
        if (observer) observer.observe(shell);
        if (typeof window !== 'undefined') window.addEventListener('resize', updateHeight);
        return () => {
          if (observer) observer.disconnect();
          if (typeof window !== 'undefined') window.removeEventListener('resize', updateHeight);
          root.style.removeProperty('--pond-insight-dock-height');
        };
      }, [expanded, items.length, farmId]);

      const dockPosition = dragging && dragRef.current
        ? { left: dragRef.current.left, top: dragRef.current.top }
        : position;
      const dockStyle = dockPosition
        ? { left: dockPosition.left, top: dockPosition.top, right: 'auto', bottom: 'auto' }
        : undefined;
      return h('div', {
        ref: dockRef,
        className: 'pond-insight-dock',
        'data-dragging': dragging ? 'true' : 'false',
        style: dockStyle,
      },
      h('section', {
        ref: shellRef,
        className: 'pond-insight-dock-shell',
        'data-expanded': expanded ? 'true' : 'false',
        'aria-label': T(locale, '智能洞察', 'Insights'),
        onPointerDown: startDrag,
        onPointerMove: moveDrag,
        onPointerUp: endDrag,
        onPointerCancel: endDrag,
        onLostPointerCapture: handleLostPointerCapture,
        onDragStart: (event) => event.preventDefault(),
      },
      h('div', { className: 'pond-insight-dock-head' },
        h('div', {
          className: 'pond-insight-dock-title-wrap',
          title: T(locale, '按住拖动可移动位置', 'Drag to move'),
        },
        h(Icon, { name: 'grip', size: 14 }),
        h(Icon, { name: 'spark', size: 15 }),
        h('h2', { className: 'pond-insight-dock-title' }, T(locale, '智能洞察', 'Insights')),
        h('span', { className: 'pond-insight-dock-count' }, T(locale, `共 ${items.length} 条`, `${items.length} findings`))),
        items.length
          ? h('div', { className: 'pond-insight-dock-controls' },
            h(Button, {
              size: 'sm', variant: 'ghost', 'aria-expanded': expanded,
              'aria-controls': expanded ? 'pond-insight-dock-list' : undefined,
              onClick: () => setExpanded((value) => !value),
            }, expanded ? T(locale, '收起', 'Hide') : T(locale, '展开', 'Show')))
          : null),
      items.length
        ? (expanded
          ? h('div', {
            id: 'pond-insight-dock-list',
            className: 'pond-insight-dock-list',
            role: 'region',
            'aria-label': T(locale, '全部智能洞察', 'All insights'),
            tabIndex: 0,
          },
            h('div', { className: 'pond-insights' }, items.map((insight, index) => h('div', {
              key: `${insight.code}-${insight.pondId || 'global'}-${index}`,
              className: 'pond-insight',
              'data-tone': insight.tone || 'info',
            },
            h('span', { className: 'pond-severity', 'data-severity': insight.severity }, insight.severity),
            h('div', { className: 'pond-insight-body' },
              h('p', { className: 'pond-insight-title' }, insight.title),
              h('p', { className: 'pond-insight-detail' }, insight.detail))))))
          : h('div', { className: 'pond-insight-dock-summary' },
            severityCounts.length
              ? h('div', { className: 'pond-insight-dock-badges' },
                severityCounts.map(([severity, count]) => h('span', {
                  key: severity,
                  className: 'pond-insight-dock-badge',
                  'data-severity': severity,
                }, `${severity} × ${count}`)))
              : null,
            topInsight
              ? h('p', { className: 'pond-insight-dock-top' },
                h('span', { className: 'pond-severity', 'data-severity': topInsight.severity }, topInsight.severity),
                h('span', { className: 'pond-insight-dock-top-text' }, topInsight.title))
              : null))
        : h('div', { className: 'pond-insight-dock-empty' },
          T(locale, '当前没有触发的风险洞察，继续记录投喂与水质数据。', 'No findings triggered; keep recording feed and water samples.'))));
    }

    function FeedFormModal({ record, ponds, farmId, locale, onClose, onSaved, notify }) {
      const isEdit = Boolean(record.id);
      const [pondId, setPondId] = useState(record.pondId || ponds[0]?.id || '');
      const [date, setDate] = useState(record.date || localDateString());
      const [meals, setMeals] = useState([0, 1, 2, 3].map((index) =>
        record.meals && record.meals[index] !== null && record.meals[index] !== undefined ? String(record.meals[index]) : ''));
      const [operation, setOperation] = useState(record.operation || '');
      const [note, setNote] = useState(record.note || '');
      const [brandsText, setBrandsText] = useState(record.brands
        ? feedBrandsEntries(record.brands).map(([name, amount]) => `${name}=${amount}`).join(', ')
        : '');
      const [saving, setSaving] = useState(false);
      const [error, setError] = useState('');
      const selectedPond = ponds.find((pond) => pond.id === pondId) || null;
      const cultureDay = cultureDayFromStocking(selectedPond?.stockingDate, date);
      const totalPreview = meals.reduce((sum, value) => {
        if (String(value).trim() === '') return sum;
        const number = Number(value);
        return Number.isFinite(number) ? sum + number : sum;
      }, 0);

      function setMeal(index, value) {
        setMeals((previous) => previous.map((item, itemIndex) => (itemIndex === index ? value : item)));
      }

      async function submit(event) {
        event.preventDefault();
        if (saving) return;
        setSaving(true);
        setError('');
        try {
          if (!pondId) throw new Error(T(locale, '请选择塘口', 'Choose a pond'));
          if (!date) throw new Error(T(locale, '请选择投喂日期', 'Choose a feed date'));
          const parsedMeals = meals.map((value, index) =>
            numberFromField(value, T(locale, `第${index + 1}餐`, `Meal ${index + 1}`), { min: 0, max: 1e7, locale }));
          const parsedBrands = parseBrandsText(brandsText, locale);
          if (!parsedBrands.ok) throw new Error(parsedBrands.error);
          const payload = {
            ...(isEdit ? { id: record.id } : {}),
            farmId,
            pondId,
            date,
            meals: parsedMeals,
            operation: operation.trim(),
            note: note.trim(),
            brands: parsedBrands.brands,
          };
          const data = await api('save_feed', payload, locale);
          notify(T(locale, '投喂记录已保存', 'Feed record saved'), 'success');
          onSaved(data);
          onClose();
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setSaving(false);
        }
      }

      return h(ModalShell, { title: isEdit ? T(locale, '编辑投喂记录', 'Edit feed record') : T(locale, '新增投喂记录', 'Add feed record'), onClose: saving ? () => {} : onClose },
        h('form', { className: 'pond-modal-body', onSubmit: submit, noValidate: true },
          h('div', { className: 'pond-form-grid' },
            h(Field, { label: T(locale, '塘口', 'Pond') },
              h('select', { className: 'pond-select', value: pondId, 'data-autofocus': true, onChange: (event) => setPondId(event.target.value) },
                ponds.map((pond) => h('option', { key: pond.id, value: pond.id }, pond.name)))),
            h(Field, { label: T(locale, '投喂日期', 'Feed date') },
              h('input', { className: 'pond-input', type: 'date', value: date, onChange: (event) => setDate(event.target.value) }))),
          h('div', { className: 'pond-form-grid' },
            h(Field, {
              label: T(locale, '养殖天数（自动）', 'Culture day (auto)'),
              hint: selectedPond?.stockingDate
                ? T(locale, '从放苗日期算起，放苗当天为第 1 天', 'Counted from the stocking date; stocking day is day 1')
                : T(locale, '请先在塘口档案填写放苗日期', 'Add a stocking date in the pond profile first'),
            },
            h('input', { className: 'pond-input', readOnly: true, tabIndex: -1, value: cultureDay === null ? '—' : String(cultureDay) })),
            h(Field, { label: T(locale, '日投喂量合计（自动）', 'Total feed (auto)') },
              h('input', { className: 'pond-input', readOnly: true, tabIndex: -1, value: fmtNum(totalPreview, 2) }))),
          h('div', null,
            h('div', { className: 'pond-field-label', style: { marginBottom: 6 } }, T(locale, '四餐投喂量（斤）', 'Four meals (jin)')),
            h('div', { className: 'pond-form-grid-4' },
              meals.map((value, index) => h(Field, { key: index, label: T(locale, `第${index + 1}餐`, `Meal ${index + 1}`) },
                h('input', {
                  className: 'pond-input', type: 'number', min: 0, step: 'any', value, placeholder: '—',
                  onChange: (event) => setMeal(index, event.target.value),
                }))))),
          h('div', { className: 'pond-form-grid' },
            h(Field, { label: T(locale, '操作 / 用药', 'Actions / treatments') },
              h('textarea', {
                className: 'pond-textarea', value: operation, rows: 2, maxLength: 4000,
                placeholder: T(locale, '例如：抓白虾、底改、增氧、解毒…', 'e.g. harvest, pond treatment, aeration…'),
                onChange: (event) => setOperation(event.target.value),
              })),
            h(Field, { label: T(locale, '养殖情况 / 备注', 'Notes') },
              h('textarea', {
                className: 'pond-textarea', value: note, rows: 2, maxLength: 4000,
                placeholder: T(locale, '例如：水色、摄食、天气…', 'e.g. water color, appetite, weather…'),
                onChange: (event) => setNote(event.target.value),
              }))),
          h(Field, {
            label: T(locale, '品牌 / 料号用量', 'Brands and amounts'),
            hint: T(locale, '格式：品牌=数量，用逗号分隔，如 1P#=20, 转肝健06=2。留空表示无品牌记录。', 'Format: brand=amount separated by commas, e.g. 1P#=20, 转肝健06=2. Leave blank for none.'),
          },
          h('input', {
            className: 'pond-input', type: 'text', value: brandsText, maxLength: 2000,
            placeholder: T(locale, '例如：1P#=20, 转肝健06=2', 'e.g. 1P#=20, 转肝健06=2'),
            onChange: (event) => setBrandsText(event.target.value),
          })),
          error ? h('div', { className: 'pond-form-error', role: 'alert' }, error) : null,
          h('div', { className: 'pond-modal-foot' },
            h(Button, { disabled: saving, onClick: onClose }, T(locale, '取消', 'Cancel')),
            h('button', { type: 'submit', className: 'pond-btn pond-btn-primary', disabled: saving },
              saving ? T(locale, '保存中…', 'Saving…') : T(locale, '保存', 'Save')))));
    }

    function FeedTab({ workspace, analysis, farmId, locale, notify, onChanged, askConfirm, initialPondId, navigate, onAddPond }) {
      const ponds = workspace.data.ponds;
      const [pondFilter, setPondFilter] = useState(initialPondId || 'all');
      const [start, setStart] = useState('');
      const [end, setEnd] = useState('');
      const [query, setQuery] = useState('');
      const [page, setPage] = useState(1);
      const [formRecord, setFormRecord] = useState(null);
      const pondMap = useMemo(() => new Map(ponds.map((pond) => [pond.id, pond.name])), [ponds]);
      const pageSize = 20;

      useEffect(() => { setPage(1); }, [pondFilter, start, end, query]);
      const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return workspace.data.feed
          .filter((row) => {
            if (pondFilter !== 'all' && row.pondId !== pondFilter) return false;
            if (start && row.date < start) return false;
            if (end && row.date > end) return false;
            if (needle) {
              const haystack = [
                row.date,
                pondMap.get(row.pondId) || '',
                row.operation || '',
                row.note || '',
                ...feedBrandsEntries(row.brands).flat(),
              ].join(' ').toLowerCase();
              if (!haystack.includes(needle)) return false;
            }
            return true;
          })
          .sort((a, b) => b.date.localeCompare(a.date)
            || (pondMap.get(a.pondId) || '').localeCompare(pondMap.get(b.pondId) || '', 'zh-Hans-CN', { numeric: true }));
      }, [end, pondFilter, pondMap, query, start, workspace.data.feed]);
      const { pages, safePage, rows } = usePagedList(filtered, page, pageSize);
      useEffect(() => { if (page > pages) setPage(pages); }, [page, pages]);
      const filtersActive = pondFilter !== 'all' || Boolean(start) || Boolean(end) || Boolean(query);

      function resetFilters() {
        setPondFilter('all');
        setStart('');
        setEnd('');
        setQuery('');
      }

      function openNew() {
        setFormRecord({
          pondId: pondFilter !== 'all' ? pondFilter : ponds[0]?.id || '',
          date: localDateString(),
        });
      }

      function removeRecord(row) {
        askConfirm({
          title: T(locale, '删除投喂记录', 'Delete feed record'),
          message: T(locale,
            `确定删除 ${pondMap.get(row.pondId) || ''} ${row.date} 的投喂记录（${fmtNum(row.totalJin, 2)} 斤）吗？删除后无法恢复。`,
            `Delete the feed record for ${pondMap.get(row.pondId) || ''} on ${row.date} (${fmtNum(row.totalJin, 2)} jin)? This cannot be undone.`),
          confirmLabel: T(locale, '删除', 'Delete'),
          tone: 'danger',
          onConfirm: async () => {
            const data = await api('delete_feed', { id: row.id, farmId, confirm: true }, locale);
            notify(T(locale, '投喂记录已删除', 'Feed record deleted'), 'success');
            onChanged(data);
          },
        });
      }

      return h('section', { className: 'pond-card' },
        h('div', { className: 'pond-card-head' },
          h('div', null,
            h('h2', { className: 'pond-card-title' }, T(locale, '投喂记录', 'Feed records')),
            h('p', { className: 'pond-card-desc' }, T(locale, '按餐记录投喂量、操作与品牌；合计自动等于四餐之和。', 'Record meals, actions and brands; the total is the sum of the four meals.'))),
          h('div', { className: 'pond-card-tools' },
            h(Button, { variant: 'primary', icon: 'plus', onClick: openNew, disabled: !ponds.length }, T(locale, '新增投喂', 'Add feed')))),
        h('div', { className: 'pond-toolbar' },
          h(Field, { label: T(locale, '塘口', 'Pond') },
            h('select', { className: 'pond-select', value: pondFilter, onChange: (event) => setPondFilter(event.target.value) },
              h('option', { value: 'all' }, T(locale, '全部塘口', 'All ponds')),
              ponds.map((pond) => h('option', { key: pond.id, value: pond.id }, pond.name)))),
          h(Field, { label: T(locale, '开始日期', 'From') },
            h('input', { className: 'pond-input', type: 'date', value: start, onChange: (event) => setStart(event.target.value) })),
          h(Field, { label: T(locale, '结束日期', 'To') },
            h('input', { className: 'pond-input', type: 'date', value: end, onChange: (event) => setEnd(event.target.value) })),
          h(Field, { label: T(locale, '搜索', 'Search'), className: 'pond-search' },
            h('input', {
              className: 'pond-input', type: 'search', value: query,
              placeholder: T(locale, '搜索操作、备注或品牌…', 'Search actions, notes or brands…'),
              onChange: (event) => setQuery(event.target.value),
            })),
          filtersActive
            ? h(Button, { variant: 'ghost', size: 'sm', onClick: resetFilters }, T(locale, '重置筛选', 'Reset filters'))
            : null),
        ponds.length === 0
          ? h(EmptyState, {
            title: T(locale, '还没有塘口', 'No ponds yet'),
            description: T(locale, '请先在养殖场里添加塘口，然后再记录投喂；已有 .base 文件时可在「导入 / 备份」中批量导入。', 'Add a pond in this farm before recording feed; if you already have a .base file, import it under Import / backup.'),
            action: h('div', { className: 'pond-inline-actions', style: { justifyContent: 'center' } },
              h(Button, { variant: 'primary', icon: 'plus', onClick: onAddPond }, T(locale, '添加塘口', 'Add pond')),
            h(Button, { onClick: () => navigate('import') }, T(locale, '导入 / 备份（备用）', 'Import / backup'))),
          })
          : !workspace.data.feed.length
            ? h(EmptyState, {
            title: T(locale, '还没有投喂记录', 'No feed records yet'),
            description: T(locale, '点击“新增投喂”直接开始记录；已有 .base 文件时也可使用导入作为备用。', 'Click Add feed to start recording directly; importing a .base file remains available as a fallback.'),
            action: h(Button, { variant: 'primary', icon: 'plus', onClick: openNew, disabled: !ponds.length }, T(locale, '新增投喂', 'Add feed')),
          })
            : filtered.length === 0
              ? h(EmptyState, {
              title: T(locale, '没有匹配的投喂记录', 'No matching feed records'),
              description: T(locale, '调整筛选条件或搜索关键词后再试。', 'Adjust the filters or search term and try again.'),
              action: filtersActive ? h(Button, { onClick: resetFilters }, T(locale, '重置筛选', 'Reset filters')) : null,
            })
              : h(React.Fragment, null,
              h('div', { className: 'pond-table-wrap' },
                h('table', { className: 'pond-table' },
                  h('thead', null, h('tr', null,
                    h('th', { scope: 'col' }, T(locale, '日期', 'Date')),
                    h('th', { scope: 'col' }, T(locale, '塘口', 'Pond')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '第1餐', 'Meal 1')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '第2餐', 'Meal 2')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '第3餐', 'Meal 3')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '第4餐', 'Meal 4')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '合计(斤)', 'Total (jin)')),
                    h('th', { scope: 'col' }, T(locale, '品牌 / 料号', 'Brands')),
                    h('th', { scope: 'col' }, T(locale, '操作 / 备注', 'Actions / notes')),
                    h('th', { scope: 'col', className: 'pond-table-actions' }, T(locale, '操作', 'Actions')))),
                  h('tbody', null, rows.map((row) => {
                    const noteText = [row.operation, row.note].filter(Boolean).join(' · ') || '—';
                    const brandsText = formatBrands(row.brands) || '—';
                    return h('tr', { key: row.id },
                      h('td', { className: 'pond-nowrap' },
                        h('div', null, row.date),
                        h('div', { className: 'pond-small pond-muted' }, row.day !== null && row.day !== undefined ? T(locale, `第 ${row.day} 天`, `Day ${row.day}`) : '—')),
                      h('td', { className: 'pond-nowrap' }, pondMap.get(row.pondId) || '—'),
                      [0, 1, 2, 3].map((index) => h('td', { key: index, className: 'pond-table-num' },
                        row.meals?.[index] !== null && row.meals?.[index] !== undefined ? fmtNum(row.meals[index], 2) : '—')),
                      h('td', { className: 'pond-table-num', style: { fontWeight: 600 } }, fmtNum(row.totalJin, 2)),
                      h('td', { className: 'pond-cell-clip pond-small', title: brandsText }, brandsText),
                      h('td', { className: 'pond-cell-clip pond-small', title: noteText }, noteText),
                      h('td', { className: 'pond-table-actions' },
                        h(Button, { size: 'sm', variant: 'ghost', icon: 'edit', onClick: () => setFormRecord(row), title: T(locale, '编辑', 'Edit') }, T(locale, '编辑', 'Edit')),
                        h(Button, { size: 'sm', variant: 'ghost', icon: 'trash', onClick: () => removeRecord(row), title: T(locale, '删除', 'Delete') }, T(locale, '删除', 'Delete'))));
                  })))),
              h(Pagination, { locale, page: safePage, pages, total: filtered.length, onPage: setPage })),
        formRecord ? h(FeedFormModal, {
          record: formRecord,
          ponds,
          farmId,
          locale,
          notify,
          onClose: () => setFormRecord(null),
          onSaved: onChanged,
        }) : null);
    }

    const WATER_METRIC_FIELDS = [
      { key: 'ph', zh: 'pH', en: 'pH', max: 14, step: '0.01' },
      { key: 'ammonia', zh: '氨氮 (mg/L)', en: 'Ammonia (mg/L)', max: 10000, step: '0.01' },
      { key: 'nitrite', zh: '亚盐 (mg/L)', en: 'Nitrite (mg/L)', max: 10000, step: '0.01' },
      { key: 'alkalinity', zh: '总碱 (mg/L)', en: 'Alkalinity (mg/L)', max: 10000, step: '1' },
      { key: 'hardness', zh: '总硬 (mg/L)', en: 'Hardness (mg/L)', max: 10000, step: '1' },
      { key: 'calcium', zh: '钙 (mg/L)', en: 'Calcium (mg/L)', max: 10000, step: '1' },
      { key: 'magnesium', zh: '镁 (mg/L)', en: 'Magnesium (mg/L)', max: 10000, step: '1' },
    ];

    function WaterFormModal({ record, ponds, farmId, locale, onClose, onSaved, notify }) {
      const isEdit = Boolean(record.id);
      const [pondId, setPondId] = useState(record.pondId || ponds[0]?.id || '');
      const [date, setDate] = useState(record.date || localDateString());
      const [time, setTime] = useState(record.time || '');
      const [values, setValues] = useState(() => {
        const initial = {};
        for (const field of WATER_METRIC_FIELDS) {
          initial[field.key] = record[field.key] !== null && record[field.key] !== undefined ? String(record[field.key]) : '';
        }
        return initial;
      });
      const [saving, setSaving] = useState(false);
      const [error, setError] = useState('');

      function setValue(key, value) {
        setValues((previous) => ({ ...previous, [key]: value }));
      }

      async function submit(event) {
        event.preventDefault();
        if (saving) return;
        setSaving(true);
        setError('');
        try {
          if (!pondId) throw new Error(T(locale, '请选择塘口', 'Choose a pond'));
          if (!date) throw new Error(T(locale, '请选择检测日期', 'Choose a sample date'));
          const metrics = {};
          for (const field of WATER_METRIC_FIELDS) {
            metrics[field.key] = numberFromField(values[field.key], T(locale, field.zh, field.en), { min: 0, max: field.max, locale });
          }
          if (Object.values(metrics).every((value) => value === null)) {
            throw new Error(T(locale, '至少填写一项水质指标', 'Enter at least one water indicator'));
          }
          const payload = { ...(isEdit ? { id: record.id } : {}), farmId, pondId, date, time: time.trim(), ...metrics };
          const data = await api('save_water', payload, locale);
          notify(T(locale, '水质记录已保存', 'Water record saved'), 'success');
          onSaved(data);
          onClose();
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setSaving(false);
        }
      }

      return h(ModalShell, { title: isEdit ? T(locale, '编辑水质记录', 'Edit water record') : T(locale, '新增水质记录', 'Add water record'), onClose: saving ? () => {} : onClose },
        h('form', { className: 'pond-modal-body', onSubmit: submit, noValidate: true },
          h('div', { className: 'pond-form-grid-3' },
            h(Field, { label: T(locale, '塘口', 'Pond') },
              h('select', { className: 'pond-select', value: pondId, 'data-autofocus': true, onChange: (event) => setPondId(event.target.value) },
                ponds.map((pond) => h('option', { key: pond.id, value: pond.id }, pond.name)))),
            h(Field, { label: T(locale, '检测日期', 'Sample date') },
              h('input', { className: 'pond-input', type: 'date', value: date, onChange: (event) => setDate(event.target.value) })),
            h(Field, { label: T(locale, '检测时间', 'Sample time'), hint: T(locale, '如 早上8:00 / 下午17:00', 'e.g. 8:00 AM / 5:00 PM') },
              h('input', { className: 'pond-input', type: 'text', value: time, maxLength: 40, placeholder: T(locale, '早上8:00', '08:00'), onChange: (event) => setTime(event.target.value) }))),
          h('div', null,
            h('div', { className: 'pond-field-label', style: { marginBottom: 6 } }, T(locale, '水质指标（至少填写一项，未检测可留空）', 'Water indicators (at least one; leave others blank)')),
            h('div', { className: 'pond-form-grid-4' },
              WATER_METRIC_FIELDS.map((field) => h(Field, { key: field.key, label: T(locale, field.zh, field.en) },
                h('input', {
                  className: 'pond-input', type: 'number', min: 0, max: field.max, step: field.step,
                  value: values[field.key], placeholder: '—',
                  onChange: (event) => setValue(field.key, event.target.value),
                }))))),
          error ? h('div', { className: 'pond-form-error', role: 'alert' }, error) : null,
          h('div', { className: 'pond-modal-foot' },
            h(Button, { disabled: saving, onClick: onClose }, T(locale, '取消', 'Cancel')),
            h('button', { type: 'submit', className: 'pond-btn pond-btn-primary', disabled: saving },
              saving ? T(locale, '保存中…', 'Saving…') : T(locale, '保存', 'Save')))));
    }

    function WaterTab({ workspace, analysis, farmId, locale, notify, onChanged, askConfirm, initialPondId, navigate, onAddPond }) {
      const ponds = workspace.data.ponds;
      const [pondFilter, setPondFilter] = useState(initialPondId || 'all');
      const [start, setStart] = useState('');
      const [end, setEnd] = useState('');
      const [riskOnly, setRiskOnly] = useState(false);
      const [page, setPage] = useState(1);
      const [formRecord, setFormRecord] = useState(null);
      const pondMap = useMemo(() => new Map(ponds.map((pond) => [pond.id, pond.name])), [ponds]);
      const waterAssessments = analysis.waterAssessments || {};
      const pageSize = 20;

      useEffect(() => { setPage(1); }, [pondFilter, start, end, riskOnly]);
      const filtered = useMemo(() => workspace.data.water
        .filter((row) => {
          if (pondFilter !== 'all' && row.pondId !== pondFilter) return false;
          if (start && row.date < start) return false;
          if (end && row.date > end) return false;
          if (riskOnly) {
            const level = waterAssessments[row.id]?.level;
            if (level !== 'danger' && level !== 'warn') return false;
          }
          return true;
        })
        .sort((a, b) => b.date.localeCompare(a.date)
          || (pondMap.get(a.pondId) || '').localeCompare(pondMap.get(b.pondId) || '', 'zh-Hans-CN', { numeric: true })
          || String(b.time || '').localeCompare(String(a.time || ''))), [end, pondFilter, pondMap, riskOnly, start, waterAssessments, workspace.data.water]);
      const { pages, safePage, rows } = usePagedList(filtered, page, pageSize);
      useEffect(() => { if (page > pages) setPage(pages); }, [page, pages]);
      const filtersActive = pondFilter !== 'all' || Boolean(start) || Boolean(end) || riskOnly;

      function resetFilters() {
        setPondFilter('all');
        setStart('');
        setEnd('');
        setRiskOnly(false);
      }

      function openNew() {
        setFormRecord({
          pondId: pondFilter !== 'all' ? pondFilter : ponds[0]?.id || '',
          date: localDateString(),
        });
      }

      function removeRecord(row) {
        askConfirm({
          title: T(locale, '删除水质记录', 'Delete water record'),
          message: T(locale,
            `确定删除 ${pondMap.get(row.pondId) || ''} ${row.date}${row.time ? ` ${row.time}` : ''} 的水质记录吗？删除后无法恢复。`,
            `Delete the water record for ${pondMap.get(row.pondId) || ''} on ${row.date}${row.time ? ` ${row.time}` : ''}? This cannot be undone.`),
          confirmLabel: T(locale, '删除', 'Delete'),
          tone: 'danger',
          onConfirm: async () => {
            const data = await api('delete_water', { id: row.id, farmId, confirm: true }, locale);
            notify(T(locale, '水质记录已删除', 'Water record deleted'), 'success');
            onChanged(data);
          },
        });
      }

      const metricCell = (value, digits) => h('td', { className: 'pond-table-num' }, fmtNum(value, digits));

      return h('section', { className: 'pond-card' },
        h('div', { className: 'pond-card-head' },
          h('div', null,
            h('h2', { className: 'pond-card-title' }, T(locale, '水质记录', 'Water records')),
            h('p', { className: 'pond-card-desc' }, T(locale, '状态按 pH、氨氮、亚盐、总碱综合判定；总硬作为水源背景参数单独记录。', 'Status combines pH, ammonia, nitrite and alkalinity; hardness is tracked separately as a source-water background parameter.'))),
          h('div', { className: 'pond-card-tools' },
            h(Button, { variant: 'primary', icon: 'plus', onClick: openNew, disabled: !ponds.length }, T(locale, '新增水质', 'Add water')))),
        h('div', { className: 'pond-toolbar' },
          h(Field, { label: T(locale, '塘口', 'Pond') },
            h('select', { className: 'pond-select', value: pondFilter, onChange: (event) => setPondFilter(event.target.value) },
              h('option', { value: 'all' }, T(locale, '全部塘口', 'All ponds')),
              ponds.map((pond) => h('option', { key: pond.id, value: pond.id }, pond.name)))),
          h(Field, { label: T(locale, '开始日期', 'From') },
            h('input', { className: 'pond-input', type: 'date', value: start, onChange: (event) => setStart(event.target.value) })),
          h(Field, { label: T(locale, '结束日期', 'To') },
            h('input', { className: 'pond-input', type: 'date', value: end, onChange: (event) => setEnd(event.target.value) })),
          h('label', { className: 'pond-filter-check' },
            h('input', { type: 'checkbox', checked: riskOnly, onChange: (event) => setRiskOnly(event.target.checked) }),
            T(locale, '仅看风险/关注', 'Risk / watch only')),
          filtersActive
            ? h(Button, { variant: 'ghost', size: 'sm', onClick: resetFilters }, T(locale, '重置筛选', 'Reset filters'))
            : null),
        ponds.length === 0
          ? h(EmptyState, {
            title: T(locale, '还没有塘口', 'No ponds yet'),
            description: T(locale, '请先在养殖场里添加塘口，然后再记录水质；已有 .base 文件时可在「导入 / 备份」中批量导入。', 'Add a pond in this farm before recording water samples; if you already have a .base file, import it under Import / backup.'),
            action: h('div', { className: 'pond-inline-actions', style: { justifyContent: 'center' } },
              h(Button, { variant: 'primary', icon: 'plus', onClick: onAddPond }, T(locale, '添加塘口', 'Add pond')),
            h(Button, { onClick: () => navigate('import') }, T(locale, '导入 / 备份（备用）', 'Import / backup'))),
          })
          : !workspace.data.water.length
            ? h(EmptyState, {
            title: T(locale, '还没有水质记录', 'No water records yet'),
            description: T(locale, '点击“新增水质”直接开始记录；已有 .base 文件时也可使用导入作为备用。', 'Click Add water to start recording directly; importing a .base file remains available as a fallback.'),
            action: h(Button, { variant: 'primary', icon: 'plus', onClick: openNew, disabled: !ponds.length }, T(locale, '新增水质', 'Add water')),
          })
            : filtered.length === 0
              ? h(EmptyState, {
              title: T(locale, '没有匹配的水质记录', 'No matching water records'),
              description: T(locale, '调整筛选条件后再试。', 'Adjust the filters and try again.'),
              action: filtersActive ? h(Button, { onClick: resetFilters }, T(locale, '重置筛选', 'Reset filters')) : null,
            })
              : h(React.Fragment, null,
              h('div', { className: 'pond-table-wrap' },
                h('table', { className: 'pond-table' },
                  h('thead', null, h('tr', null,
                    h('th', { scope: 'col' }, T(locale, '日期', 'Date')),
                    h('th', { scope: 'col' }, T(locale, '时间', 'Time')),
                    h('th', { scope: 'col' }, T(locale, '塘口', 'Pond')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, 'pH'),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '氨氮', 'Ammonia')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '亚盐', 'Nitrite')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '总碱', 'Alk.')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '总硬', 'Hard.')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '钙', 'Ca')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '镁', 'Mg')),
                    h('th', { scope: 'col' }, T(locale, '状态', 'Status')),
                    h('th', { scope: 'col', className: 'pond-table-actions' }, T(locale, '操作', 'Actions')))),
                  h('tbody', null, rows.map((row) => {
                    const level = waterAssessments[row.id]?.level || 'none';
                    return h('tr', { key: row.id },
                      h('td', { className: 'pond-table-nowrap' }, row.date),
                      h('td', { className: 'pond-table-nowrap' }, row.time || '—'),
                      h('td', { className: 'pond-table-nowrap' }, pondMap.get(row.pondId) || '—'),
                      metricCell(row.ph, 2),
                      metricCell(row.ammonia, 2),
                      metricCell(row.nitrite, 2),
                      metricCell(row.alkalinity, 1),
                      metricCell(row.hardness, 1),
                      metricCell(row.calcium, 1),
                      metricCell(row.magnesium, 1),
                      h('td', null, h(Badge, { tone: statusTone(level) }, statusLabel(locale, level))),
                      h('td', { className: 'pond-table-actions' },
                        h(Button, { size: 'sm', variant: 'ghost', icon: 'edit', onClick: () => setFormRecord(row), title: T(locale, '编辑', 'Edit') }, T(locale, '编辑', 'Edit')),
                        h(Button, { size: 'sm', variant: 'ghost', icon: 'trash', onClick: () => removeRecord(row), title: T(locale, '删除', 'Delete') }, T(locale, '删除', 'Delete'))));
                  })))),
              h(Pagination, { locale, page: safePage, pages, total: filtered.length, onPage: setPage })),
        formRecord ? h(WaterFormModal, {
          record: formRecord,
          ponds,
          farmId,
          locale,
          notify,
          onClose: () => setFormRecord(null),
          onSaved: onChanged,
        }) : null);
    }

    function pondFieldString(value) {
      return value !== null && value !== undefined ? String(value) : '';
    }

    function PondFormModal({ pond, farmId, locale, onClose, onSaved, notify }) {
      const isEdit = Boolean(pond.id);
      const initialMode = pondCultureMode(pond);
      const initial = {
        name: pond.name || '',
        areaMu: pondFieldString(pond.areaMu),
        cultureMode: initialMode,
        stockingDate: pond.stockingDate || '',
        stockingDensity: pondFieldString(pond.stockingDensity),
        harvestDate: pond.harvestDate || (initialMode === 'white' ? pond.harvestWhiteDate : initialMode === 'macro' ? pond.harvestMacroDate : '') || '',
        whiteDensity: pondFieldString(pond.whiteDensity),
        macroDensity: pondFieldString(pond.macroDensity),
        harvestWhiteDate: pond.harvestWhiteDate || '',
        harvestMacroDate: pond.harvestMacroDate || '',
        outputJin: pondFieldString(pond.outputJin),
        feedUsedJin: pondFieldString(pond.feedUsedJin),
        whiteOutputJin: pondFieldString(pond.whiteOutputJin),
        whiteFeedUsedJin: pondFieldString(pond.whiteFeedUsedJin),
        macroOutputJin: pondFieldString(pond.macroOutputJin),
        macroFeedUsedJin: pondFieldString(pond.macroFeedUsedJin),
      };
      const [values, setValues] = useState(initial);
      const [saving, setSaving] = useState(false);
      const [error, setError] = useState('');
      const isPolyculture = values.cultureMode === 'polyculture';
      const legacyOutputFallback = initialMode === 'polyculture'
        && pond.whiteOutputJin == null && pond.macroOutputJin == null && pond.outputJin != null;
      const legacyFeedFallback = initialMode === 'polyculture'
        && pond.whiteFeedUsedJin == null && pond.macroFeedUsedJin == null && pond.feedUsedJin != null;
      const hasLegacyPolycultureTotal = legacyOutputFallback || legacyFeedFallback;

      function setValue(key, value) {
        setValues((previous) => ({ ...previous, [key]: value }));
      }

      const readNumber = (value) => {
        if (value === null || value === undefined || value === '') return null;
        const number = Number(value);
        return Number.isFinite(number) ? number : null;
      };
      const sumFields = (first, second) => {
        const numbers = [readNumber(first), readNumber(second)].filter((value) => value !== null);
        return numbers.length ? numbers.reduce((total, value) => total + value, 0) : null;
      };
      function changeMode(nextMode) {
        setValues((previous) => {
          if (previous.cultureMode === nextMode) return previous;
          const next = { ...previous, cultureMode: nextMode };
          if (nextMode === 'polyculture') {
            if (previous.cultureMode === 'white') {
              if (previous.stockingDensity) next.whiteDensity = previous.stockingDensity;
              if (previous.outputJin) next.whiteOutputJin = previous.outputJin;
              if (previous.feedUsedJin) next.whiteFeedUsedJin = previous.feedUsedJin;
              if (!next.harvestWhiteDate && previous.harvestDate) next.harvestWhiteDate = previous.harvestDate;
            } else if (previous.cultureMode === 'macro') {
              if (previous.stockingDensity) next.macroDensity = previous.stockingDensity;
              if (previous.outputJin) next.macroOutputJin = previous.outputJin;
              if (previous.feedUsedJin) next.macroFeedUsedJin = previous.feedUsedJin;
              if (!next.harvestMacroDate && previous.harvestDate) next.harvestMacroDate = previous.harvestDate;
            }
          } else if (previous.cultureMode === 'polyculture') {
            const outputTotal = sumFields(previous.whiteOutputJin, previous.macroOutputJin);
            const feedTotal = sumFields(previous.whiteFeedUsedJin, previous.macroFeedUsedJin);
            if (outputTotal !== null) next.outputJin = String(outputTotal);
            if (feedTotal !== null) next.feedUsedJin = String(feedTotal);
            if (nextMode === 'white') {
              if (previous.whiteDensity) next.stockingDensity = previous.whiteDensity;
              if (previous.harvestWhiteDate) next.harvestDate = previous.harvestWhiteDate;
            }
            if (nextMode === 'macro') {
              if (previous.macroDensity) next.stockingDensity = previous.macroDensity;
              if (previous.harvestMacroDate) next.harvestDate = previous.harvestMacroDate;
            }
          }
          return next;
        });
      }

      const fcrValue = (output, feed) => {
        if (!Number.isFinite(output) || output <= 0 || !Number.isFinite(feed) || feed <= 0) return '—';
        return fmtNum(feed / output, 2);
      };
      const fcrPreview = (outputKey, feedKey) => fcrValue(readNumber(values[outputKey]), readNumber(values[feedKey]));
      const previewFcr = fcrPreview('outputJin', 'feedUsedJin');
      const whitePreviewFcr = fcrPreview('whiteOutputJin', 'whiteFeedUsedJin');
      const macroPreviewFcr = fcrPreview('macroOutputJin', 'macroFeedUsedJin');
      const speciesOutputTotal = sumFields(values.whiteOutputJin, values.macroOutputJin);
      const speciesFeedTotal = sumFields(values.whiteFeedUsedJin, values.macroFeedUsedJin);
      const combinedPreviewFcr = fcrValue(
        speciesOutputTotal !== null ? speciesOutputTotal : readNumber(values.outputJin),
        speciesFeedTotal !== null ? speciesFeedTotal : readNumber(values.feedUsedJin),
      );

      const numberInput = (key, zh, en) => h(Field, { label: T(locale, zh, en) },
        h('input', {
          className: 'pond-input', type: 'number', min: 0, step: 'any', value: values[key], placeholder: '—',
          onChange: (event) => setValue(key, event.target.value),
        }));
      const dateInput = (key, zh, en) => h(Field, { label: T(locale, zh, en) },
        h('input', {
          className: 'pond-input', type: 'date', value: values[key],
          onChange: (event) => setValue(key, event.target.value),
        }));

      async function submit(event) {
        event.preventDefault();
        if (saving) return;
        setSaving(true);
        setError('');
        try {
          const name = values.name.trim();
          if (!name) throw new Error(T(locale, '塘口名称不能为空', 'Pond name is required'));
          const areaMu = numberFromField(values.areaMu, T(locale, '面积', 'Area'), { min: 0, max: 100000, locale });
          if (areaMu === null || areaMu <= 0) {
            throw new Error(T(locale, '面积必须大于 0', 'Area must be greater than 0'));
          }
          const payload = {
            ...(isEdit ? { id: pond.id } : {}),
            farmId,
            name,
            cultureMode: values.cultureMode,
            areaMu,
            stockingDate: values.stockingDate || null,
          };
          if (isPolyculture) {
            payload.whiteDensity = numberFromField(values.whiteDensity, T(locale, '白虾密度', 'White shrimp density'), { min: 0, max: 10000, locale });
            payload.macroDensity = numberFromField(values.macroDensity, T(locale, '沼虾密度', 'Macro shrimp density'), { min: 0, max: 10000, locale });
            payload.harvestWhiteDate = values.harvestWhiteDate || null;
            payload.harvestMacroDate = values.harvestMacroDate || null;
            payload.whiteOutputJin = numberFromField(values.whiteOutputJin, T(locale, '白虾产量', 'White shrimp output'), { min: 0, max: 1e8, locale });
            payload.whiteFeedUsedJin = numberFromField(values.whiteFeedUsedJin, T(locale, '白虾投料量', 'White shrimp feed used'), { min: 0, max: 1e8, locale });
            payload.macroOutputJin = numberFromField(values.macroOutputJin, T(locale, '沼虾产量', 'Macro shrimp output'), { min: 0, max: 1e8, locale });
            payload.macroFeedUsedJin = numberFromField(values.macroFeedUsedJin, T(locale, '沼虾投料量', 'Macro shrimp feed used'), { min: 0, max: 1e8, locale });
            if (legacyOutputFallback) {
              payload.outputJin = numberFromField(values.outputJin, T(locale, '合计产量', 'Total output'), { min: 0, max: 1e8, locale });
            }
            if (legacyFeedFallback) {
              payload.feedUsedJin = numberFromField(values.feedUsedJin, T(locale, '合计投料量', 'Total feed used'), { min: 0, max: 1e8, locale });
            }
          } else {
            payload.stockingDensity = numberFromField(values.stockingDensity, T(locale, '放苗密度', 'Stocking density'), { min: 0, max: 10000, locale });
            payload.harvestDate = values.harvestDate || null;
            payload.outputJin = numberFromField(values.outputJin, T(locale, '产量', 'Output'), { min: 0, max: 1e8, locale });
            payload.feedUsedJin = numberFromField(values.feedUsedJin, T(locale, '投料量', 'Feed used'), { min: 0, max: 1e8, locale });
          }
          const data = await api('save_pond', payload, locale);
          notify(T(locale, '塘口档案已保存', 'Pond profile saved'), 'success');
          onSaved(data);
          onClose();
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setSaving(false);
        }
      }

      return h(ModalShell, { title: isEdit ? T(locale, '编辑塘口参数', 'Edit pond parameters') : T(locale, '添加塘口', 'Add pond'), onClose: saving ? () => {} : onClose },
        h('form', { className: 'pond-modal-body', onSubmit: submit, noValidate: true },
          h('div', { className: 'pond-form-grid' },
            h(Field, { label: T(locale, '塘口名称', 'Pond name') },
              h('input', { className: 'pond-input', type: 'text', value: values.name, 'data-autofocus': true, maxLength: 80, placeholder: T(locale, '例如：5号塘', 'e.g. Pond 5'), onChange: (event) => setValue('name', event.target.value) })),
            numberInput('areaMu', '面积（亩）', 'Area (mu)')),
          h('div', { className: 'pond-form-grid' },
            h(Field, { label: T(locale, '养殖模式', 'Culture mode'), hint: T(locale, '切换模式会显示对应参数；保存后只保留当前模式字段，另一品种未映射的拆分数据会被清除。', 'Changing the mode switches the fields; saving keeps only the current mode’s fields and clears unmapped split data from the other species.') },
              h('select', { className: 'pond-select', value: values.cultureMode, onChange: (event) => changeMode(event.target.value) },
                CULTURE_MODE_OPTIONS.map((option) => h('option', { key: option.id, value: option.id }, T(locale, option.zh, option.en))))),
            dateInput('stockingDate', '放苗日期', 'Stocking date')),
          isPolyculture
            ? h(React.Fragment, null,
              h('div', { className: 'pond-form-grid' },
                numberInput('whiteDensity', '白虾密度（全塘，万尾）', 'White shrimp density (whole pond, ×10k)'),
                numberInput('macroDensity', '沼虾密度（全塘，万尾）', 'Macro shrimp density (whole pond, ×10k)')),
              h('div', { className: 'pond-form-grid' },
                dateInput('harvestWhiteDate', '抓白虾日期', 'White harvest date'),
                numberInput('whiteOutputJin', '白虾产量（斤）', 'White shrimp output (jin)')),
              h('div', { className: 'pond-form-grid' },
                numberInput('whiteFeedUsedJin', '白虾投料量（斤）', 'White shrimp feed used (jin)'),
                dateInput('harvestMacroDate', '抓沼虾日期', 'Macro harvest date')),
              h('div', { className: 'pond-form-grid' },
                numberInput('macroOutputJin', '沼虾产量（斤）', 'Macro shrimp output (jin)'),
                numberInput('macroFeedUsedJin', '沼虾投料量（斤）', 'Macro shrimp feed used (jin)')),
              hasLegacyPolycultureTotal
                ? h('div', { className: 'pond-small pond-muted', style: { lineHeight: 1.6 } },
                  T(locale,
                    `旧数据合计：产量 ${fmtNum(pond.outputJin, 1)} 斤 / 投料 ${fmtNum(pond.feedUsedJin, 1)} 斤，尚未拆分到虾种；填写任一分项后，合计会按分项重新计算。`,
                    `Legacy totals: output ${fmtNum(pond.outputJin, 1)} jin / feed ${fmtNum(pond.feedUsedJin, 1)} jin, not split by species. Once a species value is filled, totals follow the species fields.`))
                : null,
              h('div', { className: 'pond-small pond-muted' },
                T(locale, `FCR 自动预览：白虾 ${whitePreviewFcr} / 沼虾 ${macroPreviewFcr} / 合计 ${combinedPreviewFcr}`, `FCR preview: white ${whitePreviewFcr} / macro ${macroPreviewFcr} / combined ${combinedPreviewFcr}`)))
            : h(React.Fragment, null,
              h('div', { className: 'pond-form-grid' },
                numberInput('stockingDensity', '放苗密度（全塘，万尾）', 'Stocking density (whole pond, ×10k)'),
                dateInput('harvestDate', '抓虾日期', 'Harvest date')),
              h('div', { className: 'pond-form-grid' },
                numberInput('outputJin', '产量（斤）', 'Output (jin)'),
                numberInput('feedUsedJin', '投料量（斤）', 'Feed used (jin)')),
              h('div', { className: 'pond-small pond-muted' },
                T(locale, `FCR 自动预览：${previewFcr}`, `FCR preview: ${previewFcr}`))),
          error ? h('div', { className: 'pond-form-error', role: 'alert' }, error) : null,
          h('div', { className: 'pond-modal-foot' },
            h(Button, { disabled: saving, onClick: onClose }, T(locale, '取消', 'Cancel')),
            h('button', { type: 'submit', className: 'pond-btn pond-btn-primary', disabled: saving },
              saving ? T(locale, '保存中…', 'Saving…') : T(locale, '保存', 'Save')))));
    }

    function PondProfileCard({ pond, locale, onEdit, onDelete }) {
      const item = (label, value) => h('div', null,
        h('div', { className: 'pond-meta-label' }, label),
        h('div', { className: 'pond-meta-value' }, value));
      const mode = pondCultureMode(pond);
      const isPolyculture = mode === 'polyculture';
      const densityText = (value) => (value !== null && value !== undefined
        ? T(locale, `${fmtNum(value, 2)} 万尾`, `${fmtNum(value, 2)} ×10k`)
        : '—');
      const legacyOutputTotal = isPolyculture
        && pond.whiteOutputJin == null && pond.macroOutputJin == null && pond.outputJin != null;
      const legacyFeedTotal = isPolyculture
        && pond.whiteFeedUsedJin == null && pond.macroFeedUsedJin == null && pond.feedUsedJin != null;
      const legacyParts = [];
      if (legacyOutputTotal) {
        legacyParts.push(T(locale, `产量 ${fmtNum(pond.outputJin, 1)} 斤`, `output ${fmtNum(pond.outputJin, 1)} jin`));
      }
      if (legacyFeedTotal) {
        legacyParts.push(T(locale, `投料 ${fmtNum(pond.feedUsedJin, 1)} 斤`, `feed ${fmtNum(pond.feedUsedJin, 1)} jin`));
      }
      const legacyNote = legacyParts.length
        ? T(locale,
          `旧数据合计：${legacyParts.join(' / ')}，尚未拆分到虾种；编辑时可按虾种补充。`,
          `Legacy totals: ${legacyParts.join(' / ')}, not split by species; add species values when editing.`)
        : null;

      const modeFields = isPolyculture
        ? [
          item(T(locale, '白虾密度', 'White shrimp density'), densityText(pond.whiteDensity)),
          item(T(locale, '沼虾密度', 'Macro shrimp density'), densityText(pond.macroDensity)),
          item(T(locale, '抓白虾日期', 'White harvest date'), pond.harvestWhiteDate || '—'),
          item(T(locale, '抓沼虾日期', 'Macro harvest date'), pond.harvestMacroDate || '—'),
          item(T(locale, '白虾产量', 'White shrimp output'), T(locale, `${fmtNum(pond.whiteOutputJin, 1)} 斤`, `${fmtNum(pond.whiteOutputJin, 1)} jin`)),
          item(T(locale, '白虾投料量', 'White shrimp feed used'), T(locale, `${fmtNum(pond.whiteFeedUsedJin, 1)} 斤`, `${fmtNum(pond.whiteFeedUsedJin, 1)} jin`)),
          item(T(locale, '沼虾产量', 'Macro shrimp output'), T(locale, `${fmtNum(pond.macroOutputJin, 1)} 斤`, `${fmtNum(pond.macroOutputJin, 1)} jin`)),
          item(T(locale, '沼虾投料量', 'Macro shrimp feed used'), T(locale, `${fmtNum(pond.macroFeedUsedJin, 1)} 斤`, `${fmtNum(pond.macroFeedUsedJin, 1)} jin`)),
        ]
        : [
          item(T(locale, '放苗密度', 'Stocking density'), densityText(pond.stockingDensity)),
          item(T(locale, '抓虾日期', 'Harvest date'), pond.harvestDate || pond.harvestWhiteDate || pond.harvestMacroDate || '—'),
          item(T(locale, '产量', 'Output'), T(locale, `${fmtNum(pond.outputJin, 1)} 斤`, `${fmtNum(pond.outputJin, 1)} jin`)),
          item(T(locale, '投料量', 'Feed used'), T(locale, `${fmtNum(pond.feedUsedJin, 1)} 斤`, `${fmtNum(pond.feedUsedJin, 1)} jin`)),
        ];

      return h('article', { className: 'pond-pond-card' },
        h('div', { className: 'pond-pond-head' },
          h('div', { style: { minWidth: 0 } },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
              h('h3', { className: 'pond-pond-name' }, pond.name),
              h(Badge, { tone: 'idle' }, cultureModeLabel(locale, mode))),
            h('div', { className: 'pond-small pond-muted', style: { marginTop: 3 } },
              T(locale, `投喂 ${pond.feed.recordCount} 条 · 水质 ${pond.water.count} 条`, `${pond.feed.recordCount} feed · ${pond.water.count} water`))),
          h('div', { className: 'pond-card-tools' },
            h(Button, { size: 'sm', variant: 'ghost', icon: 'edit', onClick: onEdit }, T(locale, '编辑参数', 'Edit parameters')),
            h(Button, { size: 'sm', variant: 'ghost', icon: 'trash', onClick: onDelete }, T(locale, '删除塘口', 'Delete pond')))),
        h('div', { className: 'pond-meta-grid' },
          item(T(locale, '面积', 'Area'), pond.areaMu !== null && pond.areaMu !== undefined
            ? T(locale, `${fmtNum(pond.areaMu, 2)} 亩`, `${fmtNum(pond.areaMu, 2)} mu`)
            : '—'),
          item(T(locale, '放苗日期', 'Stocking date'), pond.stockingDate || '—'),
          ...modeFields,
          item(T(locale, '累计投喂（四餐）', 'Total feed (4 meals)'), T(locale,
            `${fmtNum(pond.feed.totalJin, 1)} 斤`,
            `${fmtNum(pond.feed.totalJin, 1)} jin`)),
          item(isPolyculture ? T(locale, 'FCR（综合）', 'FCR (combined)') : 'FCR', pond.fcr !== null ? fmtNum(pond.fcr, 2) : '—')),
        legacyNote
          ? h('div', { className: 'pond-small pond-muted', style: { marginTop: 8, lineHeight: 1.6 } },
            legacyNote)
          : null);
    }

    function PondsTab({ workspace, analysis, farmId, locale, notify, onChanged, askConfirm, onAddPond, onEditPond }) {
      const ponds = analysis.ponds;

      function removePond(pond) {
        askConfirm({
          title: T(locale, '删除塘口', 'Delete pond'),
          message: T(locale,
            `确定删除「${pond.name}」吗？该塘口下的 ${pond.feed.recordCount} 条投喂记录和 ${pond.water.count} 条水质记录会一并删除，且无法恢复。`,
            `Delete “${pond.name}”? Its ${pond.feed.recordCount} feed records and ${pond.water.count} water records will also be removed. This cannot be undone.`),
          confirmLabel: T(locale, '删除塘口', 'Delete pond'),
          tone: 'danger',
          onConfirm: async () => {
            const data = await api('delete_pond', { id: pond.id, farmId, confirm: true, cascade: true }, locale);
            notify(T(locale, '塘口及关联记录已删除', 'Pond and linked records deleted'), 'success');
            onChanged(data);
          },
        });
      }

      let content;
      if (!ponds.length) {
        content = h(EmptyState, {
          title: T(locale, '还没有塘口档案', 'No pond profiles yet'),
          description: T(locale, '新增一口塘后即可开始记录投喂与水质。', 'Add a pond before recording feed and water data.'),
          action: h(Button, { variant: 'primary', icon: 'plus', onClick: onAddPond }, T(locale, '添加塘口', 'Add pond')),
        });
      } else {
        content = h('div', { className: 'pond-pond-grid' },
          ponds.map((pond) => h(PondProfileCard, {
            key: pond.id,
            pond,
            locale,
            onEdit: () => onEditPond(pond),
            onDelete: () => removePond(pond),
          })));
      }

      return h('section', { className: 'pond-card' },
        h('div', { className: 'pond-card-head' },
          h('div', null,
            h('h2', { className: 'pond-card-title' }, T(locale, '塘口档案', 'Pond profiles')),
            h('p', { className: 'pond-card-desc' }, T(locale, '本场每口塘都可以添加、编辑参数或删除；FCR 使用“投料量 ÷ 产量”，累计投喂取四餐求和，二者口径可能不同。', 'Every pond in this farm can be added, edited or deleted. FCR uses feed used ÷ output; total feed is the sum of four meals, so the two scopes can differ.'))),
          h('div', { className: 'pond-card-tools' },
            h(Button, { variant: 'primary', icon: 'plus', onClick: onAddPond }, T(locale, '添加塘口', 'Add pond')))),
        content);
    }

    function formatBytes(bytes) {
      if (!Number.isFinite(bytes)) return '—';
      if (bytes < 1024) return `${bytes} B`;
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
      return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
    }

    function safeFileName(name) {
      return String(name || 'pond-data').replace(/[\\/:*?"<>|]/g, '_').trim() || 'pond-data';
    }

    function ImportTab({ workspace, analysis, farmId, locale, notify, onChanged, askConfirm }) {
      const [file, setFile] = useState(null);
      const isSeed = workspace.source?.mode === 'seed';
      const [mode, setMode] = useState(isSeed ? 'replace' : 'merge');
      const [busy, setBusy] = useState(false);
      const [dragOver, setDragOver] = useState(false);
      const [error, setError] = useState('');
      const [result, setResult] = useState(null);
      const fileInputRef = useRef(null);
      const aliveRef = useRef(true);
      const source = workspace.source || {};
      const stats = source.importStats || {};
      const summary = analysis.summary;
      const baseName = source.baseName || 'pond-data';

      useEffect(() => {
        setMode(isSeed ? 'replace' : 'merge');
      }, [isSeed]);
      useEffect(() => () => { aliveRef.current = false; }, []);

      async function performImport(text, fileName, modeToUse) {
        setBusy(true);
        setError('');
        try {
          const data = await api('import', {
            raw: text,
            fileName,
            farmId,
            mode: modeToUse,
            confirm: modeToUse === 'replace',
          }, locale);
          setResult(data.import);
          setFile(null);
          if (fileInputRef.current) fileInputRef.current.value = '';
          notify(T(locale, '数据导入完成', 'Data import complete'), 'success');
          onChanged(data);
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
          throw err;
        } finally {
          setBusy(false);
        }
      }

      function startImport() {
        if (!file || busy) {
          if (!file) setError(T(locale, '请先选择 .base 或 .json 文件', 'Choose a .base or .json file first'));
          return;
        }
        if (file.size > 32 * 1024 * 1024) {
          setError(T(locale, '文件超过 32 MB 限制', 'File exceeds the 32 MB limit'));
          return;
        }
        setBusy(true);
        setError('');
        (async () => {
          try {
            const text = await file.text();
            const fileName = file.name;
            const data = await api('preview_import', { raw: text, fileName, farmId, mode }, locale);
            if (!aliveRef.current) return;
            setBusy(false);
            askConfirm({
              title: mode === 'replace'
                ? T(locale, '确认覆盖导入', 'Confirm replace import')
                : T(locale, '确认合并导入', 'Confirm merge import'),
              message: previewMessageText(locale, data.preview),
              confirmLabel: mode === 'replace'
                ? T(locale, '覆盖导入', 'Replace and import')
                : T(locale, '合并导入', 'Merge and import'),
              tone: mode === 'replace' ? 'danger' : 'default',
              onConfirm: async () => { await performImport(text, fileName, mode); },
            });
          } catch (err) {
            if (!aliveRef.current) return;
            setBusy(false);
            setError(err && err.message ? err.message : String(err));
          }
        })();
      }

      function restoreSeed() {
        askConfirm({
          title: T(locale, '恢复内置示例数据', 'Restore built-in sample'),
          message: T(locale,
            '这会用随包提供的 4 口塘示例数据覆盖当前全部记录，且无法撤销。确认继续？',
            'This replaces every current record with the included 4-pond sample export and cannot be undone. Continue?'),
          confirmLabel: T(locale, '恢复示例', 'Restore sample'),
          tone: 'danger',
          onConfirm: async () => {
            const data = await api('reset', { farmId, confirm: true }, locale);
            setResult(data.import);
            setError('');
            notify(T(locale, '已恢复内置示例数据', 'Built-in sample restored'), 'success');
            onChanged(data);
          },
        });
      }

      function exportJson() {
        const exported = { ...workspace };
        delete exported.agentHistory;
        downloadText(`${safeFileName(baseName)}.workspace.json`, JSON.stringify(exported, null, 2), 'application/json;charset=utf-8');
        notify(T(locale, '已导出当前工作区 JSON', 'Workspace JSON exported'), 'success');
      }

      function exportFeedCsv() {
        const pondMap = new Map(workspace.data.ponds.map((pond) => [pond.id, pond.name]));
        const headers = locale === 'en'
          ? ['Date', 'Pond', 'Culture day', 'Meal 1', 'Meal 2', 'Meal 3', 'Meal 4', 'Total jin', 'Brands', 'Actions', 'Notes']
          : ['日期', '塘口', '养殖天数', '第1餐', '第2餐', '第3餐', '第4餐', '合计(斤)', '品牌/料号', '操作', '备注'];
        const rows = workspace.data.feed
          .slice()
          .sort((a, b) => (pondMap.get(a.pondId) || '').localeCompare(pondMap.get(b.pondId) || '', 'zh-Hans-CN', { numeric: true }) || a.date.localeCompare(b.date))
          .map((row) => [
            row.date,
            pondMap.get(row.pondId) || '',
            row.day ?? '',
            row.meals?.[0] ?? '',
            row.meals?.[1] ?? '',
            row.meals?.[2] ?? '',
            row.meals?.[3] ?? '',
            row.totalJin,
            formatBrands(row.brands),
            row.operation || '',
            row.note || '',
          ]);
        downloadText(`${safeFileName(baseName)}-feed.csv`, toCsv(headers, rows), 'text/csv;charset=utf-8');
        notify(T(locale, '已导出投喂记录 CSV', 'Feed CSV exported'), 'success');
      }

      function exportWaterCsv() {
        const pondMap = new Map(workspace.data.ponds.map((pond) => [pond.id, pond.name]));
        const assessments = analysis.waterAssessments || {};
        const headers = locale === 'en'
          ? ['Date', 'Time', 'Pond', 'pH', 'Ammonia', 'Nitrite', 'Alkalinity', 'Hardness', 'Calcium', 'Magnesium', 'Status']
          : ['日期', '时间', '塘口', 'pH', '氨氮', '亚盐', '总碱', '总硬', '钙', '镁', '状态'];
        const rows = workspace.data.water
          .slice()
          .sort((a, b) => (pondMap.get(a.pondId) || '').localeCompare(pondMap.get(b.pondId) || '', 'zh-Hans-CN', { numeric: true }) || a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || '')))
          .map((row) => [
            row.date,
            row.time || '',
            pondMap.get(row.pondId) || '',
            row.ph ?? '',
            row.ammonia ?? '',
            row.nitrite ?? '',
            row.alkalinity ?? '',
            row.hardness ?? '',
            row.calcium ?? '',
            row.magnesium ?? '',
            statusLabel(locale, assessments[row.id]?.level),
          ]);
        downloadText(`${safeFileName(baseName)}-water.csv`, toCsv(headers, rows), 'text/csv;charset=utf-8');
        notify(T(locale, '已导出水质记录 CSV', 'Water CSV exported'), 'success');
      }

      const lastImport = source.lastImport;
      const rangeText = summary.dateStart
        ? T(locale, `${summary.dateStart} 至 ${summary.dateEnd}（${summary.spanDays} 天）`, `${summary.dateStart} to ${summary.dateEnd} (${summary.spanDays} days)`)
        : '—';
      const rawStatsText = stats.sourceFormat === 'workspace'
        ? T(locale, `工作区 JSON · ${stats.rawRecords ?? '—'} 条`, `Workspace JSON · ${stats.rawRecords ?? '—'} records`)
        : T(locale, `${stats.rawTables ?? '—'} 张表 / ${stats.rawRecords ?? '—'} 条`, `${stats.rawTables ?? '—'} tables / ${stats.rawRecords ?? '—'} records`);

      return h(React.Fragment, null,
        h('div', { className: 'pond-banner', role: 'note', style: { marginBottom: 14 } },
          h(Icon, { name: 'upload', size: 16 }),
          h('div', null, T(locale,
            '日常请直接使用「添加塘口」按钮或在「塘口档案」添加塘口，再到「投喂记录」「水质记录」手工录入。下面的导入/上传仅用于批量迁移已有 .base 或恢复 JSON 备份。',
            'For daily use, add ponds with the Add pond button or under Pond profiles, then enter feed and water records directly. The import/upload below is only for bulk-migrating an existing .base or restoring a JSON backup.'))),
        h('section', { className: 'pond-card' },
          h('div', { className: 'pond-card-head' },
            h('div', null,
              h('h2', { className: 'pond-card-title' }, T(locale, '当前数据集', 'Current dataset')),
              h('p', { className: 'pond-card-desc' }, T(locale, '所有数据保存在本机 DSH 数据目录，不会上传到网络。', 'All data stays in the local DSH data directory and is never uploaded.'))),
            h(Badge, { tone: source.mode === 'seed' ? 'idle' : 'ok' }, modeLabel(locale, source.mode))),
          isSeed
            ? h('div', { className: 'pond-banner', 'data-tone': 'warn', role: 'status', style: { marginBottom: 12 } },
              h(Icon, { name: 'alert' }),
              h('div', null, T(locale,
                '当前为内置示例数据。导入自己的数据时已默认选择“覆盖替换”；如需保留示例中的部分记录再合并，请自行切换。',
                'This is the built-in sample dataset. “Replace” is selected by default for your own import; switch to merge only if you want to keep some sample records.')))
            : null,
          h('dl', { className: 'pond-dl' },
            h('div', null, h('dt', null, T(locale, '数据集名称', 'Dataset')), h('dd', null, source.baseName || '—')),
            h('div', null, h('dt', null, T(locale, '来源文件', 'Source file')), h('dd', null, source.fileName || '—')),
            h('div', null, h('dt', null, T(locale, '最近导入', 'Last import')), h('dd', null, formatDateTime(source.importedAt, locale))),
            h('div', null, h('dt', null, T(locale, '数据范围', 'Date range')), h('dd', null, rangeText)),
            h('div', null, h('dt', null, T(locale, '原始表 / 记录', 'Raw tables / records')), h('dd', null, rawStatsText)),
            h('div', null, h('dt', null, T(locale, '有效塘口 / 投喂 / 水样', 'Ponds / feed / water')), h('dd', null, `${summary.pondCount} / ${summary.totalFeedRecords} / ${summary.waterSampleCount}`)),
            h('div', null, h('dt', null, T(locale, '导入时跳过空白水样', 'Blank water rows skipped')), h('dd', null, String(stats.skippedWater ?? 0))),
            h('div', null, h('dt', null, T(locale, '最近一次导入结果', 'Last import result')), h('dd', null, lastImport
              ? (lastImport.mode === 'merge'
                ? T(locale, `新增 ${lastImport.added?.feed || 0} 投喂 / ${lastImport.added?.water || 0} 水样`, `added ${lastImport.added?.feed || 0} feed / ${lastImport.added?.water || 0} water`)
                : T(locale, `写入 ${lastImport.added?.feed || 0} 投喂 / ${lastImport.added?.water || 0} 水样`, `wrote ${lastImport.added?.feed || 0} feed / ${lastImport.added?.water || 0} water`))
              : '—'))),
          result ? h('div', { className: 'pond-banner', 'data-tone': 'success', role: 'status', style: { marginTop: 14 } }, h(Icon, { name: 'check' }), h('div', null, importSummaryText(locale, result))) : null),

        h('section', { className: 'pond-card' },
          h('div', { className: 'pond-card-head' },
            h('div', null,
              h('h2', { className: 'pond-card-title' }, T(locale, '导入 .base 或工作区 JSON（备用）', 'Import .base or workspace JSON (fallback)')),
              h('p', { className: 'pond-card-desc' }, T(locale, '支持飞书多维表格导出文件（.base，内含 gzipSnapshot）以及本插件导出的 `.workspace.json` 备份。文件只在本机解析。', 'Supports Feishu/Lark Base exports (.base with gzipSnapshot) and `.workspace.json` backups exported by this plugin. The file is parsed locally.'))),
            null),
          h('div', {
            className: 'pond-file-drop',
            'data-drag': dragOver ? 'true' : undefined,
            onDragOver: (event) => { event.preventDefault(); setDragOver(true); },
            onDragLeave: () => setDragOver(false),
            onDrop: (event) => {
              event.preventDefault();
              setDragOver(false);
              if (busy) return;
              const next = event.dataTransfer && event.dataTransfer.files ? event.dataTransfer.files[0] : null;
              if (next) {
                setFile(next);
                setError('');
                setResult(null);
              }
            },
          },
            h('div', { className: 'pond-inline-actions' },
              h('input', {
                ref: fileInputRef, type: 'file', accept: '.base,.json,application/json', style: { display: 'none' },
                onChange: (event) => {
                  const next = event.target.files && event.target.files[0] ? event.target.files[0] : null;
                  setFile(next);
                  setError('');
                  setResult(null);
                },
              }),
              h(Button, {
                icon: 'upload',
                onClick: () => {
                  if (fileInputRef.current) fileInputRef.current.value = '';
                  fileInputRef.current?.click();
                },
                disabled: busy,
              },
                file ? T(locale, '重新选择文件', 'Choose another file') : T(locale, '选择 .base / .json 文件', 'Choose .base / .json file')),
              file ? h('span', { className: 'pond-small' }, `${file.name} · ${formatBytes(file.size)}`) : h('span', { className: 'pond-small pond-muted' }, T(locale, '尚未选择文件', 'No file selected'))),
            h('div', { className: 'pond-small pond-muted' }, T(locale, '也可以把文件拖到这里。', 'You can also drop the file here.')),
            h('div', { className: 'pond-radio-row', role: 'radiogroup', 'aria-label': T(locale, '导入方式', 'Import mode') },
              h('label', { className: 'pond-radio' },
                h('input', { type: 'radio', name: 'pond-import-mode', value: 'merge', checked: mode === 'merge', disabled: busy, onChange: () => setMode('merge') }),
                h('span', null,
                  h('strong', null, T(locale, '合并更新（推荐）', 'Merge (recommended)')),
                  h('span', { className: 'pond-muted' }, T(locale, '：按塘口 + 日期（水质按塘口 + 日期 + 时间）匹配；匹配记录只覆盖新文件中有值的字段，其余字段和未匹配记录保留；无匹配则新增。', ': match by pond + date (water: pond + date + time); matching records only take non-empty fields from the new file, other fields and unmatched records stay, missing keys are added.')))),
              h('label', { className: 'pond-radio' },
                h('input', { type: 'radio', name: 'pond-import-mode', value: 'replace', checked: mode === 'replace', disabled: busy, onChange: () => setMode('replace') }),
                h('span', null,
                  h('strong', null, T(locale, '覆盖替换', 'Replace')),
                  h('span', { className: 'pond-muted' }, T(locale, '：先清空当前全部记录，再写入文件中的数据。执行前会显示将清空/写入的数量并再次确认。', ': clear every current record, then load the file. The counts to clear and load are shown for confirmation first.')))))),
          error ? h('div', { className: 'pond-banner', 'data-tone': 'danger', role: 'alert', style: { marginTop: 12 } }, h(Icon, { name: 'alert' }), h('div', null, error)) : null,
          h('div', { className: 'pond-import-actions', style: { marginTop: 12 } },
            h(Button, { variant: 'primary', icon: 'upload', onClick: startImport, disabled: busy || !file },
              busy ? T(locale, '正在检查文件…', 'Checking file…') : T(locale, '开始导入', 'Import now')),
            h('span', { className: 'pond-small pond-muted' }, mode === 'merge'
              ? T(locale, '合并导入不会删除未匹配的记录；会先显示新增/更新数量供确认。', 'Merge keeps unmatched records and shows the add/update counts for confirmation first.')
              : T(locale, '覆盖导入会清空现有数据；会先显示清空/写入数量供确认。', 'Replace clears existing data and shows the clear/load counts for confirmation first.')))),

        h('section', { className: 'pond-card' },
          h('div', { className: 'pond-card-head' },
            h('div', null,
              h('h2', { className: 'pond-card-title' }, T(locale, '导出与备份', 'Export and backup')),
              h('p', { className: 'pond-card-desc' }, T(locale, '导出的 JSON 可直接在本页导入恢复；CSV 用于留档和表格分析。', 'Exported JSON can be imported back on this page; CSV is for archival and spreadsheet analysis.'))),
            null),
          h('div', { className: 'pond-import-actions' },
            h(Button, { icon: 'download', onClick: exportJson, disabled: !workspace.data.ponds.length && !workspace.data.feed.length }, T(locale, '导出 JSON', 'Export JSON')),
            h(Button, { icon: 'download', onClick: exportFeedCsv, disabled: !workspace.data.feed.length }, T(locale, '导出投喂 CSV', 'Export feed CSV')),
            h(Button, { icon: 'download', onClick: exportWaterCsv, disabled: !workspace.data.water.length }, T(locale, '导出水质 CSV', 'Export water CSV')))),

        h('section', { className: 'pond-card' },
          h('div', { className: 'pond-card-head' },
            h('div', null,
              h('h2', { className: 'pond-card-title' }, T(locale, '恢复内置示例数据', 'Restore built-in sample')),
              h('p', { className: 'pond-card-desc' }, T(locale, '仅用于重新开始或验证分析，会覆盖当前全部数据。', 'Only for starting over or validating the analysis; this overwrites all current data.'))),
            null),
          h(Button, { variant: 'danger', icon: 'reset', onClick: restoreSeed, disabled: busy }, T(locale, '恢复示例数据', 'Restore sample data'))));
    }

    function QuickSearchModal({
      workspace, analysis, locale, onClose,
      onAddPond, onEditPond, onAddFeed, onEditFeed, onAddWater, onEditWater,
    }) {
      const [query, setQuery] = useState('');
      const tokens = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
      const ponds = analysis.ponds || [];
      const pondName = (id) => {
        const pond = ponds.find((item) => item.id === id);
        return pond ? pond.name : T(locale, '未知塘口', 'Unknown pond');
      };
      const feedRows = workspace.data.feed || [];
      const waterRows = workspace.data.water || [];
      const assessments = analysis.waterAssessments || {};
      const searchNumber = (value, digits) => {
        if (value === null || value === undefined || value === '') return '';
        const number = Number(value);
        if (!Number.isFinite(number)) return '';
        return `${String(value)} ${fmtNum(number, digits)}`;
      };
      const searchField = (label, value, digits) => {
        if (value === null || value === undefined || value === '') return '';
        if (digits === undefined) return `${label} ${String(value)}`;
        const numbers = searchNumber(value, digits);
        return numbers ? `${label} ${numbers}` : '';
      };
      const matchesText = (text) => {
        if (!tokens.length) return false;
        const haystack = String(text || '').toLowerCase();
        return tokens.every((token) => haystack.includes(token));
      };
      const pondSearchText = (pond) => [
        pond.name,
        searchField(T(locale, '养殖模式', 'Culture mode'), cultureModeLabel(locale, pondCultureMode(pond))),
        searchField(T(locale, '面积', 'Area'), pond.areaMu, 2),
        searchField(T(locale, '放苗日期', 'Stocking date'), pond.stockingDate),
        searchField(T(locale, '放苗密度', 'Stocking density'), pond.stockingDensity, 2),
        searchField(T(locale, '白虾密度', 'White shrimp density'), pond.whiteDensity, 2),
        searchField(T(locale, '沼虾密度', 'Macro shrimp density'), pond.macroDensity, 2),
        searchField(T(locale, '抓虾日期', 'Harvest date'), pond.harvestDate),
        searchField(T(locale, '抓白虾日期', 'White harvest date'), pond.harvestWhiteDate),
        searchField(T(locale, '抓沼虾日期', 'Macro harvest date'), pond.harvestMacroDate),
        searchField(T(locale, '产量', 'Output'), pond.outputJin, 1),
        searchField(T(locale, '投料量', 'Feed used'), pond.feedUsedJin, 1),
        searchField(T(locale, '白虾产量', 'White shrimp output'), pond.whiteOutputJin, 1),
        searchField(T(locale, '白虾投料量', 'White shrimp feed used'), pond.whiteFeedUsedJin, 1),
        searchField(T(locale, '沼虾产量', 'Macro shrimp output'), pond.macroOutputJin, 1),
        searchField(T(locale, '沼虾投料量', 'Macro shrimp feed used'), pond.macroFeedUsedJin, 1),
        searchField(T(locale, '累计投喂', 'Total feed'), pond.feed?.totalJin, 1),
        pond.fcr != null ? `${T(locale, '料比', 'FCR')} ${fmtNum(pond.fcr, 2)}` : '',
      ].filter(Boolean).join(' ');
      const feedSearchText = (row) => {
        const meals = Array.isArray(row.meals) ? row.meals : [];
        const mealText = meals.map((meal, index) => (
          meal !== null && meal !== undefined && meal !== ''
            ? `${T(locale, `第${index + 1}餐`, `Meal ${index + 1}`)} ${searchNumber(meal, 2)}`
            : ''
        )).filter(Boolean).join(' ');
        return [
          row.date,
          pondName(row.pondId),
          searchField(T(locale, '操作', 'Actions'), row.operation),
          searchField(T(locale, '备注', 'Notes'), row.note),
          formatBrands(row.brands) ? `${T(locale, '品牌', 'Brands')} ${formatBrands(row.brands)}` : '',
          searchField(T(locale, '养殖天数', 'Culture day'), row.day),
          searchField(T(locale, '合计', 'Total'), row.totalJin, 1),
          mealText,
        ].filter(Boolean).join(' ');
      };
      const waterSearchText = (row) => [
        row.date,
        row.time,
        pondName(row.pondId),
        searchField('pH', row.ph, 2),
        searchField(T(locale, '氨氮', 'Ammonia'), row.ammonia, 2),
        searchField(T(locale, '亚盐', 'Nitrite'), row.nitrite, 2),
        searchField(T(locale, '总碱', 'Alkalinity'), row.alkalinity, 1),
        searchField(T(locale, '总硬', 'Hardness'), row.hardness, 1),
        searchField(T(locale, '钙', 'Calcium'), row.calcium, 1),
        searchField(T(locale, '镁', 'Magnesium'), row.magnesium, 1),
        statusLabel(locale, assessments[row.id]?.level),
      ].filter(Boolean).join(' ');
      const pondMatches = tokens.length
        ? ponds.filter((pond) => matchesText(pondSearchText(pond)))
        : [];
      const feedMatches = tokens.length
        ? feedRows.filter((row) => matchesText(feedSearchText(row)))
          .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        : [];
      const waterMatches = tokens.length
        ? waterRows.filter((row) => matchesText(waterSearchText(row)))
          .sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))
            || String(b.time || '').localeCompare(String(a.time || '')))
        : [];
      const totalMatches = pondMatches.length + feedMatches.length + waterMatches.length;
      const MAX_RESULTS = 6;
      const resultButton = (title, sub, onClick) => h('button', {
        type: 'button', className: 'pond-quick-result', onClick,
      },
      h('span', { className: 'pond-quick-result-main' },
        h('span', { className: 'pond-quick-result-title' }, title),
        sub ? h('span', { className: 'pond-quick-result-sub' }, sub) : null),
      h('span', { className: 'pond-quick-result-action' },
        h(Icon, { name: 'edit', size: 13 }),
        T(locale, '编辑', 'Edit')));
      const section = (label, count, items, build) => {
        if (!count) return null;
        return h('section', { key: label, className: 'pond-quick-section' },
          h('h3', { className: 'pond-quick-section-title' },
            label, h('span', { className: 'pond-quick-section-count' }, `(${count})`)),
          items.slice(0, MAX_RESULTS).map((item, index) => h(React.Fragment, { key: index }, build(item))),
          count > MAX_RESULTS
            ? h('div', { className: 'pond-quick-more' },
              T(locale, `仅显示前 ${MAX_RESULTS} 条，请补充关键词`, `Showing first ${MAX_RESULTS}; refine the search`))
            : null);
      };
      const resultBlocks = [];
      if (tokens.length) {
        if (totalMatches) {
          resultBlocks.push(section(T(locale, '塘口', 'Ponds'), pondMatches.length, pondMatches, (pond) => resultButton(
            pond.name,
            [cultureModeLabel(locale, pondCultureMode(pond)),
              pond.areaMu != null ? T(locale, `${fmtNum(pond.areaMu, 2)} 亩`, `${fmtNum(pond.areaMu, 2)} mu`) : null,
            ].filter(Boolean).join(' · '),
            () => onEditPond(pond),
          )));
          resultBlocks.push(section(T(locale, '投喂记录', 'Feed records'), feedMatches.length, feedMatches, (row) => resultButton(
            `${row.date} · ${pondName(row.pondId)}`,
            [
              row.operation, row.note, formatBrands(row.brands),
              T(locale, `合计 ${fmtNum(row.totalJin, 1)} 斤`, `total ${fmtNum(row.totalJin, 1)} jin`),
            ].filter(Boolean).join(' · '),
            () => onEditFeed(row),
          )));
          resultBlocks.push(section(T(locale, '水质记录', 'Water records'), waterMatches.length, waterMatches, (row) => resultButton(
            `${row.date}${row.time ? ` · ${row.time}` : ''} · ${pondName(row.pondId)}`,
            T(locale,
              `pH ${fmtNum(row.ph, 2)} · 氨氮 ${fmtNum(row.ammonia, 2)} · 亚盐 ${fmtNum(row.nitrite, 2)} · ${statusLabel(locale, assessments[row.id]?.level)}`,
              `pH ${fmtNum(row.ph, 2)} · ammonia ${fmtNum(row.ammonia, 2)} · nitrite ${fmtNum(row.nitrite, 2)} · ${statusLabel(locale, assessments[row.id]?.level)}`),
            () => onEditWater(row),
          )));
        } else {
          resultBlocks.push(h('div', { key: 'empty', className: 'pond-quick-hint' },
            T(locale, '没有找到匹配的塘口、投喂记录或水质记录。', 'No matching ponds, feed or water records.')));
        }
      } else {
        resultBlocks.push(h('div', { key: 'hint', className: 'pond-quick-hint' },
          T(locale, '输入关键词搜索当前养殖场的塘口、投喂记录和水质记录；点击结果直接编辑。', 'Type to search ponds, feed and water records in this farm; click a result to edit it.')));
      }
      return h(ModalShell, {
        title: T(locale, `搜索 / 编辑 · ${workspace.name || ''}`, `Search / edit · ${workspace.name || ''}`),
        onClose,
      },
      h('div', { className: 'pond-modal-body' },
        h(Field, { label: T(locale, '搜索当前养殖场', 'Search this farm') },
          h('input', {
            className: 'pond-input', type: 'search', value: query, 'data-autofocus': true,
            placeholder: T(locale, '塘口、日期、投喂操作、备注、水质时间…', 'Pond, date, feed action, note, water time…'),
            onChange: (event) => setQuery(event.target.value),
          })),
        h('div', { className: 'pond-quick-actions' },
          h(Button, { variant: 'primary', icon: 'plus', onClick: onAddPond }, T(locale, '添加塘口', 'Add pond')),
          h(Button, {
            icon: 'plus', disabled: !ponds.length,
            title: ponds.length ? undefined : T(locale, '请先添加塘口', 'Add a pond first'),
            onClick: () => { if (ponds.length) onAddFeed(); },
          }, T(locale, '新增投喂', 'Add feed')),
          h(Button, {
            icon: 'plus', disabled: !ponds.length,
            title: ponds.length ? undefined : T(locale, '请先添加塘口', 'Add a pond first'),
            onClick: () => { if (ponds.length) onAddWater(); },
          }, T(locale, '新增水质', 'Add water'))),
        h('div', { className: 'pond-quick-results' },
          tokens.length
            ? h('div', { className: 'pond-quick-hint', role: 'status', 'aria-live': 'polite', style: { paddingTop: 0 } },
              T(locale, `共 ${totalMatches} 条匹配结果`, `${totalMatches} matches`))
            : null,
          ...resultBlocks)));
    }

    function AgentFeedTrendChart({ workspace, analysis, locale, pondId }) {
      const ponds = Array.isArray(analysis?.ponds) ? analysis.ponds : [];
      const feedRows = Array.isArray(workspace?.data?.feed) ? workspace.data.feed : [];
      const selected = pondId ? ponds.filter((pond) => pond.id === pondId) : ponds;
      const allowed = new Set(selected.map((pond) => pond.id));
      const dates = [...new Set(feedRows
        .filter((row) => allowed.has(row.pondId) && row.date)
        .map((row) => row.date))].sort();
      const series = selected.map((pond) => {
        const byDate = new Map();
        for (const row of feedRows) {
          if (row.pondId !== pond.id || !row.date) continue;
          const value = Number(row.totalJin);
          if (!Number.isFinite(value)) continue;
          byDate.set(row.date, (byDate.get(row.date) || 0) + value);
        }
        const originalIndex = ponds.findIndex((item) => item.id === pond.id);
        return {
          key: pond.id,
          name: pond.name,
          color: POND_COLORS[(originalIndex >= 0 ? originalIndex : 0) % POND_COLORS.length],
          values: dates.map((date) => (byDate.has(date) ? Math.round((byDate.get(date) + Number.EPSILON) * 100) / 100 : null)),
        };
      });
      const title = selected.length === 1
        ? T(locale, `投料趋势图 · ${selected[0].name}`, `Feed trend · ${selected[0].name}`)
        : T(locale, '投料趋势图 · 全部塘口', 'Feed trend · all ponds');
      return h('div', { className: 'pond-agent-chart' },
        h('div', { className: 'pond-agent-chart-title' }, title),
        h(LineChart, {
          dates,
          series,
          locale,
          yUnit: T(locale, '斤/天', 'jin/day'),
          emptyText: T(locale, '当前工作台暂无投料数据。', 'No feeding data in this workbench yet.'),
          ariaLabel: title,
        }));
    }

    function agentActionDetails(locale, actions) {
      if (!Array.isArray(actions)) return [];
      const lines = [];
      for (const action of actions) {
        if (!action || action.type !== 'upsert_feed') continue;
        const meals = Array.isArray(action.meals) ? action.meals : [];
        const parts = [
          action.created ? T(locale, '已新增', 'Added') : T(locale, '已更新', 'Updated'),
        ];
        const where = [action.pondName, action.date].filter(Boolean).join(' · ');
        if (where) parts.push(where);
        if (action.day !== null && action.day !== undefined) {
          parts.push(`${T(locale, '养殖天数', 'Culture day')} ${action.day}`);
        }
        parts.push([1, 2, 3, 4].map((number) => (
          `${T(locale, `第${number}餐`, `Meal ${number}`)} ${fmtNum(meals[number - 1], 2)}`
        )).join(' / '));
        parts.push(`${T(locale, '合计', 'Total')} ${fmtNum(action.totalJin, 2)} ${T(locale, '斤', 'jin')}`);
        const brandLine = formatBrands(action.brands);
        if (brandLine) parts.push(`${T(locale, '品牌', 'Brands')} ${brandLine}`);
        if (action.operation) parts.push(`${T(locale, '操作', 'Actions')} ${action.operation}`);
        if (action.note) parts.push(`${T(locale, '备注', 'Notes')} ${action.note}`);
        lines.push(parts.join(' · '));
      }
      return lines;
    }

    function WorkbenchAgentModal({ workspace, analysis, locale, messages, busy, onSend, onClose }) {
      const [input, setInput] = useState('');
      const logRef = useRef(null);
      const visibleMessages = pruneAgentMessages(messages);
      const welcomeText = T(locale,
        '可以问我塘口数据、水质和投喂情况。比如：4号塘氨氮偏高，结合最近投喂和水质分析原因，并整理成报告文档。也可以直接让我记录投喂或查看投料趋势图。',
        'Ask me about pond data, water quality and feeding. For example: "Pond 4 ammonia is high; analyze the recent feeding and water records and compile a report document." You can also ask me to record feeding or show the feed trend.');

      useEffect(() => {
        const node = logRef.current;
        if (node) node.scrollTop = node.scrollHeight;
      }, [messages, busy]);

      function submit() {
        const text = String(input || '').trim();
        if (!text || busy) return;
        setInput('');
        onSend(text);
      }

      function downloadDocument(document) {
        if (!document || typeof document.content !== 'string') return;
        const title = document.title || T(locale, '养殖数据工作台报告', 'Pond data report');
        downloadText(`${safeFileName(title)}.md`, document.content, 'text/markdown;charset=utf-8');
      }

      const renderedMessages = visibleMessages.map((message) => {
        const details = message.role === 'assistant' && message.tone !== 'error'
          ? agentActionDetails(locale, message.actions)
          : [];
        return h('div', {
          key: message.id,
          className: 'pond-agent-msg',
          'data-role': message.role,
          'data-tone': message.tone || undefined,
        },
        h('div', { className: 'pond-agent-bubble' },
          h('div', { className: 'pond-agent-msg-text' }, message.text || ''),
          details.length
            ? h('div', { className: 'pond-agent-details' },
              details.map((line, index) => h('div', { key: index }, line)))
            : null,
          message.document
            ? h('div', { className: 'pond-agent-doc-wrap' },
              h('div', { className: 'pond-agent-doc' },
                h('div', { className: 'pond-agent-doc-main' },
                  h(Icon, { name: 'document', size: 16 }),
                  h('div', { className: 'pond-agent-doc-copy' },
                    h('p', { className: 'pond-agent-doc-title' }, message.document.title || T(locale, '分析文档', 'Analysis document')),
                    h('span', { className: 'pond-agent-doc-meta' }, T(locale, 'AI 生成 · Markdown 文档', 'AI-generated · Markdown document')))),
                h(Button, {
                  size: 'sm', variant: 'primary', icon: 'download',
                  onClick: () => downloadDocument(message.document),
                }, T(locale, '下载文档', 'Download'))),
              h('details', { className: 'pond-agent-doc-preview' },
                h('summary', null, T(locale, '预览文档', 'Preview document')),
                h('pre', { className: 'pond-agent-doc-content' }, message.document.content || '')))
            : null,
          message.chart ? h(AgentFeedTrendChart, {
            workspace,
            analysis,
            locale,
            pondId: message.chart.pondId || null,
          }) : null));
      });

      return h(ModalShell, {
        title: T(locale, `AI 助手 · ${workspace.name || ''}`, `AI assistant · ${workspace.name || ''}`),
        onClose,
        size: 'lg',
      },
      h('div', { className: 'pond-agent-body' },
        h('div', {
          className: 'pond-agent-log', ref: logRef, role: 'log', 'aria-live': 'polite',
          'aria-busy': busy ? 'true' : 'false',
        },
        !visibleMessages.length
          ? h('div', { className: 'pond-agent-msg', 'data-role': 'assistant' },
            h('div', { className: 'pond-agent-bubble' },
              h('div', { className: 'pond-agent-msg-text' }, welcomeText)))
          : null,
        ...renderedMessages,
        busy
          ? h('div', { className: 'pond-agent-msg', 'data-role': 'assistant' },
            h('div', { className: 'pond-agent-bubble pond-agent-typing', role: 'status' },
              h('span', { className: 'pond-agent-typing-dot' }),
              h('span', { className: 'pond-agent-typing-dot' }),
              h('span', { className: 'pond-agent-typing-dot' }),
              h('span', null, T(locale, '正在分析工作台…', 'Analyzing the workbench…'))))
          : null),
        h('div', { className: 'pond-agent-composer' },
          h('textarea', {
            className: 'pond-textarea pond-agent-input',
            rows: 2,
            value: input,
            disabled: busy,
            placeholder: T(locale, '问数据、分析问题、录入投喂，或让我整理成文档', 'Ask about data, analyze an issue, record feeding, or ask for a document'),
            'aria-label': T(locale, '给 AI 助手的指令', 'AI assistant message'),
            'data-autofocus': true,
            onChange: (event) => setInput(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent?.isComposing) {
                event.preventDefault();
                submit();
              }
            },
          }),
          h(Button, {
            variant: 'primary',
            disabled: busy || !String(input || '').trim(),
            onClick: submit,
          }, busy ? T(locale, '处理中…', 'Working…') : T(locale, '发送', 'Send')))));
    }

    function Toast({ toast, onClose }) {
      const locale = useActiveLocale();
      if (!toast) return null;
      const tone = toast.tone || 'success';
      const iconName = tone === 'danger' ? 'alert' : 'check';
      return h(Portal, null,
        h('div', {
          className: 'pond-ui pond-toast',
          'data-tone': tone,
          role: tone === 'danger' ? 'alert' : 'status',
          'aria-live': tone === 'danger' ? 'assertive' : 'polite',
        },
        h('span', { style: { marginTop: 1, color: tone === 'danger' ? C.error : tone === 'success' ? C.ok : C.brand } }, h(Icon, { name: iconName, size: 16 })),
        h('span', { style: { flex: '1 1 auto', minWidth: 0 } }, toast.text),
        h('button', {
          type: 'button', className: 'pond-btn pond-btn-ghost pond-btn-sm', style: { height: 20, width: 20, padding: 0 },
          'aria-label': T(locale, '关闭提示', 'Dismiss'),
          onClick: onClose,
        }, h(Icon, { name: 'close', size: 13 }))));
    }

    function FarmWorkspace({ farmId, onBack }) {
      const locale = useActiveLocale();
      const [state, setState] = useState({ status: 'loading', workspace: null, analysis: null, error: '' });
      const [reloadCounter, setReloadCounter] = useState(0);
      const [tab, setTab] = useState('overview');
      const [feedSeed, setFeedSeed] = useState(null);
      const [waterSeed, setWaterSeed] = useState(null);
      const [pondForm, setPondForm] = useState(null);
      const [agentOpen, setAgentOpen] = useState(false);
      const [agentMessages, setAgentMessages] = useState([]);
      const [agentBusy, setAgentBusy] = useState(false);
      const agentBusyRef = useRef(false);
      const agentMessageSeq = useRef(0);
      const [fabPos, setFabPos] = useState(null);
      const [fabDragging, setFabDragging] = useState(false);
      const [confirmRequest, setConfirmRequest] = useState(null);
      const [toast, setToast] = useState(null);
      const toastTimer = useRef(null);
      const tabsRef = useRef(null);
      const rootRef = useRef(null);
      const fabRef = useRef(null);
      const fabDrag = useRef(null);
      const fabMoved = useRef(false);
      const fabSuppressClick = useRef(false);

      const notify = useCallback((text, tone = 'success') => {
        setToast({ text, tone });
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), 4500);
      }, []);
      useEffect(() => () => {
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
      }, []);

      useEffect(() => {
        let cancelled = false;
        const refreshOnReturn = () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          api('workspace', { farmId }, locale)
            .then((data) => {
              if (cancelled || !data || !data.workspace || !data.analysis) return;
              setState((previous) => (previous.status === 'ready'
                ? { status: 'ready', workspace: data.workspace, analysis: data.analysis, error: '' }
                : previous));
            })
            .catch(() => {});
        };
        window.addEventListener('focus', refreshOnReturn);
        document.addEventListener('visibilitychange', refreshOnReturn);
        return () => {
          cancelled = true;
          window.removeEventListener('focus', refreshOnReturn);
          document.removeEventListener('visibilitychange', refreshOnReturn);
        };
      }, [locale, farmId]);

      useEffect(() => {
        let cancelled = false;
        setState((previous) => ({ ...previous, status: 'loading', error: '' }));
        api('workspace', { farmId }, locale)
          .then((data) => {
            if (cancelled) return;
            setState({ status: 'ready', workspace: data.workspace, analysis: data.analysis, error: '' });
            setAgentMessages(pruneAgentMessages(data.workspace?.agentHistory));
          })
          .catch((err) => {
            if (cancelled) return;
            setState({ status: 'error', workspace: null, analysis: null, error: err && err.message ? err.message : String(err) });
          });
        return () => { cancelled = true; };
      }, [locale, reloadCounter, farmId]);

      function clampFab(left, top) {
        const root = rootRef.current;
        const fab = fabRef.current;
        if (!root || !fab) return { left, top };
        const margin = 8;
        const maxLeft = Math.max(margin, root.clientWidth - fab.offsetWidth - margin);
        const maxTop = Math.max(margin, root.clientHeight - fab.offsetHeight - margin);
        return {
          left: Math.min(Math.max(left, margin), maxLeft),
          top: Math.min(Math.max(top, margin), maxTop),
        };
      }

      function startFabDrag(event) {
        if (event.button !== undefined && event.button !== 0) return;
        if (fabDrag.current) return;
        const root = rootRef.current;
        const fab = fabRef.current;
        if (!root || !fab) return;
        const rootRect = root.getBoundingClientRect();
        const fabRect = fab.getBoundingClientRect();
        fabDrag.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          startLeft: fabRect.left - rootRect.left,
          startTop: fabRect.top - rootRect.top,
          left: fabRect.left - rootRect.left,
          top: fabRect.top - rootRect.top,
        };
        fabMoved.current = false;
        fabSuppressClick.current = false;
        setFabDragging(true);
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Pointer capture is best-effort; dragging still works when the pointer stays on the button.
        }
      }

      function moveFabDrag(event) {
        const drag = fabDrag.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!fabMoved.current && Math.hypot(dx, dy) >= 4) fabMoved.current = true;
        if (!fabMoved.current) return;
        event.preventDefault();
        const next = clampFab(drag.startLeft + dx, drag.startTop + dy);
        drag.left = next.left;
        drag.top = next.top;
        const fab = fabRef.current;
        if (fab) {
          fab.style.left = `${next.left}px`;
          fab.style.top = `${next.top}px`;
          fab.style.right = 'auto';
          fab.style.bottom = 'auto';
        }
      }

      function endFabDrag(event) {
        const drag = fabDrag.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        try {
          event.currentTarget.releasePointerCapture(event.pointerId);
        } catch {
          // Ignore a capture that was already released.
        }
        fabDrag.current = null;
        setFabDragging(false);
        if (fabMoved.current) {
          setFabPos({ left: drag.left, top: drag.top });
          fabSuppressClick.current = true;
          window.setTimeout(() => { fabSuppressClick.current = false; }, 120);
        }
      }

      function openAgent() {
        if (fabSuppressClick.current) return;
        setAgentOpen(true);
      }

      useEffect(() => {
        const root = rootRef.current;
        if (!root) return undefined;
        const adjust = () => setFabPos((previous) => {
          if (!previous) return previous;
          const next = clampFab(previous.left, previous.top);
          return next.left === previous.left && next.top === previous.top ? previous : next;
        });
        window.addEventListener('resize', adjust);
        const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(adjust) : null;
        if (observer) observer.observe(root);
        return () => {
          window.removeEventListener('resize', adjust);
          if (observer) observer.disconnect();
        };
      }, [state.status, tab, farmId]);

      const applyData = useCallback((data) => {
        if (data && data.workspace && data.analysis) {
          setState({ status: 'ready', workspace: data.workspace, analysis: data.analysis, error: '' });
        } else {
          setReloadCounter((value) => value + 1);
        }
      }, []);

      async function sendAgentMessage(text) {
        const message = String(text || '').trim();
        if (!message || agentBusyRef.current) return;
        const nowMs = Date.now();
        agentMessageSeq.current += 1;
        const userMessage = {
          id: `agent-${nowMs}-${agentMessageSeq.current}`,
          role: 'user',
          text: message,
          createdAt: nowMs,
        };
        setAgentMessages((previous) => [...pruneAgentMessages(previous), userMessage]);
        agentBusyRef.current = true;
        setAgentBusy(true);
        try {
          const data = await api('agent_chat', { farmId, message }, locale);
          if (data && data.workspace && data.analysis) applyData(data);
          if (Array.isArray(data?.history) && data.history.length) {
            setAgentMessages(pruneAgentMessages(data.history));
          } else {
            agentMessageSeq.current += 1;
            setAgentMessages((previous) => [...previous, {
              id: `agent-${Date.now()}-${agentMessageSeq.current}`,
              role: 'assistant',
              text: data?.reply || T(locale, '已处理。', 'Done.'),
              actions: Array.isArray(data?.actions) ? data.actions : [],
              chart: data?.chart || null,
              document: data?.document || null,
              createdAt: Date.now(),
            }]);
          }
        } catch (error) {
          agentMessageSeq.current += 1;
          const detail = error && error.message ? error.message : String(error);
          setAgentMessages((previous) => [...previous, {
            id: `agent-${Date.now()}-${agentMessageSeq.current}`,
            role: 'assistant',
            tone: 'error',
            text: T(locale, `处理失败：${detail}`, `Failed: ${detail}`),
            createdAt: Date.now(),
          }]);
        } finally {
          agentBusyRef.current = false;
          setAgentBusy(false);
        }
      }

      function selectTab(next) {
        setFeedSeed(null);
        setWaterSeed(null);
        setTab(next);
      }

      function navigate(next, options = {}) {
        if (options && options.pondId) {
          if (next === 'feed') setFeedSeed(options.pondId);
          if (next === 'water') setWaterSeed(options.pondId);
        } else {
          if (next === 'feed') setFeedSeed(null);
          if (next === 'water') setWaterSeed(null);
        }
        setTab(next);
      }

      if (state.status === 'loading') {
        return h('div', { className: 'pond-ui pond-root' },
          h('div', { className: 'pond-loading', role: 'status', 'aria-live': 'polite' },
            h('div', { className: 'pond-spinner', 'aria-hidden': 'true' }),
            h('span', null, T(locale, '正在加载养殖场数据…', 'Loading farm data…'))));
      }
      if (state.status === 'error' || !state.workspace || !state.analysis) {
        return h('div', { className: 'pond-ui pond-root' },
          h('div', { className: 'pond-loading' },
            h('div', { style: { maxWidth: 520, textAlign: 'center' } },
              h('div', { style: { fontSize: 15, fontWeight: 600, color: C.text, marginBottom: 8 } }, T(locale, '养殖场数据加载失败', 'Could not load farm data')),
              h('div', { className: 'pond-small', style: { lineHeight: 1.6, marginBottom: 14 } }, state.error || T(locale, '请稍后重试。', 'Please try again shortly.')),
              h('div', { className: 'pond-inline-actions', style: { justifyContent: 'center' } },
                h(Button, { variant: 'ghost', icon: 'left', onClick: onBack }, T(locale, '返回养殖场', 'All farms')),
                h(Button, { variant: 'primary', icon: 'refresh', onClick: () => setReloadCounter((value) => value + 1) }, T(locale, '重试', 'Retry'))))));
      }

      const { workspace, analysis } = state;
      const tabs = [
        { id: 'overview', label: T(locale, '总览', 'Overview') },
        { id: 'feed', label: T(locale, '投喂记录', 'Feed'), count: workspace.data.feed.length },
        { id: 'water', label: T(locale, '水质记录', 'Water'), count: workspace.data.water.length },
        { id: 'ponds', label: T(locale, '塘口档案', 'Ponds'), count: workspace.data.ponds.length },
        { id: 'import', label: T(locale, '导入 / 备份', 'Import / backup') },
      ];
      const source = workspace.source || {};
      const datasetInfo = source.fileName
        ? T(locale,
          `数据集 ${source.baseName || '—'}（${source.fileName}） · 最近导入 ${formatDateTime(source.importedAt, locale)}`,
          `Dataset ${source.baseName || '—'} (${source.fileName}) · last import ${formatDateTime(source.importedAt, locale)}`)
        : T(locale, '尚未导入文件；可直接添加塘口并录入记录，导入仅作为批量/备用方式。', 'No file imported yet; add ponds and records directly — import is only a batch/backup option.');
      const headerSubtitle = `${workspace.location ? `${workspace.location} · ` : ''}${T(locale, '养殖数据工作台', 'Pond data studio')} · ${datasetInfo}`;
        const showInsightDock = tab === 'overview' && (analysis.ponds?.length || 0) > 0;
        const rootClass = 'pond-ui pond-root pond-has-fab';
      const dragPosition = fabDragging && fabDrag.current
        ? { left: fabDrag.current.left, top: fabDrag.current.top }
        : null;
      const fabPosition = dragPosition || fabPos;
      const fabStyle = fabPosition
        ? { left: fabPosition.left, top: fabPosition.top, right: 'auto', bottom: 'auto' }
        : undefined;
      function onTabKeyDown(event) {
        const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        const currentIndex = tabs.findIndex((item) => item.id === tab);
        let nextIndex = currentIndex;
        if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
        else if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = tabs.length - 1;
        const next = tabs[nextIndex];
        if (!next) return;
        selectTab(next.id);
        window.requestAnimationFrame(() => {
          const element = tabsRef.current?.querySelector(`[data-tab="${next.id}"]`);
          if (element && typeof element.focus === 'function') element.focus();
        });
      }

      return h('div', { ref: rootRef, className: rootClass },
        h('header', { className: 'pond-header' },
          h('div', { className: 'pond-header-main' },
            h('div', { style: { minWidth: 0 } },
              h('button', { type: 'button', className: 'pond-breadcrumb', onClick: onBack },
                h(Icon, { name: 'left', size: 14 }),
                T(locale, '全部养殖场', 'All farms')),
              h('h1', { className: 'pond-title' }, workspace.name || T(locale, '养殖场', 'Farm')),
              h('p', { className: 'pond-subtitle' }, headerSubtitle)),
            h('div', { className: 'pond-header-actions' },
              h(Button, {
                variant: 'ghost', icon: 'refresh', title: T(locale, '重新读取数据', 'Reload data'),
                onClick: () => setReloadCounter((value) => value + 1),
              }, T(locale, '刷新', 'Refresh')),
              h(Button, {
                variant: 'ghost', icon: 'upload',
                title: T(locale, '批量导入或恢复备份（备用方式）', 'Batch import or restore a backup (fallback)'),
                onClick: () => selectTab('import'),
              }, T(locale, '导入 / 备份', 'Import / backup')),
              h(Button, { variant: 'primary', icon: 'plus', onClick: () => setPondForm({}) }, T(locale, '添加塘口', 'Add pond')))),
          h('div', { ref: tabsRef, className: 'pond-tabs', role: 'tablist', 'aria-label': T(locale, '养殖数据工作台导航', 'Pond data studio navigation') },
            tabs.map((item) => h('button', {
              key: item.id,
              type: 'button',
              role: 'tab',
              id: `pond-tab-${item.id}`,
              'data-tab': item.id,
              'aria-selected': tab === item.id,
              'aria-controls': tab === item.id ? 'pond-panel-active' : undefined,
              tabIndex: tab === item.id ? 0 : -1,
              className: 'pond-tab',
              onClick: () => selectTab(item.id),
              onKeyDown: onTabKeyDown,
            },
            item.label,
            item.count !== undefined ? h('span', { className: 'pond-tab-count' }, String(item.count)) : null)))),
            h('div', { className: `pond-content pond-content-with-fab${showInsightDock ? ' pond-content-with-insight-dock' : ''}` },
          h('div', {
            className: 'pond-content-inner',
            id: 'pond-panel-active',
            role: 'tabpanel',
            'aria-labelledby': `pond-tab-${tab}`,
          },
          tab === 'overview' ? h(OverviewTab, { workspace, analysis, locale, navigate, onAddPond: () => setPondForm({}) }) : null,
          tab === 'feed' ? h(FeedTab, {
            key: `feed-${feedSeed || 'all'}`, workspace, analysis, farmId, locale, notify, onChanged: applyData, askConfirm: setConfirmRequest, initialPondId: feedSeed, navigate, onAddPond: () => setPondForm({}),
          }) : null,
          tab === 'water' ? h(WaterTab, {
            key: `water-${waterSeed || 'all'}`, workspace, analysis, farmId, locale, notify, onChanged: applyData, askConfirm: setConfirmRequest, initialPondId: waterSeed, navigate, onAddPond: () => setPondForm({}),
          }) : null,
          tab === 'ponds' ? h(PondsTab, {
            workspace, analysis, farmId, locale, notify, onChanged: applyData, askConfirm: setConfirmRequest,
            onAddPond: () => setPondForm({}),
            onEditPond: (pond) => setPondForm(pond),
          }) : null,
          tab === 'import' ? h(ImportTab, { workspace, analysis, farmId, locale, notify, onChanged: applyData, askConfirm: setConfirmRequest }) : null)),
        showInsightDock ? h(InsightsDock, { insights: analysis.insights || [], locale, farmId }) : null,
        h('button', {
          ref: fabRef,
          type: 'button',
          className: `pond-fab${fabDragging ? ' pond-fab-dragging' : ''}`,
          style: fabStyle,
          title: T(locale, '拖动调整位置，点击打开 AI 助手', 'Drag to move; click to open the AI assistant'),
          'aria-label': T(locale, '打开 AI 助手（可拖动）', 'Open AI assistant (draggable)'),
          'aria-haspopup': 'dialog',
          'aria-expanded': agentOpen ? 'true' : 'false',
          onPointerDown: startFabDrag,
          onPointerMove: moveFabDrag,
          onPointerUp: endFabDrag,
          onPointerCancel: endFabDrag,
          onLostPointerCapture: () => {
            const drag = fabDrag.current;
            if (!drag) return;
            fabDrag.current = null;
            setFabDragging(false);
            if (fabMoved.current) {
              setFabPos({ left: drag.left, top: drag.top });
              fabSuppressClick.current = true;
              window.setTimeout(() => { fabSuppressClick.current = false; }, 120);
            }
          },
          onDragStart: (event) => event.preventDefault(),
          onClick: openAgent,
        },
        h(Icon, { name: 'assistant', size: 17 }),
        h('span', null, T(locale, 'AI 助手', 'AI assistant'))),
        pondForm ? h(PondFormModal, {
          pond: pondForm,
          farmId,
          locale,
          notify,
          onClose: () => setPondForm(null),
          onSaved: applyData,
        }) : null,
        agentOpen ? h(WorkbenchAgentModal, {
          workspace,
          analysis,
          locale,
          messages: agentMessages,
          busy: agentBusy,
          onSend: sendAgentMessage,
          onClose: () => setAgentOpen(false),
        }) : null,
        toast ? h(Toast, { toast, onClose: () => setToast(null) }) : null,
        confirmRequest ? h(ConfirmDialog, { request: confirmRequest, onClose: () => setConfirmRequest(null) }) : null);
    }

    function FarmFormModal({ farm, locale, onClose, onSaved, notify }) {
      const isEdit = Boolean(farm.id);
      const [name, setName] = useState(farm.name || '');
      const [location, setLocation] = useState(farm.location || '');
      const [note, setNote] = useState(farm.note || '');
      const [saving, setSaving] = useState(false);
      const [error, setError] = useState('');

      async function submit(event) {
        event.preventDefault();
        if (saving) return;
        setSaving(true);
        setError('');
        try {
          const cleanName = name.trim();
          if (!cleanName) throw new Error(T(locale, '养殖场名称不能为空', 'Farm name is required'));
          const payload = { name: cleanName, location: location.trim(), note: note.trim() };
          if (isEdit) payload.id = farm.id;
          const data = await api(isEdit ? 'update_farm' : 'create_farm', payload, locale);
          notify(isEdit ? T(locale, '养殖场已更新', 'Farm updated') : T(locale, '养殖场已创建', 'Farm created'), 'success');
          onSaved(data);
          onClose();
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setSaving(false);
        }
      }

      return h(ModalShell, {
        title: isEdit ? T(locale, '编辑养殖场', 'Edit farm') : T(locale, '新增养殖场', 'Add farm'),
        onClose: saving ? () => {} : onClose,
      },
      h('form', { className: 'pond-modal-body', onSubmit: submit, noValidate: true },
        h(Field, { label: T(locale, '养殖场名称', 'Farm name') },
          h('input', {
            className: 'pond-input', type: 'text', value: name, maxLength: 80, 'data-autofocus': true,
            placeholder: T(locale, '例如：一号养殖场', 'e.g. Farm 1'),
            onChange: (event) => setName(event.target.value),
          })),
        h(Field, { label: T(locale, '位置 / 地址（可选）', 'Location (optional)') },
          h('input', {
            className: 'pond-input', type: 'text', value: location, maxLength: 200,
            placeholder: T(locale, '例如：东区 / 某镇', 'e.g. East district'),
            onChange: (event) => setLocation(event.target.value),
          })),
        h(Field, { label: T(locale, '备注（可选）', 'Notes (optional)') },
          h('textarea', {
            className: 'pond-textarea', value: note, rows: 3, maxLength: 2000,
            placeholder: T(locale, '面积、负责人或其它说明…', 'Area, owner or other notes…'),
            onChange: (event) => setNote(event.target.value),
          })),
        !isEdit ? h('div', { className: 'pond-small pond-muted', style: { lineHeight: 1.6 } },
          T(locale, '创建后点击养殖场卡片进入工作台，可以直接添加塘口并录入投喂、水质记录；数据导入作为批量迁移或恢复备份的备用方式。', 'After creating, open the farm card to add ponds and enter feed and water records directly; data import is only a fallback for bulk migration or backups.')) : null,
        error ? h('div', { className: 'pond-form-error', role: 'alert' }, error) : null,
        h('div', { className: 'pond-modal-foot' },
          h(Button, { disabled: saving, onClick: onClose }, T(locale, '取消', 'Cancel')),
          h('button', { type: 'submit', className: 'pond-btn pond-btn-primary', disabled: saving },
            saving ? T(locale, '保存中…', 'Saving…') : T(locale, '保存', 'Save')))));
    }

    function FarmCard({ farm, locale, onOpen, onEdit, onDelete }) {
      const summary = farm.summary || {};
      const source = farm.source || {};
      const hasData = (summary.pondCount || 0) > 0 || (summary.totalFeedRecords || 0) > 0 || (summary.waterSampleCount || 0) > 0;
      const meta = (label, value) => h('div', null,
        h('div', { className: 'pond-farm-kpi-label' }, label),
        h('div', { className: 'pond-farm-kpi-value' }, value));
      function open() {
        onOpen(farm.id);
      }
      const stop = (event) => event.stopPropagation();
      return h('article', {
        className: 'pond-pond-card pond-farm-card',
        onClick: open,
      },
      h('div', { className: 'pond-pond-head' },
        h('div', { style: { minWidth: 0 } },
          h('h3', { style: { margin: 0 } },
            h('button', { type: 'button', className: 'pond-farm-name-button', onClick: (event) => { stop(event); open(); } }, farm.name)),
          h('div', { className: 'pond-small pond-muted', style: { marginTop: 3 } }, farm.location || T(locale, '未填写位置', 'No location')),
          farm.note ? h('div', { className: 'pond-farm-note', style: { marginTop: 4 } }, farm.note) : null),
        h('div', { className: 'pond-card-tools' },
          h(Button, { size: 'sm', variant: 'ghost', icon: 'edit', onClick: (event) => { stop(event); onEdit(farm); } }, T(locale, '编辑', 'Edit')),
          h(Button, { size: 'sm', variant: 'ghost', icon: 'trash', onClick: (event) => { stop(event); onDelete(farm); } }, T(locale, '删除', 'Delete')))),
      h('div', { className: 'pond-farm-meta' },
        meta(T(locale, '塘口', 'Ponds'), T(locale, `${summary.pondCount || 0} 口`, `${summary.pondCount || 0} ponds`)),
        meta(T(locale, '水面', 'Area'), T(locale, `${fmtNum(summary.totalAreaMu, 2)} 亩`, `${fmtNum(summary.totalAreaMu, 2)} mu`)),
        meta(T(locale, '累计投喂', 'Total feed'), T(locale, `${fmtNum(summary.totalFeedJin, 1)} 斤`, `${fmtNum(summary.totalFeedJin, 1)} jin`)),
        meta(T(locale, '水质样本', 'Water samples'), T(locale, `${summary.waterSampleCount || 0} 条`, `${summary.waterSampleCount || 0} samples`))),
      farm.topInsight
        ? h('div', { className: 'pond-farm-summary', 'data-tone': farm.topInsight.tone || 'info' },
          h('span', { className: 'pond-severity', 'data-severity': farm.topInsight.severity }, farm.topInsight.severity),
          h('span', { style: { minWidth: 0 } }, farm.topInsight.title))
        : h('div', { className: 'pond-farm-summary' },
          h('span', { style: { color: C.muted } }, hasData
            ? T(locale, '当前没有触发风险洞察，进入工作台查看完整分析。', 'No risk findings triggered; open the workspace for the full analysis.')
            : T(locale, '暂无塘口数据，进入后直接添加塘口或录入记录。', 'No pond data yet; open it to add ponds and enter records directly.'))),
      h('div', { className: 'pond-farm-footer' },
        h('span', { className: 'pond-farm-source' }, source.fileName
          ? T(locale, `数据源：${source.fileName}`, `Source: ${source.fileName}`)
          : hasData ? T(locale, '手工录入数据', 'Entered manually') : T(locale, '暂无数据', 'No data yet')),
        h(Button, { variant: 'primary', size: 'sm', onClick: (event) => { stop(event); open(); } }, T(locale, '进入工作台', 'Open workspace'))));
    }

    function HomePanel({ onOpenFarm }) {
      const locale = useActiveLocale();
      const [state, setState] = useState({ status: 'loading', farms: [], overview: null, error: '' });
      const [reloadCounter, setReloadCounter] = useState(0);
      const [formFarm, setFormFarm] = useState(null);
      const [confirmRequest, setConfirmRequest] = useState(null);
      const [toast, setToast] = useState(null);
      const toastTimer = useRef(null);

      const notify = useCallback((text, tone = 'success') => {
        setToast({ text, tone });
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), 4500);
      }, []);
      useEffect(() => () => {
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
      }, []);

      useEffect(() => {
        let cancelled = false;
        const refreshOnReturn = () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          api('list_farms', {}, locale)
            .then((data) => {
              if (cancelled || !data) return;
              setState((previous) => (previous.status === 'ready'
                ? { status: 'ready', farms: data.farms || [], overview: data.overview || null, error: '' }
                : previous));
            })
            .catch(() => {});
        };
        window.addEventListener('focus', refreshOnReturn);
        document.addEventListener('visibilitychange', refreshOnReturn);
        return () => {
          cancelled = true;
          window.removeEventListener('focus', refreshOnReturn);
          document.removeEventListener('visibilitychange', refreshOnReturn);
        };
      }, [locale]);

      useEffect(() => {
        let cancelled = false;
        setState((previous) => ({ ...previous, status: 'loading', error: '' }));
        api('list_farms', {}, locale)
          .then((data) => {
            if (cancelled) return;
            setState({ status: 'ready', farms: data.farms || [], overview: data.overview || null, error: '' });
          })
          .catch((err) => {
            if (cancelled) return;
            setState({ status: 'error', farms: [], overview: null, error: err && err.message ? err.message : String(err) });
          });
        return () => { cancelled = true; };
      }, [locale, reloadCounter]);

      function removeFarm(farm) {
        const summary = farm.summary || {};
        setConfirmRequest({
          title: T(locale, '删除养殖场', 'Delete farm'),
          message: T(locale,
            `确定删除养殖场「${farm.name}」吗？其下的 ${summary.pondCount || 0} 口塘、${summary.totalFeedRecords || 0} 条投喂和 ${summary.waterSampleCount || 0} 条水质记录会一并删除，且无法恢复。`,
            `Delete farm “${farm.name}”? Its ${summary.pondCount || 0} ponds, ${summary.totalFeedRecords || 0} feed records and ${summary.waterSampleCount || 0} water records will also be removed. This cannot be undone.`),
          confirmLabel: T(locale, '删除养殖场', 'Delete farm'),
          tone: 'danger',
          onConfirm: async () => {
            await api('delete_farm', { id: farm.id, confirm: true }, locale);
            notify(T(locale, '养殖场已删除', 'Farm deleted'), 'success');
            setReloadCounter((value) => value + 1);
          },
        });
      }

      if (state.status === 'loading') {
        return h('div', { className: 'pond-ui pond-root' },
          h('div', { className: 'pond-loading', role: 'status', 'aria-live': 'polite' },
            h('div', { className: 'pond-spinner', 'aria-hidden': 'true' }),
            h('span', null, T(locale, '正在加载养殖场…', 'Loading farms…'))));
      }
      if (state.status === 'error') {
        return h('div', { className: 'pond-ui pond-root' },
          h('div', { className: 'pond-loading' },
            h('div', { style: { maxWidth: 520, textAlign: 'center' } },
              h('div', { style: { fontSize: 15, fontWeight: 600, color: C.text, marginBottom: 8 } }, T(locale, '养殖场加载失败', 'Could not load farms')),
              h('div', { className: 'pond-small', style: { lineHeight: 1.6, marginBottom: 14 } }, state.error || T(locale, '请稍后重试。', 'Please try again shortly.')),
              h(Button, { variant: 'primary', icon: 'refresh', onClick: () => setReloadCounter((value) => value + 1) }, T(locale, '重试', 'Retry')))));
      }

      const farms = state.farms || [];
      const overview = state.overview || {};
      return h('div', { className: 'pond-ui pond-root' },
        h('header', { className: 'pond-header' },
          h('div', { className: 'pond-header-main' },
            h('div', { style: { minWidth: 0 } },
              h('h1', { className: 'pond-title' }, T(locale, '养殖数据工作台', 'Pond data studio')),
              h('p', { className: 'pond-subtitle' },
                T(locale, '按养殖场管理：点击养殖场进入对应工作台，分别维护该场的塘口、投喂与水质数据。', 'Organized by farm: open a farm to manage its ponds, feed and water data.'))),
            h('div', { className: 'pond-header-actions' },
              h(Button, { variant: 'ghost', icon: 'refresh', title: T(locale, '重新读取养殖场', 'Reload farms'), onClick: () => setReloadCounter((value) => value + 1) }, T(locale, '刷新', 'Refresh')),
              h(Button, { variant: 'primary', icon: 'plus', onClick: () => setFormFarm({}) }, T(locale, '新增养殖场', 'Add farm'))))),
        h('div', { className: 'pond-content' },
          h('div', { className: 'pond-content-inner' },
            h('div', { className: 'pond-kpis' },
              h(KpiCard, {
                label: T(locale, '养殖场', 'Farms'),
                value: T(locale, `${overview.farmCount ?? farms.length} 个`, `${overview.farmCount ?? farms.length} farms`),
                sub: T(locale, '点击养殖场卡片进入对应工作台', 'Open a farm card to enter its workspace'),
              }),
              h(KpiCard, {
                label: T(locale, '塘口总数', 'Total ponds'),
                value: T(locale, `${overview.pondCount ?? 0} 口`, `${overview.pondCount ?? 0}`),
                sub: T(locale, '各养殖场塘口合计', 'Across all farms'),
              }),
              h(KpiCard, {
                label: T(locale, '总水面', 'Total area'),
                value: T(locale, `${fmtNum(overview.totalAreaMu, 2)} 亩`, `${fmtNum(overview.totalAreaMu, 2)} mu`),
                sub: T(locale, '各养殖场面积合计', 'Across all farms'),
              }),
              h(KpiCard, {
                label: T(locale, '累计投喂', 'Total feed'),
                value: T(locale, `${fmtNum(overview.totalFeedJin, 1)} 斤`, `${fmtNum(overview.totalFeedJin, 1)} jin`),
                sub: T(locale, `有效水样 ${overview.waterSampleCount ?? 0} 条 · 风险 ${overview.dangerWaterCount ?? 0} 条`, `${overview.waterSampleCount ?? 0} water samples · ${overview.dangerWaterCount ?? 0} risk`),
              })),
            h('section', { className: 'pond-card' },
              h('div', { className: 'pond-card-head' },
                h('div', null,
                  h('h2', { className: 'pond-card-title' }, T(locale, '养殖场', 'Farms')),
                  h('p', { className: 'pond-card-desc' }, T(locale, '每个养殖场拥有独立的塘口档案、投喂记录和水质记录；进入后可手工录入，导入/备份仅作备用。点击卡片进入工作台。', 'Each farm has its own pond profiles, feed and water records. Enter data manually after opening; import/backup is only a fallback.'))),
                null),
              farms.length
                ? h('div', { className: 'pond-pond-grid' },
                  farms.map((farm) => h(FarmCard, {
                    key: farm.id,
                    farm,
                    locale,
                    onOpen: onOpenFarm,
                    onEdit: setFormFarm,
                    onDelete: removeFarm,
                  })),
                  h('button', { type: 'button', className: 'pond-pond-card pond-add-farm', onClick: () => setFormFarm({}) },
                    h(Icon, { name: 'plus', size: 20 }),
                    h('span', { style: { fontSize: 14, fontWeight: 600 } }, T(locale, '新增养殖场', 'Add farm')),
                    h('span', { className: 'pond-small' }, T(locale, '创建后进入对应工作台', 'Create and open its workspace'))))
                : h(EmptyState, {
                  title: T(locale, '还没有养殖场', 'No farms yet'),
                  description: T(locale, '新增一个养殖场后即可进入其数据工作台，直接添加塘口并手工录入数据。', 'Add a farm to open its workspace and add ponds and records directly.'),
                  action: h(Button, { variant: 'primary', icon: 'plus', onClick: () => setFormFarm({}) }, T(locale, '新增养殖场', 'Add farm')),
                })))),
        toast ? h(Toast, { toast, onClose: () => setToast(null) }) : null,
        confirmRequest ? h(ConfirmDialog, { request: confirmRequest, onClose: () => setConfirmRequest(null) }) : null,
        formFarm ? h(FarmFormModal, {
          farm: formFarm,
          locale,
          notify,
          onClose: () => setFormFarm(null),
          onSaved: () => setReloadCounter((value) => value + 1),
        }) : null);
    }

    function MainPanel() {
      const [farmId, setFarmId] = useState(null);
      if (farmId) {
        return h(FarmWorkspace, { key: farmId, farmId, onBack: () => setFarmId(null) });
      }
      return h(HomePanel, { onOpenFarm: (id) => setFarmId(id) });
    }

    /** Left navigation glyph: a small fish over one water line, drawn with currentColor. */
    function PondSidebarIcon(props) {
      const size = Number.isFinite(props?.size) ? props.size : 16;
      return h('svg', {
        viewBox: '0 0 16 16', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: props?.active ? 1.6 : 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true', style: { display: 'block' },
      },
      h('path', { d: 'M1.8 4.8c1.4 0 2.1-1 3.6-1s2.2 1 3.6 1 2.1-1 3.6-1 2.2 1 3.6 1' }),
      h('path', {
        d: 'M3.1 11.9c1.7-2.1 4.7-2.3 6.5-.7l2.3-1.5v4.5l-2.3-1.5c-1.8 1.6-4.8 1.4-6.5-.8Z',
        fill: 'currentColor', fillOpacity: .14,
      }),
      h('circle', { cx: 5.7, cy: 10.7, r: .6, fill: 'currentColor', stroke: 'none' }));
    }

    function apply(ctx) {
      ctx.effect(() => installStyles(), 'pond-data: styles');
      installLocale(ctx);
      // Register the main panel before the sidebar row so the row can select it.
      ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'pond-data' }, MainPanel));
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: 'pond-data',
        order: 50,
        label: () => T(activeLocale, '养殖数据工作台', 'Pond data studio'),
      }, PondSidebarIcon));
    }

    return { inject: ['slots'], apply };
  },
});
