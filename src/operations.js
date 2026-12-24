import { readFile, stat } from 'node:fs/promises';
import { basename } from 'node:path';

import { analyzeWorkspace } from './analysis.js';
import { stripPrivateChatFields } from './chat-history.js';
import {
  classifyDocument, convertOfficeToPdf, extractPdfText, isOfficeKind, officeExtensionFor, officeSourceFor,
} from './documents.js';
import { UserError, asErrorMessage } from './errors.js';
import { translateUserError } from './error-i18n.js';
import { renderMarkdown, MAX_MARKDOWN_CHARS } from './markdown.js';
import { buildWorkspaceWorkbook, tabularFileFormat, XLSX_FILE_MIME } from './tabular.js';

export const MAX_IMPORT_BYTES = 32 * 1024 * 1024;
const MAX_VOICE_BYTES = 4 * 1024 * 1024;
const MAX_VIEWER_BYTES = 30 * 1024 * 1024;
const MAX_VIEWER_TEXT_CHARS = 500_000;
const MAX_VIEWER_IMAGES = 20;

function dailyFeedTrend(farm) {
  const byDate = new Map();
  const rows = Array.isArray(farm?.data?.feed) ? farm.data.feed : [];
  for (const row of rows) {
    if (!row || typeof row.date !== 'string' || !row.date) continue;
    const value = Number(row.totalJin);
    if (!Number.isFinite(value)) continue;
    byDate.set(row.date, (byDate.get(row.date) || 0) + value);
  }
  const dates = [...byDate.keys()].sort();
  return {
    dates,
    values: dates.map((date) => Math.round(((byDate.get(date) || 0) + Number.EPSILON) * 100) / 100),
  };
}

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

