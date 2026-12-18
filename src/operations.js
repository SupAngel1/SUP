import { readFile, stat } from 'node:fs/promises';
import { basename } from 'node:path';

import { analyzeWorkspace } from './analysis.js';
import { UserError, asErrorMessage } from './errors.js';
import { translateUserError } from './error-i18n.js';

export const MAX_IMPORT_BYTES = 32 * 1024 * 1024;

export function normalizeLocale(locale) {
  return /^en(?:[-_]|$)/i.test(String(locale || '')) ? 'en' : 'zh-CN';
}

function asArgs(args) {
  return args !== null && typeof args === 'object' && !Array.isArray(args) ? args : {};
}

function requireId(value, label) {
  const id = typeof value === 'string' ? value.trim() : '';
  if (!id) throw new UserError(`缺少${label} ID`);
  return id;
}

function requireConfirm(args, actionLabel) {
  if (args.confirm !== true) {
    throw new UserError(`${actionLabel}会修改或删除现有数据，请传 confirm: true 明确确认后再执行`);
  }
}

function importBytes(raw) {
  return typeof raw === 'string' ? Buffer.byteLength(raw, 'utf8') : Buffer.byteLength(raw);
}

/**
 * One operation layer shared by the HTTP UI endpoint and the Agent tool.
 */
