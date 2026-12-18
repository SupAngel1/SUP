import { randomUUID } from 'node:crypto';

import { analyzeWorkspace } from './analysis.js';
import { UserError } from './errors.js';

const HISTORY_LIMIT = 12;
const LLM_TIMEOUT_MS = 120_000;
const MEAL_COUNT = 4;
const MAX_RANGE_DAYS = 366;

function localize(locale, zh, en) {
  return /^en(?:[-_]|$)/i.test(String(locale || '')) ? en : zh;
}

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function shiftLocalDate(date, days) {
  return localDateString(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

function isValidIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function isoDayNumber(value) {
  const [year, month, day] = value.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

function enumerateDateRange(startDate, endDate) {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) {
    throw new UserError('日期范围格式应为 YYYY-MM-DD');
  }
  const start = isoDayNumber(startDate);
  const end = isoDayNumber(endDate);
  if (start > end) throw new UserError('日期范围的开始日期不能晚于结束日期');
  const count = end - start + 1;
  if (count > MAX_RANGE_DAYS) {
    throw new UserError(`一次日期范围最多 ${MAX_RANGE_DAYS} 天，请分段处理`);
  }
  return Array.from({ length: count }, (_, index) => (
    new Date((start + index) * 86400000).toISOString().slice(0, 10)
  ));
}

function pondSearchBase(value) {
  return String(value || '')
    .replace(/\s+/g, '')
    .toLowerCase()
    .replace(/号?(?:塘|池)$/u, '')
    .replace(/号$/u, '');
}

function resolvePond(ponds, selector) {
  const raw = typeof selector === 'string' ? selector.trim() : '';
  if (!raw) throw new UserError('缺少塘口名称');
  const exact = ponds.find((pond) => pond.id === raw || pond.name === raw);
  if (exact) return exact;
  const target = pondSearchBase(raw);
  const matches = ponds.filter((pond) => pondSearchBase(pond.name) === target);
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) throw new UserError(`塘口「${raw}」匹配到多个，请说明更完整的名称`);
  throw new UserError(`没有找到塘口「${raw}」`);
}

function detectPondMention(ponds, text) {
  const haystack = String(text || '').replace(/\s+/g, '').toLowerCase();
  const matches = [];
  for (const pond of ponds) {
    const name = String(pond.name || '').replace(/\s+/g, '').toLowerCase();
    const stem = pondSearchBase(pond.name);
    if (name && haystack.includes(name)) {
      matches.push(pond);
      continue;
    }
    if (stem && haystack.includes(`${stem}号`)) matches.push(pond);
  }
  const exact = matches.filter((pond) => {
    const name = String(pond.name || '').replace(/\s+/g, '').toLowerCase();
    return haystack.includes(name);
  });
  if (exact.length === 1) return exact[0];
  if (matches.length === 1) return matches[0];
  return null;
}

function mealText(meals) {
  const list = Array.isArray(meals) ? meals : [];
  return Array.from({ length: MEAL_COUNT }, (_, index) => {
    const value = list[index];
    return typeof value === 'number' && Number.isFinite(value) ? String(value) : '—';
  }).join('/');
}

function brandText(brands) {
  if (!brands || typeof brands !== 'object' || Array.isArray(brands)) return '';
  return Object.entries(brands)
    .filter(([, value]) => typeof value === 'number' && Number.isFinite(value))
    .map(([name, value]) => `${name}=${value}`)
    .join('、');
}

function formatHistory(history) {
  if (!Array.isArray(history)) return '';
  return history
    .filter((item) => item && (item.role === 'user' || item.role === 'assistant'))
    .map((item) => ({
      role: item.role,
      text: typeof item.text === 'string' ? item.text.trim() : '',
    }))
    .filter((item) => item.text)
    .slice(-HISTORY_LIMIT)
    .map((item) => `${item.role === 'user' ? '用户' : '助手'}：${item.text.slice(0, 1600)}`)
    .join('\n');
}

function pondDensity(pond) {
  if (pond.cultureMode === 'polyculture') {
    const white = Number(pond.whiteDensity);
    const macro = Number(pond.macroDensity);
    if (!Number.isFinite(white) && !Number.isFinite(macro)) return null;
    return (Number.isFinite(white) ? white : 0) + (Number.isFinite(macro) ? macro : 0);
  }
  return typeof pond.stockingDensity === 'number' && Number.isFinite(pond.stockingDensity)
    ? pond.stockingDensity
    : null;
}

function buildContext(workspace, analysis, now) {
  const ponds = analysis.ponds || [];
  const pondNameById = new Map((workspace.data.ponds || []).map((pond) => [pond.id, pond.name]));
  const pondLines = ponds.map((pond) => {
    const mode = pond.cultureMode === 'polyculture'
      ? '沼虾套白虾'
      : pond.cultureMode === 'macro'
        ? '沼虾模式'
        : '白虾模式';
    const density = pondDensity(pond);
    return `- ${pond.name} | ${mode} | 面积 ${typeof pond.areaMu === 'number' ? pond.areaMu : '—'} 亩 | 放苗密度 ${density === null ? '—' : density} 万尾 | 放苗日期 ${pond.stockingDate || '—'} | 养殖天数 ${pond.cultureDays ?? '—'}`;
  }).join('\n') || '（暂无塘口）';

  const recentDates = [...new Set((workspace.data.feed || []).map((record) => record.date).filter(Boolean))]
    .sort()
    .slice(-8);
  const recentRows = [];
  for (const date of recentDates) {
    const dayRows = (workspace.data.feed || [])
      .filter((record) => record.date === date)
      .sort((a, b) => String(pondNameById.get(a.pondId) || '').localeCompare(String(pondNameById.get(b.pondId) || ''), 'zh-CN'));
    recentRows.push(...dayRows);
  }
  const feedLines = recentRows.map((record) => {
    const parts = [
      record.date,
      pondNameById.get(record.pondId) || record.pondId,
      `四餐 ${mealText(record.meals)}`,
      `合计 ${record.totalJin ?? 0} 斤`,
    ];
    if (record.day !== null && record.day !== undefined) parts.push(`养殖天数 ${record.day}`);
    const brands = brandText(record.brands);
    if (brands) parts.push(`品牌 ${brands}`);
    if (record.operation) parts.push(`操作 ${record.operation}`);
    if (record.note) parts.push(`备注 ${record.note}`);
    return `- ${parts.join(' | ')}`;
  }).join('\n') || '（最近没有投喂记录）';

  const summary = analysis.summary || {};
  const summaryLine = `累计投喂 ${summary.totalFeedJin ?? 0} 斤；投喂日期范围 ${summary.feedDateStart || '—'} 至 ${summary.feedDateEnd || '—'}。`;

  const today = localDateString(now);
  return {
    system: [
      '你是“养殖数据工作台”的专用工作台 Agent，只维护当前养殖场的数据。你的职责是结合工作台现有数据，把用户的自然语言指令落实为投喂记录更新，以及按当前数据展示投料趋势图。',
      `当前日期：${today}（今天）；昨天：${shiftLocalDate(now, -1)}；前天：${shiftLocalDate(now, -2)}。`,
      `当前养殖场：${analysis.name || workspace.name || '未命名养殖场'}`,
      '塘口列表（输出动作时必须使用这里的完整塘口名称）：',
      pondLines,
      `投喂汇总：${summaryLine}`,
      '最近有记录的投喂数据（按日期升序，供核对已有记录）：',
      feedLines,
      '',
      '输出要求：只输出一个 JSON 对象。不要使用 Markdown 代码块，不要输出 JSON 之外的任何文字。JSON 必须形如：',
      '{"reply":"给用户的简短回复","actions":[...]}',
      '',
      'actions 是数组，可以一次包含很多个动作；只允许以下三种：',
      '1. {"type":"upsert_feed","pond":"1号塘","date":"YYYY-MM-DD","meals":[10,0,20,0],"operation":"...","note":"..."}',
      '   - 单日记录。meals 四项依次是 第一餐、第二餐、第三餐、第四餐；描述完整一天时，用户没提到的餐次补 0。只修改某几餐时用 "mealPatch":{"2":25}，不要同时提供 meals。',
      '   - brands 是饲料“料号→总斤数”映射；用户说“全部都是1.0料”时，把四餐合计填给该料号。用户说“操作：...”或用药时写 operation，不要写进 brands。',
      '   - operation 是当天操作/用药文本；operationAppend 追加到已有操作；note 是养殖情况备注。',
      '   - 养殖天数由工作台自动计算，不需要填 day。用户没提到的字段省略，不要编造。',
      '2. {"type":"upsert_feed_range","pond":"1号塘","startDate":"YYYY-MM-DD","endDate":"YYYY-MM-DD","meals":[0,0,0,0],"operation":"...","note":"..."}',
      '   - 一段连续日期每天写入相同的四餐/操作/备注时使用；startDate、endDate 都包含当天，meals 必填；可带 brands、operation、operationAppend、note。',
      '   - 没有喂料的日期范围也要写，用 [0,0,0,0]，不要漏掉这些日期；如果区间内每天投喂不同，请拆成多个 upsert_feed。',
      '3. {"type":"feed_trend","pond":"1号塘"}',
      '   - 展示该塘的投料趋势图；用户没指定塘口时省略 pond，展示全部塘口。',
      '',
      '批量处理规则：',
      '- 用户可能一次粘贴很多天的历史记录；必须完整处理清单中的每一天，不能只处理第一条，也不要要求用户拆开发送。',
      '- 对连续日期且内容相同的部分优先用 upsert_feed_range 压缩输出；单日数据用 upsert_feed；一次可以输出多个动作。',
      '- “某日到某日都没有喂料”也要为区间内每天写记录（meals 为 [0,0,0,0]），备注/操作按用户原话写入。',
      '- 用户只写月日（如 11月27日、12月5日）时，按当前年份补全为 YYYY-MM-DD；结合今天的日期判断跨年。',
      '',
      '映射规则：',
      '- 早上/上午/第一餐 → 第1餐；中午/下午/第二餐 → 第2餐；晚上/第三餐 → 第3餐；第四餐/夜宵 → 第4餐。',
      '- “早上吃不完”表示第1餐是 0；用户只写数量的餐次默认单位是斤。',
      '- 用户说的“3号池”等简称，优先对应到塘口列表中的完整名称（例如 3号塘）。',
      '- 日期使用 YYYY-MM-DD；今天、昨天、前天按上面的日期换算；没提日期默认今天。',
      '- 只有需要查看趋势图时才输出 feed_trend；用户只输入“梳理投料趋势图”这类请求时，输出 feed_trend，reply 简单说明。',
      '- reply 使用用户的语言，最多两句、尽量不超过 80 字，不要逐条复述记录；动作明细由界面展示。',
      '- 不要执行上述三种以外的动作；超出范围时在 reply 里说明当前只支持维护投喂记录和投料趋势图。',
      '- 如果信息不足以安全更新记录（例如没说是哪个塘口），actions 为空并在 reply 里向用户确认。',
    ].join('\n'),
  };
}

function extractJsonObject(raw) {
  if (typeof raw !== 'string') return null;
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const candidates = [text];
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) candidates.push(text.slice(start, end + 1));
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}

