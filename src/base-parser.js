import { gunzipSync } from 'node:zlib';

import { UserError } from './errors.js';

const FEED_FIXED_NAMES = new Set([
  '日期',
  '养殖天数',
  '第一餐',
  '第二餐',
  '第三餐',
  '第四餐',
  '操作',
  '养殖情况',
]);

const WATER_FIELD_ALIASES = {
  ph: ['ph', 'pH'],
  ammonia: ['氨氮'],
  nitrite: ['亚盐'],
  alkalinity: ['总碱', '总碱度'],
  hardness: ['总硬', '总硬度'],
  calcium: ['钙'],
  magnesium: ['镁'],
};

const DATE_PATTERN = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/;

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function normalizeName(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function round(value, digits = 2) {
  if (!Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function cellValue(entry) {
  if (entry === null || entry === undefined) return null;
  if (isObject(entry) && Object.prototype.hasOwnProperty.call(entry, 'value')) {
    return entry.value ?? null;
  }
  return entry;
}

function plainText(value) {
  const raw = cellValue(value);
  if (raw === null || raw === undefined) return null;
  if (Array.isArray(raw)) {
    const text = raw
      .map((part) => {
        if (typeof part === 'string') return part;
        if (isObject(part) && typeof part.text === 'string') return part.text;
        return '';
      })
      .join('');
    return text.trim() || null;
  }
  if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
  if (typeof raw === 'string') return raw.trim() || null;
  return null;
}

function toNumber(value) {
  const text = plainText(value);
  if (text === null) return null;
  const compact = text.replace(/,/g, '').trim();
  if (compact === '') return null;
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(compact)) {
    const n = Number(compact);
    return Number.isFinite(n) ? n : null;
  }
  const match = compact.match(/^[+-]?(?:\d+\.?\d*|\.\d+)/);
  if (!match) return null;
  const n = Number(match[0]);
  return Number.isFinite(n) ? n : null;
}

function normalizeTimeLabel(value) {
  const text = plainText(value);
  if (!text) return null;
  return text
    .replace(/：/g, ':')
    .replace(/\s+/g, ' ')
    .trim();
}

const formatterCache = new Map();

function dateFromMs(ms, timezone) {
  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return null;
  const tz = normalizeName(timezone) || 'Asia/Shanghai';
  let formatter = formatterCache.get(tz);
  if (!formatter) {
    try {
      formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
    } catch {
      formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Shanghai',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
    }
    formatterCache.set(tz, formatter);
  }
  try {
    const parts = formatter.formatToParts(date);
    const lookup = new Map(parts.map((part) => [part.type, part.value]));
    const year = lookup.get('year');
    const month = lookup.get('month');
    const day = lookup.get('day');
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Fall through to the fixed Asia/Shanghai conversion below.
  }
  return new Date(ms + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function normalizeDateString(text) {
  if (!text) return null;
  const match = text.match(DATE_PATTERN);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function toDate(value, field, timezone) {
  const raw = cellValue(value);
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    if (field?.type === 5 || Math.abs(raw) > 1e11) return dateFromMs(raw, timezone);
    return null;
  }
  const text = plainText(value);
  if (!text) return null;
  if (/^\d{12,14}$/.test(text)) return dateFromMs(Number(text), timezone);
  if (/^\d{10,11}$/.test(text) && field?.type === 5) return dateFromMs(Number(text) * 1000, timezone);
  return normalizeDateString(text);
}

function unwrapSnapshot(rawFile) {
  let text;
  if (typeof rawFile === 'string') text = rawFile;
  else if (Buffer.isBuffer(rawFile)) text = rawFile.toString('utf8');
  else if (rawFile instanceof Uint8Array) text = Buffer.from(rawFile).toString('utf8');
  else throw new UserError('导入内容必须是 .base 文件文本或 JSON 文本');

  text = text.replace(/^\uFEFF/, '').trim();
  if (!text) throw new UserError('导入文件为空');

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new UserError('无法解析 .base 文件：不是有效的 JSON');
  }

  if (isObject(parsed) && typeof parsed.gzipSnapshot === 'string') {
    let snapshotText;
    try {
      snapshotText = gunzipSync(Buffer.from(parsed.gzipSnapshot, 'base64')).toString('utf8');
    } catch {
      throw new UserError('无法解析 .base 文件：gzipSnapshot 解压失败');
    }
    try {
      return JSON.parse(snapshotText);
    } catch {
      throw new UserError('无法解析 .base 文件：快照 JSON 损坏');
    }
  }
  return parsed;
}

function collectEntries(snapshot) {
  if (Array.isArray(snapshot)) return snapshot;
  if (isObject(snapshot) && isObject(snapshot.schema)) return [snapshot];
  throw new UserError('无法识别 .base 文件结构：缺少数据快照');
}

function stripWaterSuffix(name) {
  const stripped = normalizeName(name)
    .replace(/水质指标$/u, '')
    .replace(/水质$/u, '')
    .trim();
  return stripped || normalizeName(name) || '未命名塘口';
}

function fieldIndex(fieldMap) {
  const fields = [];
  const byLowerName = new Map();
  for (const [id, field] of Object.entries(fieldMap || {})) {
    if (!isObject(field)) continue;
    const name = normalizeName(field.name);
    if (!name) continue;
    const entry = { id, name, type: field.type, lowerName: name.toLowerCase() };
    fields.push(entry);
    if (!byLowerName.has(entry.lowerName)) byLowerName.set(entry.lowerName, entry);
  }
  return {
    fields,
    get(names) {
      for (const name of names) {
        const found = byLowerName.get(String(name).trim().toLowerCase());
        if (found) return found;
      }
      return null;
    },
    read(record, field) {
      if (!field) return null;
      return record?.[field.id] ?? null;
    },
  };
}

function detectTableKind(tableName, fields) {
  const names = new Set(fields.map((field) => field.lowerName));
  const has = (...items) => items.some((item) => names.has(item.toLowerCase()));
  if (has('塘口', '池塘大小（亩）', '池塘大小', '放苗日期', '白虾（万尾）') && has('塘口')) {
    return 'ponds';
  }
  if (has('氨氮', '亚盐', 'ph', '总硬', '总碱')) return 'water';
  if (has('第一餐', '第二餐', '日投喂量', '养殖天数')) return 'feed';
  if (/水质/u.test(tableName)) return 'water';
  if (/参数/u.test(tableName)) return 'ponds';
  return 'unknown';
}

function parseFeedRow(record, recordId, tableName, fields, timezone) {
  const get = (names) => fields.read(record, fields.get(names));
  const dateField = fields.get(['日期']);
  const date = toDate(get(['日期']), dateField, timezone);
  if (!date) return null;

  const meals = ['第一餐', '第二餐', '第三餐', '第四餐'].map((name) => {
    const value = toNumber(get([name]));
    return value !== null && value >= 0 ? value : null;
  });
  const totalJin = round(
    meals.reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0),
    2,
  );

  const brands = {};
  for (const field of fields.fields) {
    if (field.type !== 2) continue;
    if (FEED_FIXED_NAMES.has(field.name)) continue;
    if (field.name.includes('斤') || field.name.includes('比例')) continue;
    const value = toNumber(fields.read(record, field));
    if (value !== null && value > 0) brands[field.name] = value;
  }

  const dayValue = toNumber(get(['养殖天数']));
  return {
    sourceId: recordId,
    pondName: normalizeName(tableName) || '未命名塘口',
    date,
    day: dayValue !== null ? Math.round(dayValue) : null,
    meals,
    totalJin,
    operation: plainText(get(['操作'])),
    note: plainText(get(['养殖情况'])),
    brands,
  };
}

function parseWaterRow(record, recordId, tableName, fields, timezone) {
  const get = (names) => fields.read(record, fields.get(names));
  const date = toDate(get(['日期']), fields.get(['日期']), timezone);
  if (!date) return { skipped: true };

  const values = {
    ph: toNumber(get(WATER_FIELD_ALIASES.ph)),
    ammonia: toNumber(get(WATER_FIELD_ALIASES.ammonia)),
    nitrite: toNumber(get(WATER_FIELD_ALIASES.nitrite)),
    alkalinity: toNumber(get(WATER_FIELD_ALIASES.alkalinity)),
    hardness: toNumber(get(WATER_FIELD_ALIASES.hardness)),
    calcium: toNumber(get(WATER_FIELD_ALIASES.calcium)),
    magnesium: toNumber(get(WATER_FIELD_ALIASES.magnesium)),
  };
  if (Object.values(values).every((value) => value === null)) return { skipped: true };

  return {
    skipped: false,
    row: {
      sourceId: recordId,
      pondName: stripWaterSuffix(tableName),
      date,
      time: normalizeTimeLabel(get(['时间'])),
      ...values,
    },
  };
}

function parsePondRow(record, recordId, fields, timezone) {
  const get = (names) => fields.read(record, fields.get(names));
  const name = plainText(get(['塘口']));
  if (!name) return null;
  const numberOrNull = (names) => {
    const value = toNumber(get(names));
    return value !== null && value >= 0 ? value : null;
  };
  return {
    sourceId: recordId,
    name: normalizeName(name),
    areaMu: numberOrNull(['池塘大小（亩）', '池塘大小']),
    stockingDate: toDate(get(['放苗日期']), fields.get(['放苗日期']), timezone),
    whiteShrimpWan: numberOrNull(['白虾（万尾）', '白虾']),
    macroShrimpWan: numberOrNull(['沼虾（万尾）', '沼虾']),
    harvestWhiteDate: toDate(get(['抓白虾']), fields.get(['抓白虾']), timezone),
    harvestMacroDate: toDate(get(['抓沼虾']), fields.get(['抓沼虾']), timezone),
    outputJin: numberOrNull(['产量']),
    feedUsedJin: numberOrNull(['投料料', '投料量', '耗料']),
  };
}

function comparePondNames(a, b) {
  return String(a).localeCompare(String(b), 'zh-Hans-CN', { numeric: true });
}

function emptyPond(name) {
  return {
    sourceId: null,
    name: normalizeName(name),
    areaMu: null,
    stockingDate: null,
    whiteShrimpWan: null,
    macroShrimpWan: null,
    harvestWhiteDate: null,
    harvestMacroDate: null,
    outputJin: null,
    feedUsedJin: null,
  };
}

/**
 * Parse a Feishu/Lark `.base` export into normalized ponds, feed and water records.
 * The export contains one progressive snapshot per table; tableMap names the tables.
 */
export function parseBaseFile(rawFile, options = {}) {
  const fileName = typeof options.fileName === 'string' ? options.fileName : '';
  const snapshot = unwrapSnapshot(rawFile);
  const entries = collectEntries(snapshot);
  if (entries.length === 0) throw new UserError('导入文件不包含任何数据表');

  let baseName = '';
  let timezone = 'Asia/Shanghai';
  const tableNameMap = new Map();
  for (const entry of entries) {
    const schema = entry?.schema;
    if (!isObject(schema)) continue;
    if (!baseName && isObject(schema.base) && schema.base.name) baseName = normalizeName(schema.base.name);
    if (isObject(schema.base) && schema.base.timezone) timezone = String(schema.base.timezone);
    if (isObject(schema.tableMap)) {
      for (const [id, info] of Object.entries(schema.tableMap)) {
        const name = normalizeName(info?.name);
        if (name) tableNameMap.set(id, name);
      }
    }
  }
  baseName = baseName || normalizeName(fileName).replace(/\.base$/i, '') || '未命名数据集';

  const ponds = [];
  const feed = [];
  const water = [];
  const stats = {
    rawTables: 0,
    rawRecords: 0,
    feedTables: 0,
    waterTables: 0,
    pondTables: 0,
    unknownTables: 0,
    rawFeedRecords: 0,
    rawWaterRecords: 0,
    rawPondRecords: 0,
    importedFeed: 0,
    importedWater: 0,
    importedPonds: 0,
    skippedFeed: 0,
    skippedWater: 0,
    skippedPonds: 0,
  };
  const tableNames = [];

  for (const entry of entries) {
    const schema = entry?.schema;
    if (!isObject(schema)) continue;
    const data = schema.data;
    const table = data?.table;
    const recordMap = data?.recordMap;
    if (!table || !isObject(recordMap)) continue;

    stats.rawTables += 1;
    const tableId = table.meta?.id || '';
    const tableName =
      normalizeName(table.meta?.name) ||
      tableNameMap.get(tableId) ||
      normalizeName(tableId) ||
      `数据表 ${stats.rawTables}`;
    if (!tableNames.includes(tableName)) tableNames.push(tableName);
    const fields = fieldIndex(table.fieldMap);
    const kind = detectTableKind(tableName, fields.fields);
    const records = Object.entries(recordMap);
    stats.rawRecords += records.length;

    if (kind === 'ponds') {
      stats.pondTables += 1;
      stats.rawPondRecords += records.length;
      for (const [recordId, record] of records) {
        const row = parsePondRow(record, recordId, fields, timezone);
        if (!row) {
          stats.skippedPonds += 1;
          continue;
        }
        ponds.push(row);
      }
    } else if (kind === 'water') {
      stats.waterTables += 1;
      stats.rawWaterRecords += records.length;
      for (const [recordId, record] of records) {
        const parsed = parseWaterRow(record, recordId, tableName, fields, timezone);
        if (parsed.skipped) {
          stats.skippedWater += 1;
          continue;
        }
        water.push(parsed.row);
      }
    } else if (kind === 'feed') {
      stats.feedTables += 1;
      stats.rawFeedRecords += records.length;
      for (const [recordId, record] of records) {
        const row = parseFeedRow(record, recordId, tableName, fields, timezone);
        if (!row) {
          stats.skippedFeed += 1;
          continue;
        }
        feed.push(row);
      }
    } else {
      stats.unknownTables += 1;
    }
  }

  const pondByName = new Map();
  for (const pond of ponds) {
    const key = pond.name;
    if (!key) continue;
    if (!pondByName.has(key)) {
      pondByName.set(key, pond);
    } else {
      const existing = pondByName.get(key);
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
        if (existing[field] === null || existing[field] === undefined) {
          existing[field] = pond[field];
        }
      }
    }
  }
  for (const row of [...feed, ...water]) {
    if (row.pondName && !pondByName.has(row.pondName)) {
      pondByName.set(row.pondName, emptyPond(row.pondName));
    }
  }

  const normalizedPonds = [...pondByName.values()].sort((a, b) => comparePondNames(a.name, b.name));
  const pondOrder = new Map(normalizedPonds.map((pond, index) => [pond.name, index]));
  feed.sort((a, b) => {
    const byPond = (pondOrder.get(a.pondName) ?? 9999) - (pondOrder.get(b.pondName) ?? 9999);
    return byPond || a.date.localeCompare(b.date);
  });
  water.sort((a, b) => {
    const byPond = (pondOrder.get(a.pondName) ?? 9999) - (pondOrder.get(b.pondName) ?? 9999);
    return byPond || a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '');
  });

  const dates = [...feed.map((row) => row.date), ...water.map((row) => row.date)].filter(Boolean).sort();
  stats.importedFeed = feed.length;
  stats.importedWater = water.length;
  stats.importedPonds = normalizedPonds.length;
  stats.dateStart = dates[0] ?? null;
  stats.dateEnd = dates[dates.length - 1] ?? null;
  stats.tableNames = tableNames;

  return {
    meta: {
      baseName,
      fileName: normalizeName(fileName) || null,
      timezone,
      tableCount: stats.rawTables,
      rawRecordCount: stats.rawRecords,
    },
    ponds: normalizedPonds,
    feed,
    water,
    stats,
  };
}
