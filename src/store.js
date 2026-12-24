import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseBaseFile } from './base-parser.js';
import { parseTabularFile, tabularFileFormat } from './tabular.js';
import { assessWaterRecord } from './analysis.js';
import { UserError, asErrorMessage } from './errors.js';

const DEFAULT_SEED_PATH = fileURLToPath(new URL('../seed.base', import.meta.url));
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CULTURE_MODES = ['white', 'polyculture', 'macro', 'tiger', 'kuruma'];
const CULTURE_MODE_SPECIES = {
  white: ['white'],
  polyculture: ['white', 'macro'],
  macro: ['macro'],
  tiger: ['tiger'],
  kuruma: ['kuruma'],
};
const SHRIMP_SPECIES_LABELS = {
  white: '白虾',
  macro: '沼虾',
  tiger: '金刚虾',
  kuruma: '日本对虾',
};
const CYCLE_SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const POND_PROFILE_FIELDS = [
  'name',
  'areaMu',
  'note',
  'stockingDate',
  'cultureMode',
  'densityScope',
  'stockingDensity',
  'harvestDate',
  'whiteDensity',
  'macroDensity',
  'whiteOutputJin',
  'whiteFeedUsedJin',
  'macroOutputJin',
  'macroFeedUsedJin',
  'whiteShrimpWan',
  'macroShrimpWan',
  'harvestWhiteDate',
  'harvestMacroDate',
  'outputJin',
  'feedUsedJin',
];
const AGENT_HISTORY_RETENTION_MS = 3 * 24 * 60 * 60 * 1000;
const AGENT_HISTORY_LIMIT = 1000;

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function clone(value) {
  return structuredClone(value);
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function nowIso() {
  return new Date().toISOString();
}

function resolveDataDir(explicit) {
  if (typeof explicit === 'string' && explicit.trim()) return explicit;
  if (process.env.DSH_POND_DATA_DIR && process.env.DSH_POND_DATA_DIR.trim()) {
    return process.env.DSH_POND_DATA_DIR;
  }
  const dshHome = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh');
  return join(dshHome, 'pond-data-studio');
}

function normalizeKey(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function normalizeTime(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).replace(/：/g, ':').replace(/\s+/g, ' ').trim();
  return text || null;
}

function compareDate(a, b) {
  return String(a || '').localeCompare(String(b || ''));
}

function comparePondNames(a, b) {
  return String(a).localeCompare(String(b), 'zh-Hans-CN', { numeric: true });
}

function requireDate(value, fieldName, { required = true } = {}) {
  if (value === null || value === undefined || value === '') {
    if (required) throw new UserError(`${fieldName}不能为空（格式 YYYY-MM-DD）`);
    return null;
  }
  const text = String(value).trim();
  const match = text.match(DATE_RE);
  if (!match) throw new UserError(`${fieldName}格式应为 YYYY-MM-DD`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new UserError(`${fieldName}不是有效日期`);
  }
  return text;
}

function requireNumber(value, fieldName, { min = 0, max = Number.MAX_SAFE_INTEGER, integer = false } = {}) {
  if (value === null || value === undefined || value === '') return null;
  const number = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(number)) throw new UserError(`${fieldName}必须是数字`);
  if (integer && !Number.isInteger(number)) throw new UserError(`${fieldName}必须是整数`);
  if (number < min) throw new UserError(`${fieldName}不能小于 ${min}`);
  if (number > max) throw new UserError(`${fieldName}不能大于 ${max}`);
  return number;
}

function optionalText(value, fieldName, maxLength = 4000) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw new UserError(`${fieldName}必须是文本`);
  const text = value.trim();
  if (!text) return null;
  if (text.length > maxLength) throw new UserError(`${fieldName}不能超过 ${maxLength} 个字符`);
  return text;
}

function requireName(value, fieldName = '名称', maxLength = 80) {
  const text = optionalText(value, fieldName, maxLength);
  if (!text) throw new UserError(`${fieldName}不能为空`);
  return text;
}

function normalizeBrands(value) {
  if (value === null || value === undefined) return {};
  if (!isObject(value)) throw new UserError('投喂品牌必须是“品牌=数量”的对象');
  const brands = {};
  for (const [rawName, rawValue] of Object.entries(value)) {
    const name = String(rawName).trim();
    if (!name) continue;
    if (name.length > 80) throw new UserError('投喂品牌名称过长');
    const number = requireNumber(rawValue, `品牌「${name}」数量`, { min: 0, max: 1e7 });
    if (number !== null && number > 0) brands[name] = number;
  }
  return brands;
}

function normalizeMeals(meals) {
  const source = Array.isArray(meals) ? meals : [];
  const result = [];
  for (let index = 0; index < 4; index += 1) {
    result.push(requireNumber(source[index], `第${index + 1}餐`, { min: 0, max: 1e7 }));
  }
  return result;
}

function normalizeWaterMetrics(input, existing = {}) {
  const pick = (key) => (hasOwn(input, key) ? input[key] : existing[key]);
  const ph = requireNumber(pick('ph'), 'pH', { min: 0, max: 14 });
  const metrics = {
    ph,
    ammonia: requireNumber(pick('ammonia'), '氨氮', { min: 0, max: 10000 }),
    nitrite: requireNumber(pick('nitrite'), '亚盐', { min: 0, max: 10000 }),
    alkalinity: requireNumber(pick('alkalinity'), '总碱', { min: 0, max: 10000 }),
    hardness: requireNumber(pick('hardness'), '总硬', { min: 0, max: 10000 }),
    calcium: requireNumber(pick('calcium'), '钙', { min: 0, max: 10000 }),
    magnesium: requireNumber(pick('magnesium'), '镁', { min: 0, max: 10000 }),
  };
  if (Object.values(metrics).every((value) => value === null)) {
    throw new UserError('至少填写一项水质指标');
  }
  return metrics;
}

