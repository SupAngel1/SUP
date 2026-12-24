import XLSX from 'xlsx';
import { TextDecoder } from 'node:util';

import { UserError } from './errors.js';

export const XLSX_FILE_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const TABULAR_FORMATS = new Set(['xlsx', 'xls', 'csv', 'tsv']);

function fileNameExtension(fileName) {
  const match = String(fileName || '').trim().toLowerCase().match(/\.([a-z0-9]+)$/);
  return match ? match[1] : '';
}

export function tabularFileFormat(fileName) {
  const extension = fileNameExtension(fileName);
  return TABULAR_FORMATS.has(extension) ? extension : null;
}

function numberValue(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const text = String(value).trim().replace(/[,，\s]/g, '');
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function validDateParts(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function dateValue(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getUTCFullYear();
    const month = value.getUTCMonth() + 1;
    const day = value.getUTCDate();
    return validDateParts(year, month, day) ? `${year}-${pad2(month)}-${pad2(day)}` : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const code = XLSX.SSF?.parse_date_code?.(value);
    if (code && code.y && code.m) {
      return validDateParts(code.y, code.m, code.d)
        ? `${code.y}-${pad2(code.m)}-${pad2(code.d)}`
        : null;
    }
    return null;
  }
  const text = String(value ?? '').trim();
  if (!text) return null;
  let match = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/);
  if (!match) match = text.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日?/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return validDateParts(year, month, day) ? `${year}-${pad2(month)}-${pad2(day)}` : null;
}