function archiveReviewFor(workspace, pondId, cycleId, locale) {
  const pond = (workspace?.data?.ponds || []).find((item) => item.id === pondId);
  if (!pond) throw new UserError('没有找到该塘口');
  const cycle = (pond.archivedCycles || []).find((item) => item.id === cycleId);
  if (!cycle) throw new UserError('没有找到该封存批次');
  const profile = cycle.profile && typeof cycle.profile === 'object' && !Array.isArray(cycle.profile)
    ? cycle.profile
    : {};
  const reviewPond = {
    ...profile,
    id: pond.id,
    name: pond.name,
  };
  const reviewWorkspace = {
    schemaVersion: 2,
    id: workspace.id,
    name: workspace.name,
    location: workspace.location ?? null,
    source: null,
    data: {
      ponds: [reviewPond],
      feed: Array.isArray(cycle.feed) ? cycle.feed : [],
      water: Array.isArray(cycle.water) ? cycle.water : [],
    },
  };
  const analysis = analyzeWorkspace(reviewWorkspace, {
    locale,
    ...(cycle.endedAt ? { asOfDate: cycle.endedAt } : {}),
  });
  return { pond, cycle, reviewWorkspace, analysis };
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
  if (workspace && Array.isArray(workspace.agentHistory)) {
    workspace.agentHistory = stripPrivateChatFields(workspace.agentHistory);
  }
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
      && typeof args.rawBase64 === 'string'
      && args.rawBase64.trim()) {
      raw = Buffer.from(args.rawBase64.trim(), 'base64');
    }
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
        raw = tabularFileFormat(basename(filePath))
          ? await readFile(filePath)
          : await readFile(filePath, 'utf8');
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

  const resolveSpeechProvider = (speech) => {
    if (typeof speech?.snapshot !== 'function') return null;
    const snapshot = speech.snapshot();
    const provider = snapshot?.providers?.find((item) => item.id === snapshot?.selection?.providerId);
    if (!provider) {
      throw new UserError('尚未配置可用的语音识别服务，请先在 DSH 语音输入设置中配置');
    }
    return provider;
  };

  const speechProviderReady = (provider) => (
    !provider || ['ready', 'standby', 'waking'].includes(provider.preparation?.phase)
  );

  const findChatAttachment = (workspace, attachmentId) => {
    const history = Array.isArray(workspace?.agentHistory) ? workspace.agentHistory : [];
    for (const entry of history) {
      if (!Array.isArray(entry?.attachments)) continue;
      for (const attachment of entry.attachments) {
        if (attachment && attachment.attachmentId === attachmentId) return attachment;
      }
    }
    return null;
  };

  const readChatAttachmentBytes = async (attachmentsService, summary) => {
    if (!attachmentsService) {
      throw new UserError('当前环境不支持读取附件，请确认 DSH 附件服务可用');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      if (summary.kind === 'image') {
        if (!summary.width || !summary.height) throw new UserError('该图片记录缺少尺寸信息，无法打开');
        const stored = await attachmentsService.readImage({
          attachmentId: summary.attachmentId,
          mediaType: summary.mimeType,
          bytes: summary.bytes,
          width: summary.width,
          height: summary.height,
          name: summary.name,
        }, controller.signal);
        return Buffer.from(stored.data);
      }
      const chunks = [];
      for await (const chunk of attachmentsService.readFileStream({
        attachmentId: summary.attachmentId,
        name: summary.name,
        bytes: summary.bytes,
      }, controller.signal)) {
        chunks.push(Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    } catch (error) {
      if (controller.signal.aborted) throw new UserError('读取附件超时，请重试');
      if (error instanceof UserError) throw error;
      throw new UserError(`读取附件失败：${asErrorMessage(error)}`);
    } finally {
      clearTimeout(timer);
    }
  };

  const renderOfficeImagesPayload = async (officeKit, buffer, extension, { pages = null, sourceFormat = extension } = {}) => {
    if (!officeKit || typeof officeKit.renderImages !== 'function') {
      throw new Error('当前环境没有可用的文档渲染服务');
    }
    const request = {
      extension,
      source: officeSourceFor(buffer),
      dpi: 110,
      maxImages: MAX_VIEWER_IMAGES,
      maxPixels: 8_000_000,
      maxDimension: 3000,
      maxBytes: 24 * 1024 * 1024,
    };
    if (Array.isArray(pages) && pages.length) request.pages = pages;
    const rendered = await officeKit.renderImages(request);
    const images = (Array.isArray(rendered?.images) ? rendered.images : []).map((image) => ({
      base64: Buffer.from(image.png).toString('base64'),
      label: Number.isFinite(image.page)
        ? `第 ${image.page} 页`
        : image.sheet
          ? `${image.sheet}${image.range ? ` · ${image.range}` : ''}`
          : '',
    }));
    if (!images.length) throw new Error('没有渲染出可预览的页面');
    return {
      kind: 'images',
      images,
      pageCount: Number.isFinite(rendered?.pageCount) ? rendered.pageCount : images.length,
      renderedCount: images.length,
      truncated: Number.isFinite(rendered?.pageCount) && rendered.pageCount > images.length,
      renderer: rendered?.renderer || null,
      sourceFormat,
    };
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
            ...(args.includeTrends === true ? { feedTrend: dailyFeedTrend(farm) } : {}),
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
      case 'cycle_review': {
        const farmId = await resolveFarmIdFor(args);
        const workspace = await service.getWorkspace(farmId);
        const pondId = requireId(args.pondId, '塘口');
        const cycleId = requireId(args.cycleId, '封存批次');
        const { pond, cycle, analysis } = archiveReviewFor(workspace, pondId, cycleId, locale);
        return {
          farm: { id: workspace.id, name: workspace.name },
          pond: { id: pond.id, name: pond.name },
          cycle: {
            id: cycle.id,
            year: cycle.year,
            season: cycle.season,
            endedAt: cycle.endedAt ?? null,
            profile: cycle.profile ?? {},
            feed: Array.isArray(cycle.feed) ? cycle.feed : [],
            water: Array.isArray(cycle.water) ? cycle.water : [],
            sampling: Array.isArray(cycle.sampling) ? cycle.sampling : [],
            harvest: Array.isArray(cycle.harvest) ? cycle.harvest : [],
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
      case 'end_cycle': {
        requireConfirm(args, '结束本造养殖');
        const farmId = await resolveFarmIdFor(args);
        const result = await service.endCycle(args, farmId);
        return afterMutation(locale, { ...result, type: 'cycle' }, options, farmId);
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
        const result = await service.deleteFeed(requireId(args.id, '投喂记录'), farmId, {
          cycleId: args.cycleId,
          pondId: args.pondId,
        });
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
        const result = await service.deleteWater(requireId(args.id, '水质记录'), farmId, {
          cycleId: args.cycleId,
          pondId: args.pondId,
        });
        return afterMutation(locale, { ...result, type: 'water' }, options, farmId);
      }
      case 'save_sampling': {
        const farmId = await resolveFarmIdFor(args);
        const result = await service.saveSampling(args, farmId);
        return afterMutation(locale, {
          item: result.item,
          sampleCount: result.sampleCount,
          type: 'sampling',
        }, options, farmId);
      }
      case 'delete_sampling': {
        requireConfirm(args, '删除打样记录');
        const farmId = await resolveFarmIdFor(args);
        const result = await service.deleteSampling(requireId(args.id, '打样记录'), farmId, {
          pondId: args.pondId,
        });
        return afterMutation(locale, { ...result, type: 'sampling' }, options, farmId);
      }
      case 'save_harvest': {
        const farmId = await resolveFarmIdFor(args);
        const result = await service.saveHarvest(args, farmId);
        return afterMutation(locale, {
          item: result.item,
          harvestCount: result.harvestCount,
          type: 'harvest',
        }, options, farmId);
      }
      case 'delete_harvest': {
        requireConfirm(args, '删除抓虾记录');
        const farmId = await resolveFarmIdFor(args);
        const result = await service.deleteHarvest(requireId(args.id, '抓虾记录'), farmId, {
          pondId: args.pondId,
        });
        return afterMutation(locale, { ...result, type: 'harvest' }, options, farmId);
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
      case 'export_excel': {
        const farmId = await resolveFarmIdFor(args);
        const workspace = await service.getWorkspace(farmId);
        const analysis = analyzeWorkspace(workspace, { locale });
        const baseName = String(workspace.source?.baseName || 'pond-data').replace(/[\\/:*?"<>|]/g, '_').trim() || 'pond-data';
        const buffer = buildWorkspaceWorkbook(workspace, analysis, { locale });
        return {
          fileName: `${baseName}-workspace.xlsx`,
          mime: XLSX_FILE_MIME,
          base64: buffer.toString('base64'),
        };
      }
      case 'export_cycle_excel': {
        const farmId = await resolveFarmIdFor(args);
        const workspace = await service.getWorkspace(farmId);
        const pondId = requireId(args.pondId, '塘口');
        const cycleId = requireId(args.cycleId, '封存批次');
        const { pond, cycle, reviewWorkspace, analysis } = archiveReviewFor(workspace, pondId, cycleId, locale);
        const buffer = buildWorkspaceWorkbook(reviewWorkspace, analysis, { locale });
        const baseName = `${workspace.name}-${pond.name}-${cycle.year}-${cycle.season}-review`
          .replace(/[\\/:*?"<>|]/g, '_')
          .trim() || 'pond-data';
        return {
          fileName: `${baseName}.xlsx`,
          mime: XLSX_FILE_MIME,
          base64: buffer.toString('base64'),
        };
      }
      case 'agent_chat': {
        const assistant = typeof setup.getAssistant === 'function' ? setup.getAssistant() : null;
        if (!assistant) {
          throw new UserError('工作台 Agent 暂不可用，请确认 DSH 已配置默认模型并完成加载');
        }
        const farmId = await resolveFarmIdFor(args);
        const message = typeof args.message === 'string' ? args.message.trim() : '';
        const attachments = Array.isArray(args.attachments) ? args.attachments : [];
        if (!message && attachments.length === 0) throw new UserError('请输入要交给工作台 Agent 处理的内容');
        return assistant.chat({ farmId, message, attachments }, { locale });
      }
      case 'transcribe_audio': {
        const speech = typeof setup.getSpeechToText === 'function' ? setup.getSpeechToText() : null;
        if (!speech) throw new UserError('语音识别暂不可用，请先在 DSH 中启用语音输入');
        const audioBase64 = typeof args.audioBase64 === 'string' ? args.audioBase64.trim() : '';
        if (!audioBase64) throw new UserError('缺少录音内容');
        let audio;
        try {
          audio = Buffer.from(audioBase64, 'base64');
        } catch {
          throw new UserError('录音内容格式不正确');
        }
        if (!audio.length) throw new UserError('录音内容为空');
        if (audio.length > MAX_VOICE_BYTES) throw new UserError('录音过大，请缩短后重试');
        let provider = null;
        try {
          provider = resolveSpeechProvider(speech);
        } catch (error) {
          if (error instanceof UserError) throw error;
          throw new UserError(`语音识别服务不可用：${asErrorMessage(error)}`);
        }
        if (!speechProviderReady(provider)) {
          throw new UserError('语音识别服务尚未准备好，请先在 DSH 语音输入设置中完成配置');
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 120_000);
        try {
          const spec = speech.resolve({ audio });
          const transcript = await speech.transcribe(spec, controller.signal);
          return { text: transcript?.text || '', audioSeconds: transcript?.audioSeconds ?? null };
        } catch (error) {
          if (controller.signal.aborted) throw new UserError('语音识别超时，请稍后重试');
          throw new UserError(`语音识别失败：${asErrorMessage(error)}`);
        } finally {
          clearTimeout(timer);
        }
      }
      case 'speech_ready': {
        const speech = typeof setup.getSpeechToText === 'function' ? setup.getSpeechToText() : null;
        if (!speech) throw new UserError('语音识别暂不可用，请先在 DSH 中启用语音输入');
        let provider;
        try {
          provider = resolveSpeechProvider(speech);
        } catch (error) {
          if (error instanceof UserError) throw error;
          throw new UserError(`语音识别服务不可用：${asErrorMessage(error)}`);
        }
        if (!provider) return { ready: true, phase: 'unknown' };
        const phase = provider.preparation?.phase || 'unknown';
        if (speechProviderReady(provider)) return { ready: true, phase };
        if (phase === 'unprepared' || phase === 'cancelled') {
          if (typeof speech.prepare === 'function') {
            try {
              speech.prepare(provider.id);
            } catch (error) {
              return {
                ready: false,
                phase: 'failed',
                message: `语音识别准备失败：${asErrorMessage(error)}`,
              };
            }
          }
          return {
            ready: false,
            phase: 'preparing',
            message: '首次使用语音识别，正在准备本地模型，请稍候',
          };
        }
        if (phase === 'downloading' || phase === 'checking' || phase === 'loading' || phase === 'cancelling') {
          return {
            ready: false,
            phase,
            message: phase === 'downloading'
              ? '正在下载语音识别模型，请稍候'
              : '正在准备语音识别模型，请稍候',
            completedBytes: provider.preparation?.completedBytes ?? null,
            totalBytes: provider.preparation?.totalBytes ?? null,
          };
        }
        if (phase === 'failed') {
          return {
            ready: false,
            phase,
            message: `语音识别准备失败：${provider.preparation?.message || '请在 DSH 语音输入设置中重试'}`,
          };
        }
        if (phase === 'unavailable') {
          return {
            ready: false,
            phase,
            message: '语音识别暂不可用，请先在 DSH 语音输入设置中完成配置',
          };
        }
        return {
          ready: false,
          phase,
          message: '语音识别服务尚未准备好，请稍后重试',
        };
      }
      case 'render_markdown': {
        if (typeof args.text !== 'string') throw new UserError('缺少 Markdown 内容');
        return {
          html: renderMarkdown(args.text),
          truncated: args.text.length > MAX_MARKDOWN_CHARS,
        };
      }
      case 'open_chat_attachment': {
        const attachmentId = typeof args.attachmentId === 'string' ? args.attachmentId.trim() : '';
        if (!attachmentId) throw new UserError('缺少附件标识');
        const farmId = await resolveFarmIdFor(args);
        const workspace = await service.getWorkspace(farmId);
        const summary = findChatAttachment(workspace, attachmentId);
        if (!summary) throw new UserError('附件已过期或不存在，请重新上传');
        const attachmentsService = typeof setup.getAttachments === 'function' ? setup.getAttachments() : null;
        const buffer = await readChatAttachmentBytes(attachmentsService, summary);
        if (args.download === true) {
          return {
            kind: 'download',
            name: summary.name || '附件',
            mimeType: summary.mimeType || 'application/octet-stream',
            base64: buffer.toString('base64'),
          };
        }
        const classification = classifyDocument(summary.name, summary.mimeType);
        const kind = classification.kind;
        const name = summary.name || '附件';
        if (kind === 'image') {
          return {
            kind: 'image',
            name,
            mimeType: summary.mimeType,
            base64: buffer.toString('base64'),
          };
        }
        if (kind === 'markdown') {
          const source = buffer.toString('utf8').replace(/^\uFEFF/u, '');
          return {
            kind: 'markdown',
            name,
            html: renderMarkdown(source),
            truncated: source.length > MAX_MARKDOWN_CHARS,
          };
        }
        if (kind === 'text') {
          const source = buffer.toString('utf8').replace(/^\uFEFF/u, '');
          return {
            kind: 'text',
            name,
            text: source.slice(0, MAX_VIEWER_TEXT_CHARS),
            truncated: source.length > MAX_VIEWER_TEXT_CHARS,
          };
        }
        if (kind === 'pdf') {
          const officeKit = typeof setup.getOfficeKit === 'function' ? setup.getOfficeKit() : null;
          let pageCount = Number.isFinite(summary.documentPages) ? summary.documentPages : 0;
          if (!pageCount) {
            try {
              pageCount = (await extractPdfText(buffer)).pages;
            } catch {
              pageCount = 0;
            }
          }
          if (officeKit && pageCount > 0) {
            const pages = Array.from({ length: Math.min(pageCount, MAX_VIEWER_IMAGES) }, (_, index) => index + 1);
            try {
              const rendered = await renderOfficeImagesPayload(officeKit, buffer, 'pdf', { pages });
              return {
                ...rendered,
                name,
                note: pageCount > pages.length
                  ? `共 ${pageCount} 页，已显示前 ${pages.length} 页`
                  : '',
              };
            } catch {
              // A PDF viewer fallback below remains usable when page rendering fails.
            }
          }
          if (buffer.length <= MAX_VIEWER_BYTES) {
            return {
              kind: 'pdf',
              name,
              mimeType: 'application/pdf',
              base64: buffer.toString('base64'),
              pages: summary.documentPages ?? null,
            };
          }
          if (typeof summary.documentText === 'string' && summary.documentText.trim()) {
            return {
              kind: 'text',
              name,
              text: summary.documentText.slice(0, MAX_VIEWER_TEXT_CHARS),
              note: 'PDF 文件较大，已用提取文本预览',
              truncated: summary.documentTextTruncated === true,
            };
          }
          throw new UserError('PDF 文件过大，暂时无法在线预览');
        }
        if (isOfficeKind(kind)) {
          const officeKit = typeof setup.getOfficeKit === 'function' ? setup.getOfficeKit() : null;
          const extension = officeExtensionFor(summary.name, summary.mimeType);
          let conversionError = '';
          if (officeKit && extension) {
            try {
              const pdf = await convertOfficeToPdf(officeKit, buffer, extension);
              if (pdf.length <= MAX_VIEWER_BYTES) {
                try {
                  const pageCount = (await extractPdfText(pdf)).pages;
                  if (pageCount > 0 && typeof officeKit.renderImages === 'function') {
                    const pages = Array.from({ length: Math.min(pageCount, MAX_VIEWER_IMAGES) }, (_, index) => index + 1);
                    const rendered = await renderOfficeImagesPayload(officeKit, pdf, 'pdf', {
                      pages,
                      sourceFormat: extension,
                    });
                    return {
                      ...rendered,
                      name,
                      converted: true,
                      note: pageCount > pages.length
                        ? `共 ${pageCount} 页，已显示前 ${pages.length} 页`
                        : '',
                    };
                  }
                } catch {
                  // Fall through to the PDF bytes returned by the converter.
                }
                return {
                  kind: 'pdf',
                  name,
                  mimeType: 'application/pdf',
                  base64: pdf.toString('base64'),
                  converted: true,
                  sourceFormat: extension,
                };
              }
              conversionError = '转换后的文件过大';
            } catch (error) {
              conversionError = asErrorMessage(error);
            }
          }
          if (typeof summary.documentText === 'string' && summary.documentText.trim()) {
            return {
              kind: 'text',
              name,
              text: summary.documentText.slice(0, MAX_VIEWER_TEXT_CHARS),
              note: '原格式预览不可用，已显示提取的文档正文',
              truncated: summary.documentTextTruncated === true,
            };
          }
          throw new UserError(conversionError
            ? `暂时无法预览此文档：${conversionError}`
            : '当前环境没有可用的 Office 预览服务');
        }
        return {
          kind: 'unsupported',
          name,
          mimeType: summary.mimeType || 'application/octet-stream',
          base64: buffer.length <= MAX_VIEWER_BYTES ? buffer.toString('base64') : null,
          note: '当前格式暂不支持在线预览，可下载后打开',
        };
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
