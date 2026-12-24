/**
 * English display text for stable host-side validation errors.
 * The Host stores canonical Chinese messages; the operation layer translates
 * them when a request explicitly asks for an English UI. Unknown messages pass
 * through unchanged instead of being mangled by guesswork.
 */

const STATIC = new Map([
  ['导入内容必须是 .base 文件文本或 JSON 文本', 'Import content must be a .base file or JSON text'],
  ['导入文件为空', 'The import file is empty'],
  ['无法解析 .base 文件：不是有效的 JSON', 'Cannot parse .base file: it is not valid JSON'],
  ['无法解析 .base 文件：gzipSnapshot 解压失败', 'Cannot parse .base file: gzipSnapshot decompression failed'],
  ['无法解析 .base 文件：快照 JSON 损坏', 'Cannot parse .base file: snapshot JSON is corrupted'],
  ['无法识别 .base 文件结构：缺少数据快照', 'Unrecognized .base structure: missing data snapshot'],
  ['导入文件不包含任何数据表', 'The import file contains no data tables'],
  ['投喂品牌必须是“品牌=数量”的对象', 'Brands must be an object of brand=amount entries'],
  ['投喂品牌名称过长', 'A brand name is too long'],
  ['至少填写一项水质指标', 'Enter at least one water indicator'],
  ['缺少导入文件内容', 'Import file content is missing'],
  ['导入文件中没有可用的塘口、投喂或水质记录', 'The import file has no usable ponds, feed or water records'],
  ['工作区 JSON 备份格式不正确：缺少 data.ponds / data.feed / data.water', 'Invalid workspace JSON backup: missing data.ponds / data.feed / data.water'],
  ['导入方式必须是 replace 或 merge', 'Import mode must be replace or merge'],
  ['找不到内置示例数据文件 seed.base', 'Built-in sample file seed.base was not found'],
  ['缺少 .base 文件内容', 'Missing .base file content'],
  ['塘口参数格式不正确', 'Invalid pond profile data'],
  ['没有找到要修改的塘口', 'Pond to update was not found'],
  ['缺少塘口 ID', 'Pond ID is required'],
  ['没有找到要删除的塘口', 'Pond to delete was not found'],
  ['投喂记录格式不正确', 'Invalid feed record data'],
  ['没有找到要修改的投喂记录', 'Feed record to update was not found'],
  ['请选择塘口', 'Choose a pond'],
  ['所选塘口不存在', 'The selected pond does not exist'],
  ['该塘口在这一天已有投喂记录，请直接编辑原记录', 'This pond already has a feed record for that date; edit the existing record instead'],
  ['缺少投喂记录 ID', 'Feed record ID is required'],
  ['没有找到要删除的投喂记录', 'Feed record to delete was not found'],
  ['水质记录格式不正确', 'Invalid water record data'],
  ['没有找到要修改的水质记录', 'Water record to update was not found'],
  ['检测时间不能超过 40 个字符', 'Sample time must be at most 40 characters'],
  ['该塘口在这一时间已有水质记录，请编辑原记录或修改检测时间', 'This pond already has a water record at that date and time; edit it or change the sample time'],
  ['缺少水质记录 ID', 'Water record ID is required'],
  ['没有找到要删除的水质记录', 'Water record to delete was not found'],
  ['打样记录格式不正确', 'Invalid sampling record data'],
  ['没有找到要修改的打样记录', 'Sampling record to update was not found'],
  ['该塘口在这一天已有打样记录，请直接编辑原记录', 'This pond already has a sampling record for that date; edit the existing record instead'],
  ['请至少填写一个虾种的规格', 'Fill the size for at least one shrimp species'],
  ['打样规格的虾种与当前养殖模式不匹配', 'The sampling species does not match the pond culture mode'],
  ['缺少打样记录 ID', 'Sampling record ID is required'],
  ['没有找到要删除的打样记录', 'Sampling record to delete was not found'],
  ['抓虾记录格式不正确', 'Invalid harvest record data'],
  ['没有找到要修改的抓虾记录', 'Harvest record to update was not found'],
  ['虾种与当前养殖模式不匹配', 'The shrimp species does not match the pond culture mode'],
  ['请填写抓虾规格', 'Enter the harvest size'],
  ['请填写抓虾产量', 'Enter the harvest yield'],
  ['缺少抓虾记录 ID', 'Harvest record ID is required'],
  ['没有找到要删除的抓虾记录', 'Harvest record to delete was not found'],
  ['缺少 action', 'Missing action'],
  ['导入路径不是文件', 'The import path is not a file'],
  ['缺少导入文件内容；面板上传请提供 raw，Agent 工具可提供本机 path', 'Missing import content; panel uploads provide raw content and the Agent tool may pass a local path'],
  ['缺少工具参数', 'Missing tool arguments'],
  ['请求内容过大', 'Request body is too large'],
  ['请求内容为空', 'Request body is empty'],
  ['请求内容不是有效的 JSON', 'Request body is not valid JSON'],
  ['请求内容必须是 JSON 对象', 'Request body must be a JSON object'],
  ['养殖场参数格式不正确', 'Invalid farm data'],
  ['缺少养殖场 ID', 'Farm ID is required'],
  ['没有找到要修改的养殖场', 'Farm to update was not found'],
  ['没有找到要删除的养殖场', 'Farm to delete was not found'],
  ['没有找到该养殖场', 'Farm not found'],
  ['还没有养殖场，请先新增养殖场', 'No farms yet; create a farm first'],
  ['请先指定养殖场（farmId 或 farmName）', 'Choose a farm first (farmId or farmName)'],
  ['请指定养殖场 ID 或 farmName', 'Specify a farm ID or farmName'],
]);