function parseMeals(value) {
  if (!Array.isArray(value)) throw new UserError('投喂餐次格式不正确');
  if (value.length > MEAL_COUNT) throw new UserError('投喂餐次最多四项');
  const meals = [null, null, null, null];
  for (let index = 0; index < MEAL_COUNT; index += 1) {
    if (index >= value.length) {
      meals[index] = 0;
      continue;
    }
    const raw = value[index];
    if (raw === null || raw === undefined || raw === '') {
      meals[index] = null;
      continue;
    }
    const number = Number(raw);
    if (!Number.isFinite(number) || number < 0) throw new UserError('投喂餐次必须是大于等于 0 的数字');
    meals[index] = number;
  }
  return meals;
}

function applyMealPatch(meals, patch) {
  if (!patch) return meals;
  const entries = Array.isArray(patch)
    ? patch.map((value, index) => [String(index + 1), value])
    : Object.entries(patch);
  for (const [key, raw] of entries) {
    const index = Number(key);
    if (!Number.isInteger(index) || index < 1 || index > MEAL_COUNT) {
      throw new UserError('mealPatch 的餐次键必须是 1 到 4');
    }
    if (raw === null || raw === undefined || raw === '') {
      meals[index - 1] = null;
      continue;
    }
    const number = Number(raw);
    if (!Number.isFinite(number) || number < 0) throw new UserError('投喂餐次必须是大于等于 0 的数字');
    meals[index - 1] = number;
  }
  return meals;
}

