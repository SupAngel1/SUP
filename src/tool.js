import { UserError } from './errors.js';

const ACTIONS = [
  'list_farms',
  'create_farm',
  'update_farm',
  'delete_farm',
  'overview',
  'analysis',
  'list_ponds',
  'list_feed',
  'list_water',
  'preview_import',
  'import',
  'reset',
  'save_pond',
  'delete_pond',
  'save_feed',
  'delete_feed',
  'save_water',
  'delete_water',
];

function fmt(value, digits = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value);
}

function statusLabel(level) {
  return level === 'danger' ? '风险' : level === 'warn' ? '关注' : level === 'ok' ? '正常' : '—';
}

function cultureModeLabel(mode) {
  if (mode === 'polyculture') return '沼虾套白虾';
  if (mode === 'macro') return '沼虾模式';
  if (mode === 'tiger') return '金刚虾模式';
  if (mode === 'kuruma') return '日本对虾模式';
  return '白虾模式';
}

function renderOverview(value) {
  const lines = [];
  const summary = value.summary;
  const source = value.source || {};
  lines.push(`## 养殖工作平台${value.farm && value.farm.name ? ` · ${value.farm.name}` : ''}`);
  lines.push(`- 数据集：${source.baseName || '—'}${source.fileName ? `（${source.fileName}）` : ''}`);
  const otherWan = summary.totalOtherWan > 0 ? `、其他虾 ${fmt(summary.totalOtherWan, 2)}` : '';
  lines.push(
    `- 塘口 ${summary.pondCount} 口，面积 ${fmt(summary.totalAreaMu, 2)} 亩，存塘 ${fmt(summary.totalStockingWan, 2)} 万尾（白虾 ${fmt(summary.totalWhiteWan, 2)}、沼虾 ${fmt(summary.totalMacroWan, 2)}${otherWan}）`,
  );
  lines.push(
    `- 累计投喂 ${fmt(summary.totalFeedJin, 1)} 斤，投喂 ${summary.totalFeedPositiveDays} 塘·天，日均 ${fmt(summary.avgDailyFeedJin, 2)} 斤`,
  );
  lines.push(
    `- 有效水质样本 ${summary.waterSampleCount} 条（风险 ${summary.dangerWaterCount} 条、关注 ${summary.watchWaterCount} 条）`,
  );
  lines.push(`- 数据范围：${summary.dateStart || '—'} 至 ${summary.dateEnd || '—'}（${summary.spanDays} 天）`);
  lines.push('');
  lines.push('### 塘口概览');
  lines.push('| 塘口 | 面积(亩) | 存塘(万尾) | 累计投喂(斤) | 斤/万尾 | 峰值(斤) | 水样 | 最新风险 |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|---|');
  for (const pond of value.ponds || []) {
    lines.push(
      `| ${pond.name} | ${fmt(pond.areaMu, 2)} | ${fmt(pond.stocking, 2)} | ${fmt(pond.feed.totalJin, 1)} | ${fmt(pond.feed.feedPerWan, 1)} | ${fmt(pond.feed.peakJin, 1)} | ${pond.water.count} | ${statusLabel(pond.water.latestLevel)} |`,
    );
  }
  lines.push('');
  lines.push('### 重点洞察');
  const insights = value.insights || [];
  if (!insights.length) lines.push('- 当前没有触发的风险洞察。');
  for (const insight of insights.slice(0, 8)) {
    lines.push(`- [${insight.severity}] ${insight.title}：${insight.detail}`);
  }
  if (insights.length > 8) lines.push(`- 其余 ${insights.length - 8} 条洞察请在侧栏「养殖工作平台」查看。`);
  return lines.join('\n');
}

function renderAnalysis(value) {
  return renderOverview({
    farm: value.farm,
    source: value.analysis.summary.source || {},
    summary: value.analysis.summary,
    ponds: value.analysis.ponds,
    insights: value.analysis.insights,
  });
}