export function createOperations(service, setup = {}) {
  const roundTo = (value, digits = 2) => {
    const factor = 10 ** digits;
    return Math.round((value + Number.EPSILON) * factor) / factor;
  };

  const sumOf = (items, select, digits = 2) =>
    roundTo(items.reduce((total, item) => total + (Number(select(item)) || 0), 0), digits);

  const resolveFarmIdFor = (args) =>
    service.resolveFarmId({ farmId: args.farmId, farmName: args.farmName });

  const resolveExplicitFarmIdFor = async (args) => {
    const hasId = typeof args.id === 'string' && args.id.trim();
    const hasName = typeof args.farmName === 'string' && args.farmName.trim();
    if (!hasId && !hasName) throw new UserError('请指定养殖场 ID 或 farmName');
    return service.resolveFarmId({ farmId: args.id, farmName: args.farmName });
  };

  const workspacePayload = async (locale, farmId) => {
    const workspace = await service.getWorkspace(farmId);
    const analysis = analyzeWorkspace(workspace, { locale });
    return { workspace, analysis };
  };

  const afterMutation = async (locale, extra, options, farmId) => {
    if (options.compact) return extra;
    return { ...extra, ...(await workspacePayload(locale, farmId)) };
  };

  const resolveImportInput = async (args, options) => {
    let raw = args.raw;
    let fileName = typeof args.fileName === 'string' && args.fileName.trim() ? args.fileName.trim() : null;
    if ((raw === undefined || raw === null || raw === '')
      && options.allowPath
      && typeof args.path === 'string'
      && args.path.trim()) {
      const filePath = args.path.trim();
      let info;
      try {
        info = await stat(filePath);
      } catch {
        throw new UserError(`无法读取文件：${filePath}`);
      }
      if (!info.isFile()) throw new UserError('导入路径不是文件');
      if (info.size > MAX_IMPORT_BYTES) {
        throw new UserError(`导入文件超过 ${Math.round(MAX_IMPORT_BYTES / 1024 / 1024)} MB 限制`);
      }
      try {
        raw = await readFile(filePath, 'utf8');
      } catch (error) {
        throw new UserError(`读取文件失败：${asErrorMessage(error)}`);
      }
      fileName = fileName || basename(filePath);
    }
    if (raw === undefined || raw === null || raw === '') {
      throw new UserError('缺少导入文件内容；面板上传请提供 raw，Agent 工具可提供本机 path');
    }
    if (importBytes(raw) > MAX_IMPORT_BYTES) {
      throw new UserError(`导入文件超过 ${Math.round(MAX_IMPORT_BYTES / 1024 / 1024)} MB 限制`);
    }
    return { raw, fileName: fileName || 'import.base' };
  };

  const execute = async (action, rawArgs = {}, options = {}) => {
    const args = asArgs(rawArgs);
    const locale = normalizeLocale(options.locale || args.locale);
    if (typeof action !== 'string' || !action.trim()) throw new UserError('缺少 action');

    switch (action) {
      case 'list_farms': {
        const farms = await service.listFarms();
        const items = farms.map((farm) => {
          const analysis = analyzeWorkspace(farm, { locale });
          const top = analysis.insights[0] || null;
          return {
            id: farm.id,
            name: farm.name,
            location: farm.location ?? null,
            note: farm.note ?? null,
            createdAt: farm.createdAt,
            updatedAt: farm.updatedAt,
            source: farm.source,
            summary: analysis.summary,
            insightCount: analysis.insights.length,
            topInsight: top ? { severity: top.severity, title: top.title, tone: top.tone } : null,
          };
        });
        const overview = {
          farmCount: items.length,
          pondCount: sumOf(items, (item) => item.summary.pondCount, 0),
          totalAreaMu: sumOf(items, (item) => item.summary.totalAreaMu, 2),
          totalFeedJin: sumOf(items, (item) => item.summary.totalFeedJin, 2),
          totalFeedRecords: sumOf(items, (item) => item.summary.totalFeedRecords, 0),
          waterSampleCount: sumOf(items, (item) => item.summary.waterSampleCount, 0),
          dangerWaterCount: sumOf(items, (item) => item.summary.dangerWaterCount, 0),
          watchWaterCount: sumOf(items, (item) => item.summary.watchWaterCount, 0),
        };
        return { farms: items, overview };
      }
      case 'create_farm': {
        const result = await service.createFarm(args);
        return { farm: result.farm };
      }
      case 'update_farm': {
        const farmId = await resolveExplicitFarmIdFor(args);
        const result = await service.updateFarm({ ...args, id: farmId });
        return { farm: result.farm };
      }
      case 'delete_farm': {
        requireConfirm(args, '删除养殖场');
        const farmId = await resolveExplicitFarmIdFor(args);
        const result = await service.deleteFarm(farmId);
        return { ...result, type: 'farm' };
      }
      case 'workspace': {
        const farmId = await resolveFarmIdFor(args);
        return workspacePayload(locale, farmId);
      }
      case 'analysis': {
        const farmId = await resolveFarmIdFor(args);
        const workspace = await service.getWorkspace(farmId);
        const analysis = analyzeWorkspace(workspace, { locale });
        return {
          farm: {
            id: workspace.id,
            name: workspace.name,
            location: workspace.location ?? null,
            note: workspace.note ?? null,
          },
          analysis,
        };
      }
      case 'overview': {
        const farmId = await resolveFarmIdFor(args);
        const { workspace, analysis } = await workspacePayload(locale, farmId);
        return {
          farm: {
            id: workspace.id,
            name: workspace.name,
            location: workspace.location ?? null,
            note: workspace.note ?? null,
          },
          source: workspace.source,
          summary: analysis.summary,
          ponds: analysis.ponds,
          insights: analysis.insights,
        };
      }
      case 'list_ponds': {
        const farmId = await resolveFarmIdFor(args);
        const workspace = await service.getWorkspace(farmId);
        const analysis = analyzeWorkspace(workspace, { locale });
        return { ponds: analysis.ponds };
      }
      case 'list_feed': {
        const farmId = await resolveFarmIdFor(args);
        return service.listFeed({ ...args, farmId });
      }
      case 'list_water': {
        const farmId = await resolveFarmIdFor(args);
        return service.listWater({ ...args, farmId });
      }
      case 'save_pond': {
        const farmId = await resolveFarmIdFor(args);
        const result = await service.savePond(args, farmId);
        return afterMutation(locale, { item: result.item, type: 'pond' }, options, farmId);
      }
      case 'delete_pond': {
        requireConfirm(args, '删除塘口');
        const farmId = await resolveFarmIdFor(args);
        const result = await service.deletePond(requireId(args.id, '塘口'), {
          cascade: args.cascade === true,
          farmId,
        });
        return afterMutation(locale, { ...result, type: 'pond' }, options, farmId);
      }
      case 'save_feed': {
        const farmId = await resolveFarmIdFor(args);
        const result = await service.saveFeed(args, farmId);
        return afterMutation(locale, { item: result.item, type: 'feed' }, options, farmId);
      }
      case 'delete_feed': {
        requireConfirm(args, '删除投喂记录');
        const farmId = await resolveFarmIdFor(args);
        const result = await service.deleteFeed(requireId(args.id, '投喂记录'), farmId);
        return afterMutation(locale, { ...result, type: 'feed' }, options, farmId);
      }
      case 'save_water': {
        const farmId = await resolveFarmIdFor(args);
        const result = await service.saveWater(args, farmId);
        return afterMutation(locale, { item: result.item, type: 'water' }, options, farmId);
      }
      case 'delete_water': {
        requireConfirm(args, '删除水质记录');
        const farmId = await resolveFarmIdFor(args);
        const result = await service.deleteWater(requireId(args.id, '水质记录'), farmId);
        return afterMutation(locale, { ...result, type: 'water' }, options, farmId);
      }
      case 'import': {
        const mode = args.mode === 'replace' ? 'replace' : 'merge';
        if (mode === 'replace') requireConfirm(args, '覆盖导入');
        const farmId = await resolveFarmIdFor(args);
        const input = await resolveImportInput(args, options);
        const result = await service.importBase({ ...input, mode, farmId });
        return afterMutation(locale, { import: result.import, type: 'import' }, options, farmId);
      }
      case 'preview_import': {
        const mode = args.mode === 'replace' ? 'replace' : 'merge';
        const farmId = await resolveFarmIdFor(args);
        const input = await resolveImportInput(args, options);
        const preview = await service.previewImport({ ...input, mode, farmId });
        return { preview };
      }
      case 'agent_chat': {
        const assistant = typeof setup.getAssistant === 'function' ? setup.getAssistant() : null;
        if (!assistant) {
          throw new UserError('工作台 Agent 暂不可用，请确认 DSH 已配置默认模型并完成加载');
        }
        const farmId = await resolveFarmIdFor(args);
        const message = typeof args.message === 'string' ? args.message.trim() : '';
        if (!message) throw new UserError('请输入要交给工作台 Agent 处理的内容');
        return assistant.chat({ farmId, message }, { locale });
      }
      case 'reset': {
        requireConfirm(args, '恢复示例数据');
        const farmId = await resolveFarmIdFor(args);
        const result = await service.resetToSeed(farmId);
        return afterMutation(locale, { import: result.import, type: 'reset' }, options, farmId);
      }
      default:
        throw new UserError(`未知操作：${String(action)}`);
    }
  };

  const handle = async (action, rawArgs = {}, options = {}) => {
    const args = asArgs(rawArgs);
    const locale = normalizeLocale(options.locale || args.locale);
    try {
      return await execute(action, rawArgs, options);
    } catch (error) {
      if (locale === 'en' && error instanceof UserError) {
        const translated = translateUserError(error.message);
        if (translated && translated !== error.message) {
          throw new UserError(translated, error.code);
        }
      }
      throw error;
    }
  };

  return { handle };
}