const FIELD_LABELS = new Map([
  ['面积', 'Area'],
  ['放苗日期', 'Stocking date'],
  ['放苗密度', 'Stocking density'],
  ['白虾密度', 'White shrimp density'],
  ['沼虾密度', 'Macro shrimp density'],
  ['白虾数量', 'White shrimp count'],
  ['沼虾数量', 'Macro shrimp count'],
  ['放养数量', 'Stocking count'],
  ['抓虾日期', 'Harvest date'],
  ['抓白虾日期', 'White harvest date'],
  ['抓沼虾日期', 'Macro harvest date'],
  ['产量', 'Output'],
  ['投料量', 'Feed used'],
  ['白虾产量', 'White shrimp output'],
  ['白虾投料量', 'White shrimp feed used'],
  ['沼虾产量', 'Macro shrimp output'],
  ['沼虾投料量', 'Macro shrimp feed used'],
  ['投喂日期', 'Feed date'],
  ['打样日期', 'Sampling date'],
  ['打样规格', 'Sampling size'],
  ['抓虾规格', 'Harvest size'],
  ['抓虾产量', 'Harvest yield'],
  ['虾种', 'Shrimp species'],
  ['养殖天数', 'Culture day'],
  ['检测日期', 'Sample date'],
  ['pH', 'pH'],
  ['氨氮', 'Ammonia'],
  ['亚盐', 'Nitrite'],
  ['总碱', 'Alkalinity'],
  ['总硬', 'Hardness'],
  ['钙', 'Calcium'],
  ['镁', 'Magnesium'],
  ['塘口名称', 'Pond name'],
  ['名称', 'Name'],
  ['操作内容', 'Actions'],
  ['养殖情况', 'Notes'],
  ['检测时间', 'Sample time'],
  ['第1餐', 'Meal 1'],
  ['第2餐', 'Meal 2'],
  ['第3餐', 'Meal 3'],
  ['第4餐', 'Meal 4'],
  ['养殖场名称', 'Farm name'],
  ['养殖场位置', 'Farm location'],
  ['养殖场备注', 'Farm notes'],
]);