function renderPonds(value) {
  const lines = ['## 塘口列表', '| 塘口 | 模式 | 面积(亩) | 放苗日期 | 白虾/沼虾/其他(万尾) | 放苗密度(万尾) | 累计投喂(斤) | FCR |', '|---|---|---:|---|---:|---:|---:|---:|'];
  for (const pond of value.ponds || []) {
    const mode = pond.cultureMode || 'white';
    const whiteDensity = typeof pond.whiteDensity === 'number' && Number.isFinite(pond.whiteDensity) ? pond.whiteDensity : null;
    const macroDensity = typeof pond.macroDensity === 'number' && Number.isFinite(pond.macroDensity) ? pond.macroDensity : null;
    const density = mode === 'polyculture'
      ? (whiteDensity !== null || macroDensity !== null ? (whiteDensity ?? 0) + (macroDensity ?? 0) : null)
      : (typeof pond.stockingDensity === 'number' && Number.isFinite(pond.stockingDensity) ? pond.stockingDensity : null);
    const other = mode === 'tiger' || mode === 'kuruma' ? density : null;
    lines.push(
      `| ${pond.name} | ${cultureModeLabel(mode)} | ${fmt(pond.areaMu, 2)} | ${pond.stockingDate || '—'} | ${fmt(pond.whiteShrimpWan, 2)} / ${fmt(pond.macroShrimpWan, 2)} / ${fmt(other, 2)} | ${fmt(density, 2)} | ${fmt(pond.feed.totalJin, 1)} | ${fmt(pond.fcr, 2)} |`,
    );
  }
  return lines.join('\n');
}

function renderFarms(value) {
  const lines = ['## 养殖场列表'];
  lines.push('| 养殖场 | ID | 位置 | 塘口 | 面积(亩) | 累计投喂(斤) | 水样 | 风险提示 |');
  lines.push('|---|---|---|---:|---:|---:|---:|---|');
  for (const farm of value.farms || []) {
    lines.push(
      `| ${farm.name} | ${farm.id} | ${farm.location || '—'} | ${farm.summary.pondCount} | ${fmt(farm.summary.totalAreaMu, 2)} | ${fmt(farm.summary.totalFeedJin, 1)} | ${farm.summary.waterSampleCount} | ${farm.topInsight ? `[${farm.topInsight.severity}] ${farm.topInsight.title}` : '—'} |`,
    );
  }
  const overview = value.overview || {};
  lines.push('');
  lines.push(`合计：${overview.farmCount ?? (value.farms || []).length} 个养殖场、${overview.pondCount ?? 0} 口塘、${fmt(overview.totalAreaMu, 2)} 亩、累计投喂 ${fmt(overview.totalFeedJin, 1)} 斤、有效水样 ${overview.waterSampleCount ?? 0} 条。`);
  lines.push('提示：养殖场动作可使用 farmId 或 farmName 定位，名称重复时需使用 farmId。');
  return lines.join('\n');
}

function renderFarmMutation(farm) {
  return `已保存养殖场「${farm.name}」（ID：${farm.id}）${farm.location ? `，位置：${farm.location}` : ''}。`;
}

function renderFeed(value) {
  const lines = [`## 投喂记录（显示 ${value.items?.length || 0} / 共 ${value.total} 条）`];
  lines.push('| 日期 | 塘口 | 合计(斤) | 第1–4餐 | 操作/备注 | 品牌 |');
  lines.push('|---|---|---:|---|---|---|');
  const rows = (value.items || []).slice(0, 30);
  for (const row of rows) {
    const meals = (row.meals || []).map((item) => (item === null || item === undefined ? '—' : fmt(item, 2))).join('/');
    const note = [row.operation, row.note].filter(Boolean).join('；') || '—';
    const brands = Object.entries(row.brands || {})
      .map(([name, amount]) => `${name}=${fmt(amount, 2)}`)
      .join(' ') || '—';
    lines.push(`| ${row.date} | ${row.pondName} | ${fmt(row.totalJin, 2)} | ${meals} | ${note} | ${brands} |`);
  }
  if ((value.items || []).length > rows.length) lines.push(`\n> 仅显示前 ${rows.length} 条，可缩小日期范围或增大 limit。`);
  return lines.join('\n');
}