function isValidDateString(value) {
  if (typeof value !== 'string') return false;
  const match = value.trim().match(DATE_RE);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function roundTo(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function validCultureMode(value) {
  return typeof value === 'string' && CULTURE_MODES.includes(value) ? value : null;
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = typeof value === 'number' ? value : Number(String(value).trim());
  return Number.isFinite(number) ? number : null;
}

function inferCultureMode(pond) {
  const white = numberOrNull(pond?.whiteShrimpWan);
  const macro = numberOrNull(pond?.macroShrimpWan);
  if (white !== null && white > 0 && macro !== null && macro > 0) return 'polyculture';
  if (macro !== null && macro > 0) return 'macro';
  return 'white';
}

function speciesForCultureMode(mode) {
  return CULTURE_MODE_SPECIES[validCultureMode(mode)] || CULTURE_MODE_SPECIES.white;
}

function normalizePondCulture(pond) {
  if (!isObject(pond)) return pond;
  const mode = validCultureMode(pond.cultureMode) || inferCultureMode(pond);
  pond.cultureMode = mode;
  pond.densityScope = 'pond';
  for (const key of [
    'stockingDensity',
    'whiteDensity',
    'macroDensity',
    'whiteOutputJin',
    'whiteFeedUsedJin',
    'macroOutputJin',
    'macroFeedUsedJin',
    'whiteShrimpWan',
    'macroShrimpWan',
    'outputJin',
    'feedUsedJin',
  ]) {
    pond[key] = numberOrNull(pond[key]);
  }
  for (const key of ['stockingDate', 'harvestDate', 'harvestWhiteDate', 'harvestMacroDate']) {
    if (pond[key] === undefined) pond[key] = null;
  }
  if (mode === 'polyculture') {
    if (pond.whiteDensity === null && pond.whiteShrimpWan !== null) {
      pond.whiteDensity = pond.whiteShrimpWan;
    }
    if (pond.macroDensity === null && pond.macroShrimpWan !== null) {
      pond.macroDensity = pond.macroShrimpWan;
    }
    pond.whiteShrimpWan = pond.whiteDensity;
    pond.macroShrimpWan = pond.macroDensity;
    const outputs = [pond.whiteOutputJin, pond.macroOutputJin].filter(Number.isFinite);
    if (outputs.length) pond.outputJin = roundTo(outputs.reduce((total, value) => total + value, 0), 2);
    const feeds = [pond.whiteFeedUsedJin, pond.macroFeedUsedJin].filter(Number.isFinite);
    if (feeds.length) pond.feedUsedJin = roundTo(feeds.reduce((total, value) => total + value, 0), 2);
    pond.stockingDensity = null;
    pond.harvestDate = null;
  } else {
    const isWhite = mode === 'white';
    const isMacro = mode === 'macro';
    if (pond.stockingDensity === null) {
      const legacyCount = isWhite ? pond.whiteShrimpWan : isMacro ? pond.macroShrimpWan : null;
      if (legacyCount !== null) pond.stockingDensity = legacyCount;
    }
    if (!pond.harvestDate) {
      pond.harvestDate = isWhite ? pond.harvestWhiteDate : isMacro ? pond.harvestMacroDate : null;
    }
    if (isWhite) {
      pond.whiteShrimpWan = pond.stockingDensity;
      pond.macroShrimpWan = null;
      pond.harvestWhiteDate = pond.harvestDate ?? null;
      pond.harvestMacroDate = null;
    } else if (isMacro) {
      pond.macroShrimpWan = pond.stockingDensity;
      pond.whiteShrimpWan = null;
      pond.harvestMacroDate = pond.harvestDate ?? null;
      pond.harvestWhiteDate = null;
    } else {
      pond.whiteShrimpWan = null;
      pond.macroShrimpWan = null;
      pond.harvestMacroDate = null;
      pond.harvestWhiteDate = null;
    }
    pond.whiteDensity = null;
    pond.macroDensity = null;
    pond.whiteOutputJin = null;
    pond.whiteFeedUsedJin = null;
    pond.macroOutputJin = null;
    pond.macroFeedUsedJin = null;
  }
  return pond;
}

function convertLegacyPondDensity(pond) {
  const mode = validCultureMode(pond.cultureMode) || inferCultureMode(pond);
  const area = Number.isFinite(pond.areaMu) && pond.areaMu > 0 ? pond.areaMu : null;
  const whiteCount = numberOrNull(pond.whiteShrimpWan);
  const macroCount = numberOrNull(pond.macroShrimpWan);
  const oldStocking = numberOrNull(pond.stockingDensity);
  const oldWhite = numberOrNull(pond.whiteDensity);
  const oldMacro = numberOrNull(pond.macroDensity);
  pond.cultureMode = mode;
  if (mode === 'polyculture') {
    pond.stockingDensity = null;
    pond.whiteDensity = whiteCount !== null
      ? whiteCount
      : (oldWhite !== null && area !== null ? roundTo(oldWhite * area, 2) : oldWhite);
    pond.macroDensity = macroCount !== null
      ? macroCount
      : (oldMacro !== null && area !== null ? roundTo(oldMacro * area, 2) : oldMacro);
  } else if (mode === 'white') {
    pond.whiteDensity = null;
    pond.macroDensity = null;
    const oldDensity = oldStocking !== null ? oldStocking : oldWhite;
    pond.stockingDensity = whiteCount !== null
      ? whiteCount
      : (oldDensity !== null && area !== null ? roundTo(oldDensity * area, 2) : oldDensity);
  } else if (mode === 'macro') {
    pond.whiteDensity = null;
    pond.macroDensity = null;
    const oldDensity = oldStocking !== null ? oldStocking : oldMacro;
    pond.stockingDensity = macroCount !== null
      ? macroCount
      : (oldDensity !== null && area !== null ? roundTo(oldDensity * area, 2) : oldDensity);
  } else {
    pond.whiteDensity = null;
    pond.macroDensity = null;
    pond.stockingDensity = oldStocking !== null && area !== null
      ? roundTo(oldStocking * area, 2)
      : oldStocking;
  }
  pond.densityScope = 'pond';
  return pond;
}

function migrateLibraryPondModes(library) {
  let changed = false;
  for (const farm of library.farms || []) {
    for (const pond of farm?.data?.ponds || []) {
      const needsMode = !validCultureMode(pond.cultureMode);
      const needsScope = pond.densityScope !== 'pond';
      if (needsMode || needsScope) {
        if (needsScope) convertLegacyPondDensity(pond);
        else pond.cultureMode = validCultureMode(pond.cultureMode) || inferCultureMode(pond);
        normalizePondCulture(pond);
        changed = true;
      } else {
        normalizePondCulture(pond);
      }
    }
  }
  return changed;
}

function dateDiffDays(later, earlier) {
  const [laterYear, laterMonth, laterDay] = String(later).split('-').map(Number);
  const [earlierYear, earlierMonth, earlierDay] = String(earlier).split('-').map(Number);
  return Math.round(
    (Date.UTC(laterYear, laterMonth - 1, laterDay) - Date.UTC(earlierYear, earlierMonth - 1, earlierDay)) / 86400000,
  );
}

function cultureDayForPond(pond, date) {
  if (!pond || !isValidDateString(pond.stockingDate) || !isValidDateString(date)) return null;
  if (compareDate(date, pond.stockingDate) < 0) return null;
  return dateDiffDays(date, pond.stockingDate) + 1;
}

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function cycleSeasonForDate(date = new Date()) {
  const month = date.getMonth() + 1;
  if (month === 12 || month <= 2) return 'winter';
  if (month <= 5) return 'spring';
  if (month <= 8) return 'summer';
  return 'autumn';
}

function validCycleYear(value) {
  const number = typeof value === 'number' ? value : Number(String(value ?? '').trim());
  return Number.isInteger(number) && number >= 1900 && number <= 2200 ? number : null;
}

function normalizeCycleSeason(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  if (CYCLE_SEASONS.includes(raw)) return raw;
  if (raw === '春' || raw === '春造') return 'spring';
  if (raw === '夏' || raw === '夏造') return 'summer';
  if (raw === '秋' || raw === '秋造') return 'autumn';
  if (raw === '冬' || raw === '冬造') return 'winter';
  return null;
}

function defaultActiveCycle() {
  const now = new Date();
  return {
    id: `cycle_${randomUUID()}`,
    year: now.getFullYear(),
    season: cycleSeasonForDate(now),
    sampling: [],
    harvest: [],
  };
}

function snapshotPondProfile(pond) {
  const profile = {};
  for (const field of POND_PROFILE_FIELDS) {
    if (hasOwn(pond, field)) profile[field] = clone(pond[field]);
  }
  return profile;
}

function resetPondForNewCycle(pond, { year, season, stockingDate, now }) {
  for (const field of POND_PROFILE_FIELDS) {
    if (field === 'name' || field === 'areaMu' || field === 'note' || field === 'cultureMode') continue;
    if (field === 'stockingDate' || field === 'densityScope') continue;
    pond[field] = null;
  }
  pond.stockingDate = stockingDate ?? null;
  pond.densityScope = 'pond';
  pond.cultureMode = validCultureMode(pond.cultureMode) || inferCultureMode(pond);
  normalizePondCulture(pond);
  pond.activeCycle = {
    id: `cycle_${randomUUID()}`,
    year,
    season,
    sampling: [],
    harvest: [],
  };
  pond.updatedAt = now;
}

function ensurePondCycles(pond) {
  if (!isObject(pond)) return false;
  let changed = false;
  const archiveInput = Array.isArray(pond.archivedCycles) ? pond.archivedCycles : [];
  if (!Array.isArray(pond.archivedCycles)) changed = true;
  const seenIds = new Set();
  const archives = [];
  for (const raw of archiveInput) {
    if (!isObject(raw)) {
      changed = true;
      continue;
    }
    const year = validCycleYear(raw.year);
    const season = normalizeCycleSeason(raw.season);
    if (year === null || !season) {
      changed = true;
      continue;
    }
    let id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
    if (!id || seenIds.has(id)) {
      id = `cycle_${randomUUID()}`;
      changed = true;
    }
    seenIds.add(id);
    if (raw.id !== id) {
      raw.id = id;
      changed = true;
    }
    if (raw.year !== year) {
      raw.year = year;
      changed = true;
    }
    if (raw.season !== season) {
      raw.season = season;
      changed = true;
    }
    if (!isObject(raw.profile)) {
      raw.profile = {};
      changed = true;
    }
    if (!Array.isArray(raw.feed)) {
      raw.feed = [];
      changed = true;
    }
    if (!Array.isArray(raw.water)) {
      raw.water = [];
      changed = true;
    }
    if (!Array.isArray(raw.sampling)) {
      raw.sampling = [];
      changed = true;
    }
    if (!Array.isArray(raw.harvest)) {
      raw.harvest = [];
      changed = true;
    }
    if (raw.endedAt !== undefined && raw.endedAt !== null && !isValidDateString(raw.endedAt)) {
      raw.endedAt = null;
      changed = true;
    }
    archives.push(raw);
  }
  if (archives.length !== archiveInput.length) changed = true;
  if (changed || !Array.isArray(pond.archivedCycles)) pond.archivedCycles = archives;

  let active = isObject(pond.activeCycle) ? pond.activeCycle : null;
  if (!active) {
    pond.activeCycle = defaultActiveCycle();
    active = pond.activeCycle;
    changed = true;
  } else {
    const year = validCycleYear(active.year);
    const season = normalizeCycleSeason(active.season);
    if (year === null || !season) {
      const fallback = defaultActiveCycle();
      active.year = fallback.year;
      active.season = fallback.season;
      changed = true;
    }
    let id = typeof active.id === 'string' && active.id.trim() ? active.id.trim() : '';
    if (!id || seenIds.has(id)) {
      id = `cycle_${randomUUID()}`;
      active.id = id;
      changed = true;
    }
    if ('startedAt' in active) {
      delete active.startedAt;
      changed = true;
    }
    if (!Array.isArray(active.sampling)) {
      active.sampling = [];
      changed = true;
    }
    if (!Array.isArray(active.harvest)) {
      active.harvest = [];
      changed = true;
    }
  }
  return changed;
}

function migrateLibraryPondCycles(library) {
  let changed = false;
  for (const farm of library?.farms || []) {
    for (const pond of farm?.data?.ponds || []) {
      if (ensurePondCycles(pond)) changed = true;
    }
  }
  return changed;
}

function archivedCycleById(pond, cycleId) {
  const id = typeof cycleId === 'string' ? cycleId.trim() : '';
  if (!id || !Array.isArray(pond?.archivedCycles)) return null;
  return pond.archivedCycles.find((cycle) => cycle?.id === id) || null;
}

function capturePondYieldBaseline(pond) {
  return {
    outputJin: pond.outputJin ?? null,
    whiteOutputJin: pond.whiteOutputJin ?? null,
    macroOutputJin: pond.macroOutputJin ?? null,
    harvestDate: pond.harvestDate ?? null,
    harvestWhiteDate: pond.harvestWhiteDate ?? null,
    harvestMacroDate: pond.harvestMacroDate ?? null,
  };
}

function restorePondYieldBaseline(pond) {
  const baseline = pond?.activeCycle?.yieldBaseline;
  if (!isObject(baseline)) return;
  for (const key of ['outputJin', 'whiteOutputJin', 'macroOutputJin']) {
    if (hasOwn(baseline, key)) pond[key] = numberOrNull(baseline[key]);
  }
  for (const key of ['harvestDate', 'harvestWhiteDate', 'harvestMacroDate']) {
    if (hasOwn(baseline, key)) pond[key] = baseline[key] || null;
  }
  delete pond.activeCycle.yieldBaseline;
  normalizePondCulture(pond);
}

function applyHarvestSummaryToPond(pond) {
  const cycle = pond?.activeCycle;
  const records = Array.isArray(cycle?.harvest) ? cycle.harvest : [];
  if (!records.length) {
    if (cycle && isObject(cycle.yieldBaseline)) restorePondYieldBaseline(pond);
    return;
  }
  const mode = validCultureMode(pond.cultureMode) || inferCultureMode(pond);
  const latest = (rows) => rows.map((row) => row.date).filter(Boolean).sort().pop() || null;
  const total = (rows) => roundTo(rows.reduce(
    (sum, row) => sum + (Number.isFinite(row.outputJin) ? row.outputJin : 0),
    0,
  ), 2);
  if (mode === 'polyculture') {
    const white = records.filter((row) => row.species === 'white');
    const macro = records.filter((row) => row.species === 'macro');
    if (!white.length && !macro.length) return;
    pond.whiteOutputJin = white.length ? total(white) : null;
    pond.macroOutputJin = macro.length ? total(macro) : null;
    pond.outputJin = roundTo((white.length ? total(white) : 0) + (macro.length ? total(macro) : 0), 2);
    pond.harvestWhiteDate = white.length ? latest(white) : null;
    pond.harvestMacroDate = macro.length ? latest(macro) : null;
    pond.harvestDate = null;
  } else {
    const [species] = speciesForCultureMode(mode);
    const rows = records.filter((row) => row.species === species);
    if (!rows.length) return;
    pond.outputJin = total(rows);
    pond.harvestDate = latest(rows);
  }
  normalizePondCulture(pond);
}

function syncFarmFeedDays(farm) {
  if (!farm?.data) return false;
  const pondById = new Map((farm.data.ponds || []).map((pond) => [pond.id, pond]));
  let changed = false;
  for (const record of farm.data.feed || []) {
    const nextDay = cultureDayForPond(pondById.get(record.pondId), record.date);
    if (record.day !== nextDay) {
      record.day = nextDay;
      changed = true;
    }
  }
  return changed;
}

function syncLibraryFeedDays(library) {
  let changed = false;
  for (const farm of library?.farms || []) {
    if (syncFarmFeedDays(farm)) changed = true;
  }
  return changed;
}

function pruneAgentHistoryEntries(entries, nowMs = Date.now()) {
  if (!Array.isArray(entries)) return [];
  const cutoff = nowMs - AGENT_HISTORY_RETENTION_MS;
  return entries
    .filter((entry) => (
      entry
      && typeof entry === 'object'
      && !Array.isArray(entry)
      && (entry.role === 'user' || entry.role === 'assistant')
      && typeof entry.text === 'string'
      && typeof entry.createdAt === 'number'
      && Number.isFinite(entry.createdAt)
      && entry.createdAt >= cutoff
    ))
    .slice(-AGENT_HISTORY_LIMIT);
}

function backupNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function backupDate(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return isValidDateString(text) ? text : null;
}

function backupCultureMode(value) {
  return validCultureMode(value);
}

function backupPondDensities(item) {
  const rawMode = backupCultureMode(item.cultureMode);
  const oldStocking = backupNumber(item.stockingDensity);
  const oldWhite = backupNumber(item.whiteDensity);
  const oldMacro = backupNumber(item.macroDensity);
  if (item.densityScope === 'pond') {
    return {
      cultureMode: rawMode,
      stockingDensity: oldStocking,
      whiteDensity: oldWhite,
      macroDensity: oldMacro,
    };
  }
  const area = backupNumber(item.areaMu);
  const whiteCount = backupNumber(item.whiteShrimpWan);
  const macroCount = backupNumber(item.macroShrimpWan);
  const mode = rawMode || inferCultureMode({ whiteShrimpWan: whiteCount, macroShrimpWan: macroCount });
  if (mode === 'polyculture') {
    return {
      cultureMode: mode,
      stockingDensity: null,
      whiteDensity: whiteCount !== null
        ? whiteCount
        : (oldWhite !== null && area !== null ? roundTo(oldWhite * area, 2) : oldWhite),
      macroDensity: macroCount !== null
        ? macroCount
        : (oldMacro !== null && area !== null ? roundTo(oldMacro * area, 2) : oldMacro),
    };
  }
  const count = mode === 'white' ? whiteCount : mode === 'macro' ? macroCount : null;
  const oldDensity = mode === 'macro'
    ? (oldStocking !== null ? oldStocking : oldMacro)
    : (oldStocking !== null ? oldStocking : oldWhite);
  return {
    cultureMode: mode,
    stockingDensity: count !== null
      ? count
      : (oldDensity !== null && area !== null ? roundTo(oldDensity * area, 2) : oldDensity),
    whiteDensity: null,
    macroDensity: null,
  };
}

function backupText(value, maxLength = 4000) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text) return null;
  return text.length > maxLength ? text.slice(0, maxLength) : text;
}

function countsOf(workspace) {
  return {
    ponds: workspace.data.ponds.length,
    feed: workspace.data.feed.length,
    water: workspace.data.water.length,
  };
}

function zeroCounts() {
  return { ponds: 0, feed: 0, water: 0 };
}

