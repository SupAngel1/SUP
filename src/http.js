import { UserError, asErrorMessage } from './errors.js';
import { MAX_IMPORT_BYTES } from './operations.js';

// JSON encoding can at most roughly double the raw text size (quotes and newlines).
const MAX_BODY_BYTES = MAX_IMPORT_BYTES * 2 + 2 * 1024 * 1024;

function writeJson(res, status, payload) {
  const body = JSON.stringify(payload);
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  };
  if (typeof res.writeHead === 'function') {
    res.writeHead(status, headers);
    res.end(body);
    return;
  }
  res.statusCode = status;
  for (const [name, value] of Object.entries(headers)) {
    if (typeof res.setHeader === 'function') res.setHeader(name, value);
  }
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.length;
    if (total > MAX_BODY_BYTES) {
      const error = new UserError('请求内容过大', 'PAYLOAD_TOO_LARGE');
      throw error;
    }
    chunks.push(buffer);
  }
  const text = Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, '').trim();
  if (!text) throw new UserError('请求内容为空');
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new UserError('请求内容不是有效的 JSON');
  }
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new UserError('请求内容必须是 JSON 对象');
  }
  return payload;
}

/**
 * Exact Web route: POST /pond-data/api with { action, ...args }.
 * Browser calls never get a server-side file path (allowPath stays false).
 */
export function createPondApiRoute(operations) {
  return {
    kind: 'exact',
    path: '/pond-data/api',
    handler: async (req, res) => {
      if (String(req.method || 'GET').toUpperCase() !== 'POST') {
        res.setHeader?.('allow', 'POST');
        writeJson(res, 405, { ok: false, error: 'Method not allowed; use POST /pond-data/api' });
        return;
      }
      let payload;
      try {
        payload = await readJsonBody(req);
      } catch (error) {
        const status = error?.code === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
        writeJson(res, status, { ok: false, error: asErrorMessage(error), code: error?.code || 'INVALID' });
        return;
      }
      const { action, ...args } = payload;
      try {
        const result = await operations.handle(action, args, { allowPath: false, compact: false });
        writeJson(res, 200, { ok: true, data: result });
      } catch (error) {
        const status = error instanceof UserError ? (error.code === 'PAYLOAD_TOO_LARGE' ? 413 : 400) : 500;
        writeJson(res, status, {
          ok: false,
          error: asErrorMessage(error),
          code: error instanceof UserError ? error.code : 'INTERNAL',
        });
      }
    },
  };
}