const ID_LABELS = new Map([
  ['塘口', 'pond'],
  ['投喂记录', 'feed record'],
  ['水质记录', 'water record'],
  ['打样记录', 'sampling record'],
  ['抓虾记录', 'harvest record'],
  ['养殖场', 'farm'],
]);

const ACTION_LABELS = new Map([
  ['删除塘口', 'Deleting a pond'],
  ['删除投喂记录', 'Deleting a feed record'],
  ['删除水质记录', 'Deleting a water record'],
  ['删除打样记录', 'Deleting a sampling record'],
  ['删除抓虾记录', 'Deleting a harvest record'],
  ['覆盖导入', 'Replace import'],
  ['恢复示例数据', 'Restoring sample data'],
  ['删除养殖场', 'Deleting a farm'],
]);

function translateField(name) {
  const text = String(name);
  if (FIELD_LABELS.has(text)) return FIELD_LABELS.get(text);
  const brand = text.match(/^品牌「(.+)」数量$/);
  if (brand) return `brand “${brand[1]}” amount`;
  return text;
}

/**
 * @param {string} message canonical Chinese UserError message
 * @returns {string|null} English text, or null when no rule matches
 */
export function translateUserError(message) {
  if (typeof message !== 'string' || !message) return null;
  if (STATIC.has(message)) return STATIC.get(message);

  const rules = [
    [/^(.+?)不能为空（格式 YYYY-MM-DD）$/, (match) => `${translateField(match[1])} is required (YYYY-MM-DD)`],
    [/^(.+?)格式应为 YYYY-MM-DD$/, (match) => `${translateField(match[1])} must be YYYY-MM-DD`],
    [/^(.+?)不是有效日期$/, (match) => `${translateField(match[1])} is not a valid date`],
    [/^(.+?)必须是数字$/, (match) => `${translateField(match[1])} must be a number`],
    [/^(.+?)必须是整数$/, (match) => `${translateField(match[1])} must be an integer`],
    [/^(.+?)不能小于 (.+)$/, (match) => `${translateField(match[1])} must be at least ${match[2]}`],
    [/^(.+?)不能大于 (.+)$/, (match) => `${translateField(match[1])} must be at most ${match[2]}`],
    [/^(.+?)必须是文本$/, (match) => `${translateField(match[1])} must be text`],
    [/^(.+?)不能超过 (\d+) 个字符$/, (match) => `${translateField(match[1])} must be at most ${match[2]} characters`],
    [/^(.+?)不能为空$/, (match) => `${translateField(match[1])} is required`],
    [/^塘口「(.+)」已存在$/, (match) => `Pond “${match[1]}” already exists`],
    [/^养殖场「(.+)」已存在$/, (match) => `Farm “${match[1]}” already exists`],
    [/^没有找到养殖场「(.+)」$/, (match) => `Farm “${match[1]}” was not found`],
    [/^该塘口还有 (\d+) 条投喂记录和 (\d+) 条水质记录，确认一并删除后再试$/, (match) => `This pond still has ${match[1]} feed records and ${match[2]} water records; confirm cascade deletion to continue`],
    [/^缺少(.+) ID$/, (match) => `${ID_LABELS.get(match[1]) || match[1]} ID is required`],
    [/^(.+?)会修改或删除现有数据，请传 confirm: true 明确确认后再执行$/, (match) => `${ACTION_LABELS.get(match[1]) || match[1]} changes or deletes existing data; pass confirm: true after explicit confirmation`],
    [/^无法读取文件：(.+)$/, (match) => `Cannot read file: ${match[1]}`],
    [/^导入文件超过 (\d+) MB 限制$/, (match) => `Import file exceeds the ${match[1]} MB limit`],
    [/^读取文件失败：(.+)$/, (match) => `Failed to read file: ${match[1]}`],
    [/^未知操作：(.+)$/, (match) => `Unknown action: ${match[1]}`],
  ];

  for (const [pattern, render] of rules) {
    const match = message.match(pattern);
    if (match) return render(match);
  }
  return null;
}
