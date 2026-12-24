window.__ModuleLoader__.load({
  id: '@local/pond-data-studio',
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
    const WATER_TREND_METRICS = [
      { key: 'ph', zh: 'pH', en: 'pH', color: C.brand, unit: '', digits: 2, minValue: 7 },
      { key: 'ammonia', zh: '氨氮', en: 'Ammonia', color: C.error, unit: 'mg/L', digits: 2 },
      { key: 'nitrite', zh: '亚盐', en: 'Nitrite', color: C.warn, unit: 'mg/L', digits: 2 },
      { key: 'alkalinity', zh: '总碱', en: 'Alkalinity', color: C.ok, unit: 'mg/L', digits: 1 },
      { key: 'hardness', zh: '总硬', en: 'Hardness', color: C.idle, unit: 'mg/L', digits: 1 },
      { key: 'calcium', zh: '钙', en: 'Calcium', color: `color-mix(in srgb, ${C.brand} 46%, ${C.warn})`, unit: 'mg/L', digits: 1 },
      { key: 'magnesium', zh: '镁', en: 'Magnesium', color: `color-mix(in srgb, ${C.ok} 46%, ${C.idle})`, unit: 'mg/L', digits: 1 },
    ];
    const AGENT_HISTORY_RETENTION_MS = 3 * 24 * 60 * 60 * 1000;
    const AGENT_HISTORY_LIMIT = 1000;
    const MAX_AGENT_ATTACHMENTS = 8;
    const MAX_AGENT_ATTACHMENT_BYTES = 24 * 1024 * 1024;
    const MAX_AGENT_ATTACHMENT_ITEM_BYTES = 20 * 1024 * 1024;
    const AGENT_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
    const MAX_VOICE_SECONDS = 120;
    const POND_BRAND_ICON_URL = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2NCIgaGVpZ2h0PSI2NCIgdmlld0JveD0iMCAwIDY0IDY0IiBmaWxsPSJub25lIj4KICA8ZGVmcz4KICAgIDxsaW5lYXJHcmFkaWVudCBpZD0idGlsZSIgeDE9IjkiIHkxPSI0IiB4Mj0iNTUiIHkyPSI2MiIgZ3JhZGllbnRVbml0cz0idXNlclNwYWNlT25Vc2UiPgogICAgICA8c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiM0MDQ2NGUiLz4KICAgICAgPHN0b3Agb2Zmc2V0PSIuNSIgc3RvcC1jb2xvcj0iIzI3MmMzMiIvPgogICAgICA8c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMxMjE1MTkiLz4KICAgIDwvbGluZWFyR3JhZGllbnQ+CiAgICA8bGluZWFyR3JhZGllbnQgaWQ9Im1vb24iIHgxPSI3IiB5MT0iNiIgeDI9IjQ5IiB5Mj0iNTgiIGdyYWRpZW50VW5pdHM9InVzZXJTcGFjZU9uVXNlIj4KICAgICAgPHN0b3Agb2Zmc2V0PSIwIiBzdG9wLWNvbG9yPSIjZjdmOGY5Ii8+CiAgICAgIDxzdG9wIG9mZnNldD0iLjUiIHN0b3AtY29sb3I9IiNkNmQ5ZGQiLz4KICAgICAgPHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjYTZhY2IzIi8+CiAgICA8L2xpbmVhckdyYWRpZW50PgogICAgPGxpbmVhckdyYWRpZW50IGlkPSJzaHJpbXAiIHgxPSIzNiIgeTE9IjEwIiB4Mj0iNTYiIHkyPSI0NyIgZ3JhZGllbnRVbml0cz0idXNlclNwYWNlT25Vc2UiPgogICAgICA8c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiNmMGYyZjQiLz4KICAgICAgPHN0b3Agb2Zmc2V0PSIuNDYiIHN0b3AtY29sb3I9IiNiMWI2YmMiLz4KICAgICAgPHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjZTVlN2VhIi8+CiAgICA8L2xpbmVhckdyYWRpZW50PgogICAgPGxpbmVhckdyYWRpZW50IGlkPSJmaW4iIHgxPSI0NyIgeTE9IjQwIiB4Mj0iNTkiIHkyPSI1MCIgZ3JhZGllbnRVbml0cz0idXNlclNwYWNlT25Vc2UiPgogICAgICA8c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiNmNGY1ZjYiLz4KICAgICAgPHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjYWJiMGI3Ii8+CiAgICA8L2xpbmVhckdyYWRpZW50PgogIDwvZGVmcz4KICA8cmVjdCB4PSIyIiB5PSIyIiB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHJ4PSIxNi41IiBmaWxsPSJ1cmwoI3RpbGUpIi8+CiAgPHJlY3QgeD0iMi43IiB5PSIyLjciIHdpZHRoPSI1OC42IiBoZWlnaHQ9IjU4LjYiIHJ4PSIxNS44IiBzdHJva2U9IiNmZmYiIHN0cm9rZS1vcGFjaXR5PSIuMTQiIHN0cm9rZS13aWR0aD0iMS40Ii8+CiAgPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoNi40IDEwLjYpIHNjYWxlKC44KSI+CiAgICA8cGF0aCBkPSJNMjYuNDkyNSA5LjAwNTZBMjMgMjMgMCAxIDAgNDIuMDMxOSA0OS40MDgxQTIyLjUgMjIuNSAwIDAgMSAyNi40OTI1IDkuMDA1NloiIGZpbGw9InVybCgjbW9vbikiLz4KICAgIDxnIGZpbGw9Im5vbmUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+CiAgICAgIDxwYXRoIGQ9Ik0zNy42IDEwLjJDNDMuOCA1LjggNTEuMiA0LjUgNTguNCA1LjYiIHN0cm9rZT0iI2Q3ZGJkZiIgc3Ryb2tlLXdpZHRoPSIxLjUiLz4KICAgICAgPHBhdGggZD0iTTM5LjYgMTIuNkM0NS41IDguNyA1Mi4yIDcuNyA2MCA5LjYiIHN0cm9rZT0iI2VjZWVmMCIgc3Ryb2tlLXdpZHRoPSIxLjIiLz4KICAgICAgPHBhdGggZD0iTTM5LjggMTYuMkM0OCAxNyA1NS43IDIxLjYgNTcuMiAyOS40QzU4LjMgMzUuNiA1NC43IDQwLjcgNDggNDIuOCIgc3Ryb2tlPSJ1cmwoI3NocmltcCkiIHN0cm9rZS13aWR0aD0iOS40Ii8+CiAgICA8L2c+CiAgICA8cGF0aCBkPSJNMzkgMTIuMkMzNi44IDEwLjggMzYuMiA4LjcgMzcuMiA2LjVDMzkuNiA3LjMgNDEuMyA5LjQgNDIuMyAxMi4zWiIgZmlsbD0idXJsKCNzaHJpbXApIi8+CiAgICA8ZWxsaXBzZSBjeD0iNDAuMSIgY3k9IjE2IiByeD0iNS45IiByeT0iNS4xIiB0cmFuc2Zvcm09InJvdGF0ZSgyNCA0MC4xIDE2KSIgZmlsbD0idXJsKCNzaHJpbXApIi8+CiAgICA8cGF0aCBkPSJNNDggNDIuOEM1Mi43IDQzLjcgNTYuNiA0Ni4xIDU4LjkgNDkuNEM1NC43IDQ5LjUgNTEuMiA0OC4xIDQ4LjMgNDUuN1oiIGZpbGw9InVybCgjZmluKSIvPgogICAgPHBhdGggZD0iTTQ4IDQyLjhDNTIuMyA0NC44IDU0LjQgNDYuOCA1NC44IDQ5LjJDNTEuNiA0OC41IDQ5LjEgNDYuOCA0Ni45IDQ0LjdaIiBmaWxsPSJ1cmwoI2ZpbikiIG9wYWNpdHk9Ii45NSIvPgogICAgPHBhdGggZD0iTTQ4IDQyLjhDNDkuMSA0MC41IDUwLjggMzguOCA1My4xIDM3LjhDNTMuNCA0MC4zIDUyLjQgNDIuNyA1MC42IDQ0LjdaIiBmaWxsPSJ1cmwoI2ZpbikiIG9wYWNpdHk9Ii44MiIvPgogICAgPGNpcmNsZSBjeD0iNDEuNiIgY3k9IjE1LjEiIHI9IjEuMzUiIGZpbGw9IiMyMjI2MmIiLz4KICAgIDxjaXJjbGUgY3g9IjQxLjA1IiBjeT0iMTQuNTUiIHI9Ii40IiBmaWxsPSIjZmZmIiBvcGFjaXR5PSIuODUiLz4KICAgIDxwYXRoIGQ9Ik00OS44IDI0LjhDNDcuNiAyNS45IDQ1LjYgMjcuNCA0NC4yIDI5LjFNNTIuMiAzMS4yQzQ5LjcgMzIuMiA0Ny43IDMzLjQgNDYuMiAzNU01MS42IDM3LjNDNDkuNSAzOCA0Ny43IDM5IDQ2LjEgNDAuMiIgc3Ryb2tlPSIjZDRkOGRjIiBzdHJva2Utd2lkdGg9IjEuMyIgb3BhY2l0eT0iLjciLz4KICA8L2c+Cjwvc3ZnPgo=';
const CULTURE_MODE_OPTIONS = [
  { id: 'white', zh: '白虾模式', en: 'White shrimp' },
  { id: 'polyculture', zh: '沼虾套白虾', en: 'Macro + white shrimp' },
  { id: 'macro', zh: '沼虾模式', en: 'Macro shrimp' },
  { id: 'tiger', zh: '金刚虾模式', en: 'Tiger shrimp' },
  { id: 'kuruma', zh: '日本对虾模式', en: 'Kuruma prawn' },
];
const CULTURE_MODE_IDS = CULTURE_MODE_OPTIONS.map((option) => option.id);
const SHRIMP_SPECIES = {
  white: { zh: '白虾', en: 'White shrimp', color: C.brand },
  macro: { zh: '沼虾', en: 'Macro shrimp', color: C.warn },
  tiger: { zh: '金刚虾', en: 'Tiger shrimp', color: C.error },
  kuruma: { zh: '日本对虾', en: 'Kuruma prawn', color: C.ok },
};
const CULTURE_MODE_SPECIES = {
  white: ['white'],
  polyculture: ['white', 'macro'],
  macro: ['macro'],
  tiger: ['tiger'],
  kuruma: ['kuruma'],
};
const CYCLE_SEASON_OPTIONS = [
  { id: 'spring', zh: '春造', en: 'Spring crop' },
  { id: 'summer', zh: '夏造', en: 'Summer crop' },
  { id: 'autumn', zh: '秋造', en: 'Autumn crop' },
  { id: 'winter', zh: '冬造', en: 'Winter crop' },
];

function pondCultureMode(pond) {
  if (CULTURE_MODE_IDS.includes(pond?.cultureMode)) return pond.cultureMode;
  const white = Number(pond?.whiteShrimpWan) || 0;
  const macro = Number(pond?.macroShrimpWan) || 0;
  if (white > 0 && macro > 0) return 'polyculture';
  if (macro > 0) return 'macro';
  return 'white';
}

function pondStockCounts(pond) {
  const readNumber = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  };
  const mode = pondCultureMode(pond);
  const white = readNumber(pond.whiteShrimpWan)
    ?? (mode === 'polyculture' ? readNumber(pond.whiteDensity) : mode === 'white' ? readNumber(pond.stockingDensity) : null);
  const macro = readNumber(pond.macroShrimpWan)
    ?? (mode === 'polyculture' ? readNumber(pond.macroDensity) : mode === 'macro' ? readNumber(pond.stockingDensity) : null);
  const other = mode === 'tiger' || mode === 'kuruma' ? readNumber(pond.stockingDensity) : null;
  return { mode, white, macro, other };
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

function cultureModeSpecies(mode) {
  return CULTURE_MODE_SPECIES[mode] || CULTURE_MODE_SPECIES.white;
}

function shrimpSpeciesLabel(locale, species) {
  const info = SHRIMP_SPECIES[species];
  return info ? T(locale, info.zh, info.en) : String(species || '—');
}

function shrimpSpeciesColor(species, multiSpecies) {
  if (!multiSpecies) return C.brand;
  return SHRIMP_SPECIES[species]?.color || C.brand;
}

function cycleSeasonLabel(locale, season) {
  const option = CYCLE_SEASON_OPTIONS.find((item) => item.id === season);
  return option ? T(locale, option.zh, option.en) : T(locale, '未定造次', 'Unspecified crop');
}

function cycleLabel(locale, cycle) {
  if (!cycle) return '—';
  return T(locale, `${cycle.year}年${cycleSeasonLabel(locale, cycle.season)}`, `${cycle.year} ${cycleSeasonLabel(locale, cycle.season)}`);
}

function cycleSeasonForDate(date = new Date()) {
  const month = date.getMonth() + 1;
  if (month === 12 || month <= 2) return 'winter';
  if (month <= 5) return 'spring';
  if (month <= 8) return 'summer';
  return 'autumn';
}

function effectiveActiveCycle(pond) {
  const current = pond?.activeCycle;
  if (current && Number.isInteger(current.year) && CYCLE_SEASON_OPTIONS.some((option) => option.id === current.season)) {
    return current;
  }
  const now = new Date();
  const season = cycleSeasonForDate(now);
  return {
    id: `local-cycle-${now.getFullYear()}-${season}`,
    year: now.getFullYear(),
    season,
  };
}

function pondCycleViews(pond) {
  const activeCycle = effectiveActiveCycle(pond);
  const active = activeCycle
    ? [{ ...activeCycle, status: 'active', mode: 'active', profile: null, feed: null, water: null }]
    : [];
  const archived = (Array.isArray(pond?.archivedCycles) ? pond.archivedCycles : [])
    .filter((cycle) => cycle && Number.isInteger(cycle.year) && cycle.season)
    .map((cycle) => ({ ...cycle, status: 'archived', mode: 'archived' }));
  return [...active, ...archived];
}

function dateRangeList(start, end, maxDays = 400) {
  const startMatch = String(start || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const endMatch = String(end || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!startMatch || !endMatch) return [];
  const startUtc = Date.UTC(Number(startMatch[1]), Number(startMatch[2]) - 1, Number(startMatch[3]));
  const endUtc = Date.UTC(Number(endMatch[1]), Number(endMatch[2]) - 1, Number(endMatch[3]));
  if (endUtc < startUtc) return [];
  const total = Math.round((endUtc - startUtc) / 86400000) + 1;
  if (total > maxDays) return [];
  return Array.from({ length: total }, (_, index) => (
    new Date(startUtc + index * 86400000).toISOString().slice(0, 10)
  ));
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
.pond-agent-bubble-rich { width: min(100%, 660px); }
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
.pond-agent-doc-actions { display: flex; align-items: center; justify-content: flex-end; gap: 6px; flex-wrap: wrap; }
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
.pond-archive-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(245px, 100%), 1fr)); gap: 12px; }
.pond-batch-grid { grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr)); }
.pond-archive-card { appearance: none; color: inherit; font: inherit; text-align: left; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; padding: 14px 15px; min-width: 0; display: flex; flex-direction: column; gap: 10px; cursor: pointer; transition: border-color .16s ease, box-shadow .16s ease, transform .16s ease; }
.pond-archive-card:hover { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 48%, var(--dsw-alias-border-l1)); box-shadow: 0 8px 22px color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); transform: translateY(-1px); }
.pond-archive-card:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.pond-archive-card-selected { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 50%, var(--dsw-alias-border-l1)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.pond-archive-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.pond-archive-name { margin: 0; min-width: 0; font-size: 15px; font-weight: 650; letter-spacing: -.01em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pond-archive-cycle { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.4; }
.pond-archive-cycle strong { color: var(--dsw-alias-label-primary); font-weight: 650; }
.pond-archive-meta { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.pond-archive-meta-label { display: block; font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.pond-archive-meta strong { display: block; margin-top: 2px; font-size: 12.5px; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.pond-archive-stats { display: flex; align-items: center; flex-wrap: wrap; gap: 3px 12px; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.55; }
.pond-archive-stat { display: inline-flex; align-items: baseline; gap: 4px; white-space: nowrap; }
.pond-archive-stat-label { color: var(--dsw-alias-label-secondary); }
.pond-archive-stat strong { font-weight: 600; font-variant-numeric: tabular-nums; }
.pond-archive-enter { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: auto; padding-top: 2px; color: var(--dsw-alias-brand-primary); font-size: 12px; font-weight: 600; }
.pond-cycle-filters { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 12px; }
.pond-cycle-filters .pond-field { flex: 0 0 auto; min-width: 132px; }
.pond-cycle-current { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; min-height: 34px; margin-left: auto; font-size: 12.5px; color: var(--dsw-alias-label-secondary); }
.pond-cycle-current strong { color: var(--dsw-alias-label-primary); font-weight: 650; }
.pond-cycle-records .pond-card-head { margin-bottom: 8px; }
.pond-cycle-details { border-top: 1px solid var(--dsw-alias-border-l1); }
.pond-cycle-details:first-of-type { border-top: 0; }
.pond-cycle-details > summary { cursor: pointer; padding: 10px 2px; font-size: 12.5px; font-weight: 600; color: var(--dsw-alias-label-primary); list-style-position: inside; }
.pond-cycle-details > summary:hover { color: var(--dsw-alias-brand-primary); }
.pond-cycle-table-wrap { overflow: auto; max-height: 430px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; margin: 0 0 10px; background: var(--dsw-alias-bg-layer-1); }
.pond-modal-desc { margin: 0; font-size: 13px; line-height: 1.65; color: var(--dsw-alias-label-secondary); }
.pond-rhythm-chart { margin: 2px 0 14px; padding: 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 58%, transparent); }
.pond-rhythm-legend { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 8px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.pond-rhythm-legend-item { display: inline-flex; align-items: center; gap: 5px; }
.pond-rhythm-swatch { width: 9px; height: 9px; display: inline-block; }
.pond-rhythm-swatch-feed { border-radius: 2px; background: var(--dsw-alias-brand-primary); }
.pond-rhythm-swatch-water { border-radius: 999px; background: var(--dsw-alias-state-success-primary); }
.pond-rhythm-bars { height: 72px; display: flex; align-items: flex-end; gap: 1px; }
.pond-rhythm-day { position: relative; flex: 1 1 0; height: 100%; min-width: 1px; display: flex; align-items: flex-end; justify-content: center; }
.pond-rhythm-feed { display: block; width: 100%; min-height: 2px; border-radius: 2px 2px 0 0; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 86%, var(--dsw-alias-label-primary)); }
.pond-rhythm-water { position: absolute; top: 0; left: 50%; width: 4px; height: 4px; margin-left: -2px; border-radius: 999px; background: var(--dsw-alias-state-success-primary); }
.pond-rhythm-axis { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 6px; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.pond-rhythm-groups { display: flex; flex-direction: column; gap: 14px; }
.pond-rhythm-group-title { margin: 0 0 8px; font-size: 12.5px; font-weight: 650; color: var(--dsw-alias-label-primary); }
.pond-yield-summary { margin: -2px 0 10px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.5; }
.pond-yield-empty { padding: 2px 0 0; border-top: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.6; }
.pond-yield-charts { margin-bottom: 8px; }
.pond-yield-charts-single { grid-template-columns: 1fr; }
.pond-yield-panel { min-width: 0; padding: 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 52%, transparent); }
.pond-yield-panel-head { margin-bottom: 8px; }
.pond-yield-panel-title { margin: 0; font-size: 13.5px; font-weight: 650; }
.pond-yield-panel-desc { margin: 4px 0 0; font-size: 11.5px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.pond-yield-detail-list { margin-top: 2px; border-top: 1px solid var(--dsw-alias-border-l1); }
.pond-yield-details { border-top: 1px solid var(--dsw-alias-border-l1); }
.pond-yield-details:first-child { border-top: 0; }
.pond-yield-details > summary { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 2px; cursor: pointer; list-style: none; color: var(--dsw-alias-label-primary); font-size: 12.5px; font-weight: 600; }
.pond-yield-details > summary::-webkit-details-marker { display: none; }
.pond-yield-details > summary::after { content: '▾'; color: var(--dsw-alias-label-secondary); font-size: 11px; transition: transform .15s ease; }
.pond-yield-details[open] > summary::after { transform: rotate(180deg); }
.pond-yield-details > summary:hover { color: var(--dsw-alias-brand-primary); }
.pond-yield-details > .pond-table-wrap { margin-top: 2px; }
.pond-yield-details > .pond-pagination { margin-bottom: 8px; }
.pond-yield-overview-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(255px, 100%), 1fr)); gap: 12px; }
.pond-yield-card { min-width: 0; display: flex; flex-direction: column; gap: 10px; padding: 14px 15px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); cursor: pointer; transition: border-color .16s ease, box-shadow .16s ease, transform .16s ease; }
.pond-yield-card:hover { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 48%, var(--dsw-alias-border-l1)); box-shadow: 0 8px 22px color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); transform: translateY(-1px); }
.pond-yield-card:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.pond-yield-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.pond-yield-card-name { margin: 0; min-width: 0; font-size: 15px; font-weight: 650; letter-spacing: -.01em; }
.pond-yield-card-rows { display: flex; flex-direction: column; gap: 8px; }
.pond-yield-card-row { display: grid; grid-template-columns: minmax(2.8em, auto) minmax(0, 1fr) minmax(0, 1fr); gap: 8px; align-items: center; }
.pond-yield-card-species { color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 600; white-space: nowrap; }
.pond-yield-card-stat { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pond-yield-card-stat-label { color: var(--dsw-alias-label-secondary); font-size: 11px; white-space: nowrap; }
.pond-yield-card-stat strong { font-size: 12.5px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pond-yield-card-legacy { color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.45; }
.pond-yield-card-enter { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: auto; padding-top: 2px; color: var(--dsw-alias-brand-primary); font-size: 12px; font-weight: 600; }
.pond-yield-latest { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 14px; margin: 0 0 10px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.5; }
.pond-yield-latest-label { font-weight: 600; }
.pond-yield-latest-item { display: inline-flex; align-items: baseline; gap: 5px; }
.pond-yield-latest-item strong { color: var(--dsw-alias-label-primary); font-weight: 600; font-variant-numeric: tabular-nums; }
.pond-yield-curve-block { margin-top: 12px; }
.pond-yield-chart-title { margin: 0 0 4px; color: var(--dsw-alias-label-secondary); font-size: 12px; font-weight: 600; }
.pond-yield-species-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(310px, 100%), 1fr)); gap: 12px; }
.pond-yield-species-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(120px, 100%), 1fr)); gap: 8px; margin-top: 8px; }
.pond-yield-metric { min-width: 0; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; background: var(--dsw-alias-bg-layer-1); }
.pond-yield-metric-label { display: block; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.4; }
.pond-yield-metric-value { display: block; margin-top: 2px; font-size: 18px; line-height: 1.2; font-weight: 650; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.pond-yield-metric-sub { display: block; margin-top: 3px; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.4; }
.pond-yield-formula { margin-top: 10px; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.65; }
.pond-yield-formula p { margin: 0; overflow-wrap: anywhere; }
.pond-yield-footnote { margin-top: 8px; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.65; }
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
.pond-farm-trends { display: flex; flex-direction: column; gap: 14px; }
.pond-home-trend-grid { display: grid; grid-template-columns: 1fr; gap: 14px; }
.pond-home-trend-card { min-width: 0; padding: 14px 16px; border: 1px solid var(--pond-hairline); border-radius: 18px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 74%, transparent); }
.pond-home-trend-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.pond-home-trend-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; font-weight: 650; color: var(--dsw-alias-label-primary); }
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

    const APPLE_CSS = `
/* -----------------------------------------------------------------------
   Apple-inspired surface refresh: large titles, translucent chrome,
   segmented tabs, softer grouping and calmer controls.
   Surfaces and accents come from DSH theme tokens so light and dark themes
   follow the host; shadows and modal scrims use neutral black for elevation.
   ----------------------------------------------------------------------- */
.pond-ui {
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
  --pond-ease: cubic-bezier(.22, 1, .36, 1);
  --pond-radius-card: 22px;
  --pond-radius-lg: 16px;
  --pond-radius-md: 12px;
  --pond-radius-sm: 9px;
  --pond-hairline: color-mix(in srgb, var(--dsw-alias-border-l1) 72%, transparent);
  --pond-card-bg: linear-gradient(180deg, color-mix(in srgb, var(--dsw-alias-bg-layer-1) 98%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--dsw-alias-bg-layer-1) 92%, var(--dsw-alias-bg-layer-2)));
  --pond-shadow-card: 0 1px 2px color-mix(in srgb, black 5%, transparent), 0 12px 34px color-mix(in srgb, black 7%, transparent);
  --pond-shadow-float: 0 18px 52px color-mix(in srgb, black 24%, transparent);
}

.pond-root {
  background-color: var(--dsw-alias-bg-base);
  background-image:
    radial-gradient(1100px 560px at 8% -12%, color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent), transparent 68%),
    radial-gradient(900px 480px at 106% 4%, color-mix(in srgb, var(--dsw-alias-state-success-primary) 7%, transparent), transparent 72%);
  background-repeat: no-repeat;
}

.pond-header {
  padding: 28px 30px 16px;
  border-bottom: 1px solid var(--pond-hairline);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 72%, transparent);
  -webkit-backdrop-filter: blur(24px) saturate(170%);
  backdrop-filter: blur(24px) saturate(170%);
}
.pond-header-main { align-items: flex-start; gap: 18px; }
.pond-brand { display: flex; align-items: center; gap: 14px; min-width: 0; }
.pond-brand-icon { display: block; flex: 0 0 auto; width: 46px; height: 46px; filter: drop-shadow(0 10px 20px color-mix(in srgb, black 17%, transparent)); user-select: none; }
.pond-title { font-size: 30px; line-height: 1.15; font-weight: 700; letter-spacing: -.015em; }
.pond-subtitle { margin-top: 6px; font-size: 13px; line-height: 1.55; max-width: 720px; }
.pond-breadcrumb { color: var(--dsw-alias-brand-primary); font-size: 12px; font-weight: 600; margin-bottom: 9px; gap: 4px; transition: color .18s var(--pond-ease); }
.pond-breadcrumb:hover { color: var(--dsw-alias-label-primary); }
.pond-header-actions { gap: 8px; }
.pond-header-actions .pond-btn { height: 34px; padding: 0 14px; border-radius: 999px; }
.pond-header-actions .pond-btn-ghost { border-color: var(--pond-hairline); background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 66%, transparent); box-shadow: 0 1px 2px color-mix(in srgb, black 5%, transparent); }
.pond-header-actions .pond-btn-ghost:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 82%, transparent); }

.pond-tabs {
  width: fit-content;
  max-width: 100%;
  margin-top: 18px;
  padding: 4px;
  gap: 2px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 55%, transparent);
  border: 1px solid var(--pond-hairline);
  box-shadow: inset 0 1px 1px color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent);
}
.pond-tab {
  border: 0;
  border-radius: 999px;
  padding: 8px 15px;
  font-size: 13px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary);
  transition: background .18s var(--pond-ease), color .18s var(--pond-ease), box-shadow .18s var(--pond-ease);
}
.pond-tab:hover { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 48%, transparent); }
.pond-tab[aria-selected="true"] {
  color: var(--dsw-alias-label-primary);
  border-bottom-color: transparent;
  font-weight: 600;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 94%, transparent);
  box-shadow: 0 1px 3px color-mix(in srgb, black 12%, transparent), 0 6px 16px color-mix(in srgb, black 8%, transparent);
}
.pond-tab-count { min-width: 19px; height: 19px; padding: 0 6px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 85%, transparent); font-size: 10.5px; font-weight: 600; }
.pond-tab[aria-selected="true"] .pond-tab-count { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, var(--dsw-alias-bg-layer-2)); }

.pond-content { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--dsw-alias-label-secondary) 28%, transparent) transparent; }
.pond-content-inner { max-width: 1480px; padding: 24px 30px 40px; gap: 20px; }
.pond-content-with-fab .pond-content-inner { padding-bottom: 108px; }
.pond-content-with-insight-dock .pond-content-inner { padding-bottom: calc(var(--pond-insight-dock-height, 88px) + 52px); }

.pond-card, .pond-kpi, .pond-pond-card, .pond-farm-card, .pond-file-drop {
  border-radius: var(--pond-radius-card);
  border: 1px solid var(--pond-hairline);
  background: var(--pond-card-bg);
  box-shadow: var(--pond-shadow-card);
}
.pond-card { padding: 20px; }
.pond-card-head { margin-bottom: 16px; align-items: center; }
.pond-card-title { font-size: 15px; font-weight: 650; letter-spacing: -.01em; }
.pond-card-desc { margin-top: 5px; font-size: 12.5px; }
.pond-kpi {
  padding: 18px 20px;
  background: linear-gradient(155deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)), color-mix(in srgb, var(--dsw-alias-bg-layer-1) 96%, var(--dsw-alias-bg-base)) 54%);
}
.pond-kpis { grid-template-columns: repeat(auto-fit, minmax(min(190px, 100%), 1fr)); }
.pond-kpi-picker { position: relative; display: inline-flex; max-width: 100%; min-width: 0; font-size: inherit; line-height: inherit; }
.pond-kpi-picker-trigger {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  max-width: 100%;
  min-width: 0;
  appearance: none;
  -webkit-appearance: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-align: left;
  cursor: pointer;
  transition: color .18s var(--pond-ease);
}
.pond-kpi-picker-trigger:hover { color: var(--dsw-alias-brand-primary); }
.pond-kpi-picker-value { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pond-kpi-picker-chevron { display: inline-flex; flex: 0 0 auto; color: var(--dsw-alias-label-secondary); transition: transform .2s var(--pond-ease), color .2s var(--pond-ease); transform: rotate(90deg); }
.pond-kpi-picker[data-open="true"] .pond-kpi-picker-chevron { color: var(--dsw-alias-label-primary); transform: rotate(-90deg); }
.pond-kpi-picker-menu {
  position: absolute;
  top: calc(100% + 10px);
  left: -6px;
  z-index: 80;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 220px;
  max-width: min(340px, calc(100vw - 36px));
  max-height: 300px;
  overflow: auto;
  padding: 6px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 58%, transparent);
  border-radius: 18px;
  background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 82%, transparent);
  box-shadow: 0 1px 2px color-mix(in srgb, black 6%, transparent), 0 22px 60px color-mix(in srgb, black 24%, transparent);
  -webkit-backdrop-filter: blur(28px) saturate(180%);
  backdrop-filter: blur(28px) saturate(180%);
  transform-origin: top left;
  animation: pond-menu-in .16s var(--pond-ease);
}
@keyframes pond-menu-in {
  from { opacity: 0; transform: translateY(-4px) scale(.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.pond-kpi-picker-option {
  appearance: none;
  -webkit-appearance: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 38px;
  padding: 8px 12px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.35;
  text-align: left;
  cursor: pointer;
  transition: background .16s var(--pond-ease), color .16s var(--pond-ease);
}
.pond-kpi-picker-option:hover, .pond-kpi-picker-option:focus-visible { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.pond-kpi-picker-option[aria-selected="true"] { color: var(--dsw-alias-brand-primary); font-weight: 600; }
.pond-kpi-picker-option-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pond-kpi-picker-check { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; width: 16px; height: 16px; color: var(--dsw-alias-brand-primary); }
.pond-kpi-label { font-size: 11.5px; font-weight: 600; letter-spacing: .02em; }
.pond-kpi-value { margin-top: 7px; font-size: 26px; line-height: 1.16; font-weight: 700; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.pond-kpi-sub { margin-top: 7px; }
.pond-pond-grid { gap: 16px; }
.pond-pond-card { padding: 20px; gap: 14px; transition: border-color .4s var(--pond-ease), box-shadow .4s var(--pond-ease); }
.pond-pond-card-focus { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 48%, var(--pond-hairline)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent), var(--pond-shadow-card); }
.pond-farm-card {
  transition: transform .22s var(--pond-ease), box-shadow .22s var(--pond-ease), border-color .22s var(--pond-ease);
}
.pond-farm-card:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, var(--pond-hairline));
  box-shadow: 0 2px 4px color-mix(in srgb, black 6%, transparent), 0 20px 48px color-mix(in srgb, black 13%, transparent);
}
.pond-block-card {
  cursor: pointer;
  transition: transform .22s var(--pond-ease), box-shadow .22s var(--pond-ease), border-color .22s var(--pond-ease);
}
.pond-block-card:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, var(--pond-hairline));
  box-shadow: 0 2px 4px color-mix(in srgb, black 6%, transparent), 0 20px 48px color-mix(in srgb, black 13%, transparent);
}
.pond-block-card:focus-visible {
  outline: none;
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 48%, var(--pond-hairline));
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent), var(--pond-shadow-card);
}
.pond-block-enter {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--dsw-alias-brand-primary);
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  transition: transform .18s var(--pond-ease);
}
.pond-block-card:hover .pond-block-enter { transform: translateX(2px); }
.pond-section-nav {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  min-width: 0;
}
.pond-section-nav-title {
  margin: 0;
  min-width: 0;
  font-size: 20px;
  line-height: 1.2;
  font-weight: 700;
  letter-spacing: -.015em;
}
.pond-scope {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  white-space: nowrap;
}
.pond-scope-label { font-weight: 600; }
.pond-scope-select { width: auto; min-width: 132px; height: 34px; }
.pond-metric-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0 0 10px;
}
.pond-metric-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 12px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 72%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 54%, transparent);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background .18s var(--pond-ease), color .18s var(--pond-ease), border-color .18s var(--pond-ease), box-shadow .18s var(--pond-ease);
}
.pond-metric-chip:hover {
  color: var(--dsw-alias-label-primary);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 82%, var(--dsw-alias-bg-layer-2));
}
.pond-metric-chip[aria-pressed="true"] {
  color: var(--dsw-alias-label-primary);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 92%, var(--dsw-alias-brand-primary) 6%);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 34%, var(--dsw-alias-border-l2));
  box-shadow: 0 1px 2px color-mix(in srgb, black 6%, transparent);
}
.pond-metric-chip:focus-visible {
  outline: none;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent);
}
.pond-metric-chip-dot {
  width: 7px;
  height: 7px;
  flex: 0 0 auto;
  border-radius: 999px;
  opacity: .55;
}
.pond-metric-chip[aria-pressed="true"] .pond-metric-chip-dot { opacity: 1; }
.pond-water-scope { margin: 1px 0 2px; line-height: 1.5; }
.pond-water-trend { display: flex; flex-direction: column; gap: 8px; }
.pond-water-panel { min-width: 0; }
.pond-water-panel + .pond-water-panel {
  margin-top: 4px;
  padding-top: 14px;
  border-top: 1px solid var(--pond-hairline);
}
.pond-water-panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 3px;
}
.pond-water-panel-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  font-size: 13px;
  font-weight: 650;
}
.pond-water-panel-dot {
  width: 8px;
  height: 8px;
  flex: 0 0 auto;
  border-radius: 999px;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-bg-layer-1) 72%, transparent);
}
.pond-water-panel-unit { color: var(--dsw-alias-label-secondary); font-size: 11px; font-weight: 500; }
.pond-water-panel-latest {
  color: var(--dsw-alias-label-secondary);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.pond-farm-summary { border-radius: 14px; padding: 12px 14px; }
.pond-add-farm, .pond-file-drop {
  border-style: dashed;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 52%, transparent);
  box-shadow: none;
}
.pond-add-farm:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 82%, var(--dsw-alias-brand-primary) 4%); transform: translateY(-1px); }
.pond-file-drop { padding: 22px; }

.pond-btn {
  height: 34px;
  padding: 0 14px;
  border-radius: var(--pond-radius-md);
  border-color: color-mix(in srgb, var(--dsw-alias-border-l2) 68%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 86%, transparent);
  box-shadow: 0 1px 2px color-mix(in srgb, black 6%, transparent);
  font-weight: 550;
  transition: background .18s var(--pond-ease), border-color .18s var(--pond-ease), box-shadow .18s var(--pond-ease), transform .18s var(--pond-ease), opacity .18s var(--pond-ease);
}
.pond-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 98%, var(--dsw-alias-bg-base)); border-color: color-mix(in srgb, var(--dsw-alias-border-l2) 90%, transparent); }
.pond-btn:active:not(:disabled) { transform: translateY(1px); }
.pond-btn-primary {
  border-color: transparent;
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary));
  color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-label-primary-inverted, var(--dsw-alias-bg-base)));
  box-shadow: 0 6px 18px color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent), inset 0 1px 0 color-mix(in srgb, var(--dsw-alias-bg-layer-1) 35%, transparent);
}
.pond-btn-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover, color-mix(in srgb, var(--dsw-alias-brand-primary) 88%, var(--dsw-alias-label-primary))); border-color: transparent; opacity: 1; }
.pond-btn-ghost { border-color: transparent; background: transparent; box-shadow: none; }
.pond-btn-ghost:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 52%, transparent); }
.pond-btn-danger { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 36%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); color: var(--dsw-alias-state-error-primary); box-shadow: none; }
.pond-btn-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 16%, transparent); }
.pond-btn-sm { height: 28px; padding: 0 10px; border-radius: var(--pond-radius-sm); font-size: 12px; }

.pond-input, .pond-select, .pond-textarea {
  height: 36px;
  padding: 0 12px;
  border-radius: var(--pond-radius-md);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 64%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 72%, var(--dsw-alias-bg-base));
  box-shadow: inset 0 1px 2px color-mix(in srgb, black 5%, transparent);
  font-size: 13px;
  transition: border-color .18s var(--pond-ease), box-shadow .18s var(--pond-ease), background .18s var(--pond-ease);
}
.pond-textarea { padding: 10px 12px; min-height: 78px; }
.pond-input:focus, .pond-select:focus, .pond-textarea:focus {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 68%, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 92%, var(--dsw-alias-bg-base));
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent);
  outline: none;
}
.pond-field { gap: 7px; }
.pond-field-label { font-weight: 550; }
.pond-form-grid, .pond-form-grid-3, .pond-form-grid-4 { gap: 14px; }
.pond-toolbar { gap: 12px; margin-bottom: 14px; }

.pond-table-wrap { border-radius: var(--pond-radius-lg); border-color: var(--pond-hairline); background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 72%, transparent); box-shadow: 0 1px 2px color-mix(in srgb, black 5%, transparent); }
.pond-table { font-size: 13px; }
.pond-table th { padding: 11px 12px; font-size: 11px; letter-spacing: .02em; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 78%, var(--dsw-alias-bg-layer-1)); border-bottom-color: var(--pond-hairline); }
.pond-table td { padding: 11px 12px; border-bottom-color: color-mix(in srgb, var(--dsw-alias-border-l1) 60%, transparent); }
.pond-table tbody tr:hover { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, transparent); }
.pond-insight { padding: 12px 14px; border-radius: 14px; }
.pond-insight-title { font-size: 13.5px; }
.pond-insight-detail { font-size: 12.5px; }
.pond-badge { min-height: 21px; padding: 2px 9px; }
.pond-severity { padding: 3px 7px; border-radius: 7px; }

.pond-modal-backdrop {
  padding: 24px;
  background: color-mix(in srgb, black 32%, transparent);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
  backdrop-filter: blur(16px) saturate(140%);
}
.pond-modal {
  border-radius: 24px;
  border-color: color-mix(in srgb, var(--dsw-alias-border-l2) 72%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 93%, transparent);
  box-shadow: 0 30px 90px color-mix(in srgb, black 36%, transparent);
  scrollbar-width: thin;
}
.pond-modal-head { padding: 22px 24px 0; }
.pond-modal-title { font-size: 18px; letter-spacing: -.01em; }
.pond-modal-body { padding: 16px 24px 24px; gap: 16px; }
.pond-modal-head .pond-btn { width: 30px; height: 30px; padding: 0; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 62%, transparent); }
.pond-modal-head .pond-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 90%, transparent); }
.pond-modal-foot { padding-top: 4px; gap: 10px; }
.pond-agent-body { padding: 14px 22px 22px; gap: 14px; }
.pond-agent-log { gap: 12px; padding: 4px 4px 4px 2px; }
.pond-agent-bubble { border-radius: 20px; padding: 10px 14px; border-color: var(--pond-hairline); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 70%, var(--dsw-alias-bg-layer-1)); }
.pond-agent-msg[data-role="user"] .pond-agent-bubble { border-color: transparent; background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary)); color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-label-primary-inverted, var(--dsw-alias-bg-base))); }
.pond-agent-msg-text { font-size: 13.5px; line-height: 1.65; }
.pond-agent-expand { display: inline; margin-left: 6px; padding: 0; border: 0; background: transparent; color: var(--dsw-alias-brand-primary); font: inherit; font-size: 12.5px; cursor: pointer; }
.pond-agent-expand:hover { text-decoration: underline; }
.pond-agent-diagram { margin-top: 10px; padding: 12px 13px; border: 1px solid color-mix(in srgb, var(--pond-hairline) 88%, transparent); border-radius: 16px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 58%, transparent); }
.pond-agent-diagram-title { display: flex; align-items: center; gap: 6px; margin-bottom: 10px; font-size: 12px; font-weight: 650; color: var(--dsw-alias-label-secondary); }
.pond-agent-diagram-steps { display: flex; flex-direction: column; }
.pond-agent-diagram-step { display: flex; gap: 9px; }
.pond-agent-diagram-marker { display: flex; flex-direction: column; align-items: center; flex: 0 0 22px; width: 22px; }
.pond-agent-diagram-index { width: 22px; height: 22px; border-radius: 999px; display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-brand-primary); font-size: 11px; font-weight: 700; line-height: 1; }
.pond-agent-diagram-line { flex: 1 1 auto; width: 2px; min-height: 10px; margin: 3px 0; border-radius: 2px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.pond-agent-diagram-copy { flex: 1 1 auto; min-width: 0; margin-bottom: 10px; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--pond-hairline) 86%, transparent); border-radius: 14px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); }
.pond-agent-diagram-step:last-child .pond-agent-diagram-copy { margin-bottom: 0; }
.pond-agent-diagram-label { font-size: 13px; font-weight: 650; line-height: 1.45; color: var(--dsw-alias-label-primary); }
.pond-agent-diagram-detail { margin-top: 2px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.pond-agent-diagram-steps-compact .pond-agent-diagram-copy { margin-bottom: 8px; }
.pond-agent-diagram-steps-compact .pond-agent-diagram-step:last-child .pond-agent-diagram-copy { margin-bottom: 0; }
.pond-agent-funnel-layout { display: flex; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
.pond-agent-funnel { flex: 0 0 148px; min-width: 130px; display: flex; justify-content: center; }
.pond-agent-funnel-shape { width: 100%; display: flex; flex-direction: column; filter: drop-shadow(0 8px 16px color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent)); }
.pond-agent-funnel-layer { height: 36px; display: flex; align-items: center; justify-content: center; min-width: 0; }
.pond-agent-funnel-layer-label { padding: 0 4px; font-size: 11px; font-weight: 650; color: var(--dsw-alias-label-primary); text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pond-agent-funnel-layout .pond-agent-diagram-steps { flex: 1 1 180px; min-width: 160px; }
.pond-agent-points { margin: 10px 0 0; padding-left: 20px; display: flex; flex-direction: column; gap: 5px; font-size: 13px; line-height: 1.6; color: var(--dsw-alias-label-primary); }
.pond-agent-points li { padding-left: 2px; }
.pond-agent-points li::marker { color: var(--dsw-alias-brand-primary); }
.pond-agent-table-wrap { margin-top: 10px; padding: 11px 12px 4px; border: 1px solid color-mix(in srgb, var(--pond-hairline) 86%, transparent); border-radius: 16px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 72%, transparent); }
.pond-agent-table-title { margin-bottom: 8px; font-size: 12px; font-weight: 650; color: var(--dsw-alias-label-secondary); }
.pond-agent-table-scroll { overflow-x: auto; }
.pond-agent-table { width: 100%; border-collapse: collapse; font-size: 12.5px; line-height: 1.5; }
.pond-agent-table th { padding: 7px 8px; border-bottom: 1px solid var(--pond-hairline); text-align: left; font-weight: 650; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.pond-agent-table td { padding: 7px 8px; border-bottom: 1px solid var(--pond-hairline); color: var(--dsw-alias-label-primary); vertical-align: top; overflow-wrap: anywhere; }
.pond-agent-table tbody tr:last-child td { border-bottom: 0; }
.pond-agent-table td:first-child { font-weight: 600; }
.pond-agent-bars { margin-top: 10px; padding: 12px 14px; border: 1px solid color-mix(in srgb, var(--pond-hairline) 86%, transparent); border-radius: 16px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 72%, transparent); }
.pond-agent-bars-title { margin-bottom: 10px; font-size: 12px; font-weight: 650; color: var(--dsw-alias-label-secondary); }
.pond-agent-bars-list { display: flex; flex-direction: column; gap: 9px; }
.pond-agent-bar-row { display: grid; grid-template-columns: minmax(56px, 28%) minmax(80px, 1fr) auto; align-items: center; gap: 8px; font-size: 12px; }
.pond-agent-bar-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); }
.pond-agent-bar-track { height: 8px; overflow: hidden; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-2)); }
.pond-agent-bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 65%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-brand-primary)); }
.pond-agent-bar-value { white-space: nowrap; font-size: 11.5px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.pond-agent-details { border-top-color: var(--pond-hairline); }
.pond-agent-chart { border-radius: 14px; padding: 12px; }
.pond-agent-doc { border-radius: 14px; padding: 10px 12px; }
.pond-agent-doc-preview { border-radius: 12px; }
.pond-doc-viewer-backdrop { position: fixed; inset: 0; z-index: 1200; display: flex; align-items: center; justify-content: center; padding: 24px; background: color-mix(in srgb, black 38%, transparent); -webkit-backdrop-filter: blur(18px) saturate(140%); backdrop-filter: blur(18px) saturate(140%); }
.pond-doc-viewer { width: min(1100px, 100%); height: min(90vh, 940px); display: flex; flex-direction: column; overflow: hidden; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 72%, transparent); border-radius: 24px; background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 96%, transparent); box-shadow: 0 30px 90px color-mix(in srgb, black 38%, transparent); }
.pond-doc-viewer-head { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; border-bottom: 1px solid var(--pond-hairline); background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 80%, transparent); }
.pond-doc-viewer-title-wrap { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1 1 auto; }
.pond-doc-viewer-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pond-doc-viewer-name { margin: 0; font-size: 15px; font-weight: 650; line-height: 1.4; color: var(--dsw-alias-label-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pond-doc-viewer-meta { font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.pond-doc-viewer-actions { flex: 0 0 auto; display: flex; align-items: center; gap: 6px; }
.pond-doc-viewer-actions .pond-btn { height: 32px; }
.pond-doc-viewer-close { flex: 0 0 auto; width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; padding: 0; border: 0; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 72%, transparent); color: var(--dsw-alias-label-primary); cursor: pointer; }
.pond-doc-viewer-close:hover { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 100%, transparent); }
.pond-doc-viewer-alert { flex: 0 0 auto; margin: 10px 18px 0; padding: 8px 10px; border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 1.5; }
.pond-doc-viewer-body { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 26px 30px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 96%, transparent); }
.pond-doc-viewer-body[data-kind="pdf"] { padding: 0; overflow: hidden; background: var(--dsw-alias-bg-layer-2); }
.pond-doc-viewer-body[data-kind="loading"], .pond-doc-viewer-body[data-kind="error"] { display: flex; align-items: center; justify-content: center; }
.pond-doc-viewer-status { color: var(--dsw-alias-label-secondary); font-size: 13px; }
.pond-doc-viewer-error { max-width: 680px; padding: 12px 14px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-state-error-primary); font-size: 13px; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
.pond-doc-viewer-note { margin: 0 auto 14px; max-width: 920px; padding: 8px 12px; border-radius: 12px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 70%, transparent); color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.55; }
.pond-doc-viewer-text-wrap { max-width: 920px; margin: 0 auto; }
.pond-doc-text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px; line-height: 1.65; color: var(--dsw-alias-label-primary); }
.pond-doc-viewer-image-wrap { display: flex; align-items: center; justify-content: center; min-height: 100%; }
.pond-doc-image { display: block; max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 14px; border: 1px solid var(--pond-hairline); background: var(--dsw-alias-bg-layer-2); }
.pond-doc-pdf { display: block; width: 100%; height: 100%; min-height: 70vh; border: 0; background: var(--dsw-alias-bg-layer-2); }
.pond-doc-viewer-pages { display: flex; flex-direction: column; gap: 4px; }
.pond-doc-pages { display: flex; flex-direction: column; align-items: center; gap: 18px; }
.pond-doc-page { margin: 0; width: 100%; max-width: 960px; display: flex; flex-direction: column; align-items: center; gap: 7px; }
.pond-doc-page img { display: block; max-width: 100%; height: auto; border: 1px solid var(--pond-hairline); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); box-shadow: 0 10px 30px color-mix(in srgb, black 12%, transparent); }
.pond-doc-page figcaption { color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.pond-doc-viewer-empty { max-width: 540px; margin: 12vh auto 0; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.65; }
.pond-doc-viewer-empty p { margin: 0 0 14px; }
.pond-md-viewer { max-width: 860px; margin: 0 auto; color: var(--dsw-alias-label-primary); font-size: 14px; line-height: 1.72; overflow-wrap: anywhere; }
.pond-md-viewer > :first-child { margin-top: 0; }
.pond-md-viewer h1, .pond-md-viewer h2, .pond-md-viewer h3, .pond-md-viewer h4 { margin: 1.35em 0 .55em; line-height: 1.32; font-weight: 650; letter-spacing: -.01em; }
.pond-md-viewer h1 { font-size: 24px; }
.pond-md-viewer h2 { font-size: 19px; }
.pond-md-viewer h3 { font-size: 16px; }
.pond-md-viewer h4 { font-size: 14px; }
.pond-md-viewer p { margin: 0 0 12px; }
.pond-md-viewer ul, .pond-md-viewer ol { margin: 0 0 12px; padding-left: 22px; }
.pond-md-viewer li { margin: 4px 0; }
.pond-md-viewer li > ul, .pond-md-viewer li > ol { margin: 4px 0 0; }
.pond-md-viewer blockquote { margin: 0 0 14px; padding: 8px 14px; border-left: 3px solid var(--dsw-alias-brand-primary); border-radius: 0 10px 10px 0; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 64%, transparent); color: var(--dsw-alias-label-secondary); }
.pond-md-viewer code { padding: 2px 5px; border-radius: 5px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 78%, transparent); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .9em; }
.pond-md-viewer pre { margin: 0 0 14px; padding: 12px 14px; border: 1px solid var(--pond-hairline); border-radius: 12px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 70%, transparent); overflow: auto; }
.pond-md-viewer pre code { padding: 0; background: transparent; font-size: 12.5px; line-height: 1.55; }
.pond-md-viewer table { width: 100%; margin: 0 0 14px; border-collapse: collapse; font-size: 13px; }
.pond-md-viewer th, .pond-md-viewer td { padding: 7px 9px; border: 1px solid var(--pond-hairline); text-align: left; vertical-align: top; }
.pond-md-viewer th { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 76%, transparent); font-weight: 600; }
.pond-md-viewer a { color: var(--dsw-alias-brand-primary); text-decoration: none; }
.pond-md-viewer a:hover { text-decoration: underline; }
.pond-md-viewer img { max-width: 100%; height: auto; border-radius: 10px; }
.pond-md-viewer hr { margin: 18px 0; border: 0; border-top: 1px solid var(--pond-hairline); }
.pond-subtitle, .pond-card-desc, .pond-source-footer,
.pond-banner[role="note"],
.pond-file-drop > .pond-small.pond-muted,
.pond-radio .pond-muted,
.pond-import-actions > .pond-small { display: none; }
.pond-agent-composer {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 55%, transparent);
  border-radius: 24px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 58%, var(--dsw-alias-bg-layer-1));
  box-shadow: inset 0 1px 0 color-mix(in srgb, var(--dsw-alias-bg-layer-1) 65%, transparent), 0 8px 26px color-mix(in srgb, black 6%, transparent);
}
.pond-agent-compose-row { display: flex; align-items: flex-end; gap: 6px; min-width: 0; }
.pond-agent-composer .pond-agent-input {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 36px;
  height: 36px;
  margin: 0;
  padding: 6px 4px;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  resize: none;
  overflow-y: auto;
  font-size: 13.5px;
  line-height: 1.5;
}
.pond-agent-composer .pond-agent-input:focus {
  border: 0;
  background: transparent;
  box-shadow: none;
}
.pond-agent-icon-btn {
  appearance: none;
  -webkit-appearance: none;
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  transition: background .16s var(--pond-ease), color .16s var(--pond-ease), transform .16s var(--pond-ease), opacity .16s var(--pond-ease);
}
.pond-agent-icon-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 70%, transparent); color: var(--dsw-alias-label-primary); }
.pond-agent-icon-btn:active:not(:disabled) { transform: scale(.95); }
.pond-agent-icon-btn:disabled { opacity: .38; cursor: default; }
.pond-agent-icon-btn[data-open="true"] { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 75%, transparent); color: var(--dsw-alias-label-primary); }
.pond-agent-icon-btn[data-recording="true"] { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); color: var(--dsw-alias-state-error-primary); }
.pond-agent-send-btn {
  appearance: none;
  -webkit-appearance: none;
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary));
  color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-label-primary-inverted, var(--dsw-alias-bg-base)));
  cursor: pointer;
  box-shadow: 0 6px 18px color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent);
  transition: background .16s var(--pond-ease), opacity .16s var(--pond-ease), transform .16s var(--pond-ease);
}
.pond-agent-send-btn:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover, color-mix(in srgb, var(--dsw-alias-brand-primary) 88%, var(--dsw-alias-label-primary))); }
.pond-agent-send-btn:active:not(:disabled) { transform: scale(.95); }
.pond-agent-send-btn:disabled { opacity: .36; background: color-mix(in srgb, var(--dsw-alias-label-secondary) 30%, var(--dsw-alias-bg-layer-2)); box-shadow: none; color: var(--dsw-alias-bg-layer-1); }
.pond-agent-attachments { display: flex; flex-wrap: wrap; gap: 8px; padding: 0 2px; }
.pond-agent-attachment-chip { display: inline-flex; align-items: center; gap: 8px; max-width: min(250px, 100%); padding: 4px 7px 4px 5px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 40%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 62%, transparent); font-size: 12px; color: var(--dsw-alias-label-primary); }
.pond-agent-attachment-thumb { width: 34px; height: 34px; border-radius: 9px; overflow: hidden; flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 75%, transparent); color: var(--dsw-alias-label-secondary); }
.pond-agent-attachment-thumb img { display: block; width: 100%; height: 100%; object-fit: cover; }
.pond-agent-attachment-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pond-agent-attachment-remove { flex: 0 0 auto; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.pond-agent-attachment-remove:hover { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 70%, transparent); color: var(--dsw-alias-label-primary); }
.pond-agent-attach-menu { position: absolute; left: 8px; bottom: calc(100% + 10px); z-index: 90; display: flex; flex-direction: column; gap: 2px; min-width: 176px; padding: 6px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 58%, transparent); border-radius: 16px; background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 82%, transparent); box-shadow: 0 1px 2px color-mix(in srgb, black 6%, transparent), 0 18px 50px color-mix(in srgb, black 22%, transparent); -webkit-backdrop-filter: blur(28px) saturate(180%); backdrop-filter: blur(28px) saturate(180%); transform-origin: bottom left; animation: pond-menu-in .16s var(--pond-ease); }
.pond-agent-attach-option { appearance: none; -webkit-appearance: none; display: flex; align-items: center; gap: 10px; min-height: 38px; padding: 8px 12px; border: 0; border-radius: 11px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13.5px; text-align: left; cursor: pointer; }
.pond-agent-attach-option:hover, .pond-agent-attach-option:focus-visible { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.pond-agent-attach-option .pond-icon { color: var(--dsw-alias-brand-primary); }
.pond-agent-composer-error { padding: 0 6px; color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 1.4; }
.pond-agent-voice-status { display: flex; align-items: center; gap: 8px; padding: 0 6px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.pond-agent-voice-status[data-state="recording"] { color: var(--dsw-alias-label-primary); }
.pond-agent-voice-indicator { flex: 0 0 auto; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
.pond-agent-voice-status[data-state="recording"] .pond-agent-voice-indicator { color: var(--dsw-alias-state-error-primary); animation: pond-voice-pulse 1.1s ease-in-out infinite; }
.pond-agent-voice-status[data-state="preparing"] .pond-agent-voice-indicator,
.pond-agent-voice-status[data-state="requesting"] .pond-agent-voice-indicator,
.pond-agent-voice-status[data-state="transcribing"] .pond-agent-voice-indicator { color: var(--dsw-alias-brand-primary); animation: pond-voice-pulse 1.1s ease-in-out infinite; }
.pond-agent-voice-label { flex: 1 1 auto; min-width: 0; }
.pond-agent-voice-cancel { padding: 2px 4px; border: 0; background: transparent; color: var(--dsw-alias-brand-primary); font: inherit; font-size: 12px; cursor: pointer; }
@keyframes pond-voice-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: .45; transform: scale(.8); }
}
.pond-agent-msg-attachments { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.pond-agent-msg-attachment { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; padding: 3px 8px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 60%, transparent); color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
button.pond-agent-msg-attachment { border: 0; font: inherit; text-align: left; cursor: pointer; }
button.pond-agent-msg-attachment:disabled { cursor: default; opacity: .78; }
button.pond-agent-msg-attachment[data-clickable="true"]:hover { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-layer-2)); }
.pond-agent-msg[data-role="user"] button.pond-agent-msg-attachment[data-clickable="true"]:hover { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 30%, transparent); }
.pond-agent-msg[data-role="user"] .pond-agent-msg-attachment { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 20%, transparent); color: inherit; }
.pond-agent-typing { font-size: 12.5px; }

.pond-toast { right: 24px; bottom: 24px; padding: 12px 14px; border-radius: 15px; background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 84%, transparent); box-shadow: var(--pond-shadow-float); -webkit-backdrop-filter: blur(26px) saturate(160%); backdrop-filter: blur(26px) saturate(160%); }
.pond-fab {
  right: 24px;
  bottom: 24px;
  height: 44px;
  padding: 0 17px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 70%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 80%, transparent);
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--pond-shadow-float);
  -webkit-backdrop-filter: blur(28px) saturate(180%);
  backdrop-filter: blur(28px) saturate(180%);
  transition: background .18s var(--pond-ease), transform .18s var(--pond-ease), box-shadow .18s var(--pond-ease);
}
.pond-fab:hover { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 92%, var(--dsw-alias-bg-base)); }
.pond-fab .pond-icon { color: var(--dsw-alias-brand-primary); }
.pond-insight-dock { left: 24px; bottom: 24px; max-width: min(400px, calc(100vw - 48px)); }
.pond-insight-dock-shell {
  width: min(380px, calc(100vw - 48px));
  padding: 14px 16px;
  gap: 9px;
  border-radius: 20px;
  border-color: color-mix(in srgb, var(--dsw-alias-border-l2) 65%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 80%, transparent);
  box-shadow: var(--pond-shadow-float);
  -webkit-backdrop-filter: blur(30px) saturate(180%);
  backdrop-filter: blur(30px) saturate(180%);
}
.pond-insight-dock-badge { padding: 3px 8px; }
.pond-insight-dock-top { font-size: 12px; }
.pond-insight-dock-list { padding-top: 10px; }
.pond-insight-dock-list .pond-insights { gap: 8px; }
.pond-insight-dock-list .pond-insight { align-items: center; padding: 9px 11px; border-radius: 12px; }
.pond-insight-dock-link { width: 100%; appearance: none; -webkit-appearance: none; cursor: pointer; text-align: left; color: inherit; font: inherit; font-weight: 500; transition: border-color .18s var(--pond-ease), background .18s var(--pond-ease); }
.pond-insight-dock-link:hover { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, transparent); }
.pond-insight-dock-item-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; line-height: 1.45; font-weight: 550; }
.pond-insight-dock-item-chevron { display: inline-flex; flex: 0 0 auto; color: var(--dsw-alias-label-secondary); transition: transform .18s var(--pond-ease), color .18s var(--pond-ease); }
.pond-insight-dock-link:hover .pond-insight-dock-item-chevron { color: var(--dsw-alias-label-primary); transform: translateX(2px); }
.pond-insight-detail-actions { display: flex; flex-wrap: wrap; gap: 8px; }

.pond-content::-webkit-scrollbar, .pond-agent-log::-webkit-scrollbar, .pond-insight-dock-list::-webkit-scrollbar, .pond-modal::-webkit-scrollbar, .pond-table-wrap::-webkit-scrollbar { width: 10px; height: 10px; }
.pond-content::-webkit-scrollbar-track, .pond-agent-log::-webkit-scrollbar-track, .pond-insight-dock-list::-webkit-scrollbar-track, .pond-modal::-webkit-scrollbar-track, .pond-table-wrap::-webkit-scrollbar-track { background: transparent; }
.pond-content::-webkit-scrollbar-thumb, .pond-agent-log::-webkit-scrollbar-thumb, .pond-insight-dock-list::-webkit-scrollbar-thumb, .pond-modal::-webkit-scrollbar-thumb, .pond-table-wrap::-webkit-scrollbar-thumb {
  border: 3px solid transparent;
  border-radius: 999px;
  background-clip: padding-box;
  background-color: color-mix(in srgb, var(--dsw-alias-label-secondary) 28%, transparent);
}

.pond-ui :focus-visible { outline: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 75%, transparent); outline-offset: 2px; }

@media (max-width: 680px) {
  .pond-header { padding: 20px 16px 14px; }
  .pond-header-main { gap: 12px; }
  .pond-brand { gap: 10px; }
  .pond-brand-icon { width: 38px; height: 38px; }
  .pond-title { font-size: 25px; }
  .pond-subtitle { font-size: 12px; }
  .pond-tabs { margin-top: 14px; padding: 3px; }
  .pond-tab { padding: 7px 12px; font-size: 12.5px; }
  .pond-content-inner { padding: 16px 16px 28px; gap: 14px; }
  .pond-card { padding: 16px; border-radius: 18px; }
  .pond-kpi { padding: 15px 16px; border-radius: 18px; }
  .pond-kpi-value { font-size: 24px; }
  .pond-pond-card { padding: 16px; gap: 12px; border-radius: 18px; }
  .pond-card-head { margin-bottom: 14px; }
  .pond-section-nav { gap: 8px; }
  .pond-section-nav-title { font-size: 18px; }
  .pond-scope { margin-left: 0; }
  .pond-metric-chip { height: 28px; padding: 0 10px; font-size: 11.5px; }
  .pond-water-panel-head { align-items: flex-start; }
  .pond-archive-grid { grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr)); }
  .pond-cycle-filters .pond-field { flex: 1 1 130px; }
  .pond-cycle-current { width: 100%; margin-left: 0; }
  .pond-cycle-table-wrap { max-height: 360px; }
  .pond-content-with-fab .pond-content-inner { padding-bottom: 92px; }
  .pond-content-with-insight-dock .pond-content-inner { padding-bottom: calc(var(--pond-insight-dock-height, 88px) + 80px); }
  .pond-fab { right: 16px; bottom: 16px; height: 42px; padding: 0 15px; }
  .pond-insight-dock { left: 16px; bottom: 68px; max-width: calc(100vw - 32px); }
  .pond-insight-dock-shell { width: min(360px, calc(100vw - 32px)); border-radius: 18px; }
  .pond-modal-backdrop { padding: 14px; }
  .pond-modal { border-radius: 20px; }
  .pond-modal-head { padding: 18px 18px 0; }
  .pond-modal-body { padding: 14px 18px 18px; }
  .pond-agent-body { padding: 12px 16px 18px; }
  .pond-agent-bubble { border-radius: 18px; }
  .pond-table th, .pond-table td { padding: 9px 10px; }
}

@media (prefers-reduced-motion: reduce) {
  .pond-ui *, .pond-ui *::before, .pond-ui *::after { transition-duration: .001ms !important; animation-duration: .001ms !important; }
  .pond-farm-card:hover { transform: none; }
  .pond-archive-card:hover { transform: none; }
  .pond-block-card:hover { transform: none; }
  .pond-add-farm:hover:not(:disabled) { transform: none; }
  .pond-btn:active:not(:disabled) { transform: none; }
}
`;

    function installStyles() {
      if (typeof document === 'undefined' || !document.head) return () => {};
      const style = document.createElement('style');
      style.dataset.pondDataStudio = 'true';
      style.textContent = `${CSS}\n${APPLE_CSS}`;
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
          throw new Error(T(locale || activeLocale, `插件接口尚未可用（${base}）。请确认“养殖工作平台”插件已启用，然后刷新页面。`, `The plugin API is unavailable (${base}). Make sure Aquaculture Work Platform is enabled, then refresh the page.`));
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

    function downloadBlob(fileName, blob) {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function downloadText(fileName, text, mime) {
      downloadBlob(fileName, new Blob([text], { type: mime || 'text/plain;charset=utf-8' }));
    }

    function base64ToBlob(base64, mime) {
      const binary = window.atob(String(base64 || ''));
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
      }
      return new Blob([bytes], { type: mime || 'application/octet-stream' });
    }

    function downloadBase64(fileName, base64, mime) {
      downloadBlob(fileName, base64ToBlob(base64, mime));
    }

    function arrayBufferToBase64(buffer) {
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let index = 0; index < bytes.length; index += 0x8000) {
        binary += String.fromCharCode.apply(null, bytes.subarray(index, index + 0x8000));
      }
      return window.btoa(binary);
    }

    function isTabularImportFile(fileName) {
      return /\.(xlsx|xls|csv|tsv)$/i.test(String(fileName || ''));
    }

    function isAgentImageType(mimeType) {
      return AGENT_IMAGE_TYPES.has(String(mimeType || '').toLowerCase());
    }

    function agentImageMimeForFile(file) {
      if (isAgentImageType(file?.type)) return String(file.type).toLowerCase();
      const name = String(file?.name || '').toLowerCase();
      if (name.endsWith('.png')) return 'image/png';
      if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
      if (name.endsWith('.webp')) return 'image/webp';
      if (name.endsWith('.gif')) return 'image/gif';
      return '';
    }

    function formatVoiceClock(seconds) {
      const safe = Math.max(0, Math.floor(Number(seconds) || 0));
      return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
    }

    function encodePcm16Wav(samples) {
      const bytes = new Uint8Array(44 + samples.length * 2);
      const view = new DataView(bytes.buffer);
      const text = (at, value) => {
        for (let index = 0; index < value.length; index += 1) bytes[at + index] = value.charCodeAt(index);
      };
      text(0, 'RIFF');
      view.setUint32(4, bytes.length - 8, true);
      text(8, 'WAVE');
      text(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, 16000, true);
      view.setUint32(28, 32000, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      text(36, 'data');
      view.setUint32(40, samples.length * 2, true);
      for (let index = 0; index < samples.length; index += 1) {
        const sample = Math.max(-1, Math.min(1, samples[index]));
        view.setInt16(44 + index * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
      }
      return bytes;
    }

    async function recordedBlobToWavBase64(blob, maxSeconds) {
      const context = new AudioContext();
      try {
        const decoded = await context.decodeAudioData(await blob.arrayBuffer());
        const seconds = Math.min(Number(decoded.duration) || 0, maxSeconds);
        const frames = Math.max(1, Math.floor(seconds * 16000));
        const offline = new OfflineAudioContext(1, frames, 16000);
        const source = offline.createBufferSource();
        source.buffer = decoded;
        source.connect(offline.destination);
        source.start();
        const rendered = await offline.startRendering();
        const wav = encodePcm16Wav(rendered.getChannelData(0));
        return { base64: arrayBufferToBase64(wav.buffer), seconds: frames / 16000 };
      } finally {
        try { await context.close(); } catch { /* context already closed */ }
      }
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
    function PondBrandIcon({ size = 46 }) {
      return h('img', {
        src: POND_BRAND_ICON_URL,
        width: size,
        height: size,
        alt: '',
        'aria-hidden': 'true',
        draggable: false,
        className: 'pond-brand-icon',
      });
    }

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
        case 'eye':
          return h('svg', common,
            h('path', { d: 'M1.8 8s2.3-4.1 6.2-4.1S14.2 8 14.2 8s-2.3 4.1-6.2 4.1S1.8 8 1.8 8Z' }),
            h('circle', { cx: 8, cy: 8, r: 2 }));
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
        case 'image':
          return h('svg', common,
            h('rect', { x: 2.3, y: 2.8, width: 11.4, height: 10.4, rx: 2 }),
            h('circle', { cx: 5.7, cy: 6.2, r: 1.05, fill: 'currentColor', stroke: 'none' }),
            h('path', { d: 'M2.8 11.2 5.7 8.5l2.4 2.1 2-1.7 3.1 2.7' }));
        case 'mic':
          return h('svg', common,
            h('rect', { x: 5.9, y: 2.1, width: 4.2, height: 7.2, rx: 2.1 }),
            h('path', { d: 'M3.9 7.5a4.1 4.1 0 0 0 8.2 0' }),
            h('path', { d: 'M8 11.6v2.1' }));
        case 'stop':
          return h('svg', common, h('rect', { x: 4.1, y: 4.1, width: 7.8, height: 7.8, rx: 2, fill: 'currentColor', stroke: 'none' }));
        case 'arrow-up':
          return h('svg', common, h('path', { d: 'M8 13V3.2' }), h('path', { d: 'M4.2 7 8 3.2 11.8 7' }));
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

    function niceScale(maxValue, minValue = 0) {
      const tickCount = 5;
      const safeMin = Number.isFinite(minValue) ? minValue : 0;
      if (!Number.isFinite(maxValue) || maxValue <= safeMin) {
        return {
          min: safeMin,
          max: safeMin + 1,
          ticks: [safeMin, safeMin + 0.2, safeMin + 0.4, safeMin + 0.6, safeMin + 0.8, safeMin + 1]
            .map((value) => Number(value.toFixed(10))),
        };
      }
      const rough = (maxValue - safeMin) / tickCount;
      const magnitude = 10 ** Math.floor(Math.log10(rough));
      const normalized = rough / magnitude;
      let step;
      if (normalized <= 1) step = magnitude;
      else if (normalized <= 2) step = 2 * magnitude;
      else if (normalized <= 2.5) step = 2.5 * magnitude;
      else if (normalized <= 5) step = 5 * magnitude;
      else step = 10 * magnitude;
      const min = Math.floor((safeMin + 1e-9) / step) * step;
      const max = Math.ceil((maxValue - 1e-9) / step) * step;
      const ticks = [];
      for (let value = min; value <= max + step * 1e-6; value += step) {
        ticks.push(Number(value.toFixed(10)));
      }
      return { min, max, ticks };
    }

    function buildFeedTrendData(feedRows, ponds, selectedPondId) {
      const selectedId = selectedPondId && selectedPondId !== 'all' ? selectedPondId : null;
      const pondList = selectedId ? ponds.filter((pond) => pond.id === selectedId) : ponds;
      const pondIds = new Set(pondList.map((pond) => pond.id));
      const rows = feedRows.filter((row) => pondIds.has(row.pondId));
      const dates = [...new Set(rows.map((row) => row.date))].sort();
      const pondIndex = new Map(ponds.map((pond, index) => [pond.id, index]));
      const series = pondList.map((pond) => {
        const byDate = new Map();
        for (const row of rows) {
          if (row.pondId !== pond.id) continue;
          byDate.set(row.date, (byDate.get(row.date) || 0) + (Number(row.totalJin) || 0));
        }
        return {
          key: pond.id,
          name: pond.name,
          color: POND_COLORS[(pondIndex.get(pond.id) || 0) % POND_COLORS.length],
          values: dates.map((date) => (byDate.has(date) ? byDate.get(date) : null)),
        };
      });
      return { dates, series };
    }

    function buildWaterTrendData(waterRows, ponds, selectedPondId, metricKeys, locale) {
      const selectedId = selectedPondId && selectedPondId !== 'all' ? selectedPondId : null;
      const pondIds = new Set((selectedId ? ponds.filter((pond) => pond.id === selectedId) : ponds).map((pond) => pond.id));
      const rows = waterRows.filter((row) => pondIds.has(row.pondId));
      const dates = [...new Set(rows.map((row) => row.date))].sort();
      const series = metricKeys.map((key) => {
        const metric = WATER_TREND_METRICS.find((item) => item.key === key);
        if (!metric) return null;
        const byDate = new Map();
        for (const row of rows) {
          const value = row[key];
          if (typeof value !== 'number' || !Number.isFinite(value)) continue;
          byDate.set(row.date, byDate.has(row.date) ? Math.max(byDate.get(row.date), value) : value);
        }
        return {
          key,
          name: T(locale, metric.zh, metric.en),
          color: metric.color,
          unit: metric.unit,
          digits: metric.digits,
          minValue: metric.minValue || 0,
          values: dates.map((date) => (byDate.has(date) ? byDate.get(date) : null)),
        };
      }).filter(Boolean);
      return { dates, series };
    }

    function waterTrendThresholds(metricKey, thresholds, locale) {
      const source = thresholds || {};
      if (metricKey === 'ph') {
        const low = source.ph?.dangerMin ?? 7.5;
        const high = source.ph?.dangerMax ?? 9.0;
        return [
          { value: low, color: C.error, label: T(locale, `危险下限 ${fmtNum(low, 1)}`, `Danger low ${fmtNum(low, 1)}`) },
          { value: high, color: C.error, label: T(locale, `危险上限 ${fmtNum(high, 1)}`, `Danger high ${fmtNum(high, 1)}`) },
        ];
      }
      if (metricKey === 'ammonia') {
        const value = source.ammonia?.danger ?? 0.5;
        return [{ value, color: C.error, label: T(locale, `氨氮危险 ${fmtNum(value, 2)}`, `Ammonia danger ${fmtNum(value, 2)}`) }];
      }
      if (metricKey === 'nitrite') {
        const value = source.nitrite?.danger ?? 0.3;
        return [{ value, color: C.warn, label: T(locale, `亚盐危险 ${fmtNum(value, 2)}`, `Nitrite danger ${fmtNum(value, 2)}`) }];
      }
      return [];
    }

    function buildSamplingTrendData(records, pond, locale) {
      const list = Array.isArray(records) ? records.filter((record) => record && record.date) : [];
      const dates = [...new Set(list.map((record) => record.date))].sort();
      const mode = pondCultureMode(pond);
      const speciesKeys = cultureModeSpecies(mode);
      const multi = speciesKeys.length > 1;
      const series = speciesKeys.map((species) => {
        const speciesName = shrimpSpeciesLabel(locale, species);
        const values = dates.map((date) => {
          const rows = list.filter((record) => (
            record.date === date
            && Number.isFinite(record?.sizes?.[species])
          ));
          if (!rows.length) return null;
          return rows.reduce((sum, record) => sum + record.sizes[species], 0) / rows.length;
        });
        return {
          key: `sampling-${species}`,
          name: T(locale, `${speciesName}规格`, `${speciesName} size`),
          color: shrimpSpeciesColor(species, multi),
          values,
        };
      }).filter((item) => item.values.some((value) => Number.isFinite(value)));
      return { dates, series };
    }

    function buildHarvestTrendData(records, pond, endDate, locale) {
      const list = Array.isArray(records)
        ? records
          .filter((record) => (
            record && record.date
            && typeof record.outputJin === 'number' && Number.isFinite(record.outputJin)
            && record.outputJin > 0
          ))
          .slice()
          .sort((a, b) => String(a.date).localeCompare(String(b.date)))
        : [];
      if (!list.length) return { dates: [], series: [], totalJin: 0 };
      const mode = pondCultureMode(pond);
      const speciesKeys = cultureModeSpecies(mode);
      const multi = speciesKeys.length > 1;
      const firstDate = list[0].date;
      const lastRecordDate = list[list.length - 1].date;
      const lastDate = endDate && endDate > lastRecordDate ? endDate : lastRecordDate;
      let dates = dateRangeList(firstDate, lastDate, 400);
      if (!dates.length) dates = [...new Set(list.map((record) => record.date))].sort();
      const series = speciesKeys.map((species) => {
        const speciesName = shrimpSpeciesLabel(locale, species);
        const byDate = new Map();
        for (const record of list) {
          if (record.species !== species) continue;
          byDate.set(record.date, (byDate.get(record.date) || 0) + record.outputJin);
        }
        let cumulative = 0;
        const values = dates.map((date) => {
          if (byDate.has(date)) cumulative += byDate.get(date);
          return cumulative;
        });
        return {
          key: `harvest-${species}`,
          name: T(locale, `${speciesName}累计产量`, `${speciesName} cumulative`),
          color: shrimpSpeciesColor(species, multi),
          values,
        };
      }).filter((item) => item.values.some((value) => Number.isFinite(value) && value > 0));
      const totalJin = list.reduce((sum, record) => sum + record.outputJin, 0);
      return { dates, series, totalJin };
    }

    function latestSamplingSizeInfo(records, species) {
      let best = null;
      for (const record of records || []) {
        const value = record?.sizes?.[species];
        if (typeof value !== 'number' || !Number.isFinite(value)) continue;
        const key = `${record.date || ''}|${record.createdAt || ''}`;
        if (!best || key.localeCompare(best.key) > 0) {
          best = { value, date: record.date || null, key };
        }
      }
      return best;
    }

    function latestHarvestInfo(records, species) {
      let best = null;
      for (const record of records || []) {
        if (record?.species !== species) continue;
        const key = `${record.date || ''}|${record.createdAt || ''}`;
        if (!best || key.localeCompare(best.key) > 0) best = record;
      }
      return best;
    }

    function buildYieldSpeciesSummaries(pond, samplingRecords, harvestRecords, locale) {
      const mode = pondCultureMode(pond);
      return cultureModeSpecies(mode).map((species) => {
        const sample = latestSamplingSizeInfo(samplingRecords, species);
        const lastHarvest = latestHarvestInfo(harvestRecords, species);
        const harvestRows = (harvestRecords || []).filter((record) => (
          record?.species === species
          && typeof record.outputJin === 'number'
          && Number.isFinite(record.outputJin)
        ));
        const recordTotalJin = harvestRows.reduce((sum, record) => sum + record.outputJin, 0);
        const profileOutput = mode === 'polyculture'
          ? (species === 'white' ? pond.whiteOutputJin : pond.macroOutputJin)
          : pond.outputJin;
        const cumulativeJin = harvestRows.length
          ? recordTotalJin
          : (typeof profileOutput === 'number' && Number.isFinite(profileOutput) ? profileOutput : 0);
        const latestSize = sample?.value ?? (typeof lastHarvest?.size === 'number' ? lastHarvest.size : null);
        const latestSizeDate = sample?.date ?? lastHarvest?.date ?? null;
        const rawDensity = mode === 'polyculture'
          ? (species === 'white' ? (pond.whiteDensity ?? pond.whiteShrimpWan) : (pond.macroDensity ?? pond.macroShrimpWan))
          : (pond.stockingDensity ?? (mode === 'white' ? pond.whiteShrimpWan : mode === 'macro' ? pond.macroShrimpWan : null));
        const totalDensity = typeof rawDensity === 'number' && Number.isFinite(rawDensity) ? rawDensity : null;
        const singleHarvestYieldJin = typeof lastHarvest?.outputJin === 'number' && Number.isFinite(lastHarvest.outputJin)
          ? lastHarvest.outputJin : 0;
        const stockDensityWan = totalDensity !== null && latestSize
          ? totalDensity - (cumulativeJin * latestSize) / 10000
          : null;
        const stockAmountJin = stockDensityWan !== null && latestSize
          ? (stockDensityWan * 10000) / latestSize - singleHarvestYieldJin
          : null;
        return {
          species,
          name: shrimpSpeciesLabel(locale, species),
          latestSize,
          latestSizeDate,
          cumulativeJin,
          harvestCount: harvestRows.length,
          totalDensity,
          stockDensityWan,
          stockAmountJin,
          singleHarvestYieldJin,
          lastHarvestDate: lastHarvest?.date || null,
        };
      });
    }

    function legacyPolycultureAggregateJin(pond, harvestRecords) {
      if (pondCultureMode(pond) !== 'polyculture') return null;
      if (Array.isArray(harvestRecords) && harvestRecords.length) return null;
      if (pond.whiteOutputJin != null || pond.macroOutputJin != null) return null;
      return typeof pond.outputJin === 'number' && Number.isFinite(pond.outputJin) && pond.outputJin > 0
        ? pond.outputJin
        : null;
    }

    function LineChart({
      dates, series, locale, yUnit, formatY, thresholds = [], emptyText, ariaLabel,
      height = 260, showXAxis = true, showLegend = true, minValue = 0,
      breakGapDays = 14,
    }) {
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
      const H = height;
      const pad = { left: 54, right: 16, top: 16, bottom: showXAxis ? 34 : 14 };
      const plotW = W - pad.left - pad.right;
      const plotH = H - pad.top - pad.bottom;
      const allValues = usableSeries.flatMap((item) => item.values).filter((value) => Number.isFinite(value));
      const maxValue = Math.max(...allValues, ...usableThresholds.map((item) => item.value), 0);
      const minValueSafe = Number.isFinite(minValue) ? minValue : 0;
      const scale = niceScale(maxValue, Math.min(minValueSafe, ...allValues, ...usableThresholds.map((item) => item.value)));
      const n = safeDates.length;
      const xAt = (index) => (n <= 1 ? pad.left + plotW / 2 : pad.left + (index / (n - 1)) * plotW);
      const yAt = (value) => {
        const clamped = Math.max(scale.min, Math.min(scale.max, value));
        return pad.top + plotH - ((clamped - scale.min) / (scale.max - scale.min)) * plotH;
      };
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
        showLegend ? h('div', { className: 'pond-chart-legend' },
          usableSeries.map((item) => h('span', { key: item.key, className: 'pond-chart-legend-item' },
            h('span', { className: 'pond-chart-swatch', style: { background: item.color } }),
            item.name))) : null,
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
          showXAxis ? tickIndices.map((index) => h('g', { key: `x-${index}` },
            h('line', {
              x1: xAt(index), x2: xAt(index), y1: pad.top, y2: pad.top + plotH,
              stroke: C.border1, strokeWidth: 1, strokeDasharray: '2 5', opacity: .55, vectorEffect: 'non-scaling-stroke',
            }),
            h('text', { x: xAt(index), y: H - 10, fontSize: 10.5, fill: C.muted, textAnchor: 'middle' }, fmtDateShort(safeDates[index])))) : null,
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
                if (Number.isFinite(breakGapDays) && gap !== null && gap > breakGapDays) {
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
        h('div', { className: 'pond-kpi-value' }, value),
        sub ? h('p', { className: 'pond-kpi-sub' }, sub) : null);
    }

    function PondKpiPicker({ value, ponds, locale, onChange }) {
      const [open, setOpen] = useState(false);
      const rootRef = useRef(null);
      const triggerRef = useRef(null);
      const selected = value === 'all' ? null : ponds.find((pond) => pond.id === value) || null;
      const label = selected ? selected.name : T(locale, '全部塘口', 'All ponds');

      useEffect(() => {
        if (!open) return undefined;
        const closeOutside = (event) => {
          if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
        };
        const closeEscape = (event) => {
          if (event.key !== 'Escape') return;
          setOpen(false);
          if (triggerRef.current && typeof triggerRef.current.focus === 'function') triggerRef.current.focus();
        };
        document.addEventListener('pointerdown', closeOutside, true);
        document.addEventListener('keydown', closeEscape);
        return () => {
          document.removeEventListener('pointerdown', closeOutside, true);
          document.removeEventListener('keydown', closeEscape);
        };
      }, [open]);

      function choose(next) {
        onChange(next);
        setOpen(false);
        if (triggerRef.current && typeof triggerRef.current.focus === 'function') triggerRef.current.focus();
      }

      const option = (optionValue, optionLabel) => h('button', {
        key: optionValue,
        type: 'button',
        role: 'option',
        'aria-selected': value === optionValue,
        className: 'pond-kpi-picker-option',
        onClick: () => choose(optionValue),
      },
      h('span', { className: 'pond-kpi-picker-option-label' }, optionLabel),
      h('span', { className: 'pond-kpi-picker-check', 'aria-hidden': 'true' },
        value === optionValue ? h(Icon, { name: 'check', size: 14 }) : null));

      return h('div', { className: 'pond-kpi-picker', ref: rootRef, 'data-open': open ? 'true' : 'false' },
        h('button', {
          ref: triggerRef,
          type: 'button',
          className: 'pond-kpi-picker-trigger',
          'aria-haspopup': 'listbox',
          'aria-expanded': open,
          'aria-label': T(locale, `选择塘口，当前：${label}`, `Select pond, current: ${label}`),
          onClick: () => setOpen((current) => !current),
        },
        h('span', { className: 'pond-kpi-picker-value' }, label),
        h('span', { className: 'pond-kpi-picker-chevron', 'aria-hidden': 'true' }, h(Icon, { name: 'right', size: 14 }))),
        open ? h('div', {
          className: 'pond-kpi-picker-menu',
          role: 'listbox',
          'aria-label': T(locale, '塘口列表', 'Pond list'),
        },
        option('all', T(locale, '全部塘口', 'All ponds')),
        ponds.map((pond) => option(pond.id, pond.name))) : null);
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

    function PondScopeSelect({ value, ponds, locale, onChange, includeAll = true }) {
      return h('label', { className: 'pond-scope' },
        h('span', { className: 'pond-scope-label' }, T(locale, '塘口', 'Pond')),
        h('select', {
          className: 'pond-select pond-scope-select',
          value,
          disabled: !ponds.length,
          'aria-label': T(locale, '切换当前塘口', 'Switch current pond'),
          onChange: (event) => onChange(event.target.value),
        },
        includeAll ? h('option', { value: 'all' }, T(locale, '全部塘口', 'All ponds')) : null,
        ponds.map((pond) => h('option', { key: pond.id, value: pond.id }, pond.name))));
    }

    function PondSectionHeader({ title, locale, ponds, pondId, onPondChange, onBack }) {
      return h('div', { className: 'pond-section-nav' },
        h(Button, { size: 'sm', variant: 'ghost', icon: 'left', onClick: onBack }, T(locale, '返回总览', 'Overview')),
        h('h2', { className: 'pond-section-nav-title' }, title),
        h(PondScopeSelect, { value: pondId, ponds, locale, onChange: onPondChange }));
    }

    function PondArchiveSection({ workspace, analysis, locale, selectedPondId, onOpenPond, onAddPond }) {
      const ponds = analysis.ponds;
      const dataPonds = new Map((workspace.data.ponds || []).map((pond) => [pond.id, pond]));
      return h('section', { className: 'pond-card pond-archive-section', id: 'pond-archive-section' },
        h('div', { className: 'pond-card-head' },
          h('div', null,
            h('h2', { className: 'pond-card-title' }, T(locale, '塘口档案', 'Pond archive')),
            h('p', { className: 'pond-card-desc' }, T(locale, '点击任一口塘进入本造详情；可按年份和造次查看当前本造与已封存的历史档案。本区始终列出全场塘口。', 'Open any pond for its current crop details; switch year and crop to review archived cycles. This section always lists every pond in the farm.'))),
          h('div', { className: 'pond-card-tools' },
            h(Button, { variant: 'primary', icon: 'plus', onClick: onAddPond }, T(locale, '添加塘口', 'Add pond')))),
        h('div', { className: 'pond-archive-grid' },
          ponds.map((pond) => {
            const dataPond = dataPonds.get(pond.id) || pond;
            const active = effectiveActiveCycle(dataPond);
            const archivedCount = Array.isArray(dataPond.archivedCycles) ? dataPond.archivedCycles.length : 0;
            const open = () => onOpenPond(pond.id);
            return h('article', {
              key: pond.id,
              className: `pond-archive-card${selectedPondId === pond.id ? ' pond-archive-card-selected' : ''}`,
              role: 'button',
              tabIndex: 0,
              'data-pond-id': pond.id,
              'aria-label': T(locale, `进入${pond.name}塘口档案`, `Open archive for ${pond.name}`),
              onClick: open,
              onKeyDown: (event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                open();
              },
            },
            h('div', { className: 'pond-archive-head' },
              h('h3', { className: 'pond-archive-name' }, pond.name),
              h(Badge, { tone: 'idle' }, cultureModeLabel(locale, pondCultureMode(dataPond)))),
            h('div', { className: 'pond-archive-cycle' },
              h('span', null, T(locale, '当前本造', 'Current crop')),
              h('strong', null, active ? cycleLabel(locale, active) : T(locale, '未设置', 'Not set')),
              archivedCount > 0
                ? h(Badge, { tone: 'idle' }, T(locale, `历史 ${archivedCount} 造`, `${archivedCount} archived`))
                : null),
            h('div', { className: 'pond-archive-stats' },
              h('span', { className: 'pond-archive-stat' },
                h('span', { className: 'pond-archive-stat-label' }, T(locale, '面积', 'Area')),
                h('strong', null, pond.areaMu !== null && pond.areaMu !== undefined
                  ? T(locale, `${fmtNum(pond.areaMu, 2)} 亩`, `${fmtNum(pond.areaMu, 2)} mu`)
                  : '—')),
              h('span', { className: 'pond-archive-stat' },
                h('span', { className: 'pond-archive-stat-label' }, T(locale, '投喂', 'Feed')),
                h('strong', null, T(locale, `${fmtNum(pond.feed.totalJin, 1)} 斤`, `${fmtNum(pond.feed.totalJin, 1)} jin`))),
              h('span', { className: 'pond-archive-stat' },
                h('span', { className: 'pond-archive-stat-label' }, T(locale, '产量', 'Output')),
                h('strong', null, T(locale,
                  `${fmtNum(pond.outputJin ?? 0, 1)} 斤`,
                  `${fmtNum(pond.outputJin ?? 0, 1)} jin`)))),
            h('div', { className: 'pond-archive-enter' },
              T(locale, '查看本造与历史', 'Open current and history'),
              h(Icon, { name: 'right', size: 14 })));
          })));
    }

    function PondYieldSection({
      workspace, analysis, pondId, locale, farmId, notify, onChanged, askConfirm, onBack, navigate,
    }) {
      const rawPond = (workspace.data.ponds || []).find((pond) => pond.id === pondId) || null;
      const cycle = rawPond?.activeCycle || null;
      const samplingRecords = (Array.isArray(cycle?.sampling) ? cycle.sampling.slice() : [])
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      const harvestRecords = (Array.isArray(cycle?.harvest) ? cycle.harvest.slice() : [])
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      const [samplingPage, setSamplingPage] = useState(1);
      const [harvestPage, setHarvestPage] = useState(1);
      const [samplingForm, setSamplingForm] = useState(null);
      const [harvestForm, setHarvestForm] = useState(null);
      const samplingPaged = usePagedList(samplingRecords, samplingPage, 5);
      const harvestPaged = usePagedList(harvestRecords, harvestPage, 5);

      useEffect(() => {
        setSamplingPage(1);
        setHarvestPage(1);
        setSamplingForm(null);
        setHarvestForm(null);
      }, [pondId]);
      useEffect(() => {
        if (samplingPage > samplingPaged.pages) setSamplingPage(samplingPaged.pages);
      }, [samplingPage, samplingPaged.pages]);
      useEffect(() => {
        if (harvestPage > harvestPaged.pages) setHarvestPage(harvestPaged.pages);
      }, [harvestPage, harvestPaged.pages]);

      if (!rawPond) {
        return h('section', { className: 'pond-card' },
          h(EmptyState, {
            title: T(locale, '请选择一个塘口', 'Choose a pond'),
            description: T(locale, '选择塘口后可以查看虾子打样曲线、抓虾产量曲线，并添加打样和抓虾记录。', 'Choose a pond to view sampling and harvest curves and add records.'),
          }));
      }

      const mode = pondCultureMode(rawPond);
      const speciesKeys = cultureModeSpecies(mode);
      const multiSpecies = speciesKeys.length > 1;
      const samplingTrend = buildSamplingTrendData(samplingRecords, rawPond, locale);
      const harvestTrend = buildHarvestTrendData(harvestRecords, rawPond, localDateString(), locale);
      function handleChanged(data, savedPondId) {
        if (typeof onChanged === 'function') onChanged(data);
        if (savedPondId && savedPondId !== pondId && typeof navigate === 'function') {
          navigate('yield', { pondId: savedPondId });
        }
      }

      function openSamplingForm() {
        setSamplingForm({ pondId: rawPond.id, date: localDateString() });
      }

      function openHarvestForm() {
        setHarvestForm({ pondId: rawPond.id, date: localDateString() });
      }

      function removeSampling(row) {
        askConfirm({
          title: T(locale, '删除打样记录', 'Delete sampling record'),
          message: T(locale,
            `确定删除 ${rawPond.name} ${row.date} 的打样记录吗？删除后打样曲线会同步更新。`,
            `Delete the sampling record for ${rawPond.name} on ${row.date}? The sampling curve will update.`),
          confirmLabel: T(locale, '删除', 'Delete'),
          tone: 'danger',
          onConfirm: async () => {
            const data = await api('delete_sampling', {
              farmId, pondId: rawPond.id, id: row.id, confirm: true,
            }, locale);
            notify(T(locale, '打样记录已删除', 'Sampling record deleted'), 'success');
            handleChanged(data, rawPond.id);
          },
        });
      }

      function removeHarvest(row) {
        askConfirm({
          title: T(locale, '删除抓虾记录', 'Delete harvest record'),
          message: T(locale,
            `确定删除 ${rawPond.name} ${row.date} 的抓虾记录吗？删除后产量曲线会更新，并按剩余记录重新汇总塘口产量。`,
            `Delete the harvest record for ${rawPond.name} on ${row.date}? The yield curve and pond output summary will be recalculated.`),
          confirmLabel: T(locale, '删除', 'Delete'),
          tone: 'danger',
          onConfirm: async () => {
            const data = await api('delete_harvest', {
              farmId, pondId: rawPond.id, id: row.id, confirm: true,
            }, locale);
            notify(T(locale, '抓虾记录已删除', 'Harvest record deleted'), 'success');
            handleChanged(data, rawPond.id);
          },
        });
      }

      const hasSampling = samplingRecords.length > 0;
      const hasHarvest = harvestRecords.length > 0;
      const samplingTable = hasSampling ? h(React.Fragment, null,
        h('div', { className: 'pond-table-wrap' },
          h('table', { className: 'pond-table' },
            h('thead', null, h('tr', null,
              h('th', { scope: 'col' }, T(locale, '日期', 'Date')),
              speciesKeys.map((species) => h('th', { key: species, scope: 'col', className: 'pond-table-num' },
                T(locale, `${shrimpSpeciesLabel(locale, species)}规格`, `${shrimpSpeciesLabel(locale, species)} size`))),
              h('th', { scope: 'col', className: 'pond-table-actions' }, T(locale, '操作', 'Actions')))),
            h('tbody', null, samplingPaged.rows.map((row) => h('tr', { key: row.id },
              h('td', { className: 'pond-nowrap' }, row.date),
              speciesKeys.map((species) => h('td', { key: species, className: 'pond-table-num' },
                Number.isFinite(row?.sizes?.[species]) ? fmtNum(row.sizes[species], 1) : '—')),
              h('td', { className: 'pond-table-actions' },
                h(Button, {
                  size: 'sm', variant: 'ghost', icon: 'edit', title: T(locale, '编辑', 'Edit'),
                  onClick: () => setSamplingForm({ ...row, pondId: rawPond.id }),
                }, T(locale, '编辑', 'Edit')),
                h(Button, {
                  size: 'sm', variant: 'ghost', icon: 'trash', title: T(locale, '删除', 'Delete'),
                  onClick: () => removeSampling(row),
                }, T(locale, '删除', 'Delete')))))))),
        h(Pagination, {
          locale, page: samplingPaged.safePage, pages: samplingPaged.pages,
          total: samplingRecords.length, onPage: setSamplingPage,
        })) : null;
      const harvestTable = hasHarvest ? h(React.Fragment, null,
        h('div', { className: 'pond-table-wrap' },
          h('table', { className: 'pond-table' },
            h('thead', null, h('tr', null,
              h('th', { scope: 'col' }, T(locale, '日期', 'Date')),
              multiSpecies ? h('th', { scope: 'col' }, T(locale, '虾种', 'Species')) : null,
              h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '规格（尾/斤）', 'Size (pcs/jin)')),
              h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '产量（斤）', 'Yield (jin)')),
              h('th', { scope: 'col', className: 'pond-table-actions' }, T(locale, '操作', 'Actions')))),
            h('tbody', null, harvestPaged.rows.map((row) => h('tr', { key: row.id },
              h('td', { className: 'pond-nowrap' }, row.date),
              multiSpecies ? h('td', { className: 'pond-nowrap' }, shrimpSpeciesLabel(locale, row.species)) : null,
              h('td', { className: 'pond-table-num' }, fmtNum(row.size, 1)),
              h('td', { className: 'pond-table-num' }, fmtNum(row.outputJin, 2)),
              h('td', { className: 'pond-table-actions' },
                h(Button, {
                  size: 'sm', variant: 'ghost', icon: 'edit', title: T(locale, '编辑', 'Edit'),
                  onClick: () => setHarvestForm({ ...row, pondId: rawPond.id }),
                }, T(locale, '编辑', 'Edit')),
                h(Button, {
                  size: 'sm', variant: 'ghost', icon: 'trash', title: T(locale, '删除', 'Delete'),
                  onClick: () => removeHarvest(row),
                }, T(locale, '删除', 'Delete')))))))),
        h(Pagination, {
          locale, page: harvestPaged.safePage, pages: harvestPaged.pages,
          total: harvestRecords.length, onPage: setHarvestPage,
        })) : null;
      const yieldSpecies = buildYieldSpeciesSummaries(rawPond, samplingRecords, harvestRecords, locale);
      const legacyAggregateJin = legacyPolycultureAggregateJin(rawPond, harvestRecords);
      const displaySpecies = legacyAggregateJin === null
        ? yieldSpecies
        : yieldSpecies.map((entry) => ({
          ...entry,
          cumulativeJin: null,
          stockDensityWan: null,
          stockAmountJin: null,
          singleHarvestYieldJin: null,
        }));
      const anyCalculable = legacyAggregateJin === null
        && yieldSpecies.some((entry) => entry.totalDensity !== null && entry.latestSize !== null);
      const samplingChart = hasSampling ? h(LineChart, {
        dates: samplingTrend.dates,
        series: samplingTrend.series,
        locale,
        yUnit: T(locale, '尾/斤', 'pcs/jin'),
        formatY: (value) => fmtNum(value, value >= 100 ? 0 : 1),
        emptyText: T(locale, '本造暂无打样记录', 'No sampling records for this crop'),
        ariaLabel: T(locale, '规格曲线图', 'Size curve'),
        height: 240,
        breakGapDays: Infinity,
      }) : null;
      const harvestChart = hasHarvest ? h(LineChart, {
        dates: harvestTrend.dates,
        series: harvestTrend.series,
        locale,
        yUnit: T(locale, '累计产量（斤）', 'Cumulative (jin)'),
        formatY: (value) => fmtNum(value, value >= 100 ? 0 : 1),
        emptyText: T(locale, '本造暂无抓虾记录', 'No harvest records for this crop'),
        ariaLabel: T(locale, '产量曲线图', 'Yield curve'),
        height: 190,
        breakGapDays: Infinity,
      }) : null;
      const latestSizeItems = yieldSpecies.map((entry) => h('span', { key: entry.species, className: 'pond-yield-latest-item' },
        h('span', null, entry.name),
        h('strong', null, entry.latestSize !== null && Number.isFinite(entry.latestSize)
          ? T(locale, `${fmtNum(entry.latestSize, 1)} 尾/斤`, `${fmtNum(entry.latestSize, 1)} pcs/jin`)
          : '—')));
      const speciesSummaryCards = displaySpecies.map((entry) => {
        const canCalculate = entry.stockDensityWan !== null && entry.stockAmountJin !== null;
        return h('div', { key: entry.species, className: 'pond-yield-panel pond-yield-species-card' },
          h('h3', { className: 'pond-yield-panel-title' }, entry.name),
          h('div', { className: 'pond-yield-species-metrics' },
            h('div', { className: 'pond-yield-metric' },
              h('span', { className: 'pond-yield-metric-label' }, T(locale, '累计产量', 'Cumulative output')),
              h('strong', { className: 'pond-yield-metric-value' }, T(locale,
                `${fmtNum(entry.cumulativeJin, 1)} 斤`,
                `${fmtNum(entry.cumulativeJin, 1)} jin`)),
              h('span', { className: 'pond-yield-metric-sub' }, T(locale,
                `抓虾 ${entry.harvestCount} 次`,
                `${entry.harvestCount} harvest records`))),
            h('div', { className: 'pond-yield-metric' },
              h('span', { className: 'pond-yield-metric-label' }, T(locale, '存塘密度', 'Standing density')),
              h('strong', { className: 'pond-yield-metric-value' }, T(locale,
                `${fmtNum(entry.stockDensityWan, 2)} 万尾`,
                `${fmtNum(entry.stockDensityWan, 2)} ×10k`)),
              h('span', { className: 'pond-yield-metric-sub' }, T(locale,
                `塘口总密度 ${fmtNum(entry.totalDensity, 2)} 万尾`,
                `Total density ${fmtNum(entry.totalDensity, 2)} ×10k`))),
            h('div', { className: 'pond-yield-metric' },
              h('span', { className: 'pond-yield-metric-label' }, T(locale, '存塘量', 'Standing stock')),
              h('strong', { className: 'pond-yield-metric-value' }, T(locale,
                `${fmtNum(entry.stockAmountJin, 1)} 斤`,
                `${fmtNum(entry.stockAmountJin, 1)} jin`)),
              h('span', { className: 'pond-yield-metric-sub' }, T(locale,
                `单次出虾 ${fmtNum(entry.singleHarvestYieldJin, 1)} 斤`,
                `Last harvest ${fmtNum(entry.singleHarvestYieldJin, 1)} jin`)))),
          h('div', { className: 'pond-yield-formula' },
            canCalculate
              ? [
                h('p', { key: 'inputs' }, T(locale,
                  `塘口总密度 ${fmtNum(entry.totalDensity, 2)} 万尾 · 出虾规格 ${fmtNum(entry.latestSize, 1)} 尾/斤 · 单次出虾产量 ${fmtNum(entry.singleHarvestYieldJin, 1)} 斤`,
                  `Total density ${fmtNum(entry.totalDensity, 2)} ×10k · harvest size ${fmtNum(entry.latestSize, 1)} pcs/jin · last harvest ${fmtNum(entry.singleHarvestYieldJin, 1)} jin`)),
                h('p', { key: 'density' }, T(locale,
                  `存塘密度 = ${fmtNum(entry.totalDensity, 2)} − ${fmtNum(entry.cumulativeJin, 1)} × ${fmtNum(entry.latestSize, 1)} ÷ 10,000 = ${fmtNum(entry.stockDensityWan, 2)} 万尾`,
                  `Standing density = ${fmtNum(entry.totalDensity, 2)} − ${fmtNum(entry.cumulativeJin, 1)} × ${fmtNum(entry.latestSize, 1)} ÷ 10,000 = ${fmtNum(entry.stockDensityWan, 2)} ×10k`)),
                h('p', { key: 'amount' }, T(locale,
                  `存塘量 = ${fmtNum(entry.stockDensityWan, 2)} ÷ ${fmtNum(entry.latestSize, 1)} × 10,000 − ${fmtNum(entry.singleHarvestYieldJin, 1)} = ${fmtNum(entry.stockAmountJin, 1)} 斤`,
                  `Standing stock = ${fmtNum(entry.stockDensityWan, 2)} ÷ ${fmtNum(entry.latestSize, 1)} × 10,000 − ${fmtNum(entry.singleHarvestYieldJin, 1)} = ${fmtNum(entry.stockAmountJin, 1)} jin`)),
              ]
              : T(locale,
                legacyAggregateJin !== null
                  ? '旧合计未分虾种；补充抓虾记录后按白虾 / 沼虾分别计算。'
                  : '补充塘口总密度和最新规格后自动计算存塘量。',
                legacyAggregateJin !== null
                  ? 'The legacy total is not split by species; add harvest records to calculate white and macro shrimp separately.'
                  : 'Add the total stocking density and a latest size to calculate standing stock.')));
      });
      const formulaNote = T(locale,
        '存塘密度 = 塘口总密度 − 累计出虾产量 × 出虾规格 ÷ 10,000；存塘量 = 存塘密度 ÷ 出虾规格 × 10,000 − 单次出虾产量。出虾规格取最新规格，单次出虾产量取最近一次抓虾记录；1 万尾 = 10,000 尾。',
        'Standing density = total density − cumulative harvest × harvest size ÷ 10,000; standing stock = standing density ÷ harvest size × 10,000 − last harvest yield. Harvest size uses the latest size; last harvest yield uses the latest harvest record; 1 ×10k = 10,000 shrimp.');

      return h(React.Fragment, null,
        h('div', { className: 'pond-section-nav' },
          h(Button, { size: 'sm', variant: 'ghost', icon: 'left', onClick: onBack }, T(locale, '返回总览', 'Overview')),
          h('h2', { className: 'pond-section-nav-title' }, T(locale, `${rawPond.name} · 规格与产量`, `${rawPond.name} · Size and yield`)),
          h(Badge, { tone: 'idle' }, cultureModeLabel(locale, mode))),
        h('section', { className: 'pond-card' },
          h('div', { className: 'pond-card-head' },
            h('div', null,
              h('h2', { className: 'pond-card-title' }, T(locale, '规格板块', 'Size section')),
              h('p', { className: 'pond-card-desc' }, T(locale, '规格曲线图', 'Size curve'))),
            h('div', { className: 'pond-card-tools' },
              h(Button, { icon: 'plus', onClick: openSamplingForm }, T(locale, '添加打样记录', 'Add sampling record')))),
          h('div', { className: 'pond-yield-latest' },
            h('span', { className: 'pond-yield-latest-label' }, T(locale, '最新规格', 'Latest size')),
            latestSizeItems),
          samplingChart
            ? h('div', { className: 'pond-yield-curve-block' },
              h('h3', { className: 'pond-yield-chart-title' }, T(locale, '规格曲线图', 'Size curve')),
              samplingChart)
            : h('div', { className: 'pond-yield-empty' }, T(locale, '还没有打样记录。添加后显示规格曲线图。', 'No sampling records yet. Add one to see the size curve.')),
          hasSampling
            ? h('div', { className: 'pond-yield-detail-list' },
              h('details', { className: 'pond-yield-details' },
                h('summary', null, T(locale, `打样记录 · ${samplingRecords.length} 条`, `Sampling records · ${samplingRecords.length}`)),
                samplingTable))
            : null),
        h('section', { className: 'pond-card' },
          h('div', { className: 'pond-card-head' },
            h('div', null,
              h('h2', { className: 'pond-card-title' }, T(locale, '产量板块', 'Production section')),
              h('p', { className: 'pond-card-desc' }, T(locale, '累计产量、存塘密度与存塘量', 'Cumulative output, standing density and standing stock'))),
            h('div', { className: 'pond-card-tools' },
              h(Button, { variant: 'primary', icon: 'plus', onClick: openHarvestForm }, T(locale, '添加抓虾记录', 'Add harvest record')))),
          h('div', { className: 'pond-yield-species-grid' }, speciesSummaryCards),
          legacyAggregateJin !== null
            ? h('div', { className: 'pond-yield-footnote' },
              T(locale,
                `塘口档案中的旧合计产量 ${fmtNum(legacyAggregateJin, 1)} 斤尚未拆分到白虾 / 沼虾；补充抓虾记录后会按虾种累计。`,
                `The legacy pond total of ${fmtNum(legacyAggregateJin, 1)} jin is not split by species; add harvest records to accumulate white and macro shrimp separately.`))
            : null,
          anyCalculable ? h('div', { className: 'pond-yield-footnote' }, formulaNote) : null,
          harvestChart
            ? h('div', { className: 'pond-yield-curve-block' },
              h('h3', { className: 'pond-yield-chart-title' }, T(locale, '产量曲线图', 'Yield curve')),
              harvestChart)
            : null,
          hasHarvest
            ? h('div', { className: 'pond-yield-detail-list' },
              h('details', { className: 'pond-yield-details' },
                h('summary', null, T(locale, `抓虾记录 · ${harvestRecords.length} 条`, `Harvest records · ${harvestRecords.length}`)),
                harvestTable))
            : null),
        samplingForm ? h(SamplingFormModal, {
          record: samplingForm,
          ponds: workspace.data.ponds,
          farmId,
          locale,
          notify,
          onClose: () => setSamplingForm(null),
          onSaved: handleChanged,
        }) : null,
        harvestForm ? h(HarvestFormModal, {
          record: harvestForm,
          ponds: workspace.data.ponds,
          farmId,
          locale,
          notify,
          onClose: () => setHarvestForm(null),
          onSaved: handleChanged,
        }) : null);
    }

    function YieldOverviewSection({ workspace, analysis, locale, navigate }) {
      const rawPonds = new Map((workspace.data.ponds || []).map((pond) => [pond.id, pond]));
      return h('section', { className: 'pond-card pond-yield-overview' },
        h('div', { className: 'pond-card-head' },
          h('div', null,
            h('h2', { className: 'pond-card-title' }, T(locale, '虾产量板块', 'Shrimp yield section')),
            h('p', { className: 'pond-card-desc' }, T(locale, '各塘口最新规格和累计产量，点击查看详情。', 'Latest size and cumulative output for each pond; open a pond for details.')))),
        h('div', { className: 'pond-yield-overview-grid' },
          (analysis.ponds || []).map((pond) => {
            const rawPond = rawPonds.get(pond.id) || pond;
            const cycle = rawPond.activeCycle || {};
            const summaries = buildYieldSpeciesSummaries(
              rawPond,
              Array.isArray(cycle.sampling) ? cycle.sampling : [],
              Array.isArray(cycle.harvest) ? cycle.harvest : [],
              locale,
            );
            const legacyAggregateJin = legacyPolycultureAggregateJin(rawPond, cycle.harvest);
            const displaySummaries = legacyAggregateJin === null
              ? summaries
              : summaries.map((entry) => ({ ...entry, cumulativeJin: null }));
            const open = () => navigate('yield', { pondId: pond.id });
            return h('article', {
              key: pond.id,
              className: 'pond-yield-card',
              role: 'button',
              tabIndex: 0,
              'aria-label': T(locale, `查看${pond.name}规格与产量`, `Open size and yield for ${pond.name}`),
              onClick: open,
              onKeyDown: (event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                open();
              },
            },
            h('div', { className: 'pond-yield-card-head' },
              h('h3', { className: 'pond-yield-card-name' }, pond.name),
              h(Badge, { tone: 'idle' }, cultureModeLabel(locale, pondCultureMode(rawPond)))),
            h('div', { className: 'pond-yield-card-rows' },
              displaySummaries.map((entry) => h('div', { key: entry.species, className: 'pond-yield-card-row' },
                h('span', { className: 'pond-yield-card-species' }, entry.name),
                h('span', { className: 'pond-yield-card-stat' },
                  h('span', { className: 'pond-yield-card-stat-label' }, T(locale, '最新规格', 'Latest size')),
                  h('strong', null, entry.latestSize !== null && Number.isFinite(entry.latestSize)
                    ? T(locale, `${fmtNum(entry.latestSize, 1)} 尾/斤`, `${fmtNum(entry.latestSize, 1)} pcs/jin`)
                    : '—')),
                h('span', { className: 'pond-yield-card-stat' },
                  h('span', { className: 'pond-yield-card-stat-label' }, T(locale, '累计产量', 'Cumulative output')),
                h('strong', null, T(locale,
                    `${fmtNum(entry.cumulativeJin, 1)} 斤`,
                    `${fmtNum(entry.cumulativeJin, 1)} jin`)))))),
            legacyAggregateJin !== null
              ? h('div', { className: 'pond-yield-card-legacy' },
                T(locale, `旧数据合计 ${fmtNum(legacyAggregateJin, 1)} 斤（未分虾种）`, `Legacy total ${fmtNum(legacyAggregateJin, 1)} jin (not split)`))
              : null,
            h('div', { className: 'pond-yield-card-enter' },
              T(locale, '查看规格与产量', 'Open size and yield'),
              h(Icon, { name: 'right', size: 14 })));
          })));
    }

    function OverviewTab({ workspace, analysis, locale, navigate, onAddPond, selectedPondId, onSelectPond, focusArchiveSeq = 0 }) {
      const ponds = analysis.ponds;
      const summary = analysis.summary;
      useEffect(() => {
        if (!focusArchiveSeq) return undefined;
        const timer = window.setTimeout(() => {
          const element = document.getElementById('pond-archive-section');
          if (element && typeof element.scrollIntoView === 'function') {
            element.scrollIntoView({ block: 'start', behavior: 'smooth' });
          }
        }, 60);
        return () => window.clearTimeout(timer);
      }, [focusArchiveSeq]);

      const selectedKpiPond = selectedPondId === 'all' ? null : ponds.find((pond) => pond.id === selectedPondId) || null;
      const kpiPondFilter = selectedKpiPond ? selectedKpiPond.id : 'all';
      const kpiPondSub = selectedKpiPond
        ? T(locale,
          `${fmtNum(selectedKpiPond.areaMu, 2)} 亩 · ${cultureModeLabel(locale, pondCultureMode(selectedKpiPond))}`,
          `${fmtNum(selectedKpiPond.areaMu, 2)} mu · ${cultureModeLabel(locale, pondCultureMode(selectedKpiPond))}`)
        : T(locale,
          `共 ${summary.pondCount} 口塘 · 总水面 ${fmtNum(summary.totalAreaMu, 2)} 亩`,
          `${summary.pondCount} ponds · ${fmtNum(summary.totalAreaMu, 2)} mu in total`);
      const kpiDensity = selectedKpiPond ? selectedKpiPond.densityPerMu : summary.stockingDensityPerMu;
      const kpiStockingWan = selectedKpiPond ? selectedKpiPond.stocking : summary.totalStockingWan;
      const kpiWhiteWan = selectedKpiPond ? (selectedKpiPond.whiteShrimpWan ?? 0) : summary.totalWhiteWan;
      const kpiMacroWan = selectedKpiPond ? (selectedKpiPond.macroShrimpWan ?? 0) : summary.totalMacroWan;
      const kpiOtherWan = selectedKpiPond
        ? Math.max(0, (Number(kpiStockingWan) || 0) - (Number(kpiWhiteWan) || 0) - (Number(kpiMacroWan) || 0))
        : Math.max(0, summary.totalOtherWan ?? ((Number(summary.totalStockingWan) || 0) - (Number(summary.totalWhiteWan) || 0) - (Number(summary.totalMacroWan) || 0)));
      const selectedKpiMode = selectedKpiPond ? pondCultureMode(selectedKpiPond) : null;
      const singleOtherMode = selectedKpiMode === 'tiger' || selectedKpiMode === 'kuruma';
      const kpiSpeciesSub = singleOtherMode
        ? T(locale,
          `放养 ${fmtNum(kpiStockingWan, 2)} 万尾 · ${shrimpSpeciesLabel(locale, selectedKpiMode)} ${fmtNum(kpiStockingWan, 2)} 万尾`,
          `Stocking ${fmtNum(kpiStockingWan, 2)} ×10k · ${shrimpSpeciesLabel(locale, selectedKpiMode)} ${fmtNum(kpiStockingWan, 2)} ×10k`)
        : kpiOtherWan > 0.005
          ? T(locale,
            `放养 ${fmtNum(kpiStockingWan, 2)} 万尾 · 白虾 ${fmtNum(kpiWhiteWan, 2)} · 沼虾 ${fmtNum(kpiMacroWan, 2)} · 其他 ${fmtNum(kpiOtherWan, 2)} 万尾`,
            `Stocking ${fmtNum(kpiStockingWan, 2)} ×10k · White ${fmtNum(kpiWhiteWan, 2)} · Macro ${fmtNum(kpiMacroWan, 2)} · Other ${fmtNum(kpiOtherWan, 2)} ×10k`)
          : T(locale,
            `放养 ${fmtNum(kpiStockingWan, 2)} 万尾 · 白虾 ${fmtNum(kpiWhiteWan, 2)} · 沼虾 ${fmtNum(kpiMacroWan, 2)} 万尾`,
            `Stocking ${fmtNum(kpiStockingWan, 2)} ×10k · White ${fmtNum(kpiWhiteWan, 2)} · Macro ${fmtNum(kpiMacroWan, 2)} ×10k`);
      const kpiFeedJin = selectedKpiPond ? selectedKpiPond.feed.totalJin : summary.totalFeedJin;
      const kpiFeedSub = selectedKpiPond
        ? T(locale,
          `投喂 ${selectedKpiPond.feed.positiveDays} 天 · 日均 ${fmtNum(selectedKpiPond.feed.avgDailyJin, 2)} 斤`,
          `${selectedKpiPond.feed.positiveDays} feeding days · avg ${fmtNum(selectedKpiPond.feed.avgDailyJin, 2)} jin`)
        : T(locale,
          `${summary.totalFeedPositiveDays} 塘·天 · 日均 ${fmtNum(summary.avgDailyFeedJin, 2)} 斤`,
          `${summary.totalFeedPositiveDays} pond-days · avg ${fmtNum(summary.avgDailyFeedJin, 2)} jin`);
      const kpiCultureDays = selectedKpiPond
        ? (selectedKpiPond.cultureDays !== null && selectedKpiPond.cultureDays !== undefined ? T(locale, `${selectedKpiPond.cultureDays} 天`, `${selectedKpiPond.cultureDays} days`) : '—')
        : '';
      const kpiCultureDaysSub = selectedKpiPond
        ? T(locale, `截至今日${selectedKpiPond.stockingDate ? ` · 放苗 ${selectedKpiPond.stockingDate}` : ''}`, `As of today${selectedKpiPond.stockingDate ? ` · stocked ${selectedKpiPond.stockingDate}` : ''}`)
        : '';
      const kpiPondPicker = h(PondKpiPicker, {
        value: kpiPondFilter,
        ponds,
        locale,
        onChange: onSelectPond,
      });

      const thresholds = analysis.thresholds || {};
      const feedTrend = useMemo(
        () => buildFeedTrendData(workspace.data.feed, ponds, selectedPondId),
        [ponds, selectedPondId, workspace.data.feed],
      );
      const waterTrend = useMemo(
        () => buildWaterTrendData(workspace.data.water, ponds, selectedPondId, ['ammonia', 'nitrite'], locale),
        [locale, ponds, selectedPondId, workspace.data.water],
      );
      const waterPreviewThresholds = [
        ...waterTrendThresholds('ammonia', thresholds, locale),
        ...waterTrendThresholds('nitrite', thresholds, locale),
      ];
      if (!ponds.length) {
        return h('div', { className: 'pond-card' },
          h(EmptyState, {
            title: T(locale, '还没有塘口，先添加一口塘', 'No ponds yet; add one first'),
            description: T(locale, '直接添加塘口档案后，就可以在这里查看分析，并进入饲料板块或水质板块录入数据。已有 .base 文件时，也可以在「导入 / 备份」中批量导入。', 'Add a pond profile to see its analysis here and enter feed and water data from the Feed and Water sections. If you already have a .base file, you can batch-import it under Import / backup.'),
            action: h('div', { className: 'pond-inline-actions', style: { justifyContent: 'center' } },
            h(Button, { variant: 'primary', icon: 'plus', onClick: onAddPond }, T(locale, '添加塘口', 'Add pond')),
              h(Button, { icon: 'upload', onClick: () => navigate('import') }, T(locale, '导入已有文件（备用）', 'Import existing file (backup)'))),
          }));
      }

      return h(React.Fragment, null,
        h('div', { className: 'pond-kpis' },
          h(KpiCard, {
            label: T(locale, '塘口', 'Pond'),
            value: kpiPondPicker,
            sub: kpiPondSub,
          }),
          h(KpiCard, {
            label: T(locale, '密度', 'Density'),
            value: T(locale, `${fmtNum(kpiDensity, 2)} 万尾/亩`, `${fmtNum(kpiDensity, 2)} ×10k/mu`),
            sub: kpiSpeciesSub,
          }),
          h(KpiCard, {
            label: T(locale, '累计投喂', 'Total feed'),
            value: T(locale, `${fmtNum(kpiFeedJin, 1)} 斤`, `${fmtNum(kpiFeedJin, 1)} jin`),
            sub: kpiFeedSub,
          }),
          h(KpiCard, {
            label: T(locale, '养殖天数', 'Culture days'),
            value: kpiCultureDays,
            sub: kpiCultureDaysSub,
          })),

        h('div', { className: 'pond-chart-grid' },
          h('section', {
            className: 'pond-card pond-block-card',
            role: 'button',
            tabIndex: 0,
            'aria-label': T(locale, '进入饲料板块', 'Open feed section'),
            onClick: () => navigate('feed'),
            onKeyDown: (event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              navigate('feed');
            },
          },
            h('div', { className: 'pond-card-head' },
              h('div', null,
                h('h2', { className: 'pond-card-title' }, T(locale, '饲料板块', 'Feed section')),
                h('p', { className: 'pond-card-desc' }, T(locale, '点击进入：放大的投喂曲线与投喂记录。单位：斤/天；没有记录的日期不绘制数据点；超过 14 天的断档会断开折线。', 'Open for an enlarged feed curve and feed records. Unit: jin/day. Dates without records have no marker; gaps longer than 14 days break the line.'))),
              h('div', { className: 'pond-card-tools' },
                h('span', { className: 'pond-block-enter' },
                  T(locale, '进入', 'Open'),
                  h(Icon, { name: 'right', size: 14 })))),
            h(LineChart, {
              dates: feedTrend.dates,
              series: feedTrend.series,
              locale,
              yUnit: T(locale, '斤/天', 'jin/day'),
              formatY: (value) => fmtNum(value, value >= 100 ? 0 : 1),
              emptyText: T(locale, '暂无投喂数据', 'No feed data yet'),
              ariaLabel: T(locale, '饲料板块投喂曲线', 'Feed section feed curve'),
            })),
          h('section', {
            className: 'pond-card pond-block-card',
            role: 'button',
            tabIndex: 0,
            'aria-label': T(locale, '进入水质板块', 'Open water section'),
            onClick: () => navigate('water'),
            onKeyDown: (event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              navigate('water');
            },
          },
            h('div', { className: 'pond-card-head' },
              h('div', null,
                h('h2', { className: 'pond-card-title' }, T(locale, '水质板块', 'Water section')),
                h('p', { className: 'pond-card-desc' }, T(locale, '点击进入：放大的水质趋势图，可多选 pH、氨氮、亚盐、总碱、总硬、钙、镁。当前预览为氨氮与亚盐；全部塘口取各塘当日最高值。', 'Open for an enlarged water quality trend with multi-select pH, ammonia, nitrite, alkalinity, hardness, calcium and magnesium. Preview shows ammonia and nitrite; all-ponds mode uses the daily maximum across ponds.'))),
              h('div', { className: 'pond-card-tools' },
                h('span', { className: 'pond-block-enter' },
                  T(locale, '进入', 'Open'),
                  h(Icon, { name: 'right', size: 14 })))),
            h(LineChart, {
              dates: waterTrend.dates,
              series: waterTrend.series,
              locale,
              thresholds: waterPreviewThresholds,
              yUnit: T(locale, 'mg/L', 'mg/L'),
              formatY: (value) => fmtNum(value, value >= 10 ? 0 : 2),
              emptyText: T(locale, '当前范围暂无水质记录', 'No water records in this scope'),
              ariaLabel: T(locale, '水质板块预览趋势图', 'Water section preview trend chart'),
            }))),

        h(YieldOverviewSection, { workspace, analysis, locale, navigate }),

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

        h(PondArchiveSection, {
          workspace,
          analysis,
          locale,
          selectedPondId,
          onOpenPond: (pondId) => navigate('pond', { pondId }),
          onAddPond,
        }),

        h('div', { className: 'pond-small pond-muted pond-source-footer' },
          T(locale,
            `数据来源：${workspace.source?.baseName || '—'}${workspace.source?.fileName ? `（${workspace.source.fileName}）` : ''} · 最近导入 ${formatDateTime(workspace.source?.importedAt, locale)}`,
            `Source: ${workspace.source?.baseName || '—'}${workspace.source?.fileName ? ` (${workspace.source.fileName})` : ''} · last import ${formatDateTime(workspace.source?.importedAt, locale)}`)));
    }

    const insightDockPositions = new Map();

    function insightDockTargets(insight, locale) {
      const pondId = insight.pondId || null;
      const waterRisk = {
        id: 'water',
        tab: 'water',
        pondId,
        riskOnly: true,
        label: T(locale, '查看风险 / 关注水质', 'Open risk / watch water'),
      };
      const water = {
        id: 'water',
        tab: 'water',
        pondId,
        label: T(locale, '查看水质记录', 'Open water records'),
      };
      const feed = {
        id: 'feed',
        tab: 'feed',
        pondId,
        label: T(locale, '查看投喂记录', 'Open feed records'),
      };
      const ponds = {
        id: 'ponds',
        tab: 'ponds',
        pondId,
        label: T(locale, '查看塘口档案', 'Open pond profiles'),
      };
      const importData = {
        id: 'import',
        tab: 'import',
        label: T(locale, '查看导入 / 备份', 'Open import / backup'),
      };
      switch (insight.code) {
        case 'water_risk_nitrogen':
        case 'water_risk_other':
        case 'water_watch':
          return [waterRisk];
        case 'no_water':
        case 'monitoring_gap':
          return [water];
        case 'feed_water_correlation':
          return [waterRisk, feed];
        case 'unexplained_zero_feed':
        case 'feed_intensity':
        case 'peak_intensity':
          return [feed];
        case 'fcr_high':
          return [ponds, feed];
        case 'harvest_incomplete':
          return [{ ...ponds, pondId: insight.targetPondId || null }];
        case 'hardness_high':
          return [water];
        case 'data_quality':
          return [importData];
        default:
          return [];
      }
    }

    function InsightsDock({ insights, locale, farmId, navigate }) {
      const [expanded, setExpanded] = useState(false);
      const [detailInsight, setDetailInsight] = useState(null);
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
      const detailTargets = detailInsight ? insightDockTargets(detailInsight, locale) : [];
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
            h('div', { className: 'pond-insights' }, items.map((insight, index) => h('button', {
              key: `${insight.code}-${insight.pondId || 'global'}-${index}`,
              type: 'button',
              className: 'pond-insight pond-insight-dock-link',
              'data-tone': insight.tone || 'info',
              title: insight.title,
              'aria-label': T(locale, `查看洞察详情：${insight.title}`, `Open insight details: ${insight.title}`),
              onClick: () => setDetailInsight(insight),
            },
            h('span', { className: 'pond-severity', 'data-severity': insight.severity }, insight.severity),
            h('span', { className: 'pond-insight-dock-item-title' }, insight.title),
            h('span', { className: 'pond-insight-dock-item-chevron', 'aria-hidden': 'true' }, h(Icon, { name: 'right', size: 14 }))))))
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
          T(locale, '当前没有触发的风险洞察，继续记录投喂与水质数据。', 'No findings triggered; keep recording feed and water samples.'))),
      detailInsight
        ? h(ModalShell, {
          title: T(locale, '洞察详情', 'Insight details'),
          onClose: () => setDetailInsight(null),
        },
        h('div', { className: 'pond-modal-body' },
          h('div', { className: 'pond-insight-detail-summary' },
            h('div', { className: 'pond-insight', 'data-tone': detailInsight.tone || 'info' },
              h('span', { className: 'pond-severity', 'data-severity': detailInsight.severity }, detailInsight.severity),
              h('div', { className: 'pond-insight-body' },
                h('p', { className: 'pond-insight-title' }, detailInsight.title),
                h('p', { className: 'pond-insight-detail' }, detailInsight.detail)))),
          detailTargets.length
            ? h('div', { className: 'pond-insight-detail-actions' },
              detailTargets.map((target, index) => h(Button, {
                key: target.id,
                variant: index === 0 ? 'primary' : 'default',
                onClick: () => {
                  setDetailInsight(null);
                  setExpanded(false);
                  if (typeof navigate === 'function') {
                    navigate(target.tab, { pondId: target.pondId || null, riskOnly: target.riskOnly === true });
                  }
                },
              }, target.label)))
            : h('p', { className: 'pond-small pond-muted' },
              T(locale, '这条洞察暂时没有可跳转的数据位置。', 'No linked data location for this insight.'))))
        : null);
    }

    function FeedFormModal({ record, ponds, farmId, locale, onClose, onSaved, notify, cycleId = null }) {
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
            ...(cycleId ? { cycleId } : {}),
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

    function FeedTab({ workspace, analysis, farmId, locale, notify, onChanged, askConfirm, pondFilter = 'all', navigate, onAddPond }) {
      const ponds = workspace.data.ponds;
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
      const filtersActive = Boolean(start) || Boolean(end) || Boolean(query);

      function resetFilters() {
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

      const onlyPondEmpty = pondFilter !== 'all' && !start && !end && !query
        && !workspace.data.feed.some((row) => row.pondId === pondFilter);

      return h('section', { className: 'pond-card' },
        h('div', { className: 'pond-card-head' },
          h('div', null,
            h('h2', { className: 'pond-card-title' }, T(locale, '投喂记录', 'Feed records')),
            h('p', { className: 'pond-card-desc' }, T(locale, '按餐记录投喂量、操作与品牌；合计自动等于四餐之和。', 'Record meals, actions and brands; the total is the sum of the four meals.'))),
          h('div', { className: 'pond-card-tools' },
            h(Button, { variant: 'primary', icon: 'plus', onClick: openNew, disabled: !ponds.length }, T(locale, '新增投喂', 'Add feed')))),
        h('div', { className: 'pond-toolbar' },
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
              title: onlyPondEmpty
                ? T(locale, '当前塘口暂无投喂记录', 'No feed records for this pond')
                : T(locale, '没有匹配的投喂记录', 'No matching feed records'),
              description: onlyPondEmpty
                ? T(locale, '可在上方切换塘口，或新增一条投喂记录。', 'Switch ponds above or add a feed record.')
                : T(locale, '调整筛选条件或搜索关键词后再试。', 'Adjust the filters or search term and try again.'),
              action: filtersActive
                ? h(Button, { onClick: resetFilters }, T(locale, '重置筛选', 'Reset filters'))
                : onlyPondEmpty
                  ? h(Button, { variant: 'primary', icon: 'plus', onClick: openNew, disabled: !ponds.length }, T(locale, '新增投喂', 'Add feed'))
                  : null,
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

    function FeedSectionPage({
      workspace, analysis, farmId, locale, notify, onChanged, askConfirm,
      selectedPondId, onSelectPond, onBack, navigate, onAddPond,
    }) {
      const ponds = workspace.data.ponds;
      const feedTrend = useMemo(
        () => buildFeedTrendData(workspace.data.feed, ponds, selectedPondId),
        [ponds, selectedPondId, workspace.data.feed],
      );
      return h(React.Fragment, null,
        h(PondSectionHeader, {
          title: T(locale, '饲料板块', 'Feed section'),
          locale,
          ponds,
          pondId: selectedPondId,
          onPondChange: onSelectPond,
          onBack,
        }),
        h('section', { className: 'pond-card pond-detail-card' },
          h('div', { className: 'pond-card-head' },
            h('div', null,
              h('h2', { className: 'pond-card-title' }, T(locale, '投喂曲线', 'Feed curve')),
              h('p', { className: 'pond-card-desc' }, T(locale, '单位：斤/天。没有记录的日期不绘制数据点；超过 14 天的断档会断开折线。', 'Unit: jin/day. Dates without records have no marker; gaps longer than 14 days break the line.')))),
          h(LineChart, {
            dates: feedTrend.dates,
            series: feedTrend.series,
            locale,
            yUnit: T(locale, '斤/天', 'jin/day'),
            formatY: (value) => fmtNum(value, value >= 100 ? 0 : 1),
            emptyText: T(locale, '暂无投喂数据', 'No feed data yet'),
            ariaLabel: T(locale, '饲料板块投喂曲线', 'Feed section feed curve'),
          })),
        h(FeedTab, {
          workspace, analysis, farmId, locale, notify, onChanged, askConfirm,
          pondFilter: selectedPondId, navigate, onAddPond,
        }));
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

    function WaterFormModal({ record, ponds, farmId, locale, onClose, onSaved, notify, cycleId = null }) {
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
          const payload = {
            ...(isEdit ? { id: record.id } : {}),
            farmId,
            pondId,
            ...(cycleId ? { cycleId } : {}),
            date,
            time: time.trim(),
            ...metrics,
          };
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

    function WaterTab({ workspace, analysis, farmId, locale, notify, onChanged, askConfirm, pondFilter = 'all', initialRiskOnly = false, navigate, onAddPond }) {
      const ponds = workspace.data.ponds;
      const [start, setStart] = useState('');
      const [end, setEnd] = useState('');
      const [riskOnly, setRiskOnly] = useState(Boolean(initialRiskOnly));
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
      const filtersActive = Boolean(start) || Boolean(end) || riskOnly;

      function resetFilters() {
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
      const onlyPondEmpty = pondFilter !== 'all' && !start && !end && !riskOnly
        && !workspace.data.water.some((row) => row.pondId === pondFilter);

      return h('section', { className: 'pond-card' },
        h('div', { className: 'pond-card-head' },
          h('div', null,
            h('h2', { className: 'pond-card-title' }, T(locale, '水质记录', 'Water records')),
            h('p', { className: 'pond-card-desc' }, T(locale, '状态按 pH、氨氮、亚盐、总碱综合判定；总硬作为水源背景参数单独记录。', 'Status combines pH, ammonia, nitrite and alkalinity; hardness is tracked separately as a source-water background parameter.'))),
          h('div', { className: 'pond-card-tools' },
            h(Button, { variant: 'primary', icon: 'plus', onClick: openNew, disabled: !ponds.length }, T(locale, '新增水质', 'Add water')))),
        h('div', { className: 'pond-toolbar' },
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
              title: onlyPondEmpty
                ? T(locale, '当前塘口暂无水质记录', 'No water records for this pond')
                : T(locale, '没有匹配的水质记录', 'No matching water records'),
              description: onlyPondEmpty
                ? T(locale, '可在上方切换塘口，或新增一条水质记录。', 'Switch ponds above or add a water record.')
                : T(locale, '调整筛选条件后再试。', 'Adjust the filters and try again.'),
              action: filtersActive
                ? h(Button, { onClick: resetFilters }, T(locale, '重置筛选', 'Reset filters'))
                : onlyPondEmpty
                  ? h(Button, { variant: 'primary', icon: 'plus', onClick: openNew, disabled: !ponds.length }, T(locale, '新增水质', 'Add water'))
                  : null,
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

    function SamplingFormModal({ record, ponds, farmId, locale, onClose, onSaved, notify }) {
      const isEdit = Boolean(record.id);
      const [pondId, setPondId] = useState(record.pondId || ponds[0]?.id || '');
      const [date, setDate] = useState(record.date || localDateString());
      const [sizes, setSizes] = useState(() => ({ ...(record.sizes || {}) }));
      const [saving, setSaving] = useState(false);
      const [error, setError] = useState('');
      const selectedPond = ponds.find((pond) => pond.id === pondId) || null;
      const mode = pondCultureMode(selectedPond);
      const speciesKeys = cultureModeSpecies(mode);
      const multi = speciesKeys.length > 1;

      function changePond(nextId) {
        setPondId(nextId);
        setError('');
      }

      function sizeInput(species) {
        const label = shrimpSpeciesLabel(locale, species);
        return h(Field, { key: species, label: T(locale, `${label}规格（尾/斤）`, `${label} size (pcs/jin)`) },
          h('input', {
            className: 'pond-input', type: 'number', min: 0.01, step: 'any',
            value: sizes[species] ?? '', placeholder: '—',
            onChange: (event) => setSizes((previous) => ({ ...previous, [species]: event.target.value })),
          }));
      }

      async function submit(event) {
        event.preventDefault();
        if (saving) return;
        setSaving(true);
        setError('');
        try {
          if (!pondId) throw new Error(T(locale, '请选择塘口', 'Choose a pond'));
          if (!date) throw new Error(T(locale, '请选择打样日期', 'Choose a sampling date'));
          const payloadSizes = {};
          for (const species of speciesKeys) {
            const raw = sizes[species];
            if (raw === null || raw === undefined || String(raw).trim() === '') continue;
            const label = shrimpSpeciesLabel(locale, species);
            const value = numberFromField(raw, T(locale, `${label}规格`, `${label} size`), {
              min: 0.01, max: 100000, locale,
            });
            if (value !== null) payloadSizes[species] = value;
          }
          if (!Object.keys(payloadSizes).length) {
            throw new Error(T(locale, '请至少填写一个虾种的规格', 'Fill the size for at least one shrimp species'));
          }
          const data = await api('save_sampling', {
            ...(isEdit ? { id: record.id } : {}),
            farmId,
            pondId,
            date,
            sizes: payloadSizes,
          }, locale);
          notify(T(locale, '打样记录已保存', 'Sampling record saved'), 'success');
          onSaved(data, pondId);
          onClose();
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setSaving(false);
        }
      }

      return h(ModalShell, {
        title: isEdit ? T(locale, '编辑打样记录', 'Edit sampling record') : T(locale, '新增打样记录', 'Add sampling record'),
        onClose: saving ? () => {} : onClose,
      },
      h('form', { className: 'pond-modal-body', onSubmit: submit, noValidate: true },
        h('div', { className: 'pond-form-grid' },
          h(Field, { label: T(locale, '塘口', 'Pond') },
            h('select', {
              className: 'pond-select', value: pondId, 'data-autofocus': true, disabled: isEdit,
              onChange: (event) => changePond(event.target.value),
            }, ponds.map((pond) => h('option', { key: pond.id, value: pond.id }, pond.name)))),
          h(Field, { label: T(locale, '打样日期', 'Sampling date') },
            h('input', { className: 'pond-input', type: 'date', value: date, onChange: (event) => setDate(event.target.value) }))),
        h('div', { className: 'pond-form-grid' }, speciesKeys.map((species) => sizeInput(species))),
        h('div', { className: 'pond-small pond-muted', style: { lineHeight: 1.65 } },
          multi
            ? T(locale, '当前为沼虾套白虾：白虾、沼虾规格可分别填写，可只填一个品种。', 'This is a macro + white shrimp pond: fill white, macro, or both sizes.')
            : T(locale, `当前为${cultureModeLabel(locale, mode)}。`, `Current pond mode: ${cultureModeLabel(locale, mode)}.`),
          ' ',
          T(locale, '规格单位：尾/斤；数值越小，虾的规格越大。', 'Size unit: shrimp per jin; smaller numbers mean larger shrimp.')),
        error ? h('div', { className: 'pond-form-error', role: 'alert' }, error) : null,
        h('div', { className: 'pond-modal-foot' },
          h(Button, { disabled: saving, onClick: onClose }, T(locale, '取消', 'Cancel')),
          h('button', { type: 'submit', className: 'pond-btn pond-btn-primary', disabled: saving },
            saving ? T(locale, '保存中…', 'Saving…') : T(locale, '保存', 'Save')))));
    }

    function HarvestFormModal({ record, ponds, farmId, locale, onClose, onSaved, notify }) {
      const isEdit = Boolean(record.id);
      const initialPond = ponds.find((pond) => pond.id === record.pondId) || ponds[0] || null;
      const initialSpecies = cultureModeSpecies(pondCultureMode(initialPond));
      const [pondId, setPondId] = useState(record.pondId || initialPond?.id || '');
      const [date, setDate] = useState(record.date || localDateString());
      const [species, setSpecies] = useState(
        initialSpecies.includes(record.species) ? record.species : (initialSpecies[0] || ''),
      );
      const [size, setSize] = useState(record.size !== null && record.size !== undefined ? String(record.size) : '');
      const [outputJin, setOutputJin] = useState(
        record.outputJin !== null && record.outputJin !== undefined ? String(record.outputJin) : '',
      );
      const [saving, setSaving] = useState(false);
      const [error, setError] = useState('');
      const selectedPond = ponds.find((pond) => pond.id === pondId) || null;
      const mode = pondCultureMode(selectedPond);
      const speciesKeys = cultureModeSpecies(mode);
      const multi = speciesKeys.length > 1;
      const currentSpecies = speciesKeys.includes(species) ? species : (speciesKeys[0] || '');

      function changePond(nextId) {
        setPondId(nextId);
        setError('');
        const nextPond = ponds.find((pond) => pond.id === nextId) || null;
        const allowed = cultureModeSpecies(pondCultureMode(nextPond));
        if (!allowed.includes(species)) setSpecies(allowed[0] || '');
      }

      async function submit(event) {
        event.preventDefault();
        if (saving) return;
        setSaving(true);
        setError('');
        try {
          if (!pondId) throw new Error(T(locale, '请选择塘口', 'Choose a pond'));
          if (!date) throw new Error(T(locale, '请选择抓虾日期', 'Choose a harvest date'));
          if (!speciesKeys.includes(currentSpecies)) {
            throw new Error(T(locale, '虾种与当前养殖模式不匹配', 'Shrimp species does not match the pond culture mode'));
          }
          const parsedSize = numberFromField(size, T(locale, '抓虾规格', 'Harvest size'), {
            required: true, min: 0.01, max: 100000, locale,
          });
          const parsedOutput = numberFromField(outputJin, T(locale, '抓虾产量', 'Harvest yield'), {
            required: true, min: 0.01, max: 1e8, locale,
          });
          const data = await api('save_harvest', {
            ...(isEdit ? { id: record.id } : {}),
            farmId,
            pondId,
            date,
            species: currentSpecies,
            size: parsedSize,
            outputJin: parsedOutput,
          }, locale);
          notify(T(locale, '抓虾记录已保存', 'Harvest record saved'), 'success');
          onSaved(data, pondId);
          onClose();
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setSaving(false);
        }
      }

      return h(ModalShell, {
        title: isEdit ? T(locale, '编辑抓虾记录', 'Edit harvest record') : T(locale, '新增抓虾记录', 'Add harvest record'),
        onClose: saving ? () => {} : onClose,
      },
      h('form', { className: 'pond-modal-body', onSubmit: submit, noValidate: true },
        h('div', { className: 'pond-form-grid' },
          h(Field, { label: T(locale, '塘口', 'Pond') },
            h('select', {
              className: 'pond-select', value: pondId, 'data-autofocus': true, disabled: isEdit,
              onChange: (event) => changePond(event.target.value),
            }, ponds.map((pond) => h('option', { key: pond.id, value: pond.id }, pond.name)))),
          h(Field, { label: T(locale, '抓虾日期', 'Harvest date') },
            h('input', { className: 'pond-input', type: 'date', value: date, onChange: (event) => setDate(event.target.value) }))),
        h('div', { className: 'pond-form-grid' },
          multi
            ? h(Field, { label: T(locale, '虾种', 'Shrimp species') },
              h('select', { className: 'pond-select', value: currentSpecies, onChange: (event) => setSpecies(event.target.value) },
                speciesKeys.map((key) => h('option', { key, value: key }, shrimpSpeciesLabel(locale, key)))))
            : h(Field, { label: T(locale, '虾种', 'Shrimp species') },
              h('input', { className: 'pond-input', readOnly: true, tabIndex: -1, value: shrimpSpeciesLabel(locale, currentSpecies) })),
          h(Field, { label: T(locale, '规格（尾/斤）', 'Size (pcs/jin)') },
            h('input', {
              className: 'pond-input', type: 'number', min: 0.01, step: 'any',
              value: size, placeholder: '—', onChange: (event) => setSize(event.target.value),
            }))),
        h('div', { className: 'pond-form-grid' },
          h(Field, { label: T(locale, '产量（斤）', 'Yield (jin)') },
            h('input', {
              className: 'pond-input', type: 'number', min: 0.01, step: 'any',
              value: outputJin, placeholder: '—', onChange: (event) => setOutputJin(event.target.value),
            }))),
        h('div', { className: 'pond-small pond-muted', style: { lineHeight: 1.65 } },
          T(locale,
            '规格单位：尾/斤，数值越小虾越大。抓虾记录保存后会累计更新该塘的产量和抓虾日期；删除全部抓虾记录会恢复记录前的手动汇总值。',
            'Size unit: shrimp per jin; smaller numbers mean larger shrimp. Harvest records update the pond yield and harvest date cumulatively; deleting all records restores the manual totals from before the records.')),
        error ? h('div', { className: 'pond-form-error', role: 'alert' }, error) : null,
        h('div', { className: 'pond-modal-foot' },
          h(Button, { disabled: saving, onClick: onClose }, T(locale, '取消', 'Cancel')),
          h('button', { type: 'submit', className: 'pond-btn pond-btn-primary', disabled: saving },
            saving ? T(locale, '保存中…', 'Saving…') : T(locale, '保存', 'Save')))));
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
      const harvestRecordCount = Array.isArray(pond.activeCycle?.harvest) ? pond.activeCycle.harvest.length : 0;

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
            if (previous.cultureMode === 'macro') {
              if (previous.stockingDensity) next.macroDensity = previous.stockingDensity;
              if (previous.outputJin) next.macroOutputJin = previous.outputJin;
              if (previous.feedUsedJin) next.macroFeedUsedJin = previous.feedUsedJin;
              if (!next.harvestMacroDate && previous.harvestDate) next.harvestMacroDate = previous.harvestDate;
            } else if (previous.cultureMode !== 'polyculture') {
              if (previous.stockingDensity) next.whiteDensity = previous.stockingDensity;
              if (previous.outputJin) next.whiteOutputJin = previous.outputJin;
              if (previous.feedUsedJin) next.whiteFeedUsedJin = previous.feedUsedJin;
              if (!next.harvestWhiteDate && previous.harvestDate) next.harvestWhiteDate = previous.harvestDate;
            }
          } else if (previous.cultureMode === 'polyculture') {
            const outputTotal = sumFields(previous.whiteOutputJin, previous.macroOutputJin);
            const feedTotal = sumFields(previous.whiteFeedUsedJin, previous.macroFeedUsedJin);
            if (outputTotal !== null) next.outputJin = String(outputTotal);
            if (feedTotal !== null) next.feedUsedJin = String(feedTotal);
            if (nextMode !== 'macro') {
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
          harvestRecordCount > 0
            ? h('div', { className: 'pond-small pond-muted', style: { lineHeight: 1.6 } },
              T(locale,
                `本造已有 ${harvestRecordCount} 条抓虾记录：产量和抓虾日期按记录自动汇总，编辑此处的产量 / 日期会被记录合计覆盖。`,
                `This crop has ${harvestRecordCount} harvest records; output and harvest dates follow those records, and manual edits here will be overwritten by the record totals.`))
            : null,
          error ? h('div', { className: 'pond-form-error', role: 'alert' }, error) : null,
          h('div', { className: 'pond-modal-foot' },
            h(Button, { disabled: saving, onClick: onClose }, T(locale, '取消', 'Cancel')),
            h('button', { type: 'submit', className: 'pond-btn pond-btn-primary', disabled: saving },
              saving ? T(locale, '保存中…', 'Saving…') : T(locale, '保存', 'Save')))));
    }

    function PondProfileCard({ pond, locale, onEdit, onDelete, focused = false, cycle = null, cycleStatus = null }) {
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

      return h('article', { className: `pond-pond-card${focused ? ' pond-pond-card-focus' : ''}`, 'data-pond-id': pond.id },
        h('div', { className: 'pond-pond-head' },
          h('div', { style: { minWidth: 0 } },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
              h('h3', { className: 'pond-pond-name' }, pond.name),
              h(Badge, { tone: 'idle' }, cultureModeLabel(locale, mode)),
              cycle ? h(Badge, { tone: 'idle' }, cycleLabel(locale, cycle)) : null,
              cycleStatus === 'active' ? h(Badge, { tone: 'ok' }, T(locale, '当前本造', 'Current crop')) : null,
              cycleStatus === 'archived' ? h(Badge, { tone: 'idle' }, T(locale, '已封存', 'Archived')) : null),
            h('div', { className: 'pond-small pond-muted', style: { marginTop: 3 } },
              T(locale, `投喂 ${pond.feed.recordCount} 条 · 水质 ${pond.water.count} 条`, `${pond.feed.recordCount} feed · ${pond.water.count} water`))),
          onEdit || onDelete
            ? h('div', { className: 'pond-card-tools' },
              onEdit
                ? h(Button, { size: 'sm', variant: 'ghost', icon: 'edit', onClick: onEdit }, T(locale, '编辑参数', 'Edit parameters'))
                : null,
              onDelete
                ? h(Button, { size: 'sm', variant: 'ghost', icon: 'trash', onClick: onDelete }, T(locale, '删除塘口', 'Delete pond'))
                : null)
            : null),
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

    function archivedCyclePondView(pond, cycle) {
      const profile = cycle?.profile || {};
      const feedRows = Array.isArray(cycle?.feed) ? cycle.feed : [];
      const waterRows = Array.isArray(cycle?.water) ? cycle.water : [];
      const totalFeed = feedRows.reduce((total, row) => total + (Number.isFinite(Number(row.totalJin)) ? Number(row.totalJin) : 0), 0);
      const output = Number(profile.outputJin);
      const feedUsed = Number(profile.feedUsedJin);
      const fcr = Number.isFinite(output) && output > 0 && Number.isFinite(feedUsed) && feedUsed > 0
        ? feedUsed / output
        : null;
      return {
        ...profile,
        id: pond.id,
        name: pond.name,
        areaMu: profile.areaMu ?? pond.areaMu ?? null,
        feed: {
          recordCount: feedRows.length,
          totalJin: totalFeed,
        },
        water: {
          count: waterRows.length,
        },
        fcr,
      };
    }

    function EndCycleModal({ pond, farmId, locale, notify, onClose, onDone }) {
      const active = pond.activeCycle || null;
      const archived = Array.isArray(pond.archivedCycles) ? pond.archivedCycles : [];
      const allCycles = [
        ...(active ? [active] : []),
        ...archived,
      ];
      const usedLabels = new Set(allCycles.map((cycle) => `${cycle.year}|${cycle.season}`));
      const now = new Date();
      const currentYear = now.getFullYear();
      const activeYear = active ? active.year : currentYear;
      const yearOptionsSet = new Set([
        currentYear,
        currentYear + 1,
        currentYear + 2,
        ...allCycles.map((cycle) => cycle.year),
      ]);
      let defaultYear = activeYear;
      let defaultSeason = 'spring';
      let found = null;
      for (let offset = 0; offset < 8 && !found; offset += 1) {
        const year = activeYear + offset;
        const season = CYCLE_SEASON_OPTIONS.find((option) => !usedLabels.has(`${year}|${option.id}`));
        if (season) found = { year, season: season.id };
      }
      if (found) {
        defaultYear = found.year;
        defaultSeason = found.season;
      }
      yearOptionsSet.add(defaultYear);
      const yearOptions = [...yearOptionsSet].filter((year) => Number.isInteger(year)).sort((a, b) => a - b);
      const [year, setYear] = useState(defaultYear);
      const [season, setSeason] = useState(defaultSeason);
      const [stockingDate, setStockingDate] = useState(localDateString());
      const [saving, setSaving] = useState(false);
      const [error, setError] = useState('');
      const usedInYear = new Set(allCycles.filter((cycle) => cycle.year === year).map((cycle) => cycle.season));
      const selectedLabelExists = usedLabels.has(`${year}|${season}`);

      function changeYear(event) {
        const nextYear = Number(event.target.value);
        setYear(nextYear);
        const nextUsed = new Set(allCycles.filter((cycle) => cycle.year === nextYear).map((cycle) => cycle.season));
        if (nextUsed.has(season)) {
          const nextSeason = CYCLE_SEASON_OPTIONS.find((option) => !nextUsed.has(option.id));
          if (nextSeason) setSeason(nextSeason.id);
        }
      }

      async function submit(event) {
        event.preventDefault();
        if (saving) return;
        if (selectedLabelExists) {
          setError(T(locale, '该年份与造次已经存在，请选择其它年份或造次', 'That year and crop already exists; choose another.'));
          return;
        }
        setSaving(true);
        setError('');
        try {
          const data = await api('end_cycle', {
            farmId,
            pondId: pond.id,
            year,
            season,
            stockingDate: stockingDate || null,
            confirm: true,
          }, locale);
          notify(T(locale,
            `已封存${cycleLabel(locale, active)}，开始${cycleLabel(locale, { year, season })}`,
            `Archived ${cycleLabel(locale, active)} and started ${cycleLabel(locale, { year, season })}`), 'success');
          onDone(data);
          onClose();
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setSaving(false);
        }
      }

      return h(ModalShell, {
        title: T(locale, '结束本造养殖', 'End current crop'),
        onClose: saving ? () => {} : onClose,
      },
      h('form', { className: 'pond-modal-body', onSubmit: submit, noValidate: true },
        h('p', { className: 'pond-modal-desc' },
          T(locale,
            `结束后，${active ? cycleLabel(locale, active) : '当前本造'} 的投喂、水质和塘口参数会封存为历史档案，可在塘口详情中按年份与造次复盘；随后开始新的养殖。`,
            `Ending ${active ? cycleLabel(locale, active) : 'the current crop'} archives its feed, water and pond parameters for read-only review by year and crop; a new crop then begins.`)),
        h('div', { className: 'pond-form-grid' },
          h(Field, { label: T(locale, '新造年份', 'New crop year') },
            h('select', {
              className: 'pond-select',
              value: year,
              'data-autofocus': true,
              onChange: changeYear,
            }, yearOptions.map((optionYear) => h('option', { key: optionYear, value: optionYear }, optionYear)))),
          h(Field, { label: T(locale, '新造造次', 'New crop season') },
            h('select', {
              className: 'pond-select',
              value: season,
              onChange: (event) => setSeason(event.target.value),
            }, CYCLE_SEASON_OPTIONS.map((option) => h('option', {
              key: option.id,
              value: option.id,
              disabled: usedInYear.has(option.id),
            }, T(locale, option.zh, option.en)))))),
        h(Field, {
          label: T(locale, '新造放苗日期（可选）', 'New crop stocking date (optional)'),
          hint: T(locale, '开始新造后也可以再修改；留空则新造的养殖天数暂不计算。', 'You can edit it later; leave blank to leave culture days empty for the new crop.'),
        },
        h('input', {
          className: 'pond-input',
          type: 'date',
          value: stockingDate,
          onChange: (event) => setStockingDate(event.target.value),
        })),
        error ? h('div', { className: 'pond-form-error', role: 'alert' }, error) : null,
        h('div', { className: 'pond-modal-foot' },
          h(Button, { disabled: saving, onClick: onClose }, T(locale, '取消', 'Cancel')),
          h('button', {
            type: 'submit',
            className: 'pond-btn pond-btn-primary',
            disabled: saving || selectedLabelExists,
          },
          saving
            ? T(locale, '处理中…', 'Working…')
            : T(locale, '结束本造并开始新造', 'End crop and start new')))));
    }

    function PondDetailPage({
      workspace, analysis, farmId, locale, notify, onChanged, askConfirm,
      pondId, onBack, onEditPond, navigate,
    }) {
      const dataPond = (workspace.data.ponds || []).find((pond) => pond.id === pondId) || null;
      const analysisPond = (analysis.ponds || []).find((pond) => pond.id === pondId) || null;
      const cycles = useMemo(() => pondCycleViews(dataPond), [dataPond]);
      const activeCycle = cycles.find((cycle) => cycle.status === 'active') || null;
      const [selectedCycleId, setSelectedCycleId] = useState(activeCycle?.id || null);
      const [endOpen, setEndOpen] = useState(false);

      useEffect(() => {
        if (!cycles.length) return;
        if (!selectedCycleId || !cycles.some((cycle) => cycle.id === selectedCycleId)) {
          setSelectedCycleId(activeCycle?.id || cycles[0].id);
        }
      }, [activeCycle, cycles, selectedCycleId]);

      if (!dataPond || !analysisPond) {
        return h('div', { className: 'pond-card' },
          h(EmptyState, {
            title: T(locale, '塘口不存在', 'Pond not found'),
            description: T(locale, '该塘口可能已被删除或当前数据尚未加载。', 'This pond may have been deleted or is not loaded.'),
            action: h(Button, { variant: 'primary', icon: 'left', onClick: onBack }, T(locale, '返回总览', 'Overview')),
          }));
      }

      const selectedCycle = cycles.find((cycle) => cycle.id === selectedCycleId)
        || activeCycle
        || cycles[0]
        || null;
      const selectedIsActive = selectedCycle?.status === 'active';
      const years = [...new Set(cycles.map((cycle) => cycle.year))].sort((a, b) => b - a);
      const selectedYear = selectedCycle?.year ?? years[0];
      const yearCycles = cycles.filter((cycle) => cycle.year === selectedYear);
      const seasonOptions = CYCLE_SEASON_OPTIONS.filter((option) => yearCycles.some((cycle) => cycle.season === option.id));
      const profileView = selectedIsActive
        ? analysisPond
        : archivedCyclePondView(dataPond, selectedCycle);
      const archivedFeedCount = (Array.isArray(dataPond.archivedCycles) ? dataPond.archivedCycles : [])
        .reduce((total, cycle) => total + (Array.isArray(cycle.feed) ? cycle.feed.length : 0), 0);
      const archivedWaterCount = (Array.isArray(dataPond.archivedCycles) ? dataPond.archivedCycles : [])
        .reduce((total, cycle) => total + (Array.isArray(cycle.water) ? cycle.water.length : 0), 0);

      function changeYear(event) {
        const year = Number(event.target.value);
        const candidates = cycles.filter((cycle) => cycle.year === year);
        const next = candidates.find((cycle) => cycle.season === selectedCycle?.season)
          || candidates.find((cycle) => cycle.status === 'active')
          || candidates[0];
        if (next) setSelectedCycleId(next.id);
      }

      function changeSeason(event) {
        const season = event.target.value;
        const next = cycles.find((cycle) => cycle.year === selectedYear && cycle.season === season);
        if (next) setSelectedCycleId(next.id);
      }

      function removePond() {
        const activeFeed = analysisPond.feed?.recordCount ?? 0;
        const activeWater = analysisPond.water?.count ?? 0;
        const history = Array.isArray(dataPond.archivedCycles) ? dataPond.archivedCycles.length : 0;
        askConfirm({
          title: T(locale, '删除塘口', 'Delete pond'),
          message: T(locale,
            `确定删除「${dataPond.name}」吗？其当前 ${activeFeed} 条投喂、${activeWater} 条水质${
              history ? `，以及 ${history} 造已封存档案（${archivedFeedCount} 条投喂、${archivedWaterCount} 条水质）` : ''
            }会一并删除，且无法恢复。`,
            `Delete “${dataPond.name}”? Its current ${activeFeed} feed and ${activeWater} water records${
              history ? `, plus ${history} archived cycles (${archivedFeedCount} feed, ${archivedWaterCount} water)` : ''
            } will also be removed. This cannot be undone.`),
          confirmLabel: T(locale, '删除塘口', 'Delete pond'),
          tone: 'danger',
          onConfirm: async () => {
            const data = await api('delete_pond', { id: pondId, farmId, confirm: true, cascade: true }, locale);
            notify(T(locale, '塘口及关联记录已删除', 'Pond and linked records deleted'), 'success');
            onChanged(data);
            onBack();
          },
        });
      }

      function handleCycleEnded(data) {
        onChanged(data);
        const nextActive = data?.activeCycle
          || data?.workspace?.data?.ponds?.find((pond) => pond.id === pondId)?.activeCycle;
        if (nextActive?.id) setSelectedCycleId(nextActive.id);
      }

      return h(React.Fragment, null,
        h('div', { className: 'pond-section-nav' },
          h(Button, { size: 'sm', variant: 'ghost', icon: 'left', onClick: onBack }, T(locale, '返回总览', 'Overview')),
          h('h2', { className: 'pond-section-nav-title' }, dataPond.name)),
        h('section', { className: 'pond-card pond-cycle-card' },
          h('div', { className: 'pond-card-head' },
            h('div', null,
              h('h2', { className: 'pond-card-title' }, T(locale, '本造档案', 'Crop archive')),
              h('p', { className: 'pond-card-desc' }, T(locale, '选择年份和造次查看本造；结束当前本造后，原数据会封存，仍可按年份和造次复盘。', 'Switch year and crop to review a cycle; ending the current crop archives it, and it can still be reviewed by year and crop.'))),
            h('div', { className: 'pond-card-tools' },
              selectedIsActive
                ? h(Button, { variant: 'primary', onClick: () => setEndOpen(true) }, T(locale, '结束本造养殖', 'End current crop'))
                : activeCycle
                  ? h(Button, { variant: 'ghost', onClick: () => setSelectedCycleId(activeCycle.id) }, T(locale, '回到当前本造', 'Back to current crop'))
                  : null)),
          h('div', { className: 'pond-cycle-filters' },
            h(Field, { label: T(locale, '年份', 'Year') },
              h('select', {
                className: 'pond-select',
                value: selectedYear,
                onChange: changeYear,
              }, years.map((year) => h('option', { key: year, value: year }, year)))),
            h(Field, { label: T(locale, '造次', 'Crop') },
              h('select', {
                className: 'pond-select',
                value: selectedCycle?.season || '',
                onChange: changeSeason,
              }, seasonOptions.map((option) => h('option', { key: option.id, value: option.id }, T(locale, option.zh, option.en))))),
            h('div', { className: 'pond-cycle-current' },
              selectedCycle
                ? h(Badge, { tone: selectedIsActive ? 'ok' : 'idle' },
                  selectedIsActive
                    ? T(locale, '当前本造进行中', 'Current crop')
                    : T(locale, '历史造次已封存', 'Archived crop'))
                : null,
              selectedCycle
                ? h('strong', null, cycleLabel(locale, selectedCycle))
                : null,
              selectedCycle?.status === 'archived' && selectedCycle.endedAt
                ? h('span', { className: 'pond-small pond-muted' },
                  T(locale, `封存于 ${selectedCycle.endedAt}`, `Archived ${selectedCycle.endedAt}`))
                : null))),
        h(PondProfileCard, {
          pond: profileView,
          locale,
          cycle: selectedCycle,
          cycleStatus: selectedIsActive ? 'active' : 'archived',
          onEdit: selectedIsActive ? () => onEditPond(dataPond) : null,
          onDelete: selectedIsActive ? removePond : null,
        }),
        !selectedIsActive && selectedCycle
          ? h('section', { className: 'pond-card' },
            h('div', { className: 'pond-card-head' },
              h('div', null,
                h('h2', { className: 'pond-card-title' }, T(locale, '本造完整复盘', 'Full crop review')),
                h('p', { className: 'pond-card-desc' }, T(locale, '查看本造投料与水质曲线、养殖节奏、关键问题，并可修改、导出喂料和水质数据。', 'Open feed/water curves, crop rhythm and key issues, with editable feed and water data and exports.'))),
              h(Button, {
                variant: 'primary', icon: 'right',
                onClick: () => navigate('archive', { pondId: dataPond.id, cycleId: selectedCycle.id }),
              }, T(locale, '查看完整复盘', 'Open full review'))))
          : null,
        endOpen
          ? h(EndCycleModal, {
            pond: dataPond,
            farmId,
            locale,
            notify,
            onClose: () => setEndOpen(false),
            onDone: handleCycleEnded,
          })
          : null);
    }

    function WaterSectionPage({
      workspace, analysis, farmId, locale, notify, onChanged, askConfirm,
      selectedPondId, onSelectPond, onBack, navigate, onAddPond,
      initialRiskOnly = false,
    }) {
      const ponds = analysis.ponds;
      const thresholds = analysis.thresholds || {};
      const [metricKeys, setMetricKeys] = useState(['ammonia', 'nitrite']);
      const activeMetrics = WATER_TREND_METRICS.filter((metric) => metricKeys.includes(metric.key));
      const activeMetricKeys = activeMetrics.map((metric) => metric.key);
      const waterTrend = buildWaterTrendData(workspace.data.water, ponds, selectedPondId, activeMetricKeys, locale);
      const lastDataSeries = [...waterTrend.series].reverse().find((item) => item.values.some((value) => Number.isFinite(value)));

      function toggleMetric(key) {
        setMetricKeys((previous) => (previous.includes(key)
          ? previous.filter((item) => item !== key)
          : [...previous, key]));
      }

      function latestValue(values) {
        for (let index = values.length - 1; index >= 0; index -= 1) {
          if (Number.isFinite(values[index])) return values[index];
        }
        return null;
      }

      const scopeNote = selectedPondId === 'all'
        ? T(locale, '全部塘口：各指标取当日各塘最高值；每个指标独立纵轴。', 'All ponds: the daily maximum across ponds for each metric; each metric has its own vertical scale.')
        : T(locale, '当前塘口：各指标取当日检测最高值；每个指标独立纵轴。', 'Current pond: the daily maximum for each metric; each metric has its own vertical scale.');

      return h(React.Fragment, null,
        h(PondSectionHeader, {
          title: T(locale, '水质板块', 'Water section'),
          locale,
          ponds,
          pondId: selectedPondId,
          onPondChange: onSelectPond,
          onBack,
        }),
        h('section', { className: 'pond-card pond-detail-card' },
          h('div', { className: 'pond-card-head' },
            h('div', null,
              h('h2', { className: 'pond-card-title' }, T(locale, '水质趋势图', 'Water quality trend')),
              h('p', { className: 'pond-card-desc' }, T(locale, '可多选指标；每个指标独立纵轴；同一天多次检测取最大值。', 'Select multiple metrics; each metric has its own scale; daily maximum when sampled more than once.')))),
          h('div', { className: 'pond-metric-chips', role: 'group', 'aria-label': T(locale, '选择水质指标', 'Choose water metrics') },
            WATER_TREND_METRICS.map((metric) => {
              const selected = metricKeys.includes(metric.key);
              return h('button', {
                key: metric.key,
                type: 'button',
                className: 'pond-metric-chip',
                'aria-pressed': selected,
                onClick: () => toggleMetric(metric.key),
              },
              h('span', { className: 'pond-metric-chip-dot', style: { background: metric.color } }),
              T(locale, metric.zh, metric.en));
            })),
          h('div', { className: 'pond-small pond-muted pond-water-scope' }, scopeNote),
          activeMetrics.length === 0
            ? h('div', { className: 'pond-chart-empty' }, T(locale, '请至少选择一项水质指标', 'Select at least one water metric'))
            : h('div', { className: 'pond-water-trend' },
              activeMetrics.map((metric) => {
                const series = waterTrend.series.find((item) => item.key === metric.key);
                if (!series) return null;
                const latest = latestValue(series.values);
                return h('div', { key: metric.key, className: 'pond-water-panel' },
                  h('div', { className: 'pond-water-panel-head' },
                    h('div', { className: 'pond-water-panel-title' },
                      h('span', { className: 'pond-water-panel-dot', style: { background: metric.color } }),
                      T(locale, metric.zh, metric.en),
                      metric.unit ? h('span', { className: 'pond-water-panel-unit' }, metric.unit) : null),
                    latest !== null
                      ? h('span', { className: 'pond-water-panel-latest' },
                        T(locale,
                          `最新 ${fmtNum(latest, metric.digits)}${metric.unit ? ` ${metric.unit}` : ''}`,
                          `Latest ${fmtNum(latest, metric.digits)}${metric.unit ? ` ${metric.unit}` : ''}`))
                      : null),
                  h(LineChart, {
                    dates: waterTrend.dates,
                    series: [series],
                    locale,
                    thresholds: waterTrendThresholds(metric.key, thresholds, locale),
                    formatY: (value) => fmtNum(value, metric.digits),
                    emptyText: T(locale, `当前范围暂无${metric.zh}数据`, `No ${metric.en} data in this scope`),
                    ariaLabel: T(locale, `${metric.zh}趋势图`, `${metric.en} trend chart`),
                    height: 150,
                    showXAxis: metric.key === lastDataSeries?.key,
                    showLegend: false,
                    minValue: metric.minValue || 0,
                  }));
              }))),
        h(WaterTab, {
          workspace, analysis, farmId, locale, notify, onChanged, askConfirm,
          pondFilter: selectedPondId, initialRiskOnly, navigate, onAddPond,
        }));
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
      const [exporting, setExporting] = useState(false);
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

      async function readImportPayload(selectedFile) {
        if (isTabularImportFile(selectedFile.name)) {
          const buffer = await selectedFile.arrayBuffer();
          return { rawBase64: arrayBufferToBase64(buffer) };
        }
        return { raw: await selectedFile.text() };
      }

      async function performImport(payload, fileName, modeToUse) {
        setBusy(true);
        setError('');
        try {
          const data = await api('import', {
            ...payload,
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
          if (!file) setError(T(locale, '请先选择 .base、.json、.xlsx、.xls、.csv 或 .tsv 文件', 'Choose a .base, .json, .xlsx, .xls, .csv or .tsv file first'));
          return;
        }
        if (!/\.(base|json|xlsx|xls|csv|tsv)$/i.test(file.name)) {
          setError(T(locale, '不支持该文件类型；请选择 .base、.json、.xlsx、.xls、.csv 或 .tsv 文件', 'Unsupported file type; choose a .base, .json, .xlsx, .xls, .csv or .tsv file'));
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
            const payload = await readImportPayload(file);
            const fileName = file.name;
            const data = await api('preview_import', { ...payload, fileName, farmId, mode }, locale);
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
              onConfirm: async () => { await performImport(payload, fileName, mode); },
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

      async function exportExcel() {
        if (exporting) return;
        setExporting(true);
        try {
          const data = await api('export_excel', { farmId }, locale);
          downloadBase64(
            data.fileName || `${safeFileName(baseName)}-workspace.xlsx`,
            data.base64,
            data.mime,
          );
          notify(T(locale, '已导出完整 Excel 工作簿', 'Complete Excel workbook exported'), 'success');
        } catch (err) {
          notify(err && err.message ? err.message : String(err), 'danger');
        } finally {
          setExporting(false);
        }
      }

      function exportPondsCsv() {
        const headers = locale === 'en'
          ? ['Pond', 'Area (mu)', 'Culture mode', 'Stocking date', 'White stocking (×10k)', 'Macro stocking (×10k)', 'Other shrimp stocking (×10k)', 'Harvest date', 'White harvest date', 'Macro harvest date', 'Output (jin)', 'Feed used (jin)', 'White output (jin)', 'White feed used (jin)', 'Macro output (jin)', 'Macro feed used (jin)']
          : ['塘口', '面积(亩)', '养殖模式', '放苗日期', '白虾放养量(万尾)', '沼虾放养量(万尾)', '其他虾放养量(万尾)', '抓虾日期', '白虾抓虾日期', '沼虾抓虾日期', '产量(斤)', '投料量(斤)', '白虾产量(斤)', '白虾投料量(斤)', '沼虾产量(斤)', '沼虾投料量(斤)'];
        const rows = analysis.ponds.map((pond) => {
          const counts = pondStockCounts(pond);
          return [
            pond.name,
            pond.areaMu ?? '',
            cultureModeLabel(locale, counts.mode),
            pond.stockingDate || '',
            counts.white ?? '',
            counts.macro ?? '',
            counts.other ?? '',
            pond.harvestDate || '',
            pond.harvestWhiteDate || '',
            pond.harvestMacroDate || '',
            pond.outputJin ?? '',
            pond.feedUsedJin ?? '',
            pond.whiteOutputJin ?? '',
            pond.whiteFeedUsedJin ?? '',
            pond.macroOutputJin ?? '',
            pond.macroFeedUsedJin ?? '',
          ];
        });
        downloadText(`${safeFileName(baseName)}-ponds.csv`, toCsv(headers, rows), 'text/csv;charset=utf-8');
        notify(T(locale, '已导出塘口 CSV', 'Pond CSV exported'), 'success');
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
        : stats.sourceFormat === 'xlsx' || stats.sourceFormat === 'xls'
          ? T(locale, `Excel 工作簿 · ${stats.rawTables ?? '—'} 张表 / ${stats.rawRecords ?? '—'} 条`, `Excel workbook · ${stats.rawTables ?? '—'} tables / ${stats.rawRecords ?? '—'} records`)
          : stats.sourceFormat === 'csv' || stats.sourceFormat === 'tsv'
            ? T(locale, `CSV / TSV · ${stats.rawTables ?? '—'} 张表 / ${stats.rawRecords ?? '—'} 条`, `CSV / TSV · ${stats.rawTables ?? '—'} tables / ${stats.rawRecords ?? '—'} records`)
            : T(locale, `${stats.rawTables ?? '—'} 张表 / ${stats.rawRecords ?? '—'} 条`, `${stats.rawTables ?? '—'} tables / ${stats.rawRecords ?? '—'} records`);

      return h(React.Fragment, null,
        h('div', { className: 'pond-banner', role: 'note', style: { marginBottom: 14 } },
          h(Icon, { name: 'upload', size: 16 }),
          h('div', null, T(locale,
            '日常请直接使用顶部的「添加塘口」按钮，或在水质板块的「塘口档案」中添加塘口；投喂与水质记录分别在饲料板块、水质板块录入。下面的导入 / 上传用于批量迁移已有 .base、Excel 工作簿、CSV/TSV，或恢复 JSON 备份。',
            'Add ponds with the top Add pond button or under Pond profiles in the Water section; enter feed and water records from the Feed and Water sections. The import/upload below is for bulk-migrating an existing .base, Excel workbook or CSV/TSV, or restoring a JSON backup.'))),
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
              h('h2', { className: 'pond-card-title' }, T(locale, '导入数据文件', 'Import data file')),
              h('p', { className: 'pond-card-desc' }, T(locale, '支持飞书 .base、Excel（.xlsx/.xls）、CSV/TSV，以及本插件导出的 .workspace.json 备份。Excel 可包含「塘口档案」「投喂记录」「水质记录」工作表；CSV 会自动识别表类型。文件只在本机解析。', 'Supports Feishu .base, Excel (.xlsx/.xls), CSV/TSV, and .workspace.json backups exported by this plugin. Excel may contain Pond profiles, Feed records and Water records sheets; CSV tables are detected automatically. The file is parsed locally.'))),
            null),
          h('div', {
            className: 'pond-file-drop',
            'data-drag': dragOver ? 'true' : undefined,
            title: T(locale, '支持 .base、.xlsx/.xls、.csv/.tsv 和 .json', 'Supports .base, .xlsx/.xls, .csv/.tsv and .json'),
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
                ref: fileInputRef, type: 'file', accept: '.base,.json,.xlsx,.xls,.csv,.tsv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,text/tab-separated-values', style: { display: 'none' },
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
                file ? T(locale, '重新选择文件', 'Choose another file') : T(locale, '选择数据文件', 'Choose data file')),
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
              h('p', { className: 'pond-card-desc' }, T(locale, 'Excel 工作簿包含「塘口档案」「投喂记录」「水质记录」三个工作表，可编辑后重新导入；JSON 可直接在本页导入恢复；CSV 用于留档和表格分析，其中塘口、投喂、水质 CSV 都可重新导入。', 'The Excel workbook includes Pond profiles, Feed records and Water records worksheets and can be edited then imported again. JSON can be restored here; CSV is for archival, spreadsheet analysis and can also be re-imported.'))),
            null),
          h('div', { className: 'pond-import-actions' },
            h(Button, {
              icon: 'download', onClick: exportExcel,
              disabled: exporting || (!workspace.data.ponds.length && !workspace.data.feed.length && !workspace.data.water.length),
            }, exporting ? T(locale, '正在生成…', 'Generating…') : T(locale, '导出 Excel', 'Export Excel')),
            h(Button, { icon: 'download', onClick: exportJson, disabled: !workspace.data.ponds.length && !workspace.data.feed.length }, T(locale, '导出 JSON', 'Export JSON')),
            h(Button, { icon: 'download', onClick: exportFeedCsv, disabled: !workspace.data.feed.length }, T(locale, '导出投喂 CSV', 'Export feed CSV')),
            h(Button, { icon: 'download', onClick: exportWaterCsv, disabled: !workspace.data.water.length }, T(locale, '导出水质 CSV', 'Export water CSV')),
            h(Button, { icon: 'download', onClick: exportPondsCsv, disabled: !analysis.ponds.length }, T(locale, '导出塘口 CSV', 'Export pond CSV')))),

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

    function AgentMessageText({ text, locale, collapsible = true }) {
      const source = String(text || '');
      const [expanded, setExpanded] = useState(false);
      if (!source.trim()) return null;
      const lineCount = source.split(/\r?\n/).length;
      const isLong = collapsible && (source.length > 360 || lineCount > 7);
      if (!isLong) return h('div', { className: 'pond-agent-msg-text' }, source);
      const preview = source.length > 360
        ? `${source.slice(0, 360).trimEnd()}…`
        : `${source.split(/\r?\n/).slice(0, 7).join('\n').trimEnd()}…`;
      return h('div', { className: 'pond-agent-msg-text' },
        expanded ? source : preview,
        h('button', {
          type: 'button',
          className: 'pond-agent-expand',
          onClick: () => setExpanded((value) => !value),
        }, expanded ? T(locale, '收起', 'Show less') : T(locale, '展开全文', 'Show more')));
    }

    function AgentLogicDiagram({ diagram, locale }) {
      const steps = Array.isArray(diagram?.steps) ? diagram.steps.filter((step) => (
        step && typeof step.label === 'string' && step.label.trim()
      )) : [];
      const levels = Array.isArray(diagram?.levels) ? diagram.levels.filter((level) => (
        level && typeof level.label === 'string' && level.label.trim()
      )) : [];
      const isFunnel = diagram?.kind === 'funnel' && levels.length >= 2;
      if (!isFunnel && steps.length < 2) return null;
      const renderSteps = (compact) => h('div', {
        className: `pond-agent-diagram-steps${compact ? ' pond-agent-diagram-steps-compact' : ''}`,
      }, steps.map((step, index) => h('div', { key: index, className: 'pond-agent-diagram-step' },
        h('div', { className: 'pond-agent-diagram-marker' },
          h('span', { className: 'pond-agent-diagram-index' }, String(index + 1)),
          !compact && index < steps.length - 1
            ? h('span', { className: 'pond-agent-diagram-line', 'aria-hidden': 'true' })
            : null),
        h('div', { className: 'pond-agent-diagram-copy' },
          h('div', { className: 'pond-agent-diagram-label' }, step.label),
          step.detail ? h('div', { className: 'pond-agent-diagram-detail' }, step.detail) : null))));
      const funnel = isFunnel ? h('div', { className: 'pond-agent-funnel' },
        h('div', { className: 'pond-agent-funnel-shape' }, levels.map((level, index) => {
          const total = levels.length;
          const top = 100 - (index / total) * 64;
          const bottom = 100 - ((index + 1) / total) * 64;
          const clip = `polygon(${50 - top / 2}% 0, ${50 + top / 2}% 0, ${50 + bottom / 2}% 100%, ${50 - bottom / 2}% 100%)`;
          return h('div', {
            key: index,
            className: 'pond-agent-funnel-layer',
            title: level.detail || level.label,
            style: {
              clipPath: clip,
              WebkitClipPath: clip,
              background: `color-mix(in srgb, var(--dsw-alias-brand-primary) ${4 + index * 3}%, var(--dsw-alias-bg-layer-1))`,
            },
          }, h('span', { className: 'pond-agent-funnel-layer-label' }, level.label));
        }))) : null;
      return h('div', {
        className: 'pond-agent-diagram',
        'data-kind': isFunnel ? 'funnel' : 'flow',
        role: 'group',
        'aria-label': T(locale, '逻辑图', 'Logic diagram'),
      },
        h('div', { className: 'pond-agent-diagram-title' },
          h(Icon, { name: 'spark', size: 13 }),
          diagram.title || T(locale, '逻辑图', 'Logic diagram')),
        isFunnel
          ? h('div', { className: 'pond-agent-funnel-layout' }, funnel, steps.length ? renderSteps(true) : null)
          : renderSteps(false));
    }

    function AgentPoints({ points }) {
      const list = Array.isArray(points) ? points.filter((point) => (
        typeof point === 'string' && point.trim()
      )) : [];
      if (!list.length) return null;
      return h('ul', { className: 'pond-agent-points' }, list.map((point, index) => h('li', { key: index }, point)));
    }

    function AgentDataTable({ table }) {
      if (!table || !Array.isArray(table.columns) || !Array.isArray(table.rows)
        || !table.columns.length || !table.rows.length) return null;
      return h('div', { className: 'pond-agent-table-wrap' },
        table.title ? h('div', { className: 'pond-agent-table-title' }, table.title) : null,
        h('div', { className: 'pond-agent-table-scroll' },
          h('table', { className: 'pond-agent-table' },
            h('thead', null, h('tr', null, table.columns.map((column, index) => h('th', { key: index }, String(column ?? ''))))),
            h('tbody', null, table.rows.map((row, rowIndex) => h('tr', { key: rowIndex },
              table.columns.map((_, columnIndex) => h('td', { key: columnIndex }, String(row?.[columnIndex] ?? '')))))))));
    }

    function AgentBarChart({ chart }) {
      const items = Array.isArray(chart?.items) ? chart.items.filter((item) => (
        item && typeof item.label === 'string' && Number.isFinite(Number(item.value))
      )) : [];
      if (!items.length) return null;
      const max = Math.max(...items.map((item) => Number(item.value)), 0);
      return h('div', { className: 'pond-agent-bars' },
        chart.title ? h('div', { className: 'pond-agent-bars-title' }, chart.title) : null,
        h('div', { className: 'pond-agent-bars-list' }, items.map((item, index) => {
          const value = Number(item.value);
          const width = max > 0 && value > 0
            ? Math.max(2, Math.min(100, (value / max) * 100))
            : 0;
          return h('div', { key: index, className: 'pond-agent-bar-row' },
            h('div', { className: 'pond-agent-bar-label', title: item.label }, item.label),
            h('div', { className: 'pond-agent-bar-track' },
              h('div', { className: 'pond-agent-bar-fill', style: { width: `${width}%` } })),
            h('div', { className: 'pond-agent-bar-value' },
              `${fmtNum(value, 2)}${chart.unit ? ` ${chart.unit}` : ''}`));
        })));
    }

    function WorkbenchAgentComposer({ busy, locale, onSend }) {
      const [input, setInput] = useState('');
      const [attachments, setAttachments] = useState([]);
      const [attachMenuOpen, setAttachMenuOpen] = useState(false);
      const [composerError, setComposerError] = useState('');
      const [voiceState, setVoiceState] = useState('idle');
      const [voiceSeconds, setVoiceSeconds] = useState(0);
      const inputRef = useRef(null);
      const imageInputRef = useRef(null);
      const fileInputRef = useRef(null);
      const composerRef = useRef(null);
      const activeVoiceRef = useRef(null);
      const voiceTimerRef = useRef(null);
      const voiceAutoStopRef = useRef(null);
      const voiceGenerationRef = useRef(0);
      const attachmentSeqRef = useRef(0);
      const mountedRef = useRef(true);

      useEffect(() => {
        mountedRef.current = true;
        return () => {
          mountedRef.current = false;
          voiceGenerationRef.current += 1;
          if (voiceTimerRef.current) {
            window.clearInterval(voiceTimerRef.current);
            voiceTimerRef.current = null;
          }
          if (voiceAutoStopRef.current) {
            window.clearTimeout(voiceAutoStopRef.current);
            voiceAutoStopRef.current = null;
          }
          const active = activeVoiceRef.current;
          activeVoiceRef.current = null;
          if (active) {
            active.stopped = true;
            try {
              if (active.recorder && active.recorder.state !== 'inactive') active.recorder.stop();
            } catch { /* release best effort */ }
            try {
              active.stream.getTracks().forEach((track) => track.stop());
            } catch { /* release best effort */ }
          }
        };
      }, []);

      useEffect(() => {
        const node = inputRef.current;
        if (!node) return;
        node.style.height = 'auto';
        node.style.height = `${Math.min(Math.max(node.scrollHeight || 0, 36), 132)}px`;
      }, [input]);

      useEffect(() => {
        if (!attachMenuOpen) return undefined;
        const closeOutside = (event) => {
          if (composerRef.current && !composerRef.current.contains(event.target)) setAttachMenuOpen(false);
        };
        const closeEscape = (event) => {
          if (event.key !== 'Escape') return;
          event.stopPropagation();
          setAttachMenuOpen(false);
        };
        document.addEventListener('pointerdown', closeOutside, true);
        window.addEventListener('keydown', closeEscape, true);
        return () => {
          document.removeEventListener('pointerdown', closeOutside, true);
          window.removeEventListener('keydown', closeEscape, true);
        };
      }, [attachMenuOpen]);

      function clearVoiceTimers() {
        if (voiceTimerRef.current) {
          window.clearInterval(voiceTimerRef.current);
          voiceTimerRef.current = null;
        }
        if (voiceAutoStopRef.current) {
          window.clearTimeout(voiceAutoStopRef.current);
          voiceAutoStopRef.current = null;
        }
      }

      function voiceErrorMessage(error) {
        if (error && error.name === 'NotAllowedError') {
          return T(locale, '麦克风权限被拒绝，请在系统设置中允许访问', 'Microphone access was denied');
        }
        if (error && (error.name === 'NotFoundError' || error.name === 'OverconstrainedError')) {
          return T(locale, '没有找到可用的麦克风', 'No microphone was found');
        }
        if (error && error.name === 'NotReadableError') {
          return T(locale, '麦克风正被其他应用占用', 'The microphone is in use by another app');
        }
        if (error && error.message === 'voice-recorder-error') {
          return T(locale, '录音失败，请重试', 'Recording failed; try again');
        }
        if (error && error.message === 'voice-empty') {
          return T(locale, '没有录到声音', 'No audio was recorded');
        }
        if (error && error.message === 'voice-empty-text') {
          return T(locale, '没有识别到文字', 'No speech was recognized');
        }
        return error && error.message
          ? error.message
          : T(locale, '语音输入失败', 'Voice input failed');
      }

      async function addFiles(fileList) {
        const files = Array.from(fileList || []);
        if (!files.length) return;
        setAttachMenuOpen(false);
        setComposerError('');
        let next = [...attachments];
        let totalBytes = next.reduce((sum, item) => sum + (Number(item.size) || 0), 0);
        let error = '';
        for (const file of files) {
          if (next.length >= MAX_AGENT_ATTACHMENTS) {
            error = T(locale, `最多可添加 ${MAX_AGENT_ATTACHMENTS} 个附件`, `Up to ${MAX_AGENT_ATTACHMENTS} attachments are allowed`);
            break;
          }
          if (file.size > MAX_AGENT_ATTACHMENT_ITEM_BYTES) {
            error = T(locale, '单个附件不能超过 20 MB', 'An attachment cannot exceed 20 MB');
            continue;
          }
          if (totalBytes + file.size > MAX_AGENT_ATTACHMENT_BYTES) {
            error = T(locale, '附件总大小不能超过 24 MB', 'Attachments cannot exceed 24 MB in total');
            continue;
          }
          try {
            const imageMime = agentImageMimeForFile(file);
            const kind = imageMime ? 'image' : 'file';
            const mimeType = imageMime || String(file.type || '').trim().toLowerCase() || 'application/octet-stream';
            const base64 = arrayBufferToBase64(await file.arrayBuffer());
            attachmentSeqRef.current += 1;
            next = [...next, {
              id: `agent-attachment-${Date.now()}-${attachmentSeqRef.current}`,
              kind,
              name: file.name || (kind === 'image' ? 'image' : 'attachment'),
              mimeType,
              size: file.size,
              dataBase64: base64,
              preview: kind === 'image' ? `data:${mimeType};base64,${base64}` : null,
            }];
            totalBytes += file.size;
          } catch {
            error = T(locale, '读取附件失败', 'Could not read an attachment');
          }
        }
        if (!mountedRef.current) return;
        setAttachments(next);
        if (error) setComposerError(error);
      }

      function removeAttachment(id) {
        setAttachments((previous) => previous.filter((item) => item.id !== id));
      }

      function handleFileInputChange(event) {
        const files = Array.from(event.target.files || []);
        event.target.value = '';
        if (files.length) void addFiles(files);
      }

      function submit() {
        const text = String(input || '').trim();
        if (busy || voiceState !== 'idle' || (!text && !attachments.length)) return;
        const payloadAttachments = attachments.map((item) => ({
          kind: item.kind,
          name: item.name,
          mimeType: item.mimeType,
          size: item.size,
          dataBase64: item.dataBase64,
        }));
        setInput('');
        setAttachments([]);
        setAttachMenuOpen(false);
        setComposerError('');
        onSend(text, payloadAttachments);
      }

      async function finishVoice(active = activeVoiceRef.current) {
        if (!active || active.stopped) return;
        const run = active.run;
        active.stopped = true;
        clearVoiceTimers();
        if (mountedRef.current) setVoiceState('transcribing');
        try {
          await new Promise((resolve, reject) => {
            if (active.recorder.state === 'inactive') {
              resolve();
              return;
            }
            active.recorder.onerror = () => reject(new Error('voice-recorder-error'));
            active.recorder.onstop = () => resolve();
            active.recorder.stop();
          });
          try {
            active.stream.getTracks().forEach((track) => track.stop());
          } catch { /* release best effort */ }
          const blob = new Blob(active.chunks, { type: active.recorder.mimeType || 'audio/webm' });
          if (!blob.size) throw new Error('voice-empty');
          const { base64 } = await recordedBlobToWavBase64(blob, MAX_VOICE_SECONDS);
          if (!mountedRef.current || run !== voiceGenerationRef.current) return;
          const data = await api('transcribe_audio', { audioBase64: base64 }, locale);
          const text = String(data?.text || '').trim();
          if (!text) throw new Error('voice-empty-text');
          if (!mountedRef.current || run !== voiceGenerationRef.current) return;
          setInput((previous) => {
            const current = String(previous || '');
            return current ? `${current}${/\s$/u.test(current) ? '' : ' '}${text}` : text;
          });
          setVoiceState('idle');
          setVoiceSeconds(0);
          setComposerError('');
          window.requestAnimationFrame(() => {
            if (inputRef.current && typeof inputRef.current.focus === 'function') inputRef.current.focus();
          });
        } catch (error) {
          if (mountedRef.current && run === voiceGenerationRef.current) {
            setVoiceState('idle');
            setVoiceSeconds(0);
            setComposerError(voiceErrorMessage(error));
          }
        } finally {
          try {
            active.stream.getTracks().forEach((track) => track.stop());
          } catch { /* release best effort */ }
          if (activeVoiceRef.current === active) activeVoiceRef.current = null;
        }
      }

      async function startVoice() {
        if (busy || voiceState !== 'idle') return;
        setComposerError('');
        setAttachMenuOpen(false);
        const mediaDevices = navigator.mediaDevices;
        if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function' || typeof MediaRecorder === 'undefined') {
          setComposerError(T(locale, '当前环境不支持麦克风录音', 'Voice recording is unavailable here'));
          return;
        }
        const run = voiceGenerationRef.current + 1;
        voiceGenerationRef.current = run;
        setVoiceState('preparing');
        const setupStartedAt = Date.now();
        try {
          while (mountedRef.current && run === voiceGenerationRef.current) {
            const status = await api('speech_ready', {}, locale);
            if (!mountedRef.current || run !== voiceGenerationRef.current) return;
            if (status?.ready) break;
            if (status?.phase === 'failed' || status?.phase === 'unavailable') {
              setVoiceState('idle');
              setComposerError(status.message || T(locale, '语音识别服务尚未准备好，请先在 DSH 语音输入设置中完成配置', 'Speech recognition is not ready; configure it in DSH first'));
              return;
            }
            if (Date.now() - setupStartedAt > 10 * 60 * 1000) {
              setVoiceState('idle');
              setComposerError(T(locale, '语音识别准备超时，请稍后重试', 'Speech setup timed out; try again later'));
              return;
            }
            await new Promise((resolve) => {
              window.setTimeout(resolve, 1500);
            });
          }
        } catch (error) {
          if (mountedRef.current && run === voiceGenerationRef.current) {
            setVoiceState('idle');
            setComposerError(error && error.message ? error.message : T(locale, '语音识别服务不可用', 'Speech recognition is unavailable'));
          }
          return;
        }
        if (!mountedRef.current || run !== voiceGenerationRef.current) return;
        setVoiceState('requesting');
        let stream;
        try {
          stream = await mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
            video: false,
          });
        } catch (error) {
          if (mountedRef.current && run === voiceGenerationRef.current) {
            setVoiceState('idle');
            setComposerError(voiceErrorMessage(error));
          }
          return;
        }
        if (!mountedRef.current || run !== voiceGenerationRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        let active = null;
        try {
          const recorder = new MediaRecorder(stream);
          const chunks = [];
          recorder.ondataavailable = (event) => {
            if (event.data && event.data.size > 0) chunks.push(event.data);
          };
          active = { stream, recorder, chunks, startedAt: Date.now(), stopped: false, run };
          activeVoiceRef.current = active;
          recorder.start();
          setVoiceState('recording');
          setVoiceSeconds(0);
          clearVoiceTimers();
          voiceTimerRef.current = window.setInterval(() => {
            if (mountedRef.current && run === voiceGenerationRef.current) {
              setVoiceSeconds(Math.min(MAX_VOICE_SECONDS, (Date.now() - active.startedAt) / 1000));
            }
          }, 250);
          voiceAutoStopRef.current = window.setTimeout(() => {
            void finishVoice(active);
          }, MAX_VOICE_SECONDS * 1000);
        } catch (error) {
          if (active) {
            active.stopped = true;
            try {
              if (active.recorder && active.recorder.state !== 'inactive') active.recorder.stop();
            } catch { /* release best effort */ }
          }
          stream.getTracks().forEach((track) => track.stop());
          if (activeVoiceRef.current === active) activeVoiceRef.current = null;
          if (mountedRef.current && run === voiceGenerationRef.current) {
            setVoiceState('idle');
            setComposerError(voiceErrorMessage(error));
          }
        }
      }

      function cancelVoice() {
        voiceGenerationRef.current += 1;
        clearVoiceTimers();
        const active = activeVoiceRef.current;
        activeVoiceRef.current = null;
        if (active) {
          active.stopped = true;
          try {
            if (active.recorder && active.recorder.state !== 'inactive') active.recorder.stop();
          } catch { /* release best effort */ }
          try {
            active.stream.getTracks().forEach((track) => track.stop());
          } catch { /* release best effort */ }
        }
        setVoiceState('idle');
        setVoiceSeconds(0);
        setComposerError('');
      }

      const canSend = !busy && voiceState === 'idle' && (Boolean(String(input || '').trim()) || attachments.length > 0);
      const attachDisabled = busy || voiceState !== 'idle';
      const micDisabled = busy || (voiceState !== 'idle' && voiceState !== 'recording');

      return h('div', { className: 'pond-agent-composer', ref: composerRef },
        attachments.length
          ? h('div', { className: 'pond-agent-attachments' },
            attachments.map((item) => h('div', { key: item.id, className: 'pond-agent-attachment-chip' },
              h('span', { className: 'pond-agent-attachment-thumb' },
                item.kind === 'image' && item.preview
                  ? h('img', { src: item.preview, alt: '' })
                  : h(Icon, { name: 'document', size: 18 })),
              h('span', { className: 'pond-agent-attachment-name', title: item.name }, item.name),
              h('button', {
                type: 'button',
                className: 'pond-agent-attachment-remove',
                'aria-label': T(locale, `移除 ${item.name}`, `Remove ${item.name}`),
                title: T(locale, '移除附件', 'Remove attachment'),
                onClick: () => removeAttachment(item.id),
              }, h(Icon, { name: 'close', size: 12 })))))
          : null,
        attachMenuOpen
          ? h('div', { className: 'pond-agent-attach-menu', role: 'menu' },
            h('button', {
              type: 'button', role: 'menuitem', className: 'pond-agent-attach-option',
              onClick: () => {
                setAttachMenuOpen(false);
                imageInputRef.current?.click();
              },
            }, h(Icon, { name: 'image', size: 17 }), T(locale, '图片', 'Photos')),
            h('button', {
              type: 'button', role: 'menuitem', className: 'pond-agent-attach-option',
              onClick: () => {
                setAttachMenuOpen(false);
                fileInputRef.current?.click();
              },
            }, h(Icon, { name: 'document', size: 17 }), T(locale, '文件', 'Files')))
          : null,
        composerError
          ? h('div', { className: 'pond-agent-composer-error', role: 'alert' }, composerError)
          : null,
        voiceState !== 'idle'
          ? h('div', { className: 'pond-agent-voice-status', 'data-state': voiceState, role: 'status' },
            h('span', { className: 'pond-agent-voice-indicator', 'aria-hidden': 'true' }),
            h('span', { className: 'pond-agent-voice-label' },
              voiceState === 'preparing'
                ? T(locale, '正在准备语音模型…', 'Preparing speech model…')
                : voiceState === 'requesting'
                  ? T(locale, '正在请求麦克风权限…', 'Requesting microphone…')
                  : voiceState === 'recording'
                    ? T(locale, `正在录音 ${formatVoiceClock(voiceSeconds)}`, `Recording ${formatVoiceClock(voiceSeconds)}`)
                    : T(locale, '正在识别…', 'Transcribing…')),
            h('button', {
              type: 'button',
              className: 'pond-agent-voice-cancel',
              onClick: voiceState === 'recording' ? () => { void finishVoice(); } : cancelVoice,
            }, voiceState === 'recording' ? T(locale, '完成', 'Finish') : T(locale, '取消', 'Cancel')))
          : null,
        h('div', { className: 'pond-agent-compose-row' },
          h('button', {
            type: 'button',
            className: 'pond-agent-icon-btn',
            'data-open': attachMenuOpen ? 'true' : 'false',
            disabled: attachDisabled,
            'aria-haspopup': 'menu',
            'aria-expanded': attachMenuOpen,
            'aria-label': T(locale, '添加图片或文件', 'Add photos or files'),
            title: T(locale, '添加图片或文件', 'Add photos or files'),
            onClick: () => setAttachMenuOpen((open) => !open),
          }, h(Icon, { name: 'plus', size: 20 })),
          h('textarea', {
            ref: inputRef,
            className: 'pond-textarea pond-agent-input',
            rows: 1,
            value: input,
            disabled: busy,
            placeholder: T(locale, '输入消息…', 'Message…'),
            'aria-label': T(locale, '给 AI 助手的指令', 'AI assistant message'),
            'data-autofocus': true,
            onFocus: () => setAttachMenuOpen(false),
            onPaste: (event) => {
              const files = Array.from(event.clipboardData?.files || []);
              if (!files.length) return;
              event.preventDefault();
              void addFiles(files);
            },
            onChange: (event) => setInput(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent?.isComposing) {
                event.preventDefault();
                submit();
              }
            },
          }),
          h('button', {
            type: 'button',
            className: 'pond-agent-icon-btn',
            'data-recording': voiceState === 'recording' ? 'true' : 'false',
            disabled: micDisabled,
            'aria-label': voiceState === 'recording'
              ? T(locale, '停止录音并识别', 'Stop and transcribe')
              : T(locale, '语音输入', 'Voice input'),
            title: voiceState === 'recording'
              ? T(locale, '停止录音并识别', 'Stop and transcribe')
              : T(locale, '语音输入', 'Voice input'),
            onClick: () => {
              if (voiceState === 'recording') void finishVoice();
              else void startVoice();
            },
          }, h(Icon, { name: voiceState === 'recording' ? 'stop' : 'mic', size: 18 })),
          h('button', {
            type: 'button',
            className: 'pond-agent-send-btn',
            disabled: !canSend,
            'aria-label': T(locale, '发送', 'Send'),
            title: T(locale, '发送', 'Send'),
            onClick: submit,
          }, h(Icon, { name: 'arrow-up', size: 18 }))),
        h('input', {
          ref: imageInputRef,
          type: 'file',
          accept: 'image/png,image/jpeg,image/webp,image/gif',
          multiple: true,
          style: { display: 'none' },
          onChange: handleFileInputChange,
        }),
        h('input', {
          ref: fileInputRef,
          type: 'file',
          multiple: true,
          style: { display: 'none' },
          onChange: handleFileInputChange,
        }));
    }

    function AgentDocumentViewer({ viewer, farmId, locale, onClose }) {
      const [state, setState] = useState({ status: 'loading', payload: null, error: '' });
      const [pdfUrl, setPdfUrl] = useState('');
      const [downloading, setDownloading] = useState(false);
      const [downloadError, setDownloadError] = useState('');
      const closeRef = useRef(null);
      const closeHandlerRef = useRef(onClose);
      closeHandlerRef.current = onClose;

      useEffect(() => {
        if (!viewer) return undefined;
        let cancelled = false;
        setState({ status: 'loading', payload: null, error: '' });
        setDownloadError('');
        (async () => {
          try {
            let payload;
            if (viewer.source === 'document') {
              const data = await api('render_markdown', {
                text: String(viewer.document?.content || ''),
              }, locale);
              payload = {
                kind: 'markdown',
                name: viewer.title || viewer.document?.title || T(locale, '文档', 'Document'),
                html: String(data?.html || ''),
                truncated: data?.truncated === true,
              };
            } else {
              payload = await api('open_chat_attachment', {
                farmId,
                attachmentId: viewer.attachmentId,
              }, locale);
            }
            if (!cancelled) setState({ status: 'ready', payload, error: '' });
          } catch (error) {
            if (!cancelled) {
              setState({
                status: 'error',
                payload: null,
                error: error && error.message ? error.message : T(locale, '打开文档失败', 'Could not open the document'),
              });
            }
          }
        })();
        return () => { cancelled = true; };
      }, [viewer, farmId, locale]);

      useEffect(() => {
        if (!state.payload || state.payload.kind !== 'pdf' || !state.payload.base64) {
          setPdfUrl('');
          return undefined;
        }
        const url = URL.createObjectURL(base64ToBlob(state.payload.base64, 'application/pdf'));
        setPdfUrl(url);
        return () => URL.revokeObjectURL(url);
      }, [state.payload]);

      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          closeHandlerRef.current?.();
        };
        window.addEventListener('keydown', onKeyDown, true);
        if (closeRef.current && typeof closeRef.current.focus === 'function') closeRef.current.focus();
        return () => window.removeEventListener('keydown', onKeyDown, true);
      }, []);

      const payload = state.payload;
      const title = viewer?.title || payload?.name || T(locale, '文档查看', 'Document viewer');

      async function downloadViewerFile() {
        setDownloadError('');
        if (viewer?.source === 'document') {
          if (!viewer.document || typeof viewer.document.content !== 'string') return;
          const downloadName = viewer.title || viewer.document.title || T(locale, '文档', 'Document');
          downloadText(`${safeFileName(downloadName)}.md`, viewer.document.content, 'text/markdown;charset=utf-8');
          return;
        }
        if (!viewer?.attachmentId) return;
        setDownloading(true);
        try {
          const data = await api('open_chat_attachment', {
            farmId,
            attachmentId: viewer.attachmentId,
            download: true,
          }, locale);
          downloadBase64(
            safeFileName(data?.name || title || 'attachment'),
            data?.base64 || '',
            data?.mimeType,
          );
        } catch (error) {
          setDownloadError(error && error.message ? error.message : T(locale, '下载失败', 'Download failed'));
        } finally {
          setDownloading(false);
        }
      }

      let meta = '';
      if (viewer?.source === 'document') {
        meta = T(locale, 'AI 生成 · Markdown 文档', 'AI-generated · Markdown');
      } else if (state.status === 'loading') {
        meta = T(locale, '正在打开…', 'Opening…');
      } else if (payload) {
        if (payload.kind === 'markdown') meta = T(locale, 'Markdown 文档', 'Markdown document');
        else if (payload.kind === 'text') meta = T(locale, '文本预览', 'Text preview');
        else if (payload.kind === 'image') meta = T(locale, '图片', 'Image');
        else if (payload.kind === 'pdf') meta = payload.converted ? T(locale, '已转换为 PDF 预览', 'Converted to PDF') : 'PDF';
        else if (payload.kind === 'images') meta = payload.converted ? T(locale, '已转换为页面预览', 'Converted page preview') : T(locale, '页面预览', 'Page preview');
        else meta = T(locale, '文件', 'File');
        if (Number.isFinite(payload.pageCount) && payload.pageCount > 0) meta += ` · ${payload.pageCount} ${T(locale, '页', 'pages')}`;
        if (payload.truncated) meta += ` · ${T(locale, '仅显示部分内容', 'partial')}`;
      }

      let body;
      if (state.status === 'loading') {
        body = h('div', { className: 'pond-doc-viewer-status', role: 'status' }, T(locale, '正在打开文档…', 'Opening document…'));
      } else if (state.status === 'error') {
        body = h('div', { className: 'pond-doc-viewer-error', role: 'alert' }, state.error);
      } else if (payload?.kind === 'markdown') {
        body = h('div', { className: 'pond-md-viewer', dangerouslySetInnerHTML: { __html: payload.html || '' } });
      } else if (payload?.kind === 'text') {
        body = h('div', { className: 'pond-doc-viewer-text-wrap' },
          payload.note ? h('div', { className: 'pond-doc-viewer-note' }, payload.note) : null,
          h('pre', { className: 'pond-doc-text' }, payload.text || ''));
      } else if (payload?.kind === 'image') {
        body = h('div', { className: 'pond-doc-viewer-image-wrap' },
          h('img', {
            className: 'pond-doc-image',
            src: `data:${payload.mimeType || 'image/png'};base64,${payload.base64 || ''}`,
            alt: payload.name || title,
          }));
      } else if (payload?.kind === 'pdf') {
        body = pdfUrl
          ? h('iframe', { className: 'pond-doc-pdf', src: pdfUrl, title })
          : h('div', { className: 'pond-doc-viewer-status', role: 'status' }, T(locale, '正在打开 PDF…', 'Opening PDF…'));
      } else if (payload?.kind === 'images') {
        body = h('div', { className: 'pond-doc-viewer-pages' },
          payload.note ? h('div', { className: 'pond-doc-viewer-note' }, payload.note) : null,
          h('div', { className: 'pond-doc-pages' },
            (Array.isArray(payload.images) ? payload.images : []).map((image, index) => h('figure', {
              key: index,
              className: 'pond-doc-page',
            },
            h('img', {
              src: `data:image/png;base64,${image.base64 || ''}`,
              alt: image.label || T(locale, `第 ${index + 1} 页`, `Page ${index + 1}`),
            }),
            image.label ? h('figcaption', null, image.label) : null))));
      } else if (payload) {
        body = h('div', { className: 'pond-doc-viewer-empty' },
          h('p', null, payload.note || T(locale, '当前格式暂不支持在线预览', 'This format cannot be previewed here')),
          payload.base64
            ? h(Button, {
              variant: 'primary',
              icon: 'download',
              onClick: () => downloadBase64(safeFileName(payload.name || 'attachment'), payload.base64, payload.mimeType),
            }, T(locale, '下载原文件', 'Download'))
            : null);
      }

      return h(Portal, null,
        h('div', {
          className: 'pond-ui pond-doc-viewer-backdrop',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) closeHandlerRef.current?.();
          },
        },
        h('div', {
          className: 'pond-doc-viewer',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': title,
        },
        h('div', { className: 'pond-doc-viewer-head' },
          h('div', { className: 'pond-doc-viewer-title-wrap' },
            h(Icon, { name: 'document', size: 18 }),
            h('div', { className: 'pond-doc-viewer-copy' },
              h('h2', { className: 'pond-doc-viewer-name' }, title),
              h('span', { className: 'pond-doc-viewer-meta' }, meta))),
          h('div', { className: 'pond-doc-viewer-actions' },
            h(Button, {
              size: 'sm',
              variant: 'ghost',
              icon: 'download',
              disabled: downloading,
              onClick: downloadViewerFile,
            }, downloading ? T(locale, '下载中…', 'Downloading…') : T(locale, '下载', 'Download')),
            h('button', {
              ref: closeRef,
              type: 'button',
              className: 'pond-doc-viewer-close',
              'aria-label': T(locale, '关闭', 'Close'),
              onClick: () => closeHandlerRef.current?.(),
            }, h(Icon, { name: 'close', size: 16 })))),
        downloadError
          ? h('div', { className: 'pond-doc-viewer-alert', role: 'alert' }, downloadError)
          : null,
        h('div', {
          className: 'pond-doc-viewer-body',
          'data-kind': payload?.kind || (state.status === 'error' ? 'error' : 'loading'),
        }, body))));
    }

    function WorkbenchAgentModal({ workspace, analysis, locale, messages, busy, onSend, onClose }) {
      const logRef = useRef(null);
      const visibleMessages = pruneAgentMessages(messages);
      const welcomeText = T(locale,
        '可以分析数据、整理报告或记录投喂；会用简短要点、表格和逻辑图回答。',
        'I can analyze data, compile reports or record feeding with short points, tables and logic diagrams.');
      const [viewer, setViewer] = useState(null);

      useEffect(() => {
        const node = logRef.current;
        if (node) node.scrollTop = node.scrollHeight;
      }, [messages, busy]);

      function downloadDocument(document) {
        if (!document || typeof document.content !== 'string') return;
        const title = document.title || T(locale, '养殖工作平台报告', 'Aquaculture Work Platform report');
        downloadText(`${safeFileName(title)}.md`, document.content, 'text/markdown;charset=utf-8');
      }

      function openDocumentViewer(document) {
        if (!document) return;
        setViewer({
          source: 'document',
          title: document.title || T(locale, '分析文档', 'Analysis document'),
          document,
        });
      }

      function openAttachmentViewer(attachment) {
        if (!attachment || !attachment.attachmentId) return;
        setViewer({
          source: 'attachment',
          title: attachment.name || T(locale, '附件', 'Attachment'),
          attachmentId: attachment.attachmentId,
        });
      }

      const renderedMessages = visibleMessages.map((message) => {
        const details = message.role === 'assistant' && message.tone !== 'error'
          ? agentActionDetails(locale, message.actions)
          : [];
        const rich = message.role === 'assistant' && Boolean(
          message.diagram || message.table || message.bars || message.chart || message.document,
        );
        return h('div', {
          key: message.id,
          className: 'pond-agent-msg',
          'data-role': message.role,
          'data-tone': message.tone || undefined,
        },
        h('div', { className: `pond-agent-bubble${rich ? ' pond-agent-bubble-rich' : ''}` },
          h(AgentMessageText, {
            text: message.text,
            locale,
            collapsible: message.role === 'assistant' && message.tone !== 'error',
          }),
          h(AgentPoints, { points: message.points }),
          message.diagram
            ? h(AgentLogicDiagram, { diagram: message.diagram, locale })
            : null,
          h(AgentDataTable, { table: message.table }),
          h(AgentBarChart, { chart: message.bars }),
          Array.isArray(message.attachments) && message.attachments.length
            ? h('div', { className: 'pond-agent-msg-attachments' },
              message.attachments.map((attachment, index) => {
                const canOpen = Boolean(attachment?.attachmentId);
                return h('button', {
                  key: `${attachment?.name || 'attachment'}-${index}`,
                  type: 'button',
                  className: 'pond-agent-msg-attachment',
                  title: canOpen
                    ? T(locale, '点击打开查看', 'Open')
                    : T(locale, '该旧附件不支持打开', 'This older attachment cannot be opened'),
                  disabled: !canOpen,
                  'data-clickable': canOpen ? 'true' : undefined,
                  onClick: canOpen ? () => openAttachmentViewer(attachment) : undefined,
                },
                h(Icon, { name: attachment?.kind === 'image' ? 'image' : 'document', size: 13 }),
                h('span', { className: 'pond-agent-attachment-name' },
                  attachment?.name || (attachment?.kind === 'image'
                    ? T(locale, '图片', 'Image')
                    : T(locale, '文件', 'File'))),
                canOpen ? h(Icon, { name: 'eye', size: 12 }) : null);
              }))
            : null,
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
                h('div', { className: 'pond-agent-doc-actions' },
                  h(Button, {
                    size: 'sm', variant: 'ghost', icon: 'eye',
                    onClick: () => openDocumentViewer(message.document),
                  }, T(locale, '打开查看', 'Open')),
                  h(Button, {
                    size: 'sm', variant: 'primary', icon: 'download',
                    onClick: () => downloadDocument(message.document),
                  }, T(locale, '下载', 'Download')))))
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
        h(WorkbenchAgentComposer, { busy, locale, onSend })),
      viewer ? h(AgentDocumentViewer, {
        viewer,
        farmId: workspace.id,
        locale,
        onClose: () => setViewer(null),
      }) : null);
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

    function ArchiveBatchList({ workspace, locale, onSelect }) {
      const batches = useMemo(() => {
        const rows = [];
        for (const pond of workspace.data.ponds || []) {
          for (const cycle of pond.archivedCycles || []) {
            const feedRows = Array.isArray(cycle.feed) ? cycle.feed : [];
            const waterRows = Array.isArray(cycle.water) ? cycle.water : [];
            rows.push({
              pond,
              cycle,
              feedCount: feedRows.length,
              feedTotal: feedRows.reduce((total, row) => total + (Number(row.totalJin) || 0), 0),
              waterCount: waterRows.length,
            });
          }
        }
        return rows.sort((a, b) => (
          String(b.cycle.endedAt || '').localeCompare(String(a.cycle.endedAt || ''))
          || String(a.pond.name).localeCompare(String(b.pond.name), 'zh-Hans-CN', { numeric: true })
          || String(b.cycle.year).localeCompare(String(a.cycle.year))
        ));
      }, [workspace.data.ponds]);

      return h('section', { className: 'pond-card' },
        h('div', { className: 'pond-card-head' },
          h('div', null,
            h('h2', { className: 'pond-card-title' }, T(locale, '封存批次', 'Archived crops')),
            h('p', { className: 'pond-card-desc' }, T(locale, '每造结束养殖后进入封存批次；点进去可看投料/水质曲线、养殖节奏和关键问题，并修改、导出喂料和水质数据。', 'Each ended crop becomes an archived batch. Open one to review feed/water curves, rhythm and key issues, and to edit and export feed and water data.'))),
          h('div', { className: 'pond-card-tools' },
            h(Badge, { tone: 'idle' }, T(locale, `${batches.length} 个批次`, `${batches.length} batches`)))),
        batches.length
          ? h('div', { className: 'pond-archive-grid pond-batch-grid' },
            batches.map(({ pond, cycle, feedCount, feedTotal, waterCount }) => {
              const open = () => onSelect({ pondId: pond.id, cycleId: cycle.id });
              return h('article', {
                key: `${pond.id}:${cycle.id}`,
                className: 'pond-archive-card',
                role: 'button',
                tabIndex: 0,
                'aria-label': T(locale, `进入${pond.name}${cycleLabel(locale, cycle)}复盘`, `Open review for ${pond.name} ${cycleLabel(locale, cycle)}`),
                onClick: open,
                onKeyDown: (event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  event.preventDefault();
                  open();
                },
              },
              h('div', { className: 'pond-archive-head' },
                h('h3', { className: 'pond-archive-name' }, pond.name),
                h(Badge, { tone: 'idle' }, T(locale, '已封存', 'Archived'))),
              h('div', { className: 'pond-archive-cycle' },
                h('strong', null, cycleLabel(locale, cycle)),
                cycle.endedAt ? h('span', null, T(locale, `封存于 ${cycle.endedAt}`, `Archived ${cycle.endedAt}`)) : null),
              h('div', { className: 'pond-archive-meta' },
                h('div', null,
                  h('span', { className: 'pond-archive-meta-label' }, T(locale, '投喂记录', 'Feed rows')),
                  h('strong', null, T(locale, `${feedCount} 条`, String(feedCount)))),
                h('div', null,
                  h('span', { className: 'pond-archive-meta-label' }, T(locale, '累计投喂', 'Total feed')),
                  h('strong', null, T(locale, `${fmtNum(feedTotal, 1)} 斤`, `${fmtNum(feedTotal, 1)} jin`))),
                h('div', null,
                  h('span', { className: 'pond-archive-meta-label' }, T(locale, '水样', 'Water samples')),
                  h('strong', null, T(locale, `${waterCount} 条`, String(waterCount))))),
              h('div', { className: 'pond-archive-enter' },
                T(locale, '进入复盘', 'Open review'),
                h(Icon, { name: 'right', size: 14 })));
            }))
          : h(EmptyState, {
            title: T(locale, '还没有封存批次', 'No archived crops yet'),
            description: T(locale, '结束本造养殖后，这一造的投喂、水质、曲线和关键问题会在这里形成复盘档案。', 'When you end a crop, its feed, water, curves and key issues become a reviewable archive here.'),
          }));
    }

    function ArchiveRhythmCard({ review, locale }) {
      const profile = review.cycle.profile || {};
      const pond = review.analysis.ponds[0] || {};
      const feed = pond.feed || {};
      const water = pond.water || {};
      const feedRows = Array.isArray(review.cycle.feed) ? review.cycle.feed : [];
      const waterRows = Array.isArray(review.cycle.water) ? review.cycle.water : [];
      const dates = [
        profile.stockingDate,
        review.cycle.endedAt,
        ...feedRows.map((row) => row.date),
        ...waterRows.map((row) => row.date),
      ].filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))).sort();
      const startDate = dates[0] || null;
      const endDate = dates[dates.length - 1] || null;
      const range = dateRangeList(startDate, endDate, 400);
      const feedByDate = new Map();
      for (const row of feedRows) {
        feedByDate.set(row.date, (feedByDate.get(row.date) || 0) + (Number(row.totalJin) || 0));
      }
      const waterDates = new Set(waterRows.map((row) => row.date));
      const maxFeed = Math.max(0, ...feedByDate.values());
      const zeroFeedDays = Math.max(0, Number(feed.recordCount || 0) - Number(feed.positiveDays || 0));
      const item = (label, value) => h('div', null,
        h('div', { className: 'pond-meta-label' }, label),
        h('div', { className: 'pond-meta-value' }, value));

      return h('section', { className: 'pond-card' },
        h('div', { className: 'pond-card-head' },
          h('div', null,
            h('h2', { className: 'pond-card-title' }, T(locale, '养殖节奏', 'Crop rhythm')),
            h('p', { className: 'pond-card-desc' }, T(locale, '从投喂连续性、投喂强度和水质监测频率看这一造的养殖节奏。', 'Feeding continuity, intensity and water-monitoring cadence for this crop.')))),
        range.length
          ? h('div', { className: 'pond-rhythm-chart' },
            h('div', { className: 'pond-rhythm-legend' },
              h('span', { className: 'pond-rhythm-legend-item' },
                h('span', { className: 'pond-rhythm-swatch pond-rhythm-swatch-feed' }),
                T(locale, '投喂量', 'Feed')),
              h('span', { className: 'pond-rhythm-legend-item' },
                h('span', { className: 'pond-rhythm-swatch pond-rhythm-swatch-water' }),
                T(locale, '水样', 'Water sample'))),
            h('div', {
              className: 'pond-rhythm-bars',
              role: 'img',
              'aria-label': T(locale, '本造投喂和水质监测节奏', 'Feed and water-monitoring rhythm for this crop'),
            },
            range.map((date) => {
              const total = feedByDate.get(date) || 0;
              const hasWater = waterDates.has(date);
              const height = maxFeed > 0 && total > 0 ? Math.max(4, Math.round((total / maxFeed) * 100)) : 0;
              const title = T(locale,
                `${date} · 投喂 ${fmtNum(total, 1)} 斤${hasWater ? ' · 有水样' : ''}`,
                `${date} · feed ${fmtNum(total, 1)} jin${hasWater ? ' · water sample' : ''}`);
              return h('span', { key: date, className: 'pond-rhythm-day', title },
                total > 0 ? h('span', { className: 'pond-rhythm-feed', style: { height: `${height}%` } }) : null,
                hasWater ? h('span', { className: 'pond-rhythm-water' }) : null);
            })),
            h('div', { className: 'pond-rhythm-axis' },
              h('span', null, startDate || '—'),
              h('span', null, endDate || '—')))
          : null,
        h('div', { className: 'pond-rhythm-groups' },
          h('div', { className: 'pond-rhythm-group' },
            h('h3', { className: 'pond-rhythm-group-title' }, T(locale, '投喂节奏', 'Feeding rhythm')),
            h('div', { className: 'pond-meta-grid' },
              item(T(locale, '开始投喂', 'First feed'), feed.start || '—'),
              item(T(locale, '最后投喂', 'Last feed'), feed.end || '—'),
              item(T(locale, '投喂天数', 'Feeding days'), T(locale, `${feed.positiveDays ?? 0} 天`, `${feed.positiveDays ?? 0} days`)),
              item(T(locale, '停料日', 'Zero-feed days'), T(locale, `${zeroFeedDays} 天`, `${zeroFeedDays} days`)),
              item(T(locale, '日均投喂', 'Avg. daily feed'), T(locale, `${fmtNum(feed.avgDailyJin, 2)} 斤`, `${fmtNum(feed.avgDailyJin, 2)} jin`)),
              item(T(locale, '单日峰值', 'Peak day'), T(locale,
                `${fmtNum(feed.peakJin, 1)} 斤${feed.peakDate ? ` @ ${feed.peakDate}` : ''}`,
                `${fmtNum(feed.peakJin, 1)} jin${feed.peakDate ? ` @ ${feed.peakDate}` : ''}`)))),
          h('div', { className: 'pond-rhythm-group' },
            h('h3', { className: 'pond-rhythm-group-title' }, T(locale, '监测节奏', 'Monitoring rhythm')),
            h('div', { className: 'pond-meta-grid' },
              item(T(locale, '首次水样', 'First sample'), water.start || '—'),
              item(T(locale, '最后水样', 'Last sample'), water.end || '—'),
              item(T(locale, '水样次数', 'Samples'), T(locale, `${water.count ?? 0} 次`, `${water.count ?? 0} samples`)),
              item(T(locale, '最长监测断档', 'Longest monitoring gap'), T(locale,
                `${pond.monitoringGapDays !== null && pond.monitoringGapDays !== undefined ? pond.monitoringGapDays : '—'} 天`,
                `${pond.monitoringGapDays !== null && pond.monitoringGapDays !== undefined ? pond.monitoringGapDays : '—'} days`)),
              item(T(locale, '最后水样后投喂', 'Feed after last sample'), T(locale,
                `${pond.feedAfterLastWaterDays ?? 0} 天 · ${fmtNum(pond.feedAfterLastWaterJin, 1)} 斤`,
                `${pond.feedAfterLastWaterDays ?? 0} days · ${fmtNum(pond.feedAfterLastWaterJin, 1)} jin`)),
              item(T(locale, '养殖天数', 'Culture days'), T(locale,
                `${pond.cultureDays !== null && pond.cultureDays !== undefined ? pond.cultureDays : '—'} 天`,
                `${pond.cultureDays !== null && pond.cultureDays !== undefined ? pond.cultureDays : '—'} days`))))));
    }

    function ArchiveIssuesCard({ review, locale }) {
      const insights = review.analysis.insights || [];
      return h('section', { className: 'pond-card' },
        h('div', { className: 'pond-card-head' },
          h('div', null,
            h('h2', { className: 'pond-card-title' }, T(locale, '关键问题', 'Key issues')),
            h('p', { className: 'pond-card-desc' }, T(locale, '基于封存批次数据重新分析；修改投喂或水质记录后会自动更新。', 'Re-analyzed from this archived batch; updates automatically after feed or water edits.')))),
        insights.length
          ? h('div', { className: 'pond-insights' },
            insights.map((insight, index) => h('div', {
              key: `${insight.code}-${insight.pondId || 'global'}-${index}`,
              className: 'pond-insight',
              'data-tone': insight.tone || 'info',
            },
            h('span', { className: 'pond-severity', 'data-severity': insight.severity }, insight.severity),
            h('div', { className: 'pond-insight-body' },
              h('p', { className: 'pond-insight-title' }, insight.title),
              h('p', { className: 'pond-insight-detail' }, insight.detail)))))
          : h('div', { className: 'pond-empty' },
            T(locale, '本造未发现明显风险或管理异常。', 'No notable risks or management issues were found for this crop.')));
    }

    function ArchiveWaterCurveCard({ review, locale }) {
      const [metricKeys, setMetricKeys] = useState(['ammonia', 'nitrite']);
      const pond = review.analysis.ponds[0] || { id: review.pond.id, name: review.pond.name };
      const waterRows = Array.isArray(review.cycle.water) ? review.cycle.water : [];
      const activeMetrics = WATER_TREND_METRICS.filter((metric) => metricKeys.includes(metric.key));
      const trend = buildWaterTrendData(waterRows, [pond], pond.id, activeMetrics.map((metric) => metric.key), locale);
      const lastDataSeries = [...trend.series].reverse().find((item) => item.values.some((value) => Number.isFinite(value)));
      const thresholds = review.analysis.thresholds || {};
      function latestValue(values) {
        for (let index = values.length - 1; index >= 0; index -= 1) {
          if (Number.isFinite(values[index])) return values[index];
        }
        return null;
      }
      function toggleMetric(key) {
        setMetricKeys((previous) => (previous.includes(key)
          ? previous.filter((item) => item !== key)
          : [...previous, key]));
      }

      return h('section', { className: 'pond-card' },
        h('div', { className: 'pond-card-head' },
          h('div', null,
            h('h2', { className: 'pond-card-title' }, T(locale, '水质曲线图', 'Water quality curve')),
            h('p', { className: 'pond-card-desc' }, T(locale, '可多选指标；每个指标独立纵轴；同一天多次检测取最大值。', 'Select multiple metrics; each metric has its own scale; daily maximum when sampled more than once.')))),
        h('div', { className: 'pond-metric-chips', role: 'group', 'aria-label': T(locale, '选择水质指标', 'Choose water metrics') },
          WATER_TREND_METRICS.map((metric) => {
            const selected = metricKeys.includes(metric.key);
            return h('button', {
              key: metric.key,
              type: 'button',
              className: 'pond-metric-chip',
              'aria-pressed': selected,
              onClick: () => toggleMetric(metric.key),
            },
            h('span', { className: 'pond-metric-chip-dot', style: { background: metric.color } }),
            T(locale, metric.zh, metric.en));
          })),
        activeMetrics.length === 0
          ? h('div', { className: 'pond-chart-empty' }, T(locale, '请至少选择一项水质指标', 'Select at least one water metric'))
          : h('div', { className: 'pond-water-trend' },
            activeMetrics.map((metric) => {
              const series = trend.series.find((item) => item.key === metric.key);
              if (!series) return null;
              const latest = latestValue(series.values);
              return h('div', { key: metric.key, className: 'pond-water-panel' },
                h('div', { className: 'pond-water-panel-head' },
                  h('div', { className: 'pond-water-panel-title' },
                    h('span', { className: 'pond-water-panel-dot', style: { background: metric.color } }),
                    T(locale, metric.zh, metric.en),
                    metric.unit ? h('span', { className: 'pond-water-panel-unit' }, metric.unit) : null),
                  latest !== null
                    ? h('span', { className: 'pond-water-panel-latest' },
                      T(locale,
                        `最新 ${fmtNum(latest, metric.digits)}${metric.unit ? ` ${metric.unit}` : ''}`,
                        `Latest ${fmtNum(latest, metric.digits)}${metric.unit ? ` ${metric.unit}` : ''}`))
                    : null),
                h(LineChart, {
                  dates: trend.dates,
                  series: [series],
                  locale,
                  thresholds: waterTrendThresholds(metric.key, thresholds, locale),
                  formatY: (value) => fmtNum(value, metric.digits),
                  emptyText: T(locale, `当前范围暂无${metric.zh}数据`, `No ${metric.en} data in this scope`),
                  ariaLabel: T(locale, `${metric.zh}趋势图`, `${metric.en} trend chart`),
                  height: 140,
                  showXAxis: metric.key === lastDataSeries?.key,
                  showLegend: false,
                  minValue: metric.minValue || 0,
                }));
            })));
    }

    function ArchiveReviewPage({
      workspace, farmId, locale, notify, onChanged, askConfirm,
      pondId, cycleId, onBack,
    }) {
      const [state, setState] = useState({ loading: true, error: '', review: null });
      const [reloadToken, setReloadToken] = useState(0);
      const [feedPage, setFeedPage] = useState(1);
      const [waterPage, setWaterPage] = useState(1);
      const [feedForm, setFeedForm] = useState(null);
      const [waterForm, setWaterForm] = useState(null);
      const [exporting, setExporting] = useState(false);
      const localPond = (workspace.data.ponds || []).find((pond) => pond.id === pondId) || null;
      const localCycle = (localPond?.archivedCycles || []).find((cycle) => cycle.id === cycleId) || null;

      useEffect(() => {
        let cancelled = false;
        setState((previous) => ({ ...previous, loading: true, error: '' }));
        api('cycle_review', { farmId, pondId, cycleId }, locale)
          .then((data) => {
            if (cancelled) return;
            setState({ loading: false, error: '', review: data });
          })
          .catch((error) => {
            if (cancelled) return;
            setState((previous) => ({
              ...previous,
              loading: false,
              error: error && error.message ? error.message : String(error),
            }));
          });
        return () => { cancelled = true; };
      }, [farmId, pondId, cycleId, locale, reloadToken]);

      useEffect(() => {
        setFeedPage(1);
        setWaterPage(1);
        setFeedForm(null);
        setWaterForm(null);
      }, [pondId, cycleId]);

      const review = state.review;
      const cycle = review?.cycle || null;
      const feedRows = useMemo(() => (
        review
          ? (review.cycle.feed || []).slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
          : []
      ), [review]);
      const waterRows = useMemo(() => (
        review
          ? (review.cycle.water || []).slice().sort((a, b) => (
            String(b.date || '').localeCompare(String(a.date || ''))
            || String(b.time || '').localeCompare(String(a.time || ''))
          ))
          : []
      ), [review]);
      const feedPaged = usePagedList(feedRows, feedPage, 10);
      const waterPaged = usePagedList(waterRows, waterPage, 10);

      useEffect(() => {
        if (feedPage > feedPaged.pages) setFeedPage(feedPaged.pages);
      }, [feedPage, feedPaged.pages]);
      useEffect(() => {
        if (waterPage > waterPaged.pages) setWaterPage(waterPaged.pages);
      }, [waterPage, waterPaged.pages]);

      const headerCycle = cycle || localCycle;
      const headerPond = review?.pond || localPond;
      const title = headerPond && headerCycle
        ? `${headerPond.name} · ${cycleLabel(locale, headerCycle)}`
        : T(locale, '本造复盘', 'Crop review');
      const header = h('div', { className: 'pond-section-nav' },
        h(Button, { size: 'sm', variant: 'ghost', icon: 'left', onClick: onBack }, T(locale, '封存批次', 'Archived crops')),
        h('h2', { className: 'pond-section-nav-title' }, title),
        headerCycle ? h(Badge, { tone: 'idle' }, T(locale, '已封存', 'Archived')) : null,
        headerCycle?.endedAt
          ? h('span', { className: 'pond-small pond-muted' }, T(locale, `封存于 ${headerCycle.endedAt}`, `Archived ${headerCycle.endedAt}`))
          : null);

      if (!review) {
        return h(React.Fragment, null, header,
          state.loading
            ? h('div', { className: 'pond-card' },
              h('div', { className: 'pond-loading', role: 'status', 'aria-live': 'polite' },
                h('div', { className: 'pond-spinner', 'aria-hidden': 'true' }),
                h('span', null, T(locale, '正在读取封存批次…', 'Loading archived crop…'))))
            : h('div', { className: 'pond-card' },
              h(EmptyState, {
                title: T(locale, '无法读取封存批次', 'Could not load the archived crop'),
                description: state.error || T(locale, '请稍后重试。', 'Please try again shortly.'),
                action: h(Button, {
                  variant: 'primary', icon: 'refresh',
                  onClick: () => setReloadToken((value) => value + 1),
                }, T(locale, '重试', 'Retry')),
              })));
      }

      const pond = review.analysis.ponds[0] || {};
      const summary = review.analysis.summary || {};
      const profile = review.cycle.profile || {};
      const mode = pondCultureMode(pond);
      const isPolyculture = mode === 'polyculture';
      const cultureDays = pond.cultureDays;
      const totalFeed = summary.totalFeedJin ?? 0;
      const positiveDays = pond.feed?.positiveDays ?? 0;
      const avgDaily = pond.feed?.avgDailyJin ?? 0;
      const waterCount = summary.waterSampleCount ?? pond.water?.count ?? 0;
      const dangerCount = summary.dangerWaterCount ?? 0;
      const watchCount = summary.watchWaterCount ?? 0;
      const feedTrend = buildFeedTrendData(review.cycle.feed || [], [pond], pond.id);
      const assessments = review.analysis.waterAssessments || {};
      const archivePond = {
        id: review.pond.id,
        name: review.pond.name,
        stockingDate: profile.stockingDate || null,
      };
      const archiveDate = review.cycle.endedAt || localDateString();
      const baseName = safeFileName(`${review.farm?.name || ''}-${review.pond.name}-${review.cycle.year}-${review.cycle.season}`);
      const metaItem = (label, value) => h('div', null,
        h('div', { className: 'pond-meta-label' }, label),
        h('div', { className: 'pond-meta-value' }, value));
      const densityText = (value) => (value !== null && value !== undefined
        ? T(locale, `${fmtNum(value, 2)} 万尾`, `${fmtNum(value, 2)} ×10k`)
        : '—');
      const modeMeta = isPolyculture
        ? [
          metaItem(T(locale, '白虾密度', 'White shrimp density'), densityText(pond.whiteDensity)),
          metaItem(T(locale, '沼虾密度', 'Macro shrimp density'), densityText(pond.macroDensity)),
          metaItem(T(locale, '抓白虾日期', 'White harvest date'), pond.harvestWhiteDate || '—'),
          metaItem(T(locale, '抓沼虾日期', 'Macro harvest date'), pond.harvestMacroDate || '—'),
        ]
        : [
          metaItem(T(locale, '放苗密度', 'Stocking density'), densityText(pond.stockingDensity)),
          metaItem(T(locale, '抓虾日期', 'Harvest date'), pond.harvestDate || '—'),
        ];

      function handleMutation(data) {
        if (typeof onChanged === 'function') onChanged(data);
        setReloadToken((value) => value + 1);
      }

      function removeFeed(row) {
        askConfirm({
          title: T(locale, '删除喂料记录', 'Delete feed record'),
          message: T(locale,
            `确定删除 ${review.pond.name} ${row.date} 的这条封存喂料记录吗？删除后复盘曲线和指标会重新计算。`,
            `Delete this archived feed record for ${review.pond.name} on ${row.date}? The review charts and metrics will be recalculated.`),
          confirmLabel: T(locale, '删除', 'Delete'),
          tone: 'danger',
          onConfirm: async () => {
            const data = await api('delete_feed', {
              id: row.id,
              farmId,
              pondId: review.pond.id,
              cycleId: review.cycle.id,
              confirm: true,
            }, locale);
            notify(T(locale, '封存喂料记录已删除', 'Archived feed record deleted'), 'success');
            handleMutation(data);
          },
        });
      }

      function removeWater(row) {
        askConfirm({
          title: T(locale, '删除水质记录', 'Delete water record'),
          message: T(locale,
            `确定删除 ${review.pond.name} ${row.date}${row.time ? ` ${row.time}` : ''} 的这条封存水质记录吗？删除后复盘曲线和指标会重新计算。`,
            `Delete this archived water record for ${review.pond.name} on ${row.date}${row.time ? ` ${row.time}` : ''}? The review charts and metrics will be recalculated.`),
          confirmLabel: T(locale, '删除', 'Delete'),
          tone: 'danger',
          onConfirm: async () => {
            const data = await api('delete_water', {
              id: row.id,
              farmId,
              pondId: review.pond.id,
              cycleId: review.cycle.id,
              confirm: true,
            }, locale);
            notify(T(locale, '封存水质记录已删除', 'Archived water record deleted'), 'success');
            handleMutation(data);
          },
        });
      }

      function openNewFeed() {
        setFeedPage(1);
        setFeedForm({ pondId: review.pond.id, date: archiveDate });
      }

      function openNewWater() {
        setWaterPage(1);
        setWaterForm({ pondId: review.pond.id, date: archiveDate });
      }

      function exportFeedCsv() {
        const headers = locale === 'en'
          ? ['Date', 'Pond', 'Culture day', 'Meal 1', 'Meal 2', 'Meal 3', 'Meal 4', 'Total jin', 'Brands', 'Actions', 'Notes']
          : ['日期', '塘口', '养殖天数', '第1餐', '第2餐', '第3餐', '第4餐', '合计(斤)', '品牌/料号', '操作', '备注'];
        const rows = feedRows.slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).map((row) => [
          row.date,
          review.pond.name,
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
        downloadText(`${baseName}-feed.csv`, toCsv(headers, rows), 'text/csv;charset=utf-8');
        notify(T(locale, '已导出本造喂料 CSV', 'Archived feed CSV exported'), 'success');
      }

      function exportWaterCsv() {
        const headers = locale === 'en'
          ? ['Date', 'Time', 'Pond', 'pH', 'Ammonia', 'Nitrite', 'Alkalinity', 'Hardness', 'Calcium', 'Magnesium', 'Status']
          : ['日期', '时间', '塘口', 'pH', '氨氮', '亚盐', '总碱', '总硬', '钙', '镁', '状态'];
        const rows = waterRows.slice().sort((a, b) => (
          String(a.date || '').localeCompare(String(b.date || ''))
          || String(a.time || '').localeCompare(String(b.time || ''))
        )).map((row) => [
          row.date,
          row.time || '',
          review.pond.name,
          row.ph ?? '',
          row.ammonia ?? '',
          row.nitrite ?? '',
          row.alkalinity ?? '',
          row.hardness ?? '',
          row.calcium ?? '',
          row.magnesium ?? '',
          statusLabel(locale, assessments[row.id]?.level),
        ]);
        downloadText(`${baseName}-water.csv`, toCsv(headers, rows), 'text/csv;charset=utf-8');
        notify(T(locale, '已导出本造水质 CSV', 'Archived water CSV exported'), 'success');
      }

      function exportReviewJson() {
        const payload = {
          type: 'pond-cycle-review',
          exportedAt: new Date().toISOString(),
          farm: review.farm,
          pond: review.pond,
          cycle: review.cycle,
          analysis: review.analysis,
        };
        downloadText(`${baseName}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
        notify(T(locale, '已导出本造 JSON', 'Archived crop JSON exported'), 'success');
      }

      async function exportReviewExcel() {
        if (exporting) return;
        setExporting(true);
        try {
          const data = await api('export_cycle_excel', {
            farmId,
            pondId: review.pond.id,
            cycleId: review.cycle.id,
          }, locale);
          downloadBase64(data.fileName || `${baseName}.xlsx`, data.base64, data.mime);
          notify(T(locale, '已导出本造 Excel', 'Archived crop Excel exported'), 'success');
        } catch (error) {
          const detail = error && error.message ? error.message : String(error);
          notify(T(locale, `导出失败：${detail}`, `Export failed: ${detail}`), 'danger');
        } finally {
          setExporting(false);
        }
      }

      return h(React.Fragment, null,
        header,
        state.error
          ? h('div', { className: 'pond-banner', 'data-tone': 'danger' }, state.error)
          : null,
        h('section', { className: 'pond-card' },
          h('div', { className: 'pond-card-head' },
            h('div', null,
              h('h2', { className: 'pond-card-title' }, T(locale, '复盘数据', 'Review data')),
              h('p', { className: 'pond-card-desc' }, T(locale,
                `${cycleLabel(locale, review.cycle)} · 放苗 ${profile.stockingDate || '—'} · 封存 ${review.cycle.endedAt || '—'}`,
                `${cycleLabel(locale, review.cycle)} · stocked ${profile.stockingDate || '—'} · archived ${review.cycle.endedAt || '—'}`))),
            h('div', { className: 'pond-card-tools' },
              h(Button, {
                size: 'sm', variant: 'ghost', icon: 'download', disabled: exporting,
                onClick: exportReviewExcel,
              }, exporting ? T(locale, '生成中…', 'Generating…') : T(locale, '导出本造 Excel', 'Export crop Excel')),
              h(Button, { size: 'sm', variant: 'ghost', icon: 'download', onClick: exportReviewJson }, T(locale, '导出本造 JSON', 'Export crop JSON')))),
          h('div', { className: 'pond-kpis' },
            h(KpiCard, {
              label: T(locale, '养殖天数', 'Culture days'),
              value: T(locale, `${cultureDays !== null && cultureDays !== undefined ? cultureDays : '—'} 天`, `${cultureDays !== null && cultureDays !== undefined ? cultureDays : '—'} days`),
              sub: T(locale, `放苗 ${profile.stockingDate || '—'} · 封存 ${review.cycle.endedAt || '—'}`, `Stocked ${profile.stockingDate || '—'} · archived ${review.cycle.endedAt || '—'}`),
            }),
            h(KpiCard, {
              label: T(locale, '累计投喂', 'Total feed'),
              value: T(locale, `${fmtNum(totalFeed, 1)} 斤`, `${fmtNum(totalFeed, 1)} jin`),
              sub: T(locale, `投喂 ${positiveDays} 天 · 日均 ${fmtNum(avgDaily, 2)} 斤`, `${positiveDays} feeding days · avg ${fmtNum(avgDaily, 2)} jin`),
            }),
            h(KpiCard, {
              label: T(locale, '水样', 'Water samples'),
              value: T(locale, `${waterCount} 条`, String(waterCount)),
              sub: T(locale, `风险 ${dangerCount} · 关注 ${watchCount}`, `Risk ${dangerCount} · watch ${watchCount}`),
            }),
            h(KpiCard, {
              label: T(locale, '产量 / FCR', 'Output / FCR'),
              value: T(locale, `${fmtNum(pond.outputJin, 1)} 斤`, `${fmtNum(pond.outputJin, 1)} jin`),
              sub: T(locale, `FCR ${pond.fcr !== null && pond.fcr !== undefined ? fmtNum(pond.fcr, 2) : '—'}`, `FCR ${pond.fcr !== null && pond.fcr !== undefined ? fmtNum(pond.fcr, 2) : '—'}`),
            })),
          h('div', { className: 'pond-meta-grid', style: { marginTop: 14 } },
            metaItem(T(locale, '面积', 'Area'), T(locale, `${fmtNum(pond.areaMu, 2)} 亩`, `${fmtNum(pond.areaMu, 2)} mu`)),
            metaItem(T(locale, '养殖模式', 'Culture mode'), cultureModeLabel(locale, mode)),
            metaItem(T(locale, '放苗日期', 'Stocking date'), profile.stockingDate || '—'),
            metaItem(T(locale, '封存日期', 'Archived date'), review.cycle.endedAt || '—'),
            metaItem(T(locale, '放养总量', 'Total stocking'), T(locale, `${fmtNum(pond.stocking, 2)} 万尾`, `${fmtNum(pond.stocking, 2)} ×10k`)),
            metaItem(T(locale, '密度/亩', 'Density per mu'), T(locale, `${fmtNum(pond.densityPerMu, 2)} 万尾/亩`, `${fmtNum(pond.densityPerMu, 2)} ×10k/mu`)),
            ...modeMeta,
            metaItem(T(locale, '产量', 'Output'), T(locale, `${fmtNum(pond.outputJin, 1)} 斤`, `${fmtNum(pond.outputJin, 1)} jin`)),
            metaItem(T(locale, '投料量', 'Feed used'), T(locale, `${fmtNum(pond.feedUsedJin, 1)} 斤`, `${fmtNum(pond.feedUsedJin, 1)} jin`)),
            metaItem('FCR', pond.fcr !== null && pond.fcr !== undefined ? fmtNum(pond.fcr, 2) : '—'))),
        h('div', { className: 'pond-chart-grid' },
          h('section', { className: 'pond-card' },
            h('div', { className: 'pond-card-head' },
              h('div', null,
                h('h2', { className: 'pond-card-title' }, T(locale, '投料曲线图', 'Feed curve')),
                h('p', { className: 'pond-card-desc' }, T(locale, '单位：斤/天。没有记录的日期不绘制数据点；超过 14 天的断档会断开折线。', 'Unit: jin/day. Dates without records have no marker; gaps longer than 14 days break the line.')))),
            h(LineChart, {
              dates: feedTrend.dates,
              series: feedTrend.series,
              locale,
              yUnit: T(locale, '斤/天', 'jin/day'),
              formatY: (value) => fmtNum(value, value >= 100 ? 0 : 1),
              emptyText: T(locale, '本造暂无投喂数据', 'No feed data for this crop'),
              ariaLabel: T(locale, '本造投料曲线图', 'Feed curve for this crop'),
            })),
          h(ArchiveWaterCurveCard, { review, locale })),
        h('div', { className: 'pond-chart-grid' },
          h(ArchiveRhythmCard, { review, locale }),
          h(ArchiveIssuesCard, { review, locale })),
        h('section', { className: 'pond-card' },
          h('div', { className: 'pond-card-head' },
            h('div', null,
              h('h2', { className: 'pond-card-title' }, T(locale, '喂料数据', 'Feed data')),
              h('p', { className: 'pond-card-desc' }, T(locale, '本造喂料记录可修改、补充或删除；修改后上方的曲线、节奏和关键问题会自动重算。', 'Feed records for this crop can be edited, added or deleted; the curves, rhythm and key issues above recalculate automatically.'))),
            h('div', { className: 'pond-card-tools' },
              h(Button, { size: 'sm', variant: 'ghost', icon: 'download', disabled: !feedRows.length, onClick: exportFeedCsv }, T(locale, '导出喂料 CSV', 'Export feed CSV')),
              h(Button, { variant: 'primary', icon: 'plus', onClick: openNewFeed }, T(locale, '新增投喂', 'Add feed')))),
          feedRows.length === 0
            ? h(EmptyState, {
              title: T(locale, '本造还没有喂料记录', 'No feed records for this crop'),
              description: T(locale, '可以补录这造的喂料数据，复盘会自动重算。', 'Add feed data for this crop and the review recalculates.'),
              action: h(Button, { variant: 'primary', icon: 'plus', onClick: openNewFeed }, T(locale, '新增投喂', 'Add feed')),
            })
            : h(React.Fragment, null,
              h('div', { className: 'pond-table-wrap' },
                h('table', { className: 'pond-table' },
                  h('thead', null, h('tr', null,
                    h('th', { scope: 'col' }, T(locale, '日期', 'Date')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '第1餐', 'Meal 1')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '第2餐', 'Meal 2')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '第3餐', 'Meal 3')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '第4餐', 'Meal 4')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '合计(斤)', 'Total (jin)')),
                    h('th', { scope: 'col' }, T(locale, '品牌 / 料号', 'Brands')),
                    h('th', { scope: 'col' }, T(locale, '操作 / 备注', 'Actions / notes')),
                    h('th', { scope: 'col', className: 'pond-table-actions' }, T(locale, '操作', 'Actions')))),
                  h('tbody', null, feedPaged.rows.map((row) => {
                    const brandsText = formatBrands(row.brands) || '—';
                    const noteText = [row.operation, row.note].filter(Boolean).join(' · ') || '—';
                    return h('tr', { key: row.id },
                      h('td', { className: 'pond-nowrap' },
                        h('div', null, row.date),
                        h('div', { className: 'pond-small pond-muted' },
                          row.day !== null && row.day !== undefined ? T(locale, `第 ${row.day} 天`, `Day ${row.day}`) : '—')),
                      [0, 1, 2, 3].map((index) => h('td', { key: index, className: 'pond-table-num' },
                        row.meals?.[index] !== null && row.meals?.[index] !== undefined ? fmtNum(row.meals[index], 2) : '—')),
                      h('td', { className: 'pond-table-num', style: { fontWeight: 600 } }, fmtNum(row.totalJin, 2)),
                      h('td', { className: 'pond-cell-clip pond-small', title: brandsText }, brandsText),
                      h('td', { className: 'pond-cell-clip pond-small', title: noteText }, noteText),
                      h('td', { className: 'pond-table-actions' },
                        h(Button, { size: 'sm', variant: 'ghost', icon: 'edit', onClick: () => setFeedForm(row), title: T(locale, '编辑', 'Edit') }, T(locale, '编辑', 'Edit')),
                        h(Button, { size: 'sm', variant: 'ghost', icon: 'trash', onClick: () => removeFeed(row), title: T(locale, '删除', 'Delete') }, T(locale, '删除', 'Delete'))));
                  })))),
              h(Pagination, { locale, page: feedPaged.safePage, pages: feedPaged.pages, total: feedRows.length, onPage: setFeedPage }))),
        h('section', { className: 'pond-card' },
          h('div', { className: 'pond-card-head' },
            h('div', null,
              h('h2', { className: 'pond-card-title' }, T(locale, '水质数据', 'Water data')),
              h('p', { className: 'pond-card-desc' }, T(locale, '本造水质记录可修改、补充或删除；修改后上方的曲线、节奏和关键问题会自动重算。', 'Water records for this crop can be edited, added or deleted; the curves, rhythm and key issues above recalculate automatically.'))),
            h('div', { className: 'pond-card-tools' },
              h(Button, { size: 'sm', variant: 'ghost', icon: 'download', disabled: !waterRows.length, onClick: exportWaterCsv }, T(locale, '导出水质 CSV', 'Export water CSV')),
              h(Button, { variant: 'primary', icon: 'plus', onClick: openNewWater }, T(locale, '新增水质', 'Add water')))),
          waterRows.length === 0
            ? h(EmptyState, {
              title: T(locale, '本造还没有水质记录', 'No water records for this crop'),
              description: T(locale, '可以补录这造的水质检测，复盘会自动重算。', 'Add water samples for this crop and the review recalculates.'),
              action: h(Button, { variant: 'primary', icon: 'plus', onClick: openNewWater }, T(locale, '新增水质', 'Add water')),
            })
            : h(React.Fragment, null,
              h('div', { className: 'pond-table-wrap' },
                h('table', { className: 'pond-table' },
                  h('thead', null, h('tr', null,
                    h('th', { scope: 'col' }, T(locale, '日期', 'Date')),
                    h('th', { scope: 'col' }, T(locale, '时间', 'Time')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, 'pH'),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '氨氮', 'Ammonia')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '亚盐', 'Nitrite')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '总碱', 'Alk.')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '总硬', 'Hard.')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '钙', 'Ca')),
                    h('th', { scope: 'col', className: 'pond-table-num' }, T(locale, '镁', 'Mg')),
                    h('th', { scope: 'col' }, T(locale, '状态', 'Status')),
                    h('th', { scope: 'col', className: 'pond-table-actions' }, T(locale, '操作', 'Actions')))),
                  h('tbody', null, waterPaged.rows.map((row) => {
                    const level = assessments[row.id]?.level || 'none';
                    const metricCell = (value, digits) => h('td', { className: 'pond-table-num' }, fmtNum(value, digits));
                    return h('tr', { key: row.id },
                      h('td', { className: 'pond-nowrap' }, row.date),
                      h('td', { className: 'pond-nowrap' }, row.time || '—'),
                      metricCell(row.ph, 2),
                      metricCell(row.ammonia, 2),
                      metricCell(row.nitrite, 2),
                      metricCell(row.alkalinity, 1),
                      metricCell(row.hardness, 1),
                      metricCell(row.calcium, 1),
                      metricCell(row.magnesium, 1),
                      h('td', null, h(Badge, { tone: statusTone(level) }, statusLabel(locale, level))),
                      h('td', { className: 'pond-table-actions' },
                        h(Button, { size: 'sm', variant: 'ghost', icon: 'edit', onClick: () => setWaterForm(row), title: T(locale, '编辑', 'Edit') }, T(locale, '编辑', 'Edit')),
                        h(Button, { size: 'sm', variant: 'ghost', icon: 'trash', onClick: () => removeWater(row), title: T(locale, '删除', 'Delete') }, T(locale, '删除', 'Delete'))));
                  })))),
              h(Pagination, { locale, page: waterPaged.safePage, pages: waterPaged.pages, total: waterRows.length, onPage: setWaterPage }))),
        feedForm
          ? h(FeedFormModal, {
            record: feedForm,
            ponds: [archivePond],
            farmId,
            locale,
            notify,
            cycleId: review.cycle.id,
            onClose: () => setFeedForm(null),
            onSaved: handleMutation,
          })
          : null,
        waterForm
          ? h(WaterFormModal, {
            record: waterForm,
            ponds: [archivePond],
            farmId,
            locale,
            notify,
            cycleId: review.cycle.id,
            onClose: () => setWaterForm(null),
            onSaved: handleMutation,
          })
          : null);
    }

    function ArchiveTab({
      workspace, farmId, locale, notify, onChanged, askConfirm,
      selection, onSelect,
    }) {
      if (selection?.pondId && selection?.cycleId) {
        return h(ArchiveReviewPage, {
          workspace,
          farmId,
          locale,
          notify,
          onChanged,
          askConfirm,
          pondId: selection.pondId,
          cycleId: selection.cycleId,
          onBack: () => onSelect(null),
        });
      }
      return h(ArchiveBatchList, {
        workspace,
        locale,
        onSelect,
      });
    }

    function FarmWorkspace({ farmId, onBack }) {
      const locale = useActiveLocale();
      const [state, setState] = useState({ status: 'loading', workspace: null, analysis: null, error: '' });
      const [reloadCounter, setReloadCounter] = useState(0);
      const [tab, setTab] = useState('overview');
      const [selectedPondId, setSelectedPondId] = useState('all');
      const [overviewSection, setOverviewSection] = useState(null);
      const [archiveFocusSeq, setArchiveFocusSeq] = useState(0);
      const [archiveSelection, setArchiveSelection] = useState(null);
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
      const contentRef = useRef(null);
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

      useEffect(() => {
        setTab('overview');
        setSelectedPondId('all');
        setOverviewSection(null);
        setArchiveSelection(null);
      }, [farmId]);

      useEffect(() => {
        if (!state.analysis || selectedPondId === 'all') return;
        if (!state.analysis.ponds.some((pond) => pond.id === selectedPondId)) setSelectedPondId('all');
      }, [selectedPondId, state.analysis]);

      useEffect(() => {
        if (contentRef.current) contentRef.current.scrollTop = 0;
      }, [tab, overviewSection, archiveSelection]);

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

      async function sendAgentMessage(text, attachments = []) {
        const message = String(text || '').trim();
        const files = Array.isArray(attachments) ? attachments : [];
        if ((!message && !files.length) || agentBusyRef.current) return;
        const nowMs = Date.now();
        agentMessageSeq.current += 1;
        const attachmentSummaries = files.map((item) => ({
          kind: item.kind,
          name: item.name,
          mimeType: item.mimeType,
          bytes: Number(item.size) || 0,
        }));
        const userMessage = {
          id: `agent-${nowMs}-${agentMessageSeq.current}`,
          role: 'user',
          text: message,
          createdAt: nowMs,
          ...(attachmentSummaries.length ? { attachments: attachmentSummaries } : {}),
        };
        setAgentMessages((previous) => [...pruneAgentMessages(previous), userMessage]);
        agentBusyRef.current = true;
        setAgentBusy(true);
        try {
          const payloadAttachments = files.map((item) => ({
            kind: item.kind,
            name: item.name,
            mimeType: item.mimeType,
            dataBase64: item.dataBase64,
          }));
          const data = await api('agent_chat', {
            farmId,
            message,
            attachments: payloadAttachments,
          }, locale);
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
              diagram: data?.diagram || null,
              points: Array.isArray(data?.points) ? data.points : [],
              table: data?.table || null,
              bars: data?.bars || null,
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
        setOverviewSection(null);
        if (next === 'archive') setArchiveSelection(null);
        setTab(next);
      }

      function navigate(next, options = {}) {
        const pondId = options && options.pondId ? options.pondId : null;
        if (pondId) setSelectedPondId(pondId);
        if (next === 'pond') {
          if (!pondId) return;
          setTab('overview');
          setOverviewSection({ kind: 'pond', pondId });
          return;
        }
        if (next === 'feed') {
          setTab('overview');
          setOverviewSection({ kind: 'feed' });
          return;
        }
        if (next === 'water') {
          setTab('overview');
          setOverviewSection({
            kind: 'water',
            riskOnly: Boolean(options && options.riskOnly),
          });
          return;
        }
        if (next === 'yield') {
          if (!pondId) return;
          setTab('overview');
          setOverviewSection({ kind: 'yield', pondId });
          return;
        }
        if (next === 'ponds') {
          setTab('overview');
          setOverviewSection(null);
          setArchiveFocusSeq((value) => value + 1);
          return;
        }
        if (next === 'import') {
          setTab('import');
          setOverviewSection(null);
          return;
        }
        if (next === 'archive') {
          setTab('archive');
          setOverviewSection(null);
          setArchiveSelection(options && options.pondId && options.cycleId
            ? { pondId: options.pondId, cycleId: options.cycleId }
            : null);
          return;
        }
        setOverviewSection(null);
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
      const archiveCount = (workspace.data.ponds || []).reduce(
        (total, pond) => total + (Array.isArray(pond.archivedCycles) ? pond.archivedCycles.length : 0),
        0,
      );
      const tabs = [
        { id: 'overview', label: T(locale, '总览', 'Overview') },
        {
          id: 'archive',
          label: T(locale, '封存批次', 'Archived crops'),
          ...(archiveCount > 0 ? { count: archiveCount } : {}),
        },
        { id: 'import', label: T(locale, '导入 / 备份', 'Import / backup') },
      ];
      const source = workspace.source || {};
      const datasetInfo = source.fileName
        ? T(locale,
          `数据集 ${source.baseName || '—'}（${source.fileName}） · 最近导入 ${formatDateTime(source.importedAt, locale)}`,
          `Dataset ${source.baseName || '—'} (${source.fileName}) · last import ${formatDateTime(source.importedAt, locale)}`)
        : T(locale, '尚未导入文件；可直接添加塘口并录入记录，导入仅作为批量/备用方式。', 'No file imported yet; add ponds and records directly — import is only a batch/backup option.');
      const headerSubtitle = `${workspace.location ? `${workspace.location} · ` : ''}${T(locale, '养殖工作平台', 'Aquaculture Work Platform')} · ${datasetInfo}`;
        const visibleInsights = selectedPondId === 'all'
          ? (analysis.insights || [])
          : (analysis.insights || []).filter((insight) => {
            const targetPondId = insight.pondId || insight.targetPondId || null;
            return !targetPondId || targetPondId === selectedPondId;
          });
        const showInsightDock = tab === 'overview' && !overviewSection && (analysis.ponds?.length || 0) > 0;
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
          h('div', { ref: tabsRef, className: 'pond-tabs', role: 'tablist', 'aria-label': T(locale, '养殖工作平台导航', 'Aquaculture Work Platform navigation') },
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
            h('div', { ref: contentRef, className: `pond-content pond-content-with-fab${showInsightDock ? ' pond-content-with-insight-dock' : ''}` },
          h('div', {
            className: 'pond-content-inner',
            id: 'pond-panel-active',
            role: 'tabpanel',
            'aria-labelledby': `pond-tab-${tab}`,
          },
          tab === 'overview' && !overviewSection ? h(OverviewTab, {
            workspace, analysis, locale, navigate, onAddPond: () => setPondForm({}),
            selectedPondId, onSelectPond: setSelectedPondId,
            focusArchiveSeq: archiveFocusSeq,
          }) : null,
          tab === 'overview' && overviewSection?.kind === 'feed' ? h(FeedSectionPage, {
            workspace, analysis, farmId, locale, notify, onChanged: applyData, askConfirm: setConfirmRequest,
            selectedPondId, onSelectPond: setSelectedPondId,
            onBack: () => setOverviewSection(null),
            navigate, onAddPond: () => setPondForm({}),
          }) : null,
          tab === 'overview' && overviewSection?.kind === 'water' ? h(WaterSectionPage, {
            key: `water-section-${overviewSection.riskOnly ? 'risk' : 'all'}`,
            workspace, analysis, farmId, locale, notify, onChanged: applyData, askConfirm: setConfirmRequest,
            selectedPondId, onSelectPond: setSelectedPondId,
            onBack: () => setOverviewSection(null),
            navigate, onAddPond: () => setPondForm({}),
            initialRiskOnly: Boolean(overviewSection.riskOnly),
          }) : null,
          tab === 'overview' && overviewSection?.kind === 'yield' ? h(PondYieldSection, {
            key: `yield-detail-${overviewSection.pondId}`,
            workspace, analysis, farmId, locale, notify, onChanged: applyData, askConfirm: setConfirmRequest,
            pondId: overviewSection.pondId,
            onBack: () => setOverviewSection(null),
            navigate,
          }) : null,
          tab === 'overview' && overviewSection?.kind === 'pond' ? h(PondDetailPage, {
            key: `pond-detail-${overviewSection.pondId}`,
            workspace, analysis, farmId, locale, notify, onChanged: applyData, askConfirm: setConfirmRequest,
            pondId: overviewSection.pondId,
            onBack: () => setOverviewSection(null),
            onEditPond: (pond) => setPondForm(pond),
            navigate,
          }) : null,
          tab === 'archive' ? h(ArchiveTab, {
            key: `archive-${archiveSelection?.pondId || 'list'}-${archiveSelection?.cycleId || 'list'}`,
            workspace, farmId, locale, notify, onChanged: applyData, askConfirm: setConfirmRequest,
            selection: archiveSelection,
            onSelect: setArchiveSelection,
          }) : null,
          tab === 'import' ? h(ImportTab, { workspace, analysis, farmId, locale, notify, onChanged: applyData, askConfirm: setConfirmRequest }) : null)),
        showInsightDock ? h(InsightsDock, { insights: visibleInsights, locale, farmId, navigate }) : null,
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
            h('button', { type: 'button', className: 'pond-farm-name-button', onClick: (event) => { stop(event); open(); } }, farm.name))),
        h('div', { className: 'pond-card-tools' },
          h(Button, { size: 'sm', variant: 'ghost', icon: 'edit', onClick: (event) => { stop(event); onEdit(farm); } }, T(locale, '编辑', 'Edit')),
          h(Button, { size: 'sm', variant: 'ghost', icon: 'trash', onClick: (event) => { stop(event); onDelete(farm); } }, T(locale, '删除', 'Delete')))),
      h('div', { className: 'pond-farm-meta' },
        meta(T(locale, '塘口数', 'Ponds'), T(locale, `${summary.pondCount || 0} 口`, `${summary.pondCount || 0} ponds`)),
        meta(T(locale, '累计投喂量', 'Total feed'), T(locale, `${fmtNum(summary.totalFeedJin, 1)} 斤`, `${fmtNum(summary.totalFeedJin, 1)} jin`))),
      h('div', { className: 'pond-farm-footer', style: { justifyContent: 'flex-end' } },
        h(Button, { variant: 'primary', size: 'sm', onClick: (event) => { stop(event); open(); } }, T(locale, '进入工作台', 'Open workspace'))));
    }

    function HomeFarmTrends({ farms, locale }) {
      if (!Array.isArray(farms) || !farms.length) return null;
      return h('section', { className: 'pond-card pond-farm-trends' },
        h('div', { className: 'pond-card-head' },
          h('div', null,
            h('h2', { className: 'pond-card-title' }, T(locale, '各养殖场日投喂曲线', 'Daily feed by farm')))),
        h('div', { className: 'pond-home-trend-grid' }, farms.map((farm, index) => {
          const trend = farm.feedTrend || {};
          const dates = Array.isArray(trend.dates) ? trend.dates : [];
          const values = Array.isArray(trend.values) ? trend.values : [];
          const title = T(locale, `${farm.name} · 日投喂曲线`, `${farm.name} · Daily feed`);
          return h('article', { key: farm.id, className: 'pond-home-trend-card' },
            h('div', { className: 'pond-home-trend-head' },
              h('div', { className: 'pond-home-trend-name' }, farm.name)),
            h(LineChart, {
              dates,
              series: [{
                key: farm.id,
                name: T(locale, '日投喂量', 'Daily feed'),
                color: POND_COLORS[index % POND_COLORS.length],
                values,
              }],
              locale,
              yUnit: T(locale, '斤/天', 'jin/day'),
              emptyText: T(locale, '该养殖场暂无投喂记录。', 'No feed records for this farm yet.'),
              ariaLabel: title,
            }));
        })));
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
          api('list_farms', { includeTrends: true }, locale)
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
        api('list_farms', { includeTrends: true }, locale)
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
              h('div', { className: 'pond-brand' },
                h(PondBrandIcon, { size: 46 }),
                h('h1', { className: 'pond-title' }, T(locale, '养殖工作平台', 'Aquaculture Work Platform'))),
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
              }),
              h(KpiCard, {
                label: T(locale, '塘口数', 'Ponds'),
                value: T(locale, `${overview.pondCount ?? 0} 口`, `${overview.pondCount ?? 0}`),
              }),
              h(KpiCard, {
                label: T(locale, '面积', 'Area'),
                value: T(locale, `${fmtNum(overview.totalAreaMu, 2)} 亩`, `${fmtNum(overview.totalAreaMu, 2)} mu`),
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
                })),
            h(HomeFarmTrends, { farms, locale }))),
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

    /** Left navigation glyph: a crescent cradling a shrimp, drawn in neutral shades. */
    function PondSidebarIcon(props) {
      const size = Number.isFinite(props?.size) ? props.size : 16;
      return h('svg', {
        viewBox: '0 0 64 64', width: size, height: size, fill: 'none',
        'aria-hidden': 'true',
        style: {
          display: 'block',
          color: props?.active ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
        },
      },
      h('path', {
        d: 'M26.4925 9.0056A23 23 0 1 0 42.0319 49.4081A22.5 22.5 0 0 1 26.4925 9.0056Z',
        fill: 'currentColor', fillOpacity: .86,
      }),
      h('g', { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' },
        h('path', { d: 'M37.6 10.2C43.8 5.8 51.2 4.5 58.4 5.6', strokeOpacity: .5, strokeWidth: 1.5 }),
        h('path', { d: 'M39.6 12.6C45.5 8.7 52.2 7.7 60 9.6', strokeOpacity: .42, strokeWidth: 1.2 }),
        h('path', { d: 'M39.8 16.2C48 17 55.7 21.6 57.2 29.4C58.3 35.6 54.7 40.7 48 42.8', strokeOpacity: .7, strokeWidth: 9.4 })),
      h('path', { d: 'M39 12.2C36.8 10.8 36.2 8.7 37.2 6.5C39.6 7.3 41.3 9.4 42.3 12.3Z', fill: 'currentColor', fillOpacity: .7 }),
      h('ellipse', { cx: 40.1, cy: 16, rx: 5.9, ry: 5.1, transform: 'rotate(24 40.1 16)', fill: 'currentColor', fillOpacity: .72 }),
      h('path', { d: 'M48 42.8C52.7 43.7 56.6 46.1 58.9 49.4C54.7 49.5 51.2 48.1 48.3 45.7Z', fill: 'currentColor', fillOpacity: .62 }),
      h('path', { d: 'M48 42.8C52.3 44.8 54.4 46.8 54.8 49.2C51.6 48.5 49.1 46.8 46.9 44.7Z', fill: 'currentColor', fillOpacity: .56 }),
      h('path', { d: 'M48 42.8C49.1 40.5 50.8 38.8 53.1 37.8C53.4 40.3 52.4 42.7 50.6 44.7Z', fill: 'currentColor', fillOpacity: .5 }),
      h('circle', { cx: 41.6, cy: 15.1, r: 1.2, fill: 'currentColor', fillOpacity: .96 }),
      h('path', {
        d: 'M49.8 24.8C47.6 25.9 45.6 27.4 44.2 29.1M52.2 31.2C49.7 32.2 47.7 33.4 46.2 35M51.6 37.3C49.5 38 47.7 39 46.1 40.2',
        stroke: 'currentColor', strokeOpacity: .38, strokeWidth: 1.3, strokeLinecap: 'round',
      }));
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
        label: () => T(activeLocale, '养殖工作平台', 'Aquaculture Work Platform'),
      }, PondSidebarIcon));
    }

    return { inject: ['slots'], apply };
  },
});