function renderWater(value) {
  const lines = [`## 水质记录（显示 ${value.items?.length || 0} / 共 ${value.total} 条）`];
  lines.push('| 日期 | 时间 | 塘口 | pH | 氨氮 | 亚盐 | 总碱 | 总硬 | 风险 |');
  lines.push('|---|---|---|---:|---:|---:|---:|---:|---|');
  const rows = (value.items || []).slice(0, 30);
  for (const row of rows) {
    lines.push(
      `| ${row.date} | ${row.time || '—'} | ${row.pondName} | ${fmt(row.ph, 2)} | ${fmt(row.ammonia, 2)} | ${fmt(row.nitrite, 2)} | ${fmt(row.alkalinity, 1)} | ${fmt(row.hardness, 1)} | ${statusLabel(row.status)} |`,
    );
  }
  if ((value.items || []).length > rows.length) lines.push(`\n> 仅显示前 ${rows.length} 条，可缩小日期范围或增大 limit。`);
  return lines.join('\n');
}

function renderMutation(value) {
  if (value.import) {
    const mode = value.import.mode;
    const added = value.import.added || {};
    const updated = value.import.updated || {};
    if (mode === 'seed' || mode === 'reset') {
      return `已恢复示例数据：塘口 ${added.ponds || 0} 个、投喂记录 ${added.feed || 0} 条、水质记录 ${added.water || 0} 条。`;
    }
    if (mode === 'replace') {
      return `已覆盖导入：塘口 ${added.ponds || 0} 个、投喂记录 ${added.feed || 0} 条、水质记录 ${added.water || 0} 条。`;
    }
    return `已合并导入：新增塘口 ${added.ponds || 0} 个、投喂 ${added.feed || 0} 条、水质 ${added.water || 0} 条；更新塘口 ${updated.ponds || 0} 个、投喂 ${updated.feed || 0} 条、水质 ${updated.water || 0} 条。`;
  }
  if (value.deleted) {
    if (value.type === 'farm') {
      return `已删除养殖场「${value.item?.name || ''}」，同时删除塘口 ${value.deletedPonds || 0} 个、投喂记录 ${value.deletedFeed || 0} 条、水质记录 ${value.deletedWater || 0} 条。`;
    }
    if (value.type === 'pond') {
      return `已删除塘口「${value.item?.name || ''}」，同时删除投喂记录 ${value.deletedFeed || 0} 条、水质记录 ${value.deletedWater || 0} 条。`;
    }
    return `已删除${value.type === 'feed' ? '投喂' : '水质'}记录。`;
  }
  if (value.item) {
    if (value.type === 'pond') return `已保存塘口「${value.item.name}」。`;
    if (value.type === 'feed') return `已保存 ${value.item.date} 的投喂记录（${fmt(value.item.totalJin, 2)} 斤）。`;
    if (value.type === 'water') return `已保存 ${value.item.date}${value.item.time ? ` ${value.item.time}` : ''} 的水质记录。`;
  }
  return JSON.stringify(value);
}

function renderPreview(preview) {
  const added = preview.added || {};
  const updated = preview.updated || {};
  const current = preview.current || {};
  const next = preview.next || {};
  if (preview.mode === 'replace') {
    return `覆盖导入预览：将清空当前 ${current.ponds} 个塘口 / ${current.feed} 条投喂 / ${current.water} 条水质，写入 ${next.ponds} 个塘口 / ${next.feed} 条投喂 / ${next.water} 条水质。`;
  }
  return `合并导入预览：新增 ${added.ponds} 个塘口 / ${added.feed} 条投喂 / ${added.water} 条水质；更新 ${updated.ponds} 个塘口 / ${updated.feed} 条投喂 / ${updated.water} 条水质；合并后共 ${next.ponds} 个塘口 / ${next.feed} 条投喂 / ${next.water} 条水质。`;
}