function timeValue(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${pad2(value.getUTCHours())}:${pad2(value.getUTCMinutes())}`;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const fraction = value - Math.floor(value);
    const totalMinutes = Math.round(fraction * 24 * 60);
    if (totalMinutes > 0 || value === 0) {
      return `${pad2(Math.floor(totalMinutes / 60) % 24)}:${pad2(totalMinutes % 60)}`;
    }
    return '';
  }
  return String(value ?? '').replace(/：/g, ':').trim();
}

function textValue(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return dateValue(value) || '';
  return String(value).trim();
}

function hkey(value) {
  return String(value ?? '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/\([^)]*\)/g, '')
    .replace(/[\s\u3000]+/g, '')
    .replace(/[：:、.,，/\\_\-]/g, '');
}

function nameKey(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function cultureModeValue(value) {
  const key = hkey(value);
  if (!key) return null;
  if (key.includes('polyculture') || key.includes('套') || key.includes('混')
    || (key.includes('white') && key.includes('macro'))) return 'polyculture';
  if (key.includes('金刚') || key.includes('monodon') || key.includes('tiger') || key.includes('草虾')) return 'tiger';
  if (key.includes('日本') || key.includes('花虾') || key.includes('kuruma') || key.includes('japonic')) return 'kuruma';
  if (key.includes('沼') || key.includes('罗氏') || key.includes('macro')) return 'macro';
  if (key.includes('白') || key.includes('white') || key.includes('对虾')) return 'white';
  return null;
}

function cultureModeLabel(mode, english) {
  if (mode === 'polyculture') return english ? 'Macro + white shrimp' : '沼虾套白虾';
  if (mode === 'macro') return english ? 'Macro shrimp' : '沼虾模式';
  if (mode === 'tiger') return english ? 'Tiger shrimp' : '金刚虾模式';
  if (mode === 'kuruma') return english ? 'Kuruma prawn' : '日本对虾模式';
  return english ? 'White shrimp' : '白虾模式';
}

function validCultureMode(mode) {
  return ['white', 'polyculture', 'macro', 'tiger', 'kuruma'].includes(mode) ? mode : null;
}

function brandsValue(value) {
  if (value === null || value === undefined || value === '') return {};
  if (typeof value === 'object' && !(value instanceof Date)) {
    const brands = {};
    for (const [name, amountValue] of Object.entries(value)) {
      const amount = numberValue(amountValue);
      const cleanName = String(name).trim();
      if (cleanName && amount !== null && amount > 0) brands[cleanName] = amount;
    }
    return brands;
  }
  const text = String(value).trim();
  if (!text) return {};
  const brands = {};
  const pattern = /([^=＝:：,，;；\n]+?)\s*[=＝:：]\s*([0-9]+(?:\.[0-9]+)?)/g;
  let match = pattern.exec(text);
  while (match) {
    const name = match[1].replace(/^[,，;；\s]+|[,，;；\s]+$/g, '').trim();
    const amount = Number(match[2]);
    if (name && Number.isFinite(amount) && amount > 0) brands[name] = amount;
    match = pattern.exec(text);
  }
  return brands;
}

const FIELD_ALIASES = {
  ponds: {
    name: ['塘口', '塘口名称', '池塘', '池塘名称', '池', 'pond', 'pond name', 'name', 'ponds'],
    areaMu: ['面积', '面积(亩)', '亩数', 'area', 'area (mu)', 'area(mu)', 'mu'],
    cultureMode: ['养殖模式', '养殖方式', '模式', 'culture mode', 'mode'],
    stockingDate: ['放苗日期', '投苗日期', '放苗时间', 'stocking date', 'stock date'],
    whiteShrimpWan: ['白虾放养量', '白虾数量', '白虾存塘', '白虾苗量', '白虾放养数量', 'white stocking', 'white shrimp stocking', 'white shrimp count', 'white count', 'white stocking (×10k)', 'white shrimp stocking (×10k)'],
    macroShrimpWan: ['沼虾放养量', '沼虾数量', '沼虾存塘', '沼虾苗量', '沼虾放养数量', 'macro stocking', 'macro shrimp stocking', 'macro shrimp count', 'macro count', 'macro stocking (×10k)', 'macro shrimp stocking (×10k)'],
    harvestDate: ['抓虾日期', '收虾日期', '收获日期', 'harvest date', 'harvest'],
    whiteHarvestDate: ['白虾抓虾日期', '白虾收虾日期', '白虾收获日期', 'white harvest date', 'white harvest'],
    macroHarvestDate: ['沼虾抓虾日期', '沼虾收虾日期', '沼虾收获日期', 'macro harvest date', 'macro harvest'],
    outputJin: ['产量', '产量(斤)', 'output', 'output (jin)', 'output jin'],
    feedUsedJin: ['投料量', '投料量(斤)', '用料量', '饲料用量', 'feed used', 'feed used (jin)', 'feed used jin'],
    whiteOutputJin: ['白虾产量', '白虾产量(斤)', 'white output', 'white output (jin)', 'white output jin'],
    whiteFeedUsedJin: ['白虾投料量', '白虾用料量', '白虾投料量(斤)', 'white feed used', 'white feed used (jin)', 'white feed used jin'],
    macroOutputJin: ['沼虾产量', '沼虾产量(斤)', 'macro output', 'macro output (jin)', 'macro output jin'],
    macroFeedUsedJin: ['沼虾投料量', '沼虾用料量', '沼虾投料量(斤)', 'macro feed used', 'macro feed used (jin)', 'macro feed used jin'],
  },
  feed: {
    date: ['日期', '投喂日期', '喂料日期', 'date', 'feed date'],
    pond: ['塘口', '池塘', '池', 'pond'],
    day: ['养殖天数', 'culture day', 'day'],
    meal1: ['第1餐', '第1次', '一餐', '第1顿', 'meal 1', 'feed 1'],
    meal2: ['第2餐', '第2次', '二餐', '第2顿', 'meal 2', 'feed 2'],
    meal3: ['第3餐', '第3次', '三餐', '第3顿', 'meal 3', 'feed 3'],
    meal4: ['第4餐', '第4次', '四餐', '第4顿', 'meal 4', 'feed 4'],
    totalJin: ['合计', '合计(斤)', '总投喂', '总投喂量', '合计投喂', 'total', 'total jin', 'total feed'],
    brands: ['品牌/料号', '品牌料号', '品牌', '料号', 'brands', 'brand', 'brands/feed', 'feed brands'],
    operation: ['操作', '操作/用药', '操作用药', 'actions', 'action', 'operation', 'treatment'],
    note: ['备注', '说明', 'notes', 'note'],
  },
  water: {
    date: ['日期', '检测日期', '水质日期', 'date', 'sample date'],
    time: ['时间', '检测时间', '采样时间', 'time', 'sample time'],
    pond: ['塘口', '池塘', '池', 'pond'],
    ph: ['pH', 'pH值', '酸碱度', 'ph'],
    ammonia: ['氨氮', '氨氮(mg/L)', 'ammonia', 'ammonia (mg/L)', 'nh3-n', 'nh3n'],
    nitrite: ['亚盐', '亚硝酸盐', '亚硝酸盐(mg/L)', 'nitrite', 'nitrite (mg/L)', 'no2-n', 'no2n'],
    alkalinity: ['总碱', '总碱度', 'alkalinity', 'alk'],
    hardness: ['总硬', '总硬度', 'hardness'],
    calcium: ['钙', 'calcium', 'ca'],
    magnesium: ['镁', 'magnesium', 'mg'],
    status: ['状态', 'status'],
  },
};

const ALIAS_LOOKUP = {};
for (const [kind, fields] of Object.entries(FIELD_ALIASES)) {
  const lookup = new Map();
  for (const [field, aliases] of Object.entries(fields)) {
    for (const alias of aliases) {
      const key = hkey(alias);
      if (key && !lookup.has(key)) lookup.set(key, field);
    }
  }
  ALIAS_LOOKUP[kind] = lookup;
}

const SHEET_KIND_ALIASES = {
  ponds: ['塘口档案', '塘口表', '塘口', 'ponds', 'pond', 'pond profiles', 'pond profile', 'pond data'],
  feed: ['投喂记录', '投喂表', '投喂', '喂料记录', 'feed', 'feeds', 'feed records', 'feeding records'],
  water: ['水质记录', '水质表', '水质', '水样记录', 'water', 'water records', 'water quality', 'water samples'],
};

const SHEET_KIND_BY_KEY = new Map();
for (const [kind, names] of Object.entries(SHEET_KIND_ALIASES)) {
  for (const name of names) {
    const key = hkey(name);
    if (key && !SHEET_KIND_BY_KEY.has(key)) SHEET_KIND_BY_KEY.set(key, kind);
  }
}

const REQUIRED_PRIMARY_FIELDS = {
  ponds: ['name'],
  feed: ['date', 'pond'],
  water: ['date', 'pond'],
};

function mapHeaderRow(row, kind) {
  const lookup = ALIAS_LOOKUP[kind];
  const fieldMap = {};
  for (let index = 0; index < row.length; index += 1) {
    const key = hkey(row[index]);
    if (!key) continue;
    const field = lookup.get(key);
    if (field && fieldMap[field] === undefined) fieldMap[field] = index;
  }
  return fieldMap;
}

function hasRequiredFields(kind, fieldMap) {
  if (!REQUIRED_PRIMARY_FIELDS[kind].every((field) => fieldMap[field] !== undefined)) return false;
  if (kind === 'ponds') {
    return ['areaMu', 'cultureMode', 'stockingDate', 'whiteShrimpWan', 'macroShrimpWan',
      'harvestDate', 'whiteHarvestDate', 'macroHarvestDate', 'outputJin', 'feedUsedJin',
      'whiteOutputJin', 'whiteFeedUsedJin', 'macroOutputJin', 'macroFeedUsedJin']
      .some((field) => fieldMap[field] !== undefined);
  }
  if (kind === 'feed') {
    return ['meal1', 'meal2', 'meal3', 'meal4', 'totalJin', 'brands', 'operation', 'note']
      .some((field) => fieldMap[field] !== undefined);
  }
  return ['ph', 'ammonia', 'nitrite', 'alkalinity', 'hardness', 'calcium', 'magnesium']
    .some((field) => fieldMap[field] !== undefined);
}

function detectHeader(rows, preferredKind = null) {
  const candidates = [];
  const evaluate = (kind, rowIndex, row) => {
    const fieldMap = mapHeaderRow(row, kind);
    if (!hasRequiredFields(kind, fieldMap)) return;
    candidates.push({
      kind,
      fieldMap,
      headerIndex: rowIndex,
      score: Object.keys(fieldMap).length,
      preferred: kind === preferredKind ? 1 : 0,
    });
  };
  const scan = (kinds) => {
    const limit = Math.min(rows.length, 15);
    for (let rowIndex = 0; rowIndex < limit; rowIndex += 1) {
      if (!Array.isArray(rows[rowIndex])) continue;
      for (const kind of kinds) evaluate(kind, rowIndex, rows[rowIndex]);
    }
  };
  if (preferredKind) scan([preferredKind]);
  if (!candidates.length) scan(['ponds', 'feed', 'water']);
  if (!candidates.length) return null;
  candidates.sort((left, right) => (
    right.preferred - left.preferred
    || right.score - left.score
    || left.headerIndex - right.headerIndex
  ));
  return candidates[0];
}

function decodeTabularText(raw) {
  if (typeof raw === 'string') return raw;
  const bytes = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
  if (bytes[0] === 0xFF && bytes[1] === 0xFE) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xFE && bytes[1] === 0xFF) return new TextDecoder('utf-16be').decode(bytes);
  if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
    return new TextDecoder('utf-8').decode(bytes);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder('gb18030').decode(bytes);
    } catch {
      return new TextDecoder('utf-8').decode(bytes);
    }
  }
}

function readWorkbook(raw, format) {
  try {
    if (format === 'csv' || format === 'tsv') {
      return XLSX.read(decodeTabularText(raw), { type: 'string', cellDates: true });
    }
    const buffer = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
    return XLSX.read(buffer, { type: 'buffer', cellDates: true });
  } catch (error) {
    if (error instanceof UserError) throw error;
    throw new UserError(`无法读取该 ${format.toUpperCase()} 文件，请确认文件未损坏且格式正确`);
  }
}

function readRows(sheet) {
  return XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: '',
    raw: true,
    blankrows: false,
  });
}

function rowHasData(row) {
  return Array.isArray(row) && row.some((cell) => textValue(cell) !== '');
}

function valueAt(row, fieldMap, field) {
  const index = fieldMap[field];
  return index === undefined ? '' : row[index];
}

function setColumnWidths(sheet, widths) {
  sheet['!cols'] = widths.map((width) => ({ wch: width }));
}

function dayDifference(later, earlier) {
  if (!later || !earlier) return null;
  const laterParts = later.split('-').map(Number);
  const earlierParts = earlier.split('-').map(Number);
  return Math.round((
    Date.UTC(laterParts[0], laterParts[1] - 1, laterParts[2])
    - Date.UTC(earlierParts[0], earlierParts[1] - 1, earlierParts[2])
  ) / 86400000);
}

function statusLabel(level, english) {
  if (level === 'danger') return english ? 'Risk' : '风险';
  if (level === 'warn') return english ? 'Watch' : '关注';
  if (level === 'ok') return english ? 'OK' : '正常';
  return '—';
}

function pondExportCounts(pond) {
  const mode = validCultureMode(pond.cultureMode) || (Number(pond?.macroShrimpWan) > 0
    ? (Number(pond?.whiteShrimpWan) > 0 ? 'polyculture' : 'macro')
    : 'white');
  const white = numberValue(pond.whiteShrimpWan) ?? (
    mode === 'polyculture' ? numberValue(pond.whiteDensity) : mode === 'white' ? numberValue(pond.stockingDensity) : null
  );
  const macro = numberValue(pond.macroShrimpWan) ?? (
    mode === 'polyculture' ? numberValue(pond.macroDensity) : mode === 'macro' ? numberValue(pond.stockingDensity) : null
  );
  const other = mode === 'tiger' || mode === 'kuruma' ? numberValue(pond.stockingDensity) : null;
  return { mode, white, macro, other };
}

function feedBrandsText(brands) {
  return Object.entries(brands || {})
    .filter(([, amount]) => Number.isFinite(Number(amount)) && Number(amount) > 0)
    .map(([name, amount]) => `${name}=${Number(amount)}`)
    .join('; ');
}

/**
 * Parse an Excel/CSV workbook into the same backup-shaped object the JSON
 * importer understands. The store then normalizes it through the existing
 * workspace-backup path, so merge/replace and validation stay consistent.
 */
export function parseTabularFile(raw, { fileName = '' } = {}) {
  const format = tabularFileFormat(fileName);
  if (!format) throw new UserError('该文件不是支持的 Excel 或 CSV 格式');
  const workbook = readWorkbook(raw, format);
  const sheetNames = Array.isArray(workbook.SheetNames) ? workbook.SheetNames : [];
  const sections = [];
  for (const sheetName of sheetNames) {
    const sheet = workbook.Sheets?.[sheetName];
    if (!sheet) continue;
    const rows = readRows(sheet);
    if (!rows.length) continue;
    const preferredKind = SHEET_KIND_BY_KEY.get(hkey(sheetName)) || null;
    const detected = detectHeader(rows, preferredKind);
    if (!detected) continue;
    const dataRows = rows.slice(detected.headerIndex + 1).filter(rowHasData);
    sections.push({
      sheetName,
      kind: detected.kind,
      fieldMap: detected.fieldMap,
      rows: dataRows,
    });
  }
  if (!sections.length) {
    throw new UserError('未识别到塘口、投喂或水质工作表；请使用本插件导出的模板或检查表头名称');
  }

  const rawPonds = [];
  const rawFeed = [];
  const rawWater = [];
  const pondByName = new Map();
  let pondSequence = 0;

  const nextPondId = () => {
    pondSequence += 1;
    return `tabular_pond_${pondSequence}`;
  };
  const rememberPond = (id, name) => {
    const key = nameKey(name);
    if (!key) return null;
    if (!pondByName.has(key)) pondByName.set(key, { id, name });
    return pondByName.get(key);
  };
  const ensurePond = (name) => {
    const key = nameKey(name);
    if (!key) return null;
    if (pondByName.has(key)) return pondByName.get(key);
    const id = nextPondId();
    const pond = {
      id,
      name,
      areaMu: null,
      cultureMode: null,
      stockingDate: null,
      whiteShrimpWan: null,
      macroShrimpWan: null,
      harvestDate: null,
      harvestWhiteDate: null,
      harvestMacroDate: null,
      outputJin: null,
      feedUsedJin: null,
      whiteOutputJin: null,
      whiteFeedUsedJin: null,
      macroOutputJin: null,
      macroFeedUsedJin: null,
    };
    rawPonds.push(pond);
    return rememberPond(id, name);
  };

  for (const section of sections) {
    if (section.kind !== 'ponds') continue;
    for (const row of section.rows) {
      const name = textValue(valueAt(row, section.fieldMap, 'name'));
      const pond = {
        id: nextPondId(),
        name,
        areaMu: numberValue(valueAt(row, section.fieldMap, 'areaMu')),
        cultureMode: cultureModeValue(valueAt(row, section.fieldMap, 'cultureMode')),
        stockingDate: dateValue(valueAt(row, section.fieldMap, 'stockingDate')),
        whiteShrimpWan: numberValue(valueAt(row, section.fieldMap, 'whiteShrimpWan')),
        macroShrimpWan: numberValue(valueAt(row, section.fieldMap, 'macroShrimpWan')),
        harvestDate: dateValue(valueAt(row, section.fieldMap, 'harvestDate')),
        harvestWhiteDate: dateValue(valueAt(row, section.fieldMap, 'whiteHarvestDate')),
        harvestMacroDate: dateValue(valueAt(row, section.fieldMap, 'macroHarvestDate')),
        outputJin: numberValue(valueAt(row, section.fieldMap, 'outputJin')),
        feedUsedJin: numberValue(valueAt(row, section.fieldMap, 'feedUsedJin')),
        whiteOutputJin: numberValue(valueAt(row, section.fieldMap, 'whiteOutputJin')),
        whiteFeedUsedJin: numberValue(valueAt(row, section.fieldMap, 'whiteFeedUsedJin')),
        macroOutputJin: numberValue(valueAt(row, section.fieldMap, 'macroOutputJin')),
        macroFeedUsedJin: numberValue(valueAt(row, section.fieldMap, 'macroFeedUsedJin')),
      };
      rawPonds.push(pond);
      rememberPond(pond.id, name);
    }
  }

  for (const section of sections) {
    if (section.kind !== 'feed') continue;
    for (const row of section.rows) {
      const pondName = textValue(valueAt(row, section.fieldMap, 'pond'));
      const date = dateValue(valueAt(row, section.fieldMap, 'date'));
      const pond = date && pondName
        ? ensurePond(pondName)
        : (pondName ? pondByName.get(nameKey(pondName)) : null);
      const meals = ['meal1', 'meal2', 'meal3', 'meal4'].map((field) => numberValue(valueAt(row, section.fieldMap, field)));
      rawFeed.push({
        pondId: pond ? pond.id : null,
        date: date || '',
        day: null,
        meals,
        totalJin: numberValue(valueAt(row, section.fieldMap, 'totalJin')),
        operation: textValue(valueAt(row, section.fieldMap, 'operation')) || null,
        note: textValue(valueAt(row, section.fieldMap, 'note')) || null,
        brands: brandsValue(valueAt(row, section.fieldMap, 'brands')),
      });
    }
  }

  for (const section of sections) {
    if (section.kind !== 'water') continue;
    for (const row of section.rows) {
      const pondName = textValue(valueAt(row, section.fieldMap, 'pond'));
      const date = dateValue(valueAt(row, section.fieldMap, 'date'));
      const ph = numberValue(valueAt(row, section.fieldMap, 'ph'));
      const ammonia = numberValue(valueAt(row, section.fieldMap, 'ammonia'));
      const nitrite = numberValue(valueAt(row, section.fieldMap, 'nitrite'));
      const alkalinity = numberValue(valueAt(row, section.fieldMap, 'alkalinity'));
      const hardness = numberValue(valueAt(row, section.fieldMap, 'hardness'));
      const calcium = numberValue(valueAt(row, section.fieldMap, 'calcium'));
      const magnesium = numberValue(valueAt(row, section.fieldMap, 'magnesium'));
      const hasMetric = [ph, ammonia, nitrite, alkalinity, hardness, calcium, magnesium]
        .some((value) => value !== null);
      const pond = date && pondName && hasMetric
        ? ensurePond(pondName)
        : (pondName ? pondByName.get(nameKey(pondName)) : null);
      rawWater.push({
        pondId: pond ? pond.id : null,
        date: date || '',
        time: timeValue(valueAt(row, section.fieldMap, 'time')) || null,
        ph,
        ammonia,
        nitrite,
        alkalinity,
        hardness,
        calcium,
        magnesium,
      });
    }
  }

  const tableNames = sections.map((section) => section.sheetName);
  const countSections = (kind) => sections.filter((section) => section.kind === kind).length;
  const stats = {
    sourceFormat: format,
    rawTables: sections.length,
    feedTables: countSections('feed'),
    waterTables: countSections('water'),
    pondTables: countSections('ponds'),
    unknownTables: Math.max(0, sheetNames.length - sections.length),
    tableNames,
  };
  const cleanFileName = typeof fileName === 'string' ? fileName.trim() : '';
  const baseName = cleanFileName.replace(/\.(xlsx|xls|csv|tsv)$/i, '') || '导入数据';
  return {
    backup: {
      schemaVersion: 2,
      data: {
        ponds: rawPonds,
        feed: rawFeed,
        water: rawWater,
      },
      source: {
        baseName,
        fileName: cleanFileName || null,
      },
    },
    stats,
  };
}

/**
 * Build a three-sheet workbook from the same normalized records the UI uses.
 * The labels match the tabular importer so an edited export can be imported
 * straight back.
 */
export function buildWorkspaceWorkbook(workspace, analysis = null, { locale = 'zh-CN' } = {}) {
  const english = /^en(?:[-_]|$)/i.test(String(locale || ''));
  const ponds = Array.isArray(workspace?.data?.ponds) ? workspace.data.ponds : [];
  const feed = Array.isArray(workspace?.data?.feed) ? workspace.data.feed : [];
  const water = Array.isArray(workspace?.data?.water) ? workspace.data.water : [];
  const pondNameById = new Map(ponds.map((pond) => [pond.id, pond.name]));
  const pondOrder = new Map(ponds.map((pond, index) => [pond.id, index]));

  const pondHeaders = english
    ? ['Pond', 'Area (mu)', 'Culture mode', 'Stocking date', 'White stocking (×10k)', 'Macro stocking (×10k)', 'Other shrimp stocking (×10k)', 'Harvest date', 'White harvest date', 'Macro harvest date', 'Output (jin)', 'Feed used (jin)', 'White output (jin)', 'White feed used (jin)', 'Macro output (jin)', 'Macro feed used (jin)']
    : ['塘口', '面积(亩)', '养殖模式', '放苗日期', '白虾放养量(万尾)', '沼虾放养量(万尾)', '其他虾放养量(万尾)', '抓虾日期', '白虾抓虾日期', '沼虾抓虾日期', '产量(斤)', '投料量(斤)', '白虾产量(斤)', '白虾投料量(斤)', '沼虾产量(斤)', '沼虾投料量(斤)'];
  const pondRows = [pondHeaders];
  for (const pond of ponds) {
    const counts = pondExportCounts(pond);
    pondRows.push([
      pond.name,
      numberValue(pond.areaMu) ?? '',
      cultureModeLabel(counts.mode, english),
      pond.stockingDate || '',
      counts.white ?? '',
      counts.macro ?? '',
      counts.other ?? '',
      pond.harvestDate || '',
      pond.harvestWhiteDate || '',
      pond.harvestMacroDate || '',
      numberValue(pond.outputJin) ?? '',
      numberValue(pond.feedUsedJin) ?? '',
      numberValue(pond.whiteOutputJin) ?? '',
      numberValue(pond.whiteFeedUsedJin) ?? '',
      numberValue(pond.macroOutputJin) ?? '',
      numberValue(pond.macroFeedUsedJin) ?? '',
    ]);
  }

  const feedHeaders = english
    ? ['Date', 'Pond', 'Culture day', 'Meal 1', 'Meal 2', 'Meal 3', 'Meal 4', 'Total jin', 'Brands', 'Actions', 'Notes']
    : ['日期', '塘口', '养殖天数', '第1餐', '第2餐', '第3餐', '第4餐', '合计(斤)', '品牌/料号', '操作', '备注'];
  const feedRows = [feedHeaders];
  const orderedFeed = feed.slice().sort((left, right) => (
    (pondOrder.get(left.pondId) ?? 9999) - (pondOrder.get(right.pondId) ?? 9999)
    || String(left.date).localeCompare(String(right.date))
  ));
  for (const row of orderedFeed) {
    const pond = ponds.find((item) => item.id === row.pondId);
    let day = Number.isFinite(row.day) ? row.day : null;
    if (day === null && row.date && pond?.stockingDate) {
      const difference = dayDifference(row.date, pond.stockingDate);
      day = difference === null ? null : difference + 1;
    }
    feedRows.push([
      row.date || '',
      pondNameById.get(row.pondId) || '',
      day ?? '',
      row.meals?.[0] ?? '',
      row.meals?.[1] ?? '',
      row.meals?.[2] ?? '',
      row.meals?.[3] ?? '',
      numberValue(row.totalJin) ?? '',
      feedBrandsText(row.brands),
      row.operation || '',
      row.note || '',
    ]);
  }

  const waterHeaders = english
    ? ['Date', 'Time', 'Pond', 'pH', 'Ammonia', 'Nitrite', 'Alkalinity', 'Hardness', 'Calcium', 'Magnesium', 'Status']
    : ['日期', '时间', '塘口', 'pH', '氨氮', '亚盐', '总碱', '总硬', '钙', '镁', '状态'];
  const waterRows = [waterHeaders];
  const assessments = analysis?.waterAssessments || {};
  const orderedWater = water.slice().sort((left, right) => (
    (pondOrder.get(left.pondId) ?? 9999) - (pondOrder.get(right.pondId) ?? 9999)
    || String(left.date).localeCompare(String(right.date))
    || String(left.time || '').localeCompare(String(right.time || ''))
  ));
  for (const row of orderedWater) {
    waterRows.push([
      row.date || '',
      row.time || '',
      pondNameById.get(row.pondId) || '',
      row.ph ?? '',
      row.ammonia ?? '',
      row.nitrite ?? '',
      row.alkalinity ?? '',
      row.hardness ?? '',
      row.calcium ?? '',
      row.magnesium ?? '',
      statusLabel(assessments[row.id]?.level, english),
    ]);
  }

  const workbook = XLSX.utils.book_new();
  const pondSheet = XLSX.utils.aoa_to_sheet(pondRows);
  const feedSheet = XLSX.utils.aoa_to_sheet(feedRows);
  const waterSheet = XLSX.utils.aoa_to_sheet(waterRows);
  setColumnWidths(pondSheet, [14, 10, 16, 12, 16, 16, 16, 12, 14, 14, 12, 12, 14, 16, 14, 16]);
  setColumnWidths(feedSheet, [12, 12, 10, 9, 9, 9, 9, 11, 22, 20, 24]);
  setColumnWidths(waterSheet, [12, 10, 12, 9, 10, 10, 10, 10, 9, 9, 10]);
  XLSX.utils.book_append_sheet(
    workbook,
    pondSheet,
    english ? 'Ponds' : '塘口档案',
  );
  XLSX.utils.book_append_sheet(
    workbook,
    feedSheet,
    english ? 'Feed records' : '投喂记录',
  );
  XLSX.utils.book_append_sheet(
    workbook,
    waterSheet,
    english ? 'Water records' : '水质记录',
  );
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx', compression: true });
}