function readJsonCandidate(raw) {
  let text;
  if (typeof raw === 'string') text = raw;
  else if (Buffer.isBuffer(raw)) text = raw.toString('utf8');
  else if (raw instanceof Uint8Array) text = Buffer.from(raw).toString('utf8');
  else return null;
  text = text.replace(/^\uFEFF/, '').trim();
  if (!text.startsWith('{')) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Turn an exported workspace JSON back into the normalized shape used by imports.
 * This makes the panel's "Export JSON" artifact a real backup that can be restored.
 */
function workspaceBackupToParsed(backup, { fileName }) {
  if (!isObject(backup.data)
    || !Array.isArray(backup.data.ponds)
    || !Array.isArray(backup.data.feed)
    || !Array.isArray(backup.data.water)) {
    throw new UserError('工作区 JSON 备份格式不正确：缺少 data.ponds / data.feed / data.water');
  }
  const rawPonds = backup.data.ponds;
  const rawFeed = backup.data.feed;
  const rawWater = backup.data.water;
  const ponds = [];
  const pondNameById = new Map();
  const usedNames = new Set();
  let skippedPonds = 0;
  for (const item of rawPonds) {
    if (!isObject(item)
      || typeof item.id !== 'string'
      || !item.id.trim()
      || typeof item.name !== 'string'
      || !item.name.trim()) {
      skippedPonds += 1;
      continue;
    }
    const name = String(item.name).replace(/\s+/g, ' ').trim();
    const nameKey = normalizeKey(name);
    if (!name || usedNames.has(nameKey) || pondNameById.has(item.id.trim())) {
      skippedPonds += 1;
      continue;
    }
    usedNames.add(nameKey);
    pondNameById.set(item.id.trim(), name);
    const density = backupPondDensities(item);
    ponds.push({
      sourceId: item.id.trim(),
      name,
      areaMu: backupNumber(item.areaMu),
      stockingDate: backupDate(item.stockingDate),
      cultureMode: density.cultureMode,
      stockingDensity: density.stockingDensity,
      harvestDate: backupDate(item.harvestDate),
      whiteDensity: density.whiteDensity,
      macroDensity: density.macroDensity,
      whiteOutputJin: backupNumber(item.whiteOutputJin),
      whiteFeedUsedJin: backupNumber(item.whiteFeedUsedJin),
      macroOutputJin: backupNumber(item.macroOutputJin),
      macroFeedUsedJin: backupNumber(item.macroFeedUsedJin),
      whiteShrimpWan: backupNumber(item.whiteShrimpWan),
      macroShrimpWan: backupNumber(item.macroShrimpWan),
      harvestWhiteDate: backupDate(item.harvestWhiteDate),
      harvestMacroDate: backupDate(item.harvestMacroDate),
      outputJin: backupNumber(item.outputJin),
      feedUsedJin: backupNumber(item.feedUsedJin),
      activeCycle: isObject(item.activeCycle) ? clone(item.activeCycle) : null,
      archivedCycles: Array.isArray(item.archivedCycles) ? clone(item.archivedCycles) : [],
    });
  }

  const feed = [];
  let skippedFeed = 0;
  for (const item of rawFeed) {
    if (!isObject(item)) {
      skippedFeed += 1;
      continue;
    }
    const pondName = pondNameById.get(typeof item.pondId === 'string' ? item.pondId.trim() : '');
    const date = backupDate(item.date);
    if (!pondName || !date) {
      skippedFeed += 1;
      continue;
    }
    const meals = Array.isArray(item.meals)
      ? [0, 1, 2, 3].map((index) => backupNumber(item.meals[index]))
      : [null, null, null, null];
    const mealSum = meals.reduce((total, value) => total + (value === null ? 0 : value), 0);
    const totalJin = backupNumber(item.totalJin);
    const brands = {};
    if (isObject(item.brands)) {
      for (const [name, amount] of Object.entries(item.brands)) {
        const cleanName = backupText(name, 80);
        const cleanAmount = backupNumber(amount);
        if (cleanName && cleanAmount !== null && cleanAmount > 0) brands[cleanName] = cleanAmount;
      }
    }
    feed.push({
      sourceId: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : null,
      pondName,
      date,
      day: typeof item.day === 'number' && Number.isFinite(item.day) && item.day >= 0 ? Math.round(item.day) : null,
      meals,
      totalJin: roundTo(totalJin === null ? mealSum : totalJin, 2),
      operation: backupText(item.operation),
      note: backupText(item.note),
      brands,
    });
  }

  const water = [];
  let skippedWater = 0;
  for (const item of rawWater) {
    if (!isObject(item)) {
      skippedWater += 1;
      continue;
    }
    const pondName = pondNameById.get(typeof item.pondId === 'string' ? item.pondId.trim() : '');
    const date = backupDate(item.date);
    const metrics = {
      ph: backupNumber(item.ph),
      ammonia: backupNumber(item.ammonia),
      nitrite: backupNumber(item.nitrite),
      alkalinity: backupNumber(item.alkalinity),
      hardness: backupNumber(item.hardness),
      calcium: backupNumber(item.calcium),
      magnesium: backupNumber(item.magnesium),
    };
    if (!pondName || !date || Object.values(metrics).every((value) => value === null)) {
      skippedWater += 1;
      continue;
    }
    water.push({
      sourceId: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : null,
      pondName,
      date,
      time: normalizeTime(item.time),
      ...metrics,
    });
  }

  ponds.sort((a, b) => comparePondNames(a.name, b.name));
  const finalPondOrder = new Map(ponds.map((pond, index) => [pond.name, index]));
  feed.sort((a, b) => {
    const byPond = (finalPondOrder.get(a.pondName) ?? 9999) - (finalPondOrder.get(b.pondName) ?? 9999);
    return byPond || a.date.localeCompare(b.date);
  });
  water.sort((a, b) => {
    const byPond = (finalPondOrder.get(a.pondName) ?? 9999) - (finalPondOrder.get(b.pondName) ?? 9999);
    return byPond || a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '');
  });
  const dates = [...feed.map((row) => row.date), ...water.map((row) => row.date)].filter(Boolean).sort();
  const rawTables = null;
  const rawRecordCount = rawPonds.length + rawFeed.length + rawWater.length;
  const stats = {
    sourceFormat: 'workspace',
    rawTables,
    rawRecords: rawRecordCount,
    feedTables: null,
    waterTables: null,
    pondTables: null,
    unknownTables: 0,
    rawFeedRecords: rawFeed.length,
    rawWaterRecords: rawWater.length,
    rawPondRecords: rawPonds.length,
    importedFeed: feed.length,
    importedWater: water.length,
    importedPonds: ponds.length,
    skippedFeed,
    skippedWater,
    skippedPonds,
    dateStart: dates[0] ?? null,
    dateEnd: dates[dates.length - 1] ?? null,
    tableNames: [],
  };
  const cleanFileName = typeof fileName === 'string' ? fileName.trim() : '';
  const baseName =
    (isObject(backup.source) && typeof backup.source.baseName === 'string' && backup.source.baseName.trim())
      ? backup.source.baseName.trim()
      : cleanFileName.replace(/\.(base|json)$/i, '') || '工作区备份';
  return {
    meta: {
      baseName,
      fileName: cleanFileName || null,
      timezone: (isObject(backup.source) && typeof backup.source.timezone === 'string' && backup.source.timezone) || 'Asia/Shanghai',
      tableCount: null,
      rawRecordCount,
    },
    ponds,
    feed,
    water,
    stats,
  };
}

/** Accept .base exports and workspace JSON backups through the same import path. */
function parseImportPayload(raw, { fileName }) {
  const tabularFormat = tabularFileFormat(fileName);
  if (tabularFormat) {
    const { backup, stats } = parseTabularFile(raw, { fileName });
    const parsed = workspaceBackupToParsed(backup, { fileName });
    parsed.stats = { ...parsed.stats, ...stats };
    return parsed;
  }
  const candidate = readJsonCandidate(raw);
  if (candidate && typeof candidate === 'object' && isObject(candidate.data)
    && (candidate.schemaVersion === 1
      || candidate.schemaVersion === 2
      || 'ponds' in candidate.data
      || 'feed' in candidate.data
      || 'water' in candidate.data)) {
    return workspaceBackupToParsed(candidate, { fileName });
  }
  const parsed = parseBaseFile(raw, { fileName });
  parsed.stats.sourceFormat = 'base';
  return parsed;
}

function validateLegacyWorkspace(workspace) {
  if (!isObject(workspace) || workspace.schemaVersion !== 1) {
    throw new Error('legacy workspace schemaVersion is not supported');
  }
  if (!isObject(workspace.data)) throw new Error('workspace.data is missing');
  if (!Array.isArray(workspace.data.ponds) || !Array.isArray(workspace.data.feed) || !Array.isArray(workspace.data.water)) {
    throw new Error('workspace data arrays are missing');
  }
  return workspace;
}

function normalizeSource(source, fallbackBaseName = null) {
  const value = isObject(source) ? source : {};
  return {
    fileName: typeof value.fileName === 'string' && value.fileName ? value.fileName : null,
    baseName:
      typeof value.baseName === 'string' && value.baseName.trim()
        ? value.baseName.trim()
        : (fallbackBaseName || null),
    importedAt: typeof value.importedAt === 'string' ? value.importedAt : null,
    mode: typeof value.mode === 'string' ? value.mode : null,
    importStats: isObject(value.importStats) ? value.importStats : null,
    tableNames: Array.isArray(value.tableNames) ? value.tableNames : [],
    lastImport: isObject(value.lastImport) ? value.lastImport : null,
  };
}

function emptyLibrary() {
  return { schemaVersion: 2, farms: [] };
}

function newEmptyFarm({ name, location = null, note = null, now = nowIso() }) {
  const cleanName = String(name).trim();
  return {
    id: `farm_${randomUUID()}`,
    name: cleanName,
    location: location || null,
    note: note || null,
    createdAt: now,
    updatedAt: now,
    source: normalizeSource(null, cleanName),
    data: { ponds: [], feed: [], water: [] },
  };
}

function validateFarm(farm) {
  if (!isObject(farm) || typeof farm.id !== 'string' || !farm.id.trim()
    || typeof farm.name !== 'string' || !farm.name.trim()) {
    throw new Error('farm record is invalid');
  }
  if (!isObject(farm.data)
    || !Array.isArray(farm.data.ponds)
    || !Array.isArray(farm.data.feed)
    || !Array.isArray(farm.data.water)) {
    throw new Error('farm data arrays are missing');
  }
  farm.id = farm.id.trim();
  farm.name = farm.name.trim();
  farm.location = typeof farm.location === 'string' && farm.location.trim() ? farm.location.trim() : null;
  farm.note = typeof farm.note === 'string' && farm.note.trim() ? farm.note.trim() : null;
  farm.source = normalizeSource(farm.source, farm.name);
  farm.createdAt = typeof farm.createdAt === 'string' ? farm.createdAt : nowIso();
  farm.updatedAt = typeof farm.updatedAt === 'string' ? farm.updatedAt : farm.createdAt;
  return farm;
}

function validateLibrary(library) {
  if (!isObject(library) || library.schemaVersion !== 2 || !Array.isArray(library.farms)) {
    throw new Error('library schemaVersion is not supported');
  }
  for (const farm of library.farms) validateFarm(farm);
  return library;
}

function legacyWorkspaceToFarm(workspace, now = nowIso()) {
  const source = normalizeSource(workspace.source, '默认养殖场');
  const name = source.baseName || '默认养殖场';
  return {
    id: `farm_${randomUUID()}`,
    name,
    location: null,
    note: null,
    createdAt: now,
    updatedAt: now,
    source: normalizeSource(source, name),
    data: workspace.data,
  };
}

function decorateImportStats(parsed) {
  return {
    ...parsed.stats,
    importedAt: nowIso(),
  };
}

function feedKey(pondId, date) {
  return `${pondId}|${date}`;
}

function waterKey(pondId, date, time) {
  return `${pondId}|${date}|${normalizeTime(time) || ''}`;
}

function makeImportedId(prefix, sourceId, usedIds) {
  const raw = sourceId || randomUUID();
  let candidate = String(raw).startsWith(`${prefix}_`) ? String(raw) : `${prefix}_${raw}`;
  while (usedIds.has(candidate)) candidate = `${prefix}_${randomUUID()}`;
  return candidate;
}