export function formatToolResult(value) {
  if (!value || typeof value !== 'object') return [{ type: 'text', text: String(value ?? '') }];
  let text;
  if (value.preview) text = renderPreview(value.preview);
  else if (value.import || value.deleted || value.item) text = renderMutation(value);
  else if (value.farms) text = renderFarms(value);
  else if (value.farm && !value.summary && !value.analysis) text = renderFarmMutation(value.farm);
  else if (value.summary && value.ponds) text = renderOverview(value);
  else if (value.analysis) text = renderAnalysis(value);
  else if (value.ponds) text = renderPonds(value);
  else if (value.items && value.items.some((item) => 'totalJin' in item)) text = renderFeed(value);
  else if (value.items && value.items.some((item) => 'ph' in item || 'ammonia' in item)) text = renderWater(value);
  else text = JSON.stringify(value, null, 2);
  return [{ type: 'text', text }];
}

const nullableNumber = {
  anyOf: [{ type: 'number' }, { type: 'null' }],
};

export function createPondTool(operations) {
  return {
    name: 'pond_data',
    description:
      '养殖工作平台（多养殖场）：每个养殖场有独立的塘口、投喂、水质与分析工作区。' +
      '养殖场动作包括 list_farms、create_farm、update_farm、delete_farm；其余动作默认作用于指定养殖场，只有一个养殖场时可省略 farmId/farmName。' +
      '读取动作包括 overview（总览与分析）、analysis、list_ponds、list_feed、list_water、preview_import（只计算导入变化，不写入）；' +
      '写入动作包括 save_pond、save_feed、save_water、delete_pond、delete_feed、delete_water、import、reset。' +
      '投喂记录的养殖天数按所在塘口的放苗日期和投喂日期自动计算（放苗当天为第 1 天），无需手动填写。' +
      'save_pond 的养殖模式为 cultureMode=white（白虾模式）/polyculture（沼虾套白虾）/macro（沼虾模式）/tiger（金刚虾模式）/kuruma（日本对虾模式），放苗密度为整个塘口的放养量（万尾），不是亩均；套养模式按虾种分别填写全塘密度、抓虾日期、产量和投料量，其他单养模式与白虾模式字段相同。' +
      '数据保存在本机 DSH 数据目录，导入同时支持 .base、Excel（.xlsx/.xls）、CSV/TSV 与插件导出的工作区 JSON；删除、重置和覆盖导入需要 confirm:true，import 的 path 仅在本机路径可读时使用。',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ACTIONS,
          description: '要执行的动作。读优先用 overview / list_*；preview_import 只预览导入影响；写动作会立即落盘。',
        },
        confirm: {
          type: 'boolean',
          description: '删除、重置示例数据或 replace 覆盖导入时必须为 true。',
        },
        path: {
          type: 'string',
          description: 'import 动作的本机文件路径（.base、Excel、CSV/TSV 或工作区 JSON）；与 raw 二选一，面板上传不需要此字段。',
        },
        fileName: { type: 'string', description: '导入时记录的文件名。' },
        mode: {
          type: 'string',
          enum: ['merge', 'replace'],
          description: 'import 方式：merge（默认，按塘口+日期/时间合并更新）或 replace（覆盖全部现有数据，需 confirm:true）。',
        },
        id: { type: 'string', description: '记录、塘口或养殖场 ID（编辑或删除时使用）；update_farm / delete_farm 也可用 farmName 代替。' },
        name: { type: 'string', description: '塘口名称（save_pond）或养殖场名称（create_farm / update_farm）。' },
        farmId: { type: 'string', description: '养殖场 ID。养殖场相关动作需要它；只有一个养殖场时可省略，也可用 farmName 代替。' },
        farmName: { type: 'string', description: '养殖场名称，用于代替 farmId 定位养殖场；名称需唯一。' },
        location: { type: 'string', description: '养殖场位置/地址（create_farm / update_farm）。' },
        note: { type: 'string', description: '养殖情况备注（save_feed）或养殖场备注（create_farm / update_farm）。' },
        pondId: { type: 'string', description: '塘口 ID（记录写入或筛选）。' },
        pondName: { type: 'string', description: '塘口名称（查询筛选）。' },
        date: { type: 'string', description: '日期 YYYY-MM-DD。' },
        start: { type: 'string', description: '查询起始日期 YYYY-MM-DD。' },
        end: { type: 'string', description: '查询结束日期 YYYY-MM-DD。' },
        time: { type: 'string', description: '水质检测时间，如 早上8:00。' },
        day: {
          anyOf: [{ type: 'number' }, { type: 'null' }],
          description: '兼容字段；养殖天数按塘口放苗日期和投喂日期自动计算，传入会被忽略。',
        },
        meals: {
          type: 'array',
          items: nullableNumber,
          minItems: 4,
          maxItems: 4,
          description: 'save_feed 的四餐投喂量（斤），依次为第一至第四餐；未记录某餐用 null。',
        },
        operation: { type: 'string', description: '投喂当天操作/用药等。' },
        brands: {
          type: 'object',
          additionalProperties: { type: 'number' },
          description: '品牌/料号到数量的映射，如 {"1P#": 20, "转肝健06": 2}。',
        },
        ph: nullableNumber,
        ammonia: nullableNumber,
        nitrite: nullableNumber,
        alkalinity: nullableNumber,
        hardness: nullableNumber,
        calcium: nullableNumber,
        magnesium: nullableNumber,
        areaMu: nullableNumber,
        stockingDate: { anyOf: [{ type: 'string' }, { type: 'null' }], description: '放苗日期 YYYY-MM-DD。' },
        cultureMode: {
          type: 'string',
          enum: ['white', 'polyculture', 'macro', 'tiger', 'kuruma'],
          description: '养殖模式：white=白虾模式，polyculture=沼虾套白虾，macro=沼虾模式，tiger=金刚虾模式，kuruma=日本对虾模式。',
        },
        stockingDensity: nullableNumber,
        harvestDate: { anyOf: [{ type: 'string' }, { type: 'null' }], description: '单养模式的抓虾日期 YYYY-MM-DD。' },
        whiteDensity: nullableNumber,
        macroDensity: nullableNumber,
        whiteOutputJin: nullableNumber,
        whiteFeedUsedJin: nullableNumber,
        macroOutputJin: nullableNumber,
        macroFeedUsedJin: nullableNumber,
        whiteShrimpWan: nullableNumber,
        macroShrimpWan: nullableNumber,
        harvestWhiteDate: { anyOf: [{ type: 'string' }, { type: 'null' }] },
        harvestMacroDate: { anyOf: [{ type: 'string' }, { type: 'null' }] },
        outputJin: nullableNumber,
        feedUsedJin: nullableNumber,
        cascade: { type: 'boolean', description: 'delete_pond 时是否一并删除该塘口的投喂和水质记录。' },
        query: { type: 'string', description: 'list_feed / list_water 的文本搜索。' },
        limit: { type: 'integer', minimum: 1, maximum: 500, description: 'list_* 返回条数，默认 100。' },
        offset: { type: 'integer', minimum: 0, description: 'list_* 分页起点，默认 0。' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => formatToolResult(value),
    },
    timeoutMs: 30000,
    isConcurrencySafe: () => false,
    async execute(args) {
      if (!args || typeof args !== 'object') throw new UserError('缺少工具参数');
      return operations.handle(args.action, args, { allowPath: true, locale: 'zh-CN', compact: true });
    },
  };
}