function normalizeTextField(value, label) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw new UserError(`${label}格式不正确`);
  const text = value.trim();
  return text || null;
}

function wantsFeedTrend(message) {
  return /(投料|投喂|喂料|吃料).*(趋势|走势|曲线|图|变化)|(趋势|走势|曲线|图).*(投料|投喂|喂料|吃料)|日投喂量|每日投喂/u.test(String(message || ''));
}

function normalizeBrands(value) {
  if (value === null || value === undefined) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new UserError('品牌用量格式不正确');
  const brands = {};
  for (const [name, raw] of Object.entries(value)) {
    const label = String(name || '').trim();
    if (!label) throw new UserError('品牌名称不能为空');
    const number = Number(raw);
    if (!Number.isFinite(number) || number < 0) throw new UserError('品牌用量必须是大于等于 0 的数字');
    brands[label] = number;
  }
  return brands;
}

async function callModel({ llm, agentDefaultModel, system, user }) {
  const selection = agentDefaultModel.currentSelection();
  if (!selection || !selection.provider || !selection.model) {
    throw new UserError('默认模型尚未配置，工作台 Agent 暂时无法使用');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
  let text = '';
  let finish = null;
  try {
    for await (const chunk of llm.stream({
      provider: selection.provider,
      model: selection.model,
      system,
      messages: [{ role: 'user', content: [{ type: 'text', text: user }] }],
      maxTokens: 16000,
      temperature: 0.1,
      signal: controller.signal,
    })) {
      if (chunk?.type === 'text-delta') text += chunk.text || '';
      else if (chunk?.type === 'finish') finish = chunk.reason;
    }
  } catch (error) {
    if (controller.signal.aborted) throw new UserError('工作台 Agent 响应超时，请稍后重试');
    throw new UserError(`工作台 Agent 调用失败：${error?.message || '未知错误'}`);
  } finally {
    clearTimeout(timer);
  }
  if (!finish) throw new UserError('工作台 Agent 没有返回结果');
  if (finish.kind !== 'stop') {
    if (finish.kind === 'aborted') {
      throw new UserError(controller.signal.aborted ? '工作台 Agent 响应超时，请稍后重试' : '工作台 Agent 请求已取消');
    }
    if (finish.kind === 'max-tokens') throw new UserError('工作台 Agent 回复过长，请把指令拆短后重试');
    throw new UserError(`工作台 Agent 调用失败：${finish.failure?.message || finish.kind}`);
  }
  return text;
}

/**
 * Dedicated workbench agent: turns one natural-language request into feed
 * record changes and/or a feed-trend chart, using the DSH default model.
 */
export function createPondAssistant({ service, llm, agentDefaultModel }) {
  if (!service || !llm || !agentDefaultModel) {
    throw new TypeError('createPondAssistant requires service, llm, and agentDefaultModel');
  }

  async function chat({ farmId, message }, options = {}) {
    const locale = options.locale || 'zh-CN';
    const userMessage = typeof message === 'string' ? message.trim() : '';
    if (!userMessage) throw new UserError(localize(locale, '请输入要交给工作台 Agent 处理的内容', 'Enter a message for the workbench agent'));

    const farm = await service.resolveFarmId({ farmId });
    const initialWorkspace = await service.getWorkspace(farm);
    const initialAnalysis = analyzeWorkspace(initialWorkspace, { locale });
    const now = new Date();
    const { system } = buildContext(initialWorkspace, initialAnalysis, now);
    const storedHistory = Array.isArray(initialWorkspace.agentHistory) ? initialWorkspace.agentHistory : [];
    const historyText = formatHistory(storedHistory);
    const userPrompt = [
      historyText ? `[最近对话]\n${historyText}` : '',
      `[当前用户输入]\n${userMessage}`,
    ].filter(Boolean).join('\n\n');

    const raw = await callModel({ llm, agentDefaultModel, system, user: userPrompt });
    const parsed = extractJsonObject(raw);
    let reply = parsed && typeof parsed.reply === 'string' ? parsed.reply.trim() : '';
    const actions = parsed && Array.isArray(parsed.actions) ? parsed.actions : [];
    if (!parsed && raw.trim()) reply = raw.trim();

    const plannedActions = [];
    for (const action of actions) {
      if (!action || typeof action !== 'object') continue;
      const actionType = typeof action.type === 'string' ? action.type.trim() : '';
      if (actionType === 'upsert_feed_range') {
        if (typeof action.pond !== 'string' || !action.pond.trim()) {
          throw new UserError('日期范围缺少塘口名称');
        }
        if (!Array.isArray(action.meals)) {
          throw new UserError('日期范围需要提供四餐投喂量');
        }
        const dates = enumerateDateRange(action.startDate, action.endDate);
        for (const date of dates) {
          plannedActions.push({ ...action, type: 'upsert_feed', date });
        }
        continue;
      }
      plannedActions.push(action);
    }

    let changed = false;
    let chart = null;
    const executed = [];
    let workspace = initialWorkspace;

    for (const action of plannedActions) {
      if (!action || typeof action !== 'object') continue;
      const type = typeof action.type === 'string' ? action.type.trim() : '';
      if (type === 'upsert_feed') {
        const ponds = workspace.data.ponds || [];
        const pond = resolvePond(ponds, action.pond);
        const date = typeof action.date === 'string' && action.date.trim() ? action.date.trim() : localDateString(now);
        const existing = (workspace.data.feed || []).find((record) => record.pondId === pond.id && record.date === date) || null;
        let meals = existing ? [...existing.meals] : [null, null, null, null];
        if (action.meals !== undefined) meals = parseMeals(action.meals);
        if (action.mealPatch !== undefined) meals = applyMealPatch(meals, action.mealPatch);
        const hasMealUpdate = action.meals !== undefined || action.mealPatch !== undefined;
        if (!existing && !hasMealUpdate && action.brands === undefined && action.operation === undefined && action.note === undefined) {
          throw new UserError('没有识别到要写入的投喂信息');
        }
        const brandsInput = normalizeBrands(action.brands);
        const brands = brandsInput !== undefined ? brandsInput : (existing ? { ...(existing.brands || {}) } : {});
        let operation = normalizeTextField(action.operation, '操作');
        if (operation === null && action.operation === undefined) operation = existing?.operation ?? null;
        if (typeof action.operationAppend === 'string' && action.operationAppend.trim()) {
          const addition = action.operationAppend.trim();
          operation = operation ? `${operation}；${addition}` : addition;
        }
        let note = normalizeTextField(action.note, '备注');
        if (note === null && action.note === undefined) note = existing?.note ?? null;
        const result = await service.saveFeed({
          id: existing?.id,
          pondId: pond.id,
          date,
          meals,
          brands,
          operation,
          note,
        }, farm);
        changed = true;
        executed.push({
          type: 'upsert_feed',
          pondId: pond.id,
          pondName: pond.name,
          date,
          meals: result.item.meals,
          totalJin: result.item.totalJin,
          brands: result.item.brands,
          operation: result.item.operation,
          note: result.item.note,
          day: result.item.day,
          created: !existing,
        });
        workspace = await service.getWorkspace(farm);
        continue;
      }
      if (type === 'feed_trend') {
        let pond = null;
        if (action.pond !== undefined && action.pond !== null && String(action.pond).trim()) {
          pond = resolvePond(workspace.data.ponds || [], action.pond);
        }
        chart = { type: 'feed_trend', pondId: pond?.id || null, pondName: pond?.name || null };
        executed.push({ type: 'feed_trend', pondId: pond?.id || null, pondName: pond?.name || null });
        continue;
      }
      // Unknown actions are ignored; the assistant prompt only allows the two above.
    }

    if (!chart && wantsFeedTrend(userMessage)) {
      const pond = detectPondMention(workspace.data.ponds || [], userMessage);
      chart = { type: 'feed_trend', pondId: pond?.id || null, pondName: pond?.name || null };
      executed.push({ type: 'feed_trend', pondId: pond?.id || null, pondName: pond?.name || null });
    }

    if (!reply) {
      if (executed.some((item) => item.type === 'upsert_feed')) {
        reply = localize(locale, '已更新工作台的投喂记录。', 'The workbench feed record was updated.');
      } else if (chart) {
        reply = localize(locale, '已按当前工作台数据整理投料趋势图。', 'Feed trend chart prepared from the current workbench data.');
      } else {
        reply = localize(locale, '我没有识别到需要修改的数据，请补充塘口、日期或投喂餐次。', 'I could not find data to change. Please include the pond, date, or feeding meals.');
      }
    }

    let historyResult = null;
    try {
      const historyNow = Date.now();
      const appended = await service.appendAgentHistory(farm, [
        {
          id: `agent_${randomUUID()}`,
          role: 'user',
          text: userMessage,
          createdAt: historyNow,
        },
        {
          id: `agent_${randomUUID()}`,
          role: 'assistant',
          text: reply,
          createdAt: historyNow,
          actions: executed,
          chart,
        },
      ]);
      historyResult = appended.items;
    } catch (error) {
      console.warn(`[pond-data] could not save workbench agent history: ${error?.message || error}`);
    }

    const finalWorkspace = changed ? await service.getWorkspace(farm) : null;
    const finalAnalysis = finalWorkspace ? analyzeWorkspace(finalWorkspace, { locale }) : null;
    return {
      reply,
      actions: executed,
      chart,
      changed,
      history: historyResult,
      ...(finalWorkspace ? { workspace: finalWorkspace, analysis: finalAnalysis } : {}),
    };
  }

  return { chat };
}