function newPondRecord(parsedPond, id, now) {
  const record = {
    id,
    name: parsedPond.name,
    areaMu: parsedPond.areaMu ?? null,
    stockingDate: parsedPond.stockingDate ?? null,
    cultureMode: validCultureMode(parsedPond.cultureMode),
    stockingDensity: parsedPond.stockingDensity ?? null,
    harvestDate: parsedPond.harvestDate ?? null,
    whiteDensity: parsedPond.whiteDensity ?? null,
    macroDensity: parsedPond.macroDensity ?? null,
    whiteOutputJin: parsedPond.whiteOutputJin ?? null,
    whiteFeedUsedJin: parsedPond.whiteFeedUsedJin ?? null,
    macroOutputJin: parsedPond.macroOutputJin ?? null,
    macroFeedUsedJin: parsedPond.macroFeedUsedJin ?? null,
    whiteShrimpWan: parsedPond.whiteShrimpWan ?? null,
    macroShrimpWan: parsedPond.macroShrimpWan ?? null,
    harvestWhiteDate: parsedPond.harvestWhiteDate ?? null,
    harvestMacroDate: parsedPond.harvestMacroDate ?? null,
    outputJin: parsedPond.outputJin ?? null,
    feedUsedJin: parsedPond.feedUsedJin ?? null,
    activeCycle: isObject(parsedPond.activeCycle) ? clone(parsedPond.activeCycle) : defaultActiveCycle(),
    archivedCycles: Array.isArray(parsedPond.archivedCycles) ? clone(parsedPond.archivedCycles) : [],
    createdAt: now,
    updatedAt: now,
  };
  ensurePondCycles(record);
  normalizePondCulture(record);
  return record;
}

function newFeedRecord(parsedFeed, id, pondId, now) {
  return {
    id,
    pondId,
    date: parsedFeed.date,
    day: parsedFeed.day ?? null,
    meals: Array.isArray(parsedFeed.meals) ? [...parsedFeed.meals] : [null, null, null, null],
    totalJin: parsedFeed.totalJin ?? 0,
    operation: parsedFeed.operation ?? null,
    note: parsedFeed.note ?? null,
    brands: isObject(parsedFeed.brands) ? { ...parsedFeed.brands } : {},
    createdAt: now,
    updatedAt: now,
  };
}

function newWaterRecord(parsedWater, id, pondId, now) {
  return {
    id,
    pondId,
    date: parsedWater.date,
    time: normalizeTime(parsedWater.time),
    ph: parsedWater.ph ?? null,
    ammonia: parsedWater.ammonia ?? null,
    nitrite: parsedWater.nitrite ?? null,
    alkalinity: parsedWater.alkalinity ?? null,
    hardness: parsedWater.hardness ?? null,
    calcium: parsedWater.calcium ?? null,
    magnesium: parsedWater.magnesium ?? null,
    createdAt: now,
    updatedAt: now,
  };
}

export class PondDataService {
  constructor(options = {}) {
    this.dataDir = resolveDataDir(options.dataDir);
    this.filePath = join(this.dataDir, 'workspace.json');
    this.seedPath = options.seedPath || DEFAULT_SEED_PATH;
    this.library = null;
    this._loaded = null;
    this._queue = Promise.resolve();
    // File stamp (mtime + size) of the workspace.json this instance last read or wrote.
    // The pond-agent plugin shares the same file, so external edits must be picked up.
    this._fileStamp = null;
  }

  async _stampOf() {
    try {
      const info = await stat(this.filePath);
      return `${info.mtimeMs}:${info.size}`;
    } catch {
      return null;
    }
  }

  async ensure() {
    if (!this._loaded) {
      this._loaded = (async () => {
        try {
          return await this._load();
        } catch (error) {
          this._loaded = null;
          throw error;
        } finally {
          this._fileStamp = await this._stampOf();
        }
      })();
      return this._loaded;
    }
    await this._loaded;
    const stamp = await this._stampOf();
    if (stamp !== null && stamp !== this._fileStamp) {
      const library = await this._load();
      this._fileStamp = await this._stampOf();
      return library;
    }
    return this._loaded;
  }

