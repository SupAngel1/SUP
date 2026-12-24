import { PondDataService } from './src/store.js';
import { createOperations } from './src/operations.js';
import { createPondApiRoute } from './src/http.js';
import { createPondTool } from './src/tool.js';
import { createPondAssistant } from './src/assistant.js';

export const name = 'pond-data-studio';
export const inject = ['tools'];

/**
 * Host half of the aquaculture work platform:
 *  - Agent tool `pond_data` for reading and mutating farm records
 *  - same-origin POST /pond-data/api for the sidebar workspace panel
 */
export function apply(ctx) {
  const service = new PondDataService();
  // Load once at startup so workspace schema migrations (for example, crop
  // cycles) are applied even before the first UI request opens the farm.
  void service.ensure().catch((error) => {
    console.warn('[pond-data] could not load the workspace at startup:', error);
  });
  const assistantRef = { current: null };
  const attachmentsRef = { current: null };
  const speechRef = { current: null };
  const officeKitRef = { current: null };
  if (typeof ctx.inject === 'function') {
    ctx.inject(['attachments'], (attachmentsCtx) => {
      attachmentsRef.current = attachmentsCtx.attachments;
      attachmentsCtx.effect(() => () => {
        if (attachmentsRef.current === attachmentsCtx.attachments) attachmentsRef.current = null;
      }, 'pond-data: chat attachments');
    });
    ctx.inject(['speechToText'], (speechCtx) => {
      speechRef.current = speechCtx.speechToText;
      speechCtx.effect(() => () => {
        if (speechRef.current === speechCtx.speechToText) speechRef.current = null;
      }, 'pond-data: speech input');
    });
    ctx.inject(['officeKit'], (officeCtx) => {
      officeKitRef.current = officeCtx.officeKit;
      officeCtx.effect(() => () => {
        if (officeKitRef.current === officeCtx.officeKit) officeKitRef.current = null;
      }, 'pond-data: office previews');
    });
  }
  if (typeof ctx.inject === 'function') {
    ctx.inject(['llm', 'agentDefaultModel'], (assistantCtx) => {
      const assistant = createPondAssistant({
        service,
        llm: assistantCtx.llm,
        agentDefaultModel: assistantCtx.agentDefaultModel,
        getAttachments: () => attachmentsRef.current,
        getOfficeKit: () => officeKitRef.current,
      });
      assistantRef.current = assistant;
      assistantCtx.effect(() => () => {
        if (assistantRef.current === assistant) assistantRef.current = null;
      }, 'pond-data: workbench agent');
    });
  }
  const operations = createOperations(service, {
    getAssistant: () => assistantRef.current,
    getAttachments: () => attachmentsRef.current,
    getOfficeKit: () => officeKitRef.current,
    getSpeechToText: () => speechRef.current,
  });
  const tool = createPondTool(operations);

  ctx.effect(() => ctx.tools.register(tool), 'pond-data: agent tool');

  // The Web UI is optional: CLI-only profiles keep the tool without HTTP routes.
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (webCtx) => {
      webCtx.effect(
        () => webCtx.webServer.register(createPondApiRoute(operations)),
        'pond-data: web api',
      );
    });
  }
}

export { PondDataService } from './src/store.js';
export { analyzeWorkspace } from './src/analysis.js';
export { parseBaseFile } from './src/base-parser.js';
