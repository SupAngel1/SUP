import { PondDataService } from './src/store.js';
import { createOperations } from './src/operations.js';
import { createPondApiRoute } from './src/http.js';
import { createPondTool } from './src/tool.js';
import { createPondAssistant } from './src/assistant.js';

export const name = 'pond-data-studio';
export const inject = ['tools'];

/**
 * Host half of the pond data studio:
 *  - Agent tool `pond_data` for reading and mutating farm records
 *  - same-origin POST /pond-data/api for the sidebar workspace panel
 */
export function apply(ctx) {
  const service = new PondDataService();
  const assistantRef = { current: null };
  if (typeof ctx.inject === 'function') {
    ctx.inject(['llm', 'agentDefaultModel'], (assistantCtx) => {
      const assistant = createPondAssistant({
        service,
        llm: assistantCtx.llm,
        agentDefaultModel: assistantCtx.agentDefaultModel,
      });
      assistantRef.current = assistant;
      assistantCtx.effect(() => () => {
        if (assistantRef.current === assistant) assistantRef.current = null;
      }, 'pond-data: workbench agent');
    });
  }
  const operations = createOperations(service, { getAssistant: () => assistantRef.current });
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