  async _load() {
    await mkdir(this.dataDir, { recursive: true });
    if (existsSync(this.filePath)) {
      let loadError = null;
      let migrated = false;
      let pondModesMigrated = false;
      let feedDaysMigrated = false;
      let cyclesMigrated = false;
      try {
        const raw = await readFile(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (isObject(parsed) && parsed.schemaVersion === 2) {
          this.library = validateLibrary(parsed);
          pondModesMigrated = migrateLibraryPondModes(this.library);
          feedDaysMigrated = syncLibraryFeedDays(this.library);
          cyclesMigrated = migrateLibraryPondCycles(this.library);
        } else {
          validateLegacyWorkspace(parsed);
          this.library = {
            schemaVersion: 2,
            farms: [legacyWorkspaceToFarm(parsed)],
          };
          migrateLibraryPondModes(this.library);
          syncLibraryFeedDays(this.library);
          migrateLibraryPondCycles(this.library);
          migrated = true;
        }
      } catch (error) {
        loadError = error;
      }
      if (loadError) {
        const backup = join(this.dataDir, `workspace.corrupt-${Date.now()}.json`);
        try {
          await rename(this.filePath, backup);
          console.warn(`[pond-data] invalid workspace data moved to ${backup}: ${asErrorMessage(loadError)}`);
        } catch {
          // If the corrupt file cannot be moved, reseeding overwrites it below.
        }
      } else if (migrated) {
        // Keep the v1 file next to the new library so a failed migration can be undone.
        try {
          await copyFile(this.filePath, join(this.dataDir, `workspace.v1-backup-${Date.now()}.json`));
        } catch (error) {
          console.warn(`[pond-data] could not back up the legacy workspace: ${asErrorMessage(error)}`);
        }
        await this._write(this.library);
        return this.library;
      } else if (pondModesMigrated) {
        try {
          await copyFile(this.filePath, join(this.dataDir, `workspace.pondmode-backup-${Date.now()}.json`));
        } catch (error) {
          console.warn(`[pond-data] could not back up the workspace before pond mode migration: ${asErrorMessage(error)}`);
        }
        await this._write(this.library);
        return this.library;
      } else if (feedDaysMigrated) {
        try {
          await copyFile(this.filePath, join(this.dataDir, `workspace.feedday-backup-${Date.now()}.json`));
        } catch (error) {
          console.warn(`[pond-data] could not back up the workspace before feed day migration: ${asErrorMessage(error)}`);
        }
        await this._write(this.library);
        return this.library;
      } else if (cyclesMigrated) {
        try {
          await copyFile(this.filePath, join(this.dataDir, `workspace.cycle-backup-${Date.now()}.json`));
        } catch (error) {
          console.warn(`[pond-data] could not back up the workspace before cycle migration: ${asErrorMessage(error)}`);
        }
        await this._write(this.library);
        return this.library;
      } else {
        return this.library;
      }
    }
    this.library = await this._buildSeedLibrary();
    await this._write(this.library);
    return this.library;
  }

  async _buildSeedLibrary() {
    if (!existsSync(this.seedPath)) return emptyLibrary();
    const raw = await readFile(this.seedPath, 'utf8');
    const parsed = parseBaseFile(raw, { fileName: basename(this.seedPath) });
    parsed.stats.sourceFormat = 'base';
    const now = nowIso();
    const farm = newEmptyFarm({
      name: parsed.meta.baseName || '示例养殖场',
      now,
    });
    this._replaceFromParsed(farm, parsed, {
      fileName: basename(this.seedPath),
      mode: 'seed',
      now,
    });
    syncFarmFeedDays(farm);
    return { schemaVersion: 2, farms: [farm] };
  }

  async _write(library) {
    await mkdir(this.dataDir, { recursive: true });
    const tempPath = join(this.dataDir, `workspace.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`);
    const text = `${JSON.stringify(library, null, 2)}\n`;
    try {
      await writeFile(tempPath, text, 'utf8');
      try {
        await rename(tempPath, this.filePath);
      } catch (error) {
        if (['EPERM', 'EEXIST', 'EACCES'].includes(error?.code)) {
          await rm(this.filePath, { force: true });
          await rename(tempPath, this.filePath);
        } else {
          throw error;
        }
      }
    } finally {
      await rm(tempPath, { force: true }).catch(() => {});
    }
    this._fileStamp = await this._stampOf();
  }

  _serialize(task) {
    const next = this._queue.then(task, task);
    this._queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  _findFarm(library, farmId) {
    const id = typeof farmId === 'string' ? farmId.trim() : '';
    if (!id) return null;
    return library.farms.find((farm) => farm.id === id) || null;
  }

  _resolveFarm(library, { farmId, farmName } = {}) {
    const requestedId = typeof farmId === 'string' ? farmId.trim() : '';
    if (requestedId) {
      const found = this._findFarm(library, requestedId);
      if (!found) throw new UserError('没有找到该养殖场');
      return found;
    }
    if (typeof farmName === 'string' && farmName.trim()) {
      const key = normalizeKey(farmName);
      const found = library.farms.find((farm) => normalizeKey(farm.name) === key);
      if (!found) throw new UserError(`没有找到养殖场「${farmName.trim()}」`);
      return found;
    }
    if (library.farms.length === 0) throw new UserError('还没有养殖场，请先新增养殖场');
    if (library.farms.length === 1) return library.farms[0];
    throw new UserError('请先指定养殖场（farmId 或 farmName）');
  }

  async resolveFarmId({ farmId, farmName } = {}) {
    await this.ensure();
    return this._resolveFarm(this.library, { farmId, farmName }).id;
  }

  async _mutateLibrary(mutator) {
    await this.ensure();
    return this._serialize(async () => {
      const draft = clone(this.library);
      const result = await mutator(draft);
      for (const farm of draft.farms) this._normalizeOrder(farm);
      await this._write(draft);
      this.library = draft;
      return result;
    });
  }

  async _mutateFarm(farmId, mutator) {
    await this.ensure();
    return this._serialize(async () => {
      const draft = clone(this.library);
      const farm = this._findFarm(draft, farmId);
      if (!farm) throw new UserError('没有找到该养殖场');
      const result = await mutator(farm, draft);
      syncFarmFeedDays(farm);
      if (Array.isArray(farm.agentHistory)) {
        farm.agentHistory = pruneAgentHistoryEntries(farm.agentHistory);
      }
      this._normalizeOrder(farm);
      farm.updatedAt = nowIso();
      await this._write(draft);
      this.library = draft;
      return result;
    });
  }

  _normalizeOrder(farm) {
    for (const pond of farm?.data?.ponds || []) ensurePondCycles(pond);
    farm.data.ponds.sort((a, b) => comparePondNames(a.name, b.name));
    const pondOrder = new Map(farm.data.ponds.map((pond, index) => [pond.id, index]));
    farm.data.feed.sort((a, b) => {
      const byPond = (pondOrder.get(a.pondId) ?? 9999) - (pondOrder.get(b.pondId) ?? 9999);
      return byPond || compareDate(a.date, b.date);
    });
    farm.data.water.sort((a, b) => {
      const byPond = (pondOrder.get(a.pondId) ?? 9999) - (pondOrder.get(b.pondId) ?? 9999);
      return (
        byPond ||
        compareDate(a.date, b.date) ||
        String(a.time || '').localeCompare(String(b.time || ''))
      );
    });
  }

  _replaceFromParsed(farm, parsed, { fileName, mode, now }) {
    const data = { ponds: [], feed: [], water: [] };
    const usedIds = new Set();
    const pondIdByName = new Map();
    for (const parsedPond of parsed.ponds) {
      const id = makeImportedId('pond', parsedPond.sourceId, usedIds);
      usedIds.add(id);
      pondIdByName.set(parsedPond.name, id);
      data.ponds.push(newPondRecord(parsedPond, id, now));
    }
    for (const parsedFeed of parsed.feed) {
      const pondId = pondIdByName.get(parsedFeed.pondName);
      if (!pondId) continue;
      const id = makeImportedId('feed', parsedFeed.sourceId, usedIds);
      usedIds.add(id);
      data.feed.push(newFeedRecord(parsedFeed, id, pondId, now));
    }
    for (const parsedWater of parsed.water) {
      const pondId = pondIdByName.get(parsedWater.pondName);
      if (!pondId) continue;
      const id = makeImportedId('water', parsedWater.sourceId, usedIds);
      usedIds.add(id);
      data.water.push(newWaterRecord(parsedWater, id, pondId, now));
    }
    farm.data = data;
    farm.source = {
      fileName: fileName || parsed.meta.fileName || null,
      baseName: parsed.meta.baseName,
      importedAt: now,
      mode,
      importStats: decorateImportStats(parsed),
      tableNames: parsed.stats.tableNames || [],
      lastImport: {
        fileName: fileName || parsed.meta.fileName || null,
        baseName: parsed.meta.baseName,
        mode,
        at: now,
        added: {
          ponds: data.ponds.length,
          feed: data.feed.length,
          water: data.water.length,
        },
        updated: { ponds: 0, feed: 0, water: 0 },
        stats: parsed.stats,
      },
    };
    farm.updatedAt = now;
    this._normalizeOrder(farm);
    return farm;
  }

  _mergeFromParsed(farm, parsed, { fileName, now }) {
    const usedIds = new Set([
      ...farm.data.ponds.map((item) => item.id),
      ...farm.data.feed.map((item) => item.id),
      ...farm.data.water.map((item) => item.id),
    ]);
    const pondByName = new Map(farm.data.ponds.map((pond) => [normalizeKey(pond.name), pond]));
    const added = { ponds: 0, feed: 0, water: 0 };
    const updated = { ponds: 0, feed: 0, water: 0 };

    for (const parsedPond of parsed.ponds) {
      const existingPond = pondByName.get(normalizeKey(parsedPond.name));
      if (existingPond) {
        ensurePondCycles(existingPond);
        const parsedMode = validCultureMode(parsedPond.cultureMode);
        if (parsedMode) {
          existingPond.cultureMode = parsedMode;
          for (const field of [
            'areaMu',
            'stockingDate',
            'stockingDensity',
            'harvestDate',
            'whiteDensity',
            'macroDensity',
            'harvestWhiteDate',
            'harvestMacroDate',
            'whiteOutputJin',
            'whiteFeedUsedJin',
            'macroOutputJin',
            'macroFeedUsedJin',
            'whiteShrimpWan',
            'macroShrimpWan',
            'outputJin',
            'feedUsedJin',
          ]) {
            if (parsedPond[field] !== null && parsedPond[field] !== undefined) {
              existingPond[field] = parsedPond[field];
            }
          }
          if (parsedMode === 'polyculture') {
            if (parsedPond.whiteOutputJin == null && parsedPond.macroOutputJin == null && parsedPond.outputJin != null) {
              existingPond.whiteOutputJin = null;
              existingPond.macroOutputJin = null;
            }
            if (parsedPond.whiteFeedUsedJin == null && parsedPond.macroFeedUsedJin == null && parsedPond.feedUsedJin != null) {
              existingPond.whiteFeedUsedJin = null;
              existingPond.macroFeedUsedJin = null;
            }
          }
        } else {
          for (const field of [
            'areaMu',
            'stockingDate',
            'whiteShrimpWan',
            'macroShrimpWan',
            'harvestWhiteDate',
            'harvestMacroDate',
            'outputJin',
            'feedUsedJin',
          ]) {
            if (parsedPond[field] !== null && parsedPond[field] !== undefined) {
              existingPond[field] = parsedPond[field];
            }
          }
          const targetMode = validCultureMode(existingPond.cultureMode) || inferCultureMode(parsedPond);
          existingPond.cultureMode = targetMode;
          if (targetMode === 'polyculture') {
            if (parsedPond.whiteShrimpWan != null) {
              existingPond.whiteDensity = parsedPond.whiteShrimpWan;
            }
            if (parsedPond.macroShrimpWan != null) {
              existingPond.macroDensity = parsedPond.macroShrimpWan;
            }
            if (parsedPond.outputJin != null) {
              existingPond.whiteOutputJin = null;
              existingPond.macroOutputJin = null;
            }
            if (parsedPond.feedUsedJin != null) {
              existingPond.whiteFeedUsedJin = null;
              existingPond.macroFeedUsedJin = null;
            }
          } else {
            const isWhite = targetMode === 'white';
            const legacyCount = isWhite ? parsedPond.whiteShrimpWan : parsedPond.macroShrimpWan;
            if (legacyCount != null) {
              existingPond.stockingDensity = legacyCount;
            }
            const harvest = isWhite ? parsedPond.harvestWhiteDate : parsedPond.harvestMacroDate;
            if (harvest != null) existingPond.harvestDate = harvest;
          }
        }
        normalizePondCulture(existingPond);
        if (Array.isArray(parsedPond.archivedCycles) && parsedPond.archivedCycles.length) {
          if (!Array.isArray(existingPond.archivedCycles)) existingPond.archivedCycles = [];
          const labelSet = new Set(
            [...existingPond.archivedCycles, existingPond.activeCycle]
              .filter((cycle) => isObject(cycle))
              .map((cycle) => `${cycle.year}|${cycle.season}`),
          );
          const idSet = new Set(existingPond.archivedCycles.map((cycle) => cycle?.id).filter(Boolean));
          for (const rawCycle of parsedPond.archivedCycles) {
            if (!isObject(rawCycle)) continue;
            const year = validCycleYear(rawCycle.year);
            const season = normalizeCycleSeason(rawCycle.season);
            if (year === null || !season) continue;
            const label = `${year}|${season}`;
            if (labelSet.has(label)) continue;
            const cycle = clone({ ...rawCycle, year, season });
            if (!cycle.id || idSet.has(cycle.id)) cycle.id = `cycle_${randomUUID()}`;
            labelSet.add(label);
            idSet.add(cycle.id);
            existingPond.archivedCycles.push(cycle);
          }
        }
        existingPond.updatedAt = now;
        updated.ponds += 1;
      } else {
        const id = makeImportedId('pond', parsedPond.sourceId, usedIds);
        usedIds.add(id);
        const pond = newPondRecord(parsedPond, id, now);
        farm.data.ponds.push(pond);
        pondByName.set(normalizeKey(parsedPond.name), pond);
        added.ponds += 1;
      }
    }

    const pondIdByName = new Map(farm.data.ponds.map((pond) => [normalizeKey(pond.name), pond.id]));
    const feedByKey = new Map(farm.data.feed.map((record) => [feedKey(record.pondId, record.date), record]));
    for (const parsedFeed of parsed.feed) {
      const pondId = pondIdByName.get(normalizeKey(parsedFeed.pondName));
      if (!pondId) continue;
      const existingFeed = feedByKey.get(feedKey(pondId, parsedFeed.date));
      if (existingFeed) {
        const parsedMeals = Array.isArray(parsedFeed.meals) ? [...parsedFeed.meals] : [null, null, null, null];
        const previousMeals = Array.isArray(existingFeed.meals) ? existingFeed.meals : [null, null, null, null];
        // Merge each meal slot independently so a file with only one meal filled
        // in does not wipe the other meals that were already recorded.
        const mergedMeals = [0, 1, 2, 3].map((index) => {
          const incoming = parsedMeals[index];
          return incoming !== null && incoming !== undefined ? incoming : (previousMeals[index] ?? null);
        });
        existingFeed.meals = mergedMeals;
        existingFeed.totalJin = roundTo(
          mergedMeals.reduce((total, value) => total + (value === null ? 0 : value), 0),
          2,
        );
        if (parsedFeed.day !== null && parsedFeed.day !== undefined) existingFeed.day = parsedFeed.day;
        if (parsedFeed.operation) existingFeed.operation = parsedFeed.operation;
        if (parsedFeed.note) existingFeed.note = parsedFeed.note;
        if (isObject(parsedFeed.brands) && Object.keys(parsedFeed.brands).length > 0) {
          existingFeed.brands = { ...parsedFeed.brands };
        }
        existingFeed.updatedAt = now;
        updated.feed += 1;
      } else {
        const id = makeImportedId('feed', parsedFeed.sourceId, usedIds);
        usedIds.add(id);
        const record = newFeedRecord(parsedFeed, id, pondId, now);
        farm.data.feed.push(record);
        feedByKey.set(feedKey(pondId, parsedFeed.date), record);
        added.feed += 1;
      }
    }

    const waterByKey = new Map(
      farm.data.water.map((record) => [waterKey(record.pondId, record.date, record.time), record]),
    );
    for (const parsedWater of parsed.water) {
      const pondId = pondIdByName.get(normalizeKey(parsedWater.pondName));
      if (!pondId) continue;
      const key = waterKey(pondId, parsedWater.date, parsedWater.time);
      const existingWater = waterByKey.get(key);
      if (existingWater) {
        for (const field of ['ph', 'ammonia', 'nitrite', 'alkalinity', 'hardness', 'calcium', 'magnesium']) {
          if (parsedWater[field] !== null && parsedWater[field] !== undefined) {
            existingWater[field] = parsedWater[field];
          }
        }
        existingWater.updatedAt = now;
        updated.water += 1;
      } else {
        const id = makeImportedId('water', parsedWater.sourceId, usedIds);
        usedIds.add(id);
        const record = newWaterRecord(parsedWater, id, pondId, now);
        farm.data.water.push(record);
        waterByKey.set(key, record);
        added.water += 1;
      }
    }

    farm.source = {
      ...(farm.source || {}),
      fileName: fileName || parsed.meta.fileName || null,
      baseName: parsed.meta.baseName,
      importedAt: now,
      mode: 'merge',
      importStats: decorateImportStats(parsed),
      tableNames: parsed.stats.tableNames || [],
      lastImport: {
        fileName: fileName || parsed.meta.fileName || null,
        baseName: parsed.meta.baseName,
        mode: 'merge',
        at: now,
        added,
        updated,
        stats: parsed.stats,
      },
    };
    farm.updatedAt = now;
    this._normalizeOrder(farm);
    return { farm, import: { added, updated, stats: parsed.stats, mode: 'merge' } };
  }

  async getWorkspace(farmId, farmName) {
    await this.ensure();
    const farm = this._resolveFarm(this.library, { farmId, farmName });
    const copy = clone(farm);
    if (copy.agentHistory !== undefined) {
      copy.agentHistory = pruneAgentHistoryEntries(copy.agentHistory);
    }
    return copy;
  }

  async appendAgentHistory(farmId, entries) {
    const resolvedFarmId = await this.resolveFarmId({ farmId });
    return this._mutateFarm(resolvedFarmId, (farm) => {
      const previous = Array.isArray(farm.agentHistory) ? farm.agentHistory : [];
      const incoming = Array.isArray(entries) ? entries : [];
      const history = pruneAgentHistoryEntries([...previous, ...incoming]);
      farm.agentHistory = history;
      return { items: clone(history) };
    });
  }

  async listFarms() {
    await this.ensure();
    return clone(this.library.farms).map((farm) => {
      delete farm.agentHistory;
      return farm;
    });
  }

  async createFarm(input = {}) {
    if (!isObject(input)) throw new UserError('养殖场参数格式不正确');
    const now = nowIso();
    return this._mutateLibrary((draft) => {
      const name = requireName(input.name, '养殖场名称', 80);
      const duplicate = draft.farms.find((farm) => normalizeKey(farm.name) === normalizeKey(name));
      if (duplicate) throw new UserError(`养殖场「${name}」已存在`);
      const farm = newEmptyFarm({
        name,
        location: optionalText(input.location, '养殖场位置', 200) || null,
        note: optionalText(input.note, '养殖场备注', 2000) || null,
        now,
      });
      draft.farms.push(farm);
      return { farm: clone(farm) };
    });
  }

  async updateFarm(input = {}) {
    if (!isObject(input)) throw new UserError('养殖场参数格式不正确');
    const id = typeof input.id === 'string' ? input.id.trim() : '';
    if (!id) throw new UserError('缺少养殖场 ID');
    const now = nowIso();
    return this._mutateLibrary((draft) => {
      const farm = draft.farms.find((item) => item.id === id);
      if (!farm) throw new UserError('没有找到要修改的养殖场');
      const previousName = farm.name;
      const name = hasOwn(input, 'name') ? requireName(input.name, '养殖场名称', 80) : farm.name;
      const duplicate = draft.farms.find(
        (item) => item.id !== farm.id && normalizeKey(item.name) === normalizeKey(name),
      );
      if (duplicate) throw new UserError(`养殖场「${name}」已存在`);
      if (hasOwn(input, 'name')) {
        farm.name = name;
        if (!farm.source.fileName || farm.source.baseName === previousName) {
          farm.source.baseName = name;
        }
      }
      if (hasOwn(input, 'location')) {
        farm.location = optionalText(input.location, '养殖场位置', 200) || null;
      }
      if (hasOwn(input, 'note')) {
        farm.note = optionalText(input.note, '养殖场备注', 2000) || null;
      }
      farm.updatedAt = now;
      return { farm: clone(farm) };
    });
  }

  async deleteFarm(id) {
    const farmId = typeof id === 'string' ? id.trim() : '';
    if (!farmId) throw new UserError('缺少养殖场 ID');
    return this._mutateLibrary((draft) => {
      const index = draft.farms.findIndex((farm) => farm.id === farmId);
      if (index < 0) throw new UserError('没有找到要删除的养殖场');
      const [removed] = draft.farms.splice(index, 1);
      return {
        deleted: true,
        item: {
          id: removed.id,
          name: removed.name,
          location: removed.location,
          note: removed.note,
        },
        deletedPonds: removed.data.ponds.length,
        deletedFeed: removed.data.feed.length,
        deletedWater: removed.data.water.length,
      };
    });
  }

  _parseImport(raw, fileName) {
    if (typeof raw !== 'string' && !Buffer.isBuffer(raw) && !(raw instanceof Uint8Array)) {
      throw new UserError('缺少导入文件内容');
    }
    const parsed = parseImportPayload(raw, { fileName });
    if (parsed.ponds.length === 0 && parsed.feed.length === 0 && parsed.water.length === 0) {
      throw new UserError('导入文件中没有可用的塘口、投喂或水质记录');
    }
    return parsed;
  }

  async previewImport({ raw, fileName = 'import.base', mode = 'merge', farmId, farmName }) {
    if (mode !== 'replace' && mode !== 'merge') throw new UserError('导入方式必须是 replace 或 merge');
    const parsed = this._parseImport(raw, fileName);
    await this.ensure();
    return this._serialize(async () => {
      const farm = this._resolveFarm(this.library, { farmId, farmName });
      const current = countsOf(farm);
      const now = nowIso();
      if (mode === 'replace') {
        const draftFarm = clone(farm);
        this._replaceFromParsed(draftFarm, parsed, { fileName, mode: 'replace', now });
        const next = countsOf(draftFarm);
        return {
          mode,
          current,
          added: next,
          updated: zeroCounts(),
          next,
          stats: parsed.stats,
        };
      }
      const merged = this._mergeFromParsed(clone(farm), parsed, { fileName, now });
      return {
        mode,
        current,
        added: merged.import.added,
        updated: merged.import.updated,
        next: countsOf(merged.farm),
        stats: parsed.stats,
      };
    });
  }

  async importBase({ raw, fileName = 'import.base', mode = 'merge', farmId, farmName }) {
    if (mode !== 'replace' && mode !== 'merge') throw new UserError('导入方式必须是 replace 或 merge');
    const parsed = this._parseImport(raw, fileName);
    const resolvedFarmId = await this.resolveFarmId({ farmId, farmName });
    const now = nowIso();
    return this._mutateFarm(resolvedFarmId, (farm) => {
      if (mode === 'replace') {
        this._replaceFromParsed(farm, parsed, { fileName, mode: 'replace', now });
        return {
          import: {
            mode: 'replace',
            added: countsOf(farm),
            updated: zeroCounts(),
            stats: parsed.stats,
          },
        };
      }
      const merged = this._mergeFromParsed(farm, parsed, { fileName, now });
      return { import: merged.import };
    });
  }

  async resetToSeed(farmId, farmName) {
    if (!existsSync(this.seedPath)) throw new UserError('找不到内置示例数据文件 seed.base');
    const raw = await readFile(this.seedPath, 'utf8');
    const fileName = basename(this.seedPath);
    const parsed = parseBaseFile(raw, { fileName });
    parsed.stats.sourceFormat = 'base';
    const resolvedFarmId = await this.resolveFarmId({ farmId, farmName });
    const now = nowIso();
    return this._mutateFarm(resolvedFarmId, (farm) => {
      this._replaceFromParsed(farm, parsed, { fileName, mode: 'seed', now });
      return {
        import: {
          mode: 'seed',
          added: countsOf(farm),
          updated: zeroCounts(),
          stats: parsed.stats,
        },
      };
    });
  }

  async savePond(input = {}, farmId) {
    if (!isObject(input)) throw new UserError('塘口参数格式不正确');
    const resolvedFarmId = farmId || await this.resolveFarmId({});
    const now = nowIso();
    return this._mutateFarm(resolvedFarmId, (farm) => {
      const data = farm.data;
      const id = input.id ? String(input.id) : null;
      const existing = id ? data.ponds.find((pond) => pond.id === id) : null;
      if (id && !existing) throw new UserError('没有找到要修改的塘口');
      if (existing) ensurePondCycles(existing);
      const name = requireName(hasOwn(input, 'name') ? input.name : existing?.name, '塘口名称');
      const duplicate = data.ponds.find(
        (pond) => pond.id !== existing?.id && normalizeKey(pond.name) === normalizeKey(name),
      );
      if (duplicate) throw new UserError(`塘口「${name}」已存在`);
      const areaMu = requireNumber(
        hasOwn(input, 'areaMu') ? input.areaMu : existing?.areaMu,
        '面积',
        { min: 0, max: 100000 },
      );
      const stockingDate = requireDate(
        hasOwn(input, 'stockingDate') ? input.stockingDate : existing?.stockingDate,
        '放苗日期',
        { required: false },
      );
      let mode = validCultureMode(input.cultureMode);
      if (!mode) {
        if (existing) {
          mode = validCultureMode(existing.cultureMode) || inferCultureMode(existing);
        } else {
          mode = inferCultureMode({
            whiteShrimpWan: hasOwn(input, 'whiteShrimpWan') ? numberOrNull(input.whiteShrimpWan) : null,
            macroShrimpWan: hasOwn(input, 'macroShrimpWan') ? numberOrNull(input.macroShrimpWan) : null,
          });
        }
      }
      const densityValue = (inputKey, legacyKey, densityLabel, countLabel) => {
        if (hasOwn(input, inputKey)) {
          return requireNumber(input[inputKey], densityLabel, { min: 0, max: 10000 });
        }
        if (legacyKey && hasOwn(input, legacyKey)) {
          return requireNumber(input[legacyKey], countLabel, { min: 0, max: 10000 });
        }
        if (existing && Number.isFinite(existing[inputKey])) return existing[inputKey];
        if (existing && legacyKey) {
          const legacyCount = legacyKey === 'whiteShrimpWan' ? existing.whiteShrimpWan : existing.macroShrimpWan;
          if (Number.isFinite(legacyCount)) return legacyCount;
        }
        return null;
      };
      const record = {
        id: existing?.id || `pond_${randomUUID()}`,
        name,
        areaMu,
        stockingDate,
        cultureMode: mode,
        densityScope: 'pond',
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      if (mode === 'polyculture') {
        const whiteDensity = densityValue('whiteDensity', 'whiteShrimpWan', '白虾密度', '白虾数量');
        const macroDensity = densityValue('macroDensity', 'macroShrimpWan', '沼虾密度', '沼虾数量');
        const harvestWhiteDate = requireDate(
          hasOwn(input, 'harvestWhiteDate')
            ? input.harvestWhiteDate
            : existing?.harvestWhiteDate ?? existing?.harvestDate ?? null,
          '抓白虾日期',
          { required: false },
        );
        const harvestMacroDate = requireDate(
          hasOwn(input, 'harvestMacroDate')
            ? input.harvestMacroDate
            : existing?.harvestMacroDate ?? existing?.harvestDate ?? null,
          '抓沼虾日期',
          { required: false },
        );
        const pickSpeciesNumber = (key, label) => requireNumber(
          hasOwn(input, key) ? input[key] : existing?.[key] ?? null,
          label,
          { min: 0, max: 1e8 },
        );
        const whiteOutputJin = pickSpeciesNumber('whiteOutputJin', '白虾产量');
        const whiteFeedUsedJin = pickSpeciesNumber('whiteFeedUsedJin', '白虾投料量');
        const macroOutputJin = pickSpeciesNumber('macroOutputJin', '沼虾产量');
        const macroFeedUsedJin = pickSpeciesNumber('macroFeedUsedJin', '沼虾投料量');
        const outputs = [whiteOutputJin, macroOutputJin].filter(Number.isFinite);
        const feeds = [whiteFeedUsedJin, macroFeedUsedJin].filter(Number.isFinite);
        const speciesOutputTouched = hasOwn(input, 'whiteOutputJin') || hasOwn(input, 'macroOutputJin');
        const speciesFeedTouched = hasOwn(input, 'whiteFeedUsedJin') || hasOwn(input, 'macroFeedUsedJin');
        const aggregate = (values, touched, inputKey, label, existingValue) => {
          if (values.length) return roundTo(values.reduce((total, value) => total + value, 0), 2);
          if (hasOwn(input, inputKey)) {
            return requireNumber(input[inputKey], label, { min: 0, max: 1e8 });
          }
          if (touched) return null;
          return numberOrNull(existingValue);
        };
        Object.assign(record, {
          stockingDensity: null,
          harvestDate: null,
          whiteDensity,
          macroDensity,
          harvestWhiteDate,
          harvestMacroDate,
          whiteOutputJin,
          whiteFeedUsedJin,
          macroOutputJin,
          macroFeedUsedJin,
          whiteShrimpWan: whiteDensity,
          macroShrimpWan: macroDensity,
          outputJin: aggregate(outputs, speciesOutputTouched, 'outputJin', '产量', existing?.outputJin),
          feedUsedJin: aggregate(feeds, speciesFeedTouched, 'feedUsedJin', '投料量', existing?.feedUsedJin),
        });
      } else {
        const isWhite = mode === 'white';
        const isMacro = mode === 'macro';
        const legacyDensityKey = isWhite ? 'whiteShrimpWan' : isMacro ? 'macroShrimpWan' : null;
        const legacyHarvestKey = isWhite ? 'harvestWhiteDate' : isMacro ? 'harvestMacroDate' : null;
        const legacyOutputKey = isWhite ? 'whiteOutputJin' : isMacro ? 'macroOutputJin' : null;
        const legacyFeedKey = isWhite ? 'whiteFeedUsedJin' : isMacro ? 'macroFeedUsedJin' : null;
        const stockingDensity = densityValue(
          'stockingDensity',
          legacyDensityKey,
          '放苗密度',
          isWhite ? '白虾数量' : isMacro ? '沼虾数量' : '放养数量',
        );
        const harvestDate = requireDate(
          hasOwn(input, 'harvestDate')
            ? input.harvestDate
            : legacyHarvestKey && hasOwn(input, legacyHarvestKey)
              ? input[legacyHarvestKey]
              : existing?.harvestDate ?? (legacyHarvestKey ? existing?.[legacyHarvestKey] : null) ?? null,
          '抓虾日期',
          { required: false },
        );
        const outputJin = requireNumber(
          hasOwn(input, 'outputJin')
            ? input.outputJin
            : legacyOutputKey && hasOwn(input, legacyOutputKey)
              ? input[legacyOutputKey]
              : existing?.outputJin ?? null,
          '产量',
          { min: 0, max: 1e8 },
        );
        const feedUsedJin = requireNumber(
          hasOwn(input, 'feedUsedJin')
            ? input.feedUsedJin
            : legacyFeedKey && hasOwn(input, legacyFeedKey)
              ? input[legacyFeedKey]
              : existing?.feedUsedJin ?? null,
          '投料量',
          { min: 0, max: 1e8 },
        );
        Object.assign(record, {
          stockingDensity,
          harvestDate,
          whiteDensity: null,
          macroDensity: null,
          harvestWhiteDate: isWhite ? harvestDate : null,
          harvestMacroDate: isMacro ? harvestDate : null,
          whiteOutputJin: null,
          whiteFeedUsedJin: null,
          macroOutputJin: null,
          macroFeedUsedJin: null,
          whiteShrimpWan: isWhite ? stockingDensity : null,
          macroShrimpWan: isMacro ? stockingDensity : null,
          outputJin,
          feedUsedJin,
        });
      }
      record.activeCycle = existing?.activeCycle ? clone(existing.activeCycle) : defaultActiveCycle();
      record.archivedCycles = Array.isArray(existing?.archivedCycles) ? clone(existing.archivedCycles) : [];
      normalizePondCulture(record);
      if (Array.isArray(record.activeCycle?.harvest) && record.activeCycle.harvest.length) {
        applyHarvestSummaryToPond(record);
      }
      if (existing) Object.assign(existing, record);
      else data.ponds.push(record);
      return { item: clone(record) };
    });
  }

  async endCycle(input = {}, farmId) {
    if (!isObject(input)) throw new UserError('养殖周期参数格式不正确');
    const resolvedFarmId = farmId || await this.resolveFarmId({});
    const now = nowIso();
    return this._mutateFarm(resolvedFarmId, (farm) => {
      const data = farm.data;
      const pondId = String(hasOwn(input, 'pondId') ? input.pondId : input.id ?? '').trim();
      if (!pondId) throw new UserError('请选择塘口');
      const pond = data.ponds.find((item) => item.id === pondId);
      if (!pond) throw new UserError('没有找到要操作的塘口');
      ensurePondCycles(pond);
      const year = validCycleYear(input.year);
      if (year === null) throw new UserError('请选择新造年份（4 位年份）');
      const season = normalizeCycleSeason(input.season);
      if (!season) throw new UserError('请选择新造造次');
      const current = pond.activeCycle;
      const usedLabels = new Set(
        (pond.archivedCycles || []).map((cycle) => `${cycle.year}|${cycle.season}`),
      );
      if (current) usedLabels.add(`${current.year}|${current.season}`);
      if (usedLabels.has(`${year}|${season}`)) {
        throw new UserError('该年份与造次已经存在，请选择其它年份或造次');
      }
      const stockingDate = requireDate(input.stockingDate, '新造放苗日期', { required: false });
      const snapshot = snapshotPondProfile(pond);
      const currentFeed = data.feed
        .filter((record) => record.pondId === pondId)
        .map((record) => clone(record));
      const currentWater = data.water
        .filter((record) => record.pondId === pondId)
        .map((record) => clone(record));
      const currentSampling = Array.isArray(pond.activeCycle?.sampling) ? clone(pond.activeCycle.sampling) : [];
      const currentHarvest = Array.isArray(pond.activeCycle?.harvest) ? clone(pond.activeCycle.harvest) : [];
      data.feed = data.feed.filter((record) => record.pondId !== pondId);
      data.water = data.water.filter((record) => record.pondId !== pondId);
      const archivedCycle = {
        ...clone(current),
        endedAt: localDateString(),
        profile: snapshot,
        feed: currentFeed,
        water: currentWater,
        sampling: currentSampling,
        harvest: currentHarvest,
      };
      if (!Array.isArray(pond.archivedCycles)) pond.archivedCycles = [];
      pond.archivedCycles.push(archivedCycle);
      resetPondForNewCycle(pond, { year, season, stockingDate, now });
      return {
        archivedCycle: clone({
          id: archivedCycle.id,
          year: archivedCycle.year,
          season: archivedCycle.season,
          endedAt: archivedCycle.endedAt,
          feedCount: currentFeed.length,
          waterCount: currentWater.length,
          samplingCount: currentSampling.length,
          harvestCount: currentHarvest.length,
        }),
        activeCycle: clone(pond.activeCycle),
        archivedCount: pond.archivedCycles.length,
      };
    });
  }

  async deletePond(id, { cascade = false, farmId } = {}) {
    if (!id) throw new UserError('缺少塘口 ID');
    const resolvedFarmId = farmId || await this.resolveFarmId({});
    return this._mutateFarm(resolvedFarmId, (farm) => {
      const data = farm.data;
      const index = data.ponds.findIndex((pond) => pond.id === id);
      if (index < 0) throw new UserError('没有找到要删除的塘口');
      const pond = data.ponds[index];
      const feedCount = data.feed.filter((record) => record.pondId === id).length;
      const waterCount = data.water.filter((record) => record.pondId === id).length;
      const samplingCount = Array.isArray(pond.activeCycle?.sampling) ? pond.activeCycle.sampling.length : 0;
      const harvestCount = Array.isArray(pond.activeCycle?.harvest) ? pond.activeCycle.harvest.length : 0;
      const archivedCycles = Array.isArray(pond.archivedCycles) ? pond.archivedCycles : [];
      const archivedFeed = archivedCycles.reduce(
        (total, cycle) => total + (Array.isArray(cycle.feed) ? cycle.feed.length : 0),
        0,
      );
      const archivedWater = archivedCycles.reduce(
        (total, cycle) => total + (Array.isArray(cycle.water) ? cycle.water.length : 0),
        0,
      );
      const archivedSampling = archivedCycles.reduce(
        (total, cycle) => total + (Array.isArray(cycle.sampling) ? cycle.sampling.length : 0),
        0,
      );
      const archivedHarvest = archivedCycles.reduce(
        (total, cycle) => total + (Array.isArray(cycle.harvest) ? cycle.harvest.length : 0),
        0,
      );
      if ((feedCount > 0 || waterCount > 0 || samplingCount > 0 || harvestCount > 0 || archivedCycles.length > 0) && !cascade) {
        throw new UserError(
          `该塘口还有 ${feedCount} 条投喂记录、${waterCount} 条水质记录、${samplingCount} 条打样记录和 ${harvestCount} 条抓虾记录${
            archivedCycles.length
              ? `，以及 ${archivedCycles.length} 造历史档案（${archivedFeed} 条投喂、${archivedWater} 条水质、${archivedSampling} 条打样、${archivedHarvest} 条抓虾）`
              : ''
          }，确认一并删除后再试`,
        );
      }
      const [removed] = data.ponds.splice(index, 1);
      data.feed = data.feed.filter((record) => record.pondId !== id);
      data.water = data.water.filter((record) => record.pondId !== id);
      return {
        deleted: true,
        item: clone(removed),
        deletedFeed: feedCount,
        deletedWater: waterCount,
        deletedSampling: samplingCount,
        deletedHarvest: harvestCount,
        deletedArchivedCycles: archivedCycles.length,
      };
    });
  }

  async saveFeed(input = {}, farmId) {
    if (!isObject(input)) throw new UserError('投喂记录格式不正确');
    const resolvedFarmId = farmId || await this.resolveFarmId({});
    const now = nowIso();
    return this._mutateFarm(resolvedFarmId, (farm) => {
      const data = farm.data;
      const id = input.id ? String(input.id) : null;
      const cycleId = typeof input.cycleId === 'string' ? input.cycleId.trim() : '';
      const requestedPondId = String(hasOwn(input, 'pondId') ? input.pondId : '').trim();
      let pondId = requestedPondId;
      let recordList = data.feed;
      let targetPond = null;
      let cycle = null;
      if (cycleId) {
        if (!pondId) throw new UserError('请选择塘口');
        const pond = data.ponds.find((item) => item.id === pondId);
        if (!pond) throw new UserError('所选塘口不存在');
        cycle = archivedCycleById(pond, cycleId);
        if (!cycle) throw new UserError('没有找到该封存批次');
        if (!Array.isArray(cycle.feed)) cycle.feed = [];
        recordList = cycle.feed;
        targetPond = { stockingDate: cycle.profile?.stockingDate || null };
      }
      const existing = id ? recordList.find((record) => record.id === id) : null;
      if (id && !existing) throw new UserError('没有找到要修改的投喂记录');
      if (!cycleId) {
        pondId = String(requestedPondId || existing?.pondId || '').trim();
        if (!pondId) throw new UserError('请选择塘口');
        targetPond = data.ponds.find((item) => item.id === pondId);
        if (!targetPond) throw new UserError('所选塘口不存在');
      }
      if (!pondId) throw new UserError('请选择塘口');
      const date = requireDate(hasOwn(input, 'date') ? input.date : existing?.date, '投喂日期');
      const duplicate = recordList.find(
        (record) => record.id !== existing?.id && record.pondId === pondId && record.date === date,
      );
      if (duplicate) throw new UserError('该塘口在这一天已有投喂记录，请直接编辑原记录');
      const meals = hasOwn(input, 'meals')
        ? normalizeMeals(input.meals)
        : existing
          ? [...existing.meals]
          : [null, null, null, null];
      const totalJin = Math.round((meals.reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0) + Number.EPSILON) * 100) / 100;
      const pick = (key, fallback) => (hasOwn(input, key) ? input[key] : fallback);
      const record = {
        id: existing?.id || `feed_${randomUUID()}`,
        pondId,
        date,
        day: cultureDayForPond(targetPond, date),
        meals,
        totalJin,
        operation: optionalText(pick('operation', existing?.operation), '操作内容'),
        note: optionalText(pick('note', existing?.note), '养殖情况'),
        brands: hasOwn(input, 'brands') ? normalizeBrands(input.brands) : { ...(existing?.brands || {}) },
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      if (existing) Object.assign(existing, record);
      else recordList.push(record);
      return { item: clone(record), ...(cycleId ? { cycleId } : {}) };
    });
  }

  async deleteFeed(id, farmId, options = {}) {
    if (!id) throw new UserError('缺少投喂记录 ID');
    const resolvedFarmId = farmId || await this.resolveFarmId({});
    return this._mutateFarm(resolvedFarmId, (farm) => {
      const data = farm.data;
      const cycleId = typeof options.cycleId === 'string' ? options.cycleId.trim() : '';
      let records = data.feed;
      if (cycleId) {
        const pondId = typeof options.pondId === 'string' ? options.pondId.trim() : '';
        if (!pondId) throw new UserError('缺少塘口 ID');
        const pond = data.ponds.find((item) => item.id === pondId);
        if (!pond) throw new UserError('所选塘口不存在');
        const cycle = archivedCycleById(pond, cycleId);
        if (!cycle) throw new UserError('没有找到该封存批次');
        if (!Array.isArray(cycle.feed)) cycle.feed = [];
        records = cycle.feed;
      }
      const index = records.findIndex((record) => record.id === id);
      if (index < 0) throw new UserError('没有找到要删除的投喂记录');
      const [removed] = records.splice(index, 1);
      return { deleted: true, item: clone(removed), ...(cycleId ? { cycleId } : {}) };
    });
  }

  async saveWater(input = {}, farmId) {
    if (!isObject(input)) throw new UserError('水质记录格式不正确');
    const resolvedFarmId = farmId || await this.resolveFarmId({});
    const now = nowIso();
    return this._mutateFarm(resolvedFarmId, (farm) => {
      const data = farm.data;
      const id = input.id ? String(input.id) : null;
      const cycleId = typeof input.cycleId === 'string' ? input.cycleId.trim() : '';
      const requestedPondId = String(hasOwn(input, 'pondId') ? input.pondId : '').trim();
      let pondId = requestedPondId;
      let recordList = data.water;
      let cycle = null;
      if (cycleId) {
        if (!pondId) throw new UserError('请选择塘口');
        const pond = data.ponds.find((item) => item.id === pondId);
        if (!pond) throw new UserError('所选塘口不存在');
        cycle = archivedCycleById(pond, cycleId);
        if (!cycle) throw new UserError('没有找到该封存批次');
        if (!Array.isArray(cycle.water)) cycle.water = [];
        recordList = cycle.water;
      }
      const existing = id ? recordList.find((record) => record.id === id) : null;
      if (id && !existing) throw new UserError('没有找到要修改的水质记录');
      if (!cycleId) {
        pondId = String(requestedPondId || existing?.pondId || '').trim();
        if (!pondId) throw new UserError('请选择塘口');
        if (!data.ponds.some((pond) => pond.id === pondId)) throw new UserError('所选塘口不存在');
      }
      if (!pondId) throw new UserError('请选择塘口');
      const date = requireDate(hasOwn(input, 'date') ? input.date : existing?.date, '检测日期');
      const time = hasOwn(input, 'time') ? normalizeTime(input.time) : normalizeTime(existing?.time);
      if (time && time.length > 40) throw new UserError('检测时间不能超过 40 个字符');
      const duplicate = recordList.find(
        (record) =>
          record.id !== existing?.id &&
          record.pondId === pondId &&
          record.date === date &&
          (normalizeTime(record.time) || '') === (time || ''),
      );
      if (duplicate) throw new UserError('该塘口在这一时间已有水质记录，请编辑原记录或修改检测时间');
      const metrics = normalizeWaterMetrics(input, existing || {});
      const record = {
        id: existing?.id || `water_${randomUUID()}`,
        pondId,
        date,
        time,
        ...metrics,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      if (existing) Object.assign(existing, record);
      else recordList.push(record);
      return { item: clone(record), ...(cycleId ? { cycleId } : {}) };
    });
  }

  async deleteWater(id, farmId, options = {}) {
    if (!id) throw new UserError('缺少水质记录 ID');
    const resolvedFarmId = farmId || await this.resolveFarmId({});
    return this._mutateFarm(resolvedFarmId, (farm) => {
      const data = farm.data;
      const cycleId = typeof options.cycleId === 'string' ? options.cycleId.trim() : '';
      let records = data.water;
      if (cycleId) {
        const pondId = typeof options.pondId === 'string' ? options.pondId.trim() : '';
        if (!pondId) throw new UserError('缺少塘口 ID');
        const pond = data.ponds.find((item) => item.id === pondId);
        if (!pond) throw new UserError('所选塘口不存在');
        const cycle = archivedCycleById(pond, cycleId);
        if (!cycle) throw new UserError('没有找到该封存批次');
        if (!Array.isArray(cycle.water)) cycle.water = [];
        records = cycle.water;
      }
      const index = records.findIndex((record) => record.id === id);
      if (index < 0) throw new UserError('没有找到要删除的水质记录');
      const [removed] = records.splice(index, 1);
      return { deleted: true, item: clone(removed), ...(cycleId ? { cycleId } : {}) };
    });
  }

  async saveSampling(input = {}, farmId) {
    if (!isObject(input)) throw new UserError('打样记录格式不正确');
    const resolvedFarmId = farmId || await this.resolveFarmId({});
    const now = nowIso();
    return this._mutateFarm(resolvedFarmId, (farm) => {
      const data = farm.data;
      const pondId = String(hasOwn(input, 'pondId') ? input.pondId : '').trim();
      if (!pondId) throw new UserError('请选择塘口');
      const pond = data.ponds.find((item) => item.id === pondId);
      if (!pond) throw new UserError('所选塘口不存在');
      ensurePondCycles(pond);
      const cycle = pond.activeCycle;
      if (!Array.isArray(cycle.sampling)) cycle.sampling = [];
      const recordList = cycle.sampling;
      const id = input.id ? String(input.id) : null;
      const existing = id ? recordList.find((record) => record.id === id) : null;
      if (id && !existing) throw new UserError('没有找到要修改的打样记录');
      const date = requireDate(hasOwn(input, 'date') ? input.date : existing?.date, '打样日期');
      const duplicate = recordList.find((record) => record.id !== existing?.id && record.date === date);
      if (duplicate) throw new UserError('该塘口在这一天已有打样记录，请直接编辑原记录');
      const mode = validCultureMode(pond.cultureMode) || inferCultureMode(pond);
      const allowed = speciesForCultureMode(mode);
      let rawSizes = null;
      if (hasOwn(input, 'sizes')) {
        if (!isObject(input.sizes)) throw new UserError('打样规格格式不正确');
        rawSizes = input.sizes;
      } else if (hasOwn(input, 'size') && allowed.length === 1) {
        rawSizes = { [allowed[0]]: input.size };
      } else if (allowed.some((species) => hasOwn(input, `${species}Size`))) {
        rawSizes = {};
        for (const species of allowed) {
          if (hasOwn(input, `${species}Size`)) rawSizes[species] = input[`${species}Size`];
        }
      } else if (existing) {
        rawSizes = existing.sizes;
      }
      if (!isObject(rawSizes)) throw new UserError('请至少填写一个虾种的规格');
      const sizes = {};
      for (const [species, raw] of Object.entries(rawSizes)) {
        if (raw === null || raw === undefined || raw === '') continue;
        if (!allowed.includes(species)) {
          throw new UserError('打样规格的虾种与当前养殖模式不匹配');
        }
        const value = requireNumber(raw, '打样规格', { min: 0.01, max: 100000 });
        if (value !== null) sizes[species] = roundTo(value, 2);
      }
      if (!Object.keys(sizes).length) throw new UserError('请至少填写一个虾种的规格');
      const record = {
        id: existing?.id || `sampling_${randomUUID()}`,
        date,
        sizes,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      if (existing) Object.assign(existing, record);
      else recordList.push(record);
      recordList.sort((a, b) => compareDate(a.date, b.date));
      return { item: clone(record), sampleCount: recordList.length };
    });
  }

  async deleteSampling(id, farmId, options = {}) {
    if (!id) throw new UserError('缺少打样记录 ID');
    const resolvedFarmId = farmId || await this.resolveFarmId({});
    return this._mutateFarm(resolvedFarmId, (farm) => {
      const data = farm.data;
      const pondId = String(options.pondId || '').trim();
      if (!pondId) throw new UserError('请选择塘口');
      const pond = data.ponds.find((item) => item.id === pondId);
      if (!pond) throw new UserError('所选塘口不存在');
      ensurePondCycles(pond);
      const records = pond.activeCycle.sampling;
      const index = records.findIndex((record) => record.id === id);
      if (index < 0) throw new UserError('没有找到要删除的打样记录');
      const [removed] = records.splice(index, 1);
      return { deleted: true, item: clone(removed), sampleCount: records.length };
    });
  }

  async saveHarvest(input = {}, farmId) {
    if (!isObject(input)) throw new UserError('抓虾记录格式不正确');
    const resolvedFarmId = farmId || await this.resolveFarmId({});
    const now = nowIso();
    return this._mutateFarm(resolvedFarmId, (farm) => {
      const data = farm.data;
      const pondId = String(hasOwn(input, 'pondId') ? input.pondId : '').trim();
      if (!pondId) throw new UserError('请选择塘口');
      const pond = data.ponds.find((item) => item.id === pondId);
      if (!pond) throw new UserError('所选塘口不存在');
      ensurePondCycles(pond);
      const cycle = pond.activeCycle;
      if (!Array.isArray(cycle.harvest)) cycle.harvest = [];
      const recordList = cycle.harvest;
      const id = input.id ? String(input.id) : null;
      const existing = id ? recordList.find((record) => record.id === id) : null;
      if (id && !existing) throw new UserError('没有找到要修改的抓虾记录');
      const date = requireDate(hasOwn(input, 'date') ? input.date : existing?.date, '抓虾日期');
      const mode = validCultureMode(pond.cultureMode) || inferCultureMode(pond);
      const allowed = speciesForCultureMode(mode);
      const requestedSpecies = String(
        hasOwn(input, 'species') ? input.species ?? '' : existing?.species ?? '',
      ).trim();
      const species = requestedSpecies || (allowed.length === 1 ? allowed[0] : '');
      if (!allowed.includes(species)) throw new UserError('虾种与当前养殖模式不匹配');
      const size = requireNumber(
        hasOwn(input, 'size') ? input.size : existing?.size,
        '抓虾规格',
        { min: 0.01, max: 100000 },
      );
      if (size === null) throw new UserError('请填写抓虾规格');
      const outputJin = requireNumber(
        hasOwn(input, 'outputJin') ? input.outputJin : existing?.outputJin,
        '抓虾产量',
        { min: 0.01, max: 1e8 },
      );
      if (outputJin === null) throw new UserError('请填写抓虾产量');
      if (!existing && recordList.length === 0 && !isObject(cycle.yieldBaseline)) {
        cycle.yieldBaseline = capturePondYieldBaseline(pond);
      }
      const record = {
        id: existing?.id || `harvest_${randomUUID()}`,
        date,
        species,
        size: roundTo(size, 2),
        outputJin: roundTo(outputJin, 2),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      if (existing) Object.assign(existing, record);
      else recordList.push(record);
      recordList.sort((a, b) => compareDate(a.date, b.date));
      applyHarvestSummaryToPond(pond);
      return { item: clone(record), harvestCount: recordList.length };
    });
  }

  async deleteHarvest(id, farmId, options = {}) {
    if (!id) throw new UserError('缺少抓虾记录 ID');
    const resolvedFarmId = farmId || await this.resolveFarmId({});
    return this._mutateFarm(resolvedFarmId, (farm) => {
      const data = farm.data;
      const pondId = String(options.pondId || '').trim();
      if (!pondId) throw new UserError('请选择塘口');
      const pond = data.ponds.find((item) => item.id === pondId);
      if (!pond) throw new UserError('所选塘口不存在');
      ensurePondCycles(pond);
      const records = pond.activeCycle.harvest;
      const index = records.findIndex((record) => record.id === id);
      if (index < 0) throw new UserError('没有找到要删除的抓虾记录');
      const [removed] = records.splice(index, 1);
      applyHarvestSummaryToPond(pond);
      return { deleted: true, item: clone(removed), harvestCount: records.length };
    });
  }

  async listFeed(filters = {}) {
    await this.ensure();
    const workspace = clone(this._resolveFarm(this.library, {
      farmId: filters.farmId,
      farmName: filters.farmName,
    }));
    const pondMap = new Map(workspace.data.ponds.map((pond) => [pond.id, pond.name]));
    const pondIdFilter = filters.pondId ? String(filters.pondId) : null;
    const pondNameFilter = filters.pondName ? normalizeKey(filters.pondName) : null;
    const start = filters.start ? String(filters.start) : null;
    const end = filters.end ? String(filters.end) : null;
    const query = filters.query ? String(filters.query).trim().toLowerCase() : '';
    const limit = Math.min(500, Math.max(1, Number(filters.limit) || 100));
    const offset = Math.max(0, Number(filters.offset) || 0);
    const items = workspace.data.feed
      .filter((record) => {
        if (pondIdFilter && record.pondId !== pondIdFilter) return false;
        if (pondNameFilter) {
          const name = pondMap.get(record.pondId) || '';
          if (normalizeKey(name) !== pondNameFilter) return false;
        }
        if (start && record.date < start) return false;
        if (end && record.date > end) return false;
        if (query) {
          const haystack = [
            record.date,
            pondMap.get(record.pondId) || '',
            record.operation || '',
            record.note || '',
            ...Object.entries(record.brands || {}).flat(),
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => compareDate(b.date, a.date) || comparePondNames(pondMap.get(a.pondId) || '', pondMap.get(b.pondId) || ''))
      .map((record) => ({ ...record, pondName: pondMap.get(record.pondId) || '' }));
    const total = items.length;
    const page = items.slice(offset, offset + limit);
    return { total, offset, limit, items: page, hasMore: offset + page.length < total };
  }

  async listWater(filters = {}) {
    await this.ensure();
    const workspace = clone(this._resolveFarm(this.library, {
      farmId: filters.farmId,
      farmName: filters.farmName,
    }));
    const pondMap = new Map(workspace.data.ponds.map((pond) => [pond.id, pond.name]));
    const pondIdFilter = filters.pondId ? String(filters.pondId) : null;
    const pondNameFilter = filters.pondName ? normalizeKey(filters.pondName) : null;
    const start = filters.start ? String(filters.start) : null;
    const end = filters.end ? String(filters.end) : null;
    const query = filters.query ? String(filters.query).trim().toLowerCase() : '';
    const limit = Math.min(500, Math.max(1, Number(filters.limit) || 100));
    const offset = Math.max(0, Number(filters.offset) || 0);
    const items = workspace.data.water
      .filter((record) => {
        if (pondIdFilter && record.pondId !== pondIdFilter) return false;
        if (pondNameFilter) {
          const name = pondMap.get(record.pondId) || '';
          if (normalizeKey(name) !== pondNameFilter) return false;
        }
        if (start && record.date < start) return false;
        if (end && record.date > end) return false;
        if (query) {
          const haystack = [record.date, record.time || '', pondMap.get(record.pondId) || '']
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => compareDate(b.date, a.date) || comparePondNames(pondMap.get(a.pondId) || '', pondMap.get(b.pondId) || ''))
      .map((record) => ({
        ...record,
        pondName: pondMap.get(record.pondId) || '',
        status: assessWaterRecord(record).level,
      }));
    const total = items.length;
    const page = items.slice(offset, offset + limit);
    return { total, offset, limit, items: page, hasMore: offset + page.length < total };
  }
}
