import { createHash } from 'node:crypto';

import { unzipSync, strFromU8 } from 'fflate';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import XLSX from 'xlsx';

const MAX_EXTRACTED_TEXT_CHARS = 400_000;
const MAX_EXCEL_SHEETS = 30;
const MAX_EXCEL_ROWS = 200;
const MAX_EXCEL_COLS = 30;
const MAX_PPTX_SLIDES = 200;

const TEXT_EXTENSIONS = new Set([
  'txt', 'text', 'md', 'markdown', 'csv', 'tsv', 'json', 'jsonl', 'ndjson',
  'xml', 'yaml', 'yml', 'html', 'htm', 'css', 'js', 'jsx', 'ts', 'tsx',
  'py', 'java', 'c', 'h', 'cpp', 'hpp', 'cs', 'go', 'rs', 'rb', 'php',
  'sh', 'bat', 'ps1', 'sql', 'ini', 'conf', 'cfg', 'toml', 'env',
  'properties', 'srt', 'vtt', 'log', 'tex',
]);
const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);
const OFFICE_EXTENSIONS = new Set(['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx']);
const IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

function extensionOf(name) {
  const match = /\.([a-z0-9]+)$/iu.exec(String(name || '').trim());
  return match ? match[1].toLowerCase() : '';
}

function decodeText(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return buffer.subarray(3).toString('utf8');
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return buffer.subarray(2).toString('utf16le');
  }
  return buffer.toString('utf8');
}

function clampText(text) {
  const value = String(text || '');
  if (value.length <= MAX_EXTRACTED_TEXT_CHARS) return { text: value, truncated: false };
  return {
    text: value.slice(0, MAX_EXTRACTED_TEXT_CHARS),
    truncated: true,
  };
}

function decodeXmlText(value) {
  return String(value || '')
    .replace(/&#x([0-9a-f]+);/giu, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&#([0-9]+);/gu, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/&lt;/gu, '<')
    .replace(/&gt;/gu, '>')
    .replace(/&quot;/gu, '"')
    .replace(/&apos;/gu, "'")
    .replace(/&amp;/gu, '&');
}

function officeSource(buffer) {
  const digest = createHash('sha256').update(buffer).digest('hex');
  return {
    key: `pond-chat:${digest}`,
    version: digest,
    bytes: buffer.length,
    read: async (signal) => {
      signal?.throwIfAborted?.();
      return { bytes: new Uint8Array(buffer), version: digest };
    },
  };
}

export function classifyDocument(name, mimeType = '') {
  const extension = extensionOf(name);
  const mime = String(mimeType || '').trim().toLowerCase();
  if (IMAGE_MIME_TYPES.has(mime) || IMAGE_EXTENSIONS.has(extension)) {
    return { kind: 'image', extension };
  }
  if (extension === 'pdf' || mime === 'application/pdf') {
    return { kind: 'pdf', extension };
  }
  if (extension === 'docx' || mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return { kind: 'word', extension: extension || 'docx' };
  }
  if (extension === 'xlsx' || extension === 'xls'
    || mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    || mime === 'application/vnd.ms-excel') {
    return { kind: 'excel', extension };
  }
  if (extension === 'pptx' || mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation') {
    return { kind: 'powerpoint', extension: extension || 'pptx' };
  }
  if (extension === 'doc' || extension === 'ppt') {
    return { kind: 'legacy-office', extension };
  }
  if (extension === 'md' || extension === 'markdown' || mime === 'text/markdown') {
    return { kind: 'markdown', extension };
  }
  if (TEXT_EXTENSIONS.has(extension) || mime.startsWith('text/')) {
    return { kind: 'text', extension };
  }
  return { kind: 'unknown', extension };
}

export function isOfficeKind(kind) {
  return kind === 'word' || kind === 'excel' || kind === 'powerpoint' || kind === 'legacy-office';
}

export function officeExtensionFor(name, mimeType = '') {
  const { kind, extension } = classifyDocument(name, mimeType);
  if (!isOfficeKind(kind)) return null;
  return OFFICE_EXTENSIONS.has(extension) ? extension : null;
}

export async function extractPdfText(buffer) {
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    const pages = Array.isArray(result?.pages)
      ? result.pages
        .map((page, index) => ({
          number: Number.isFinite(page?.num) ? page.num : index + 1,
          text: String(page?.text || '').trim(),
        }))
        .filter((page) => page.text)
      : [];
    const text = pages.length
      ? pages.map((page) => `[第 ${page.number} 页]\n${page.text}`).join('\n\n')
      : String(result?.text || '').trim();
    return {
      text,
      pages: Number.isFinite(result?.total) ? result.total : pages.length,
      truncated: false,
    };
  } finally {
    await parser.destroy().catch(() => {});
  }
}

async function extractDocxText(buffer) {
  const result = await mammoth.extractRawText({ buffer });
  return String(result?.value || '').trim();
}

function extractWorkbookText(buffer) {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const names = Array.isArray(workbook.SheetNames) ? workbook.SheetNames : [];
  const lines = [];
  let lineChars = 0;
  for (let sheetIndex = 0; sheetIndex < names.length && sheetIndex < MAX_EXCEL_SHEETS; sheetIndex += 1) {
    const name = names[sheetIndex];
    const sheet = workbook.Sheets[name];
    if (!sheet || !sheet['!ref']) continue;
    const range = XLSX.utils.decode_range(sheet['!ref']);
    const rows = Math.min(range.e.r - range.s.r + 1, MAX_EXCEL_ROWS);
    const cols = Math.min(range.e.c - range.s.c + 1, MAX_EXCEL_COLS);
    const header = rows > MAX_EXCEL_ROWS || cols > MAX_EXCEL_COLS || range.e.r - range.s.r + 1 > rows || range.e.c - range.s.c + 1 > cols
      ? `[工作表：${name}（仅前 ${rows} 行、${cols} 列）]`
      : `[工作表：${name}]`;
    lines.push(header);
    lineChars += header.length;
    for (let rowOffset = 0; rowOffset < rows; rowOffset += 1) {
      const cells = [];
      for (let colOffset = 0; colOffset < cols; colOffset += 1) {
        const cell = sheet[XLSX.utils.encode_cell({ r: range.s.r + rowOffset, c: range.s.c + colOffset })];
        let value = '';
        if (cell) {
          if (typeof cell.w === 'string') value = cell.w;
          else if (cell.v instanceof Date && Number.isFinite(cell.v.getTime())) value = cell.v.toISOString().slice(0, 10);
          else if (cell.v !== undefined && cell.v !== null) value = String(cell.v);
        }
        cells.push(value.replace(/\r?\n/gu, ' ').replace(/\t/gu, ' '));
      }
      const line = cells.join('\t').replace(/\t+$/u, '');
      if (line) {
        lines.push(line);
        lineChars += line.length + 1;
      }
      if (lineChars > MAX_EXTRACTED_TEXT_CHARS) break;
    }
    if (lineChars > MAX_EXTRACTED_TEXT_CHARS) break;
  }
  return {
    text: lines.join('\n').trim(),
    sheets: names.length,
    truncated: lineChars > MAX_EXTRACTED_TEXT_CHARS,
  };
}

function extractPptxText(buffer) {
  const files = unzipSync(new Uint8Array(buffer), {
    filter: (file) => /^ppt\/slides\/slide\d+\.xml$/u.test(file.name),
  });
  const names = Object.keys(files)
    .map((name) => ({
      name,
      number: Number.parseInt(/slide(\d+)\.xml$/u.exec(name)?.[1] || '0', 10),
    }))
    .filter((item) => Number.isFinite(item.number))
    .sort((a, b) => a.number - b.number)
    .slice(0, MAX_PPTX_SLIDES);
  const slideTexts = [];
  for (const item of names) {
    const xml = strFromU8(files[item.name]);
    const paragraphs = xml.match(/<a:p(?:\s[^>]*)?>[\s\S]*?<\/a:p>/gu) || [];
    const textLines = paragraphs
      .map((paragraph) => [...paragraph.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/gu)]
        .map((match) => decodeXmlText(match[1]))
        .join('')
        .trim())
      .filter(Boolean);
    if (!textLines.length) {
      const fallback = [...xml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/gu)]
        .map((match) => decodeXmlText(match[1]).trim())
        .filter(Boolean);
      if (fallback.length) textLines.push(...fallback);
    }
    if (textLines.length) {
      slideTexts.push(`[幻灯片 ${item.number}]\n${textLines.join('\n')}`);
    }
  }
  return {
    text: slideTexts.join('\n\n'),
    slides: names.length,
    truncated: names.length >= MAX_PPTX_SLIDES,
  };
}

export async function extractDocumentText(buffer, { name = '', mimeType = '', officeKit = null } = {}) {
  const classification = classifyDocument(name, mimeType);
  const { kind, extension } = classification;
  if (kind === 'image') {
    return { supported: false, kind, extension, text: '', reason: '图片由模型直接查看' };
  }
  if (kind === 'unknown') {
    return { supported: false, kind, extension, text: '', reason: '暂不支持读取这种文件格式' };
  }
  try {
    if (kind === 'markdown' || kind === 'text') {
      const clipped = clampText(decodeText(buffer));
      return { supported: true, kind, extension, text: clipped.text, truncated: clipped.truncated };
    }
    if (kind === 'pdf') {
      const pdf = await extractPdfText(buffer);
      const clipped = clampText(pdf.text);
      return {
        supported: true,
        kind,
        extension,
        text: clipped.text,
        truncated: clipped.truncated || pdf.truncated,
        pages: pdf.pages,
      };
    }
    if (kind === 'word') {
      const clipped = clampText(await extractDocxText(buffer));
      return { supported: true, kind, extension, text: clipped.text, truncated: clipped.truncated };
    }
    if (kind === 'excel') {
      const workbook = extractWorkbookText(buffer);
      const clipped = clampText(workbook.text);
      return {
        supported: true,
        kind,
        extension,
        text: clipped.text,
        truncated: workbook.truncated || clipped.truncated,
        sheets: workbook.sheets,
      };
    }
    if (kind === 'powerpoint') {
      const pptx = extractPptxText(buffer);
      const clipped = clampText(pptx.text);
      return {
        supported: true,
        kind,
        extension,
        text: clipped.text,
        truncated: pptx.truncated || clipped.truncated,
        slides: pptx.slides,
      };
    }
    if (kind === 'legacy-office') {
      if (!officeKit || !extension) {
        return {
          supported: false,
          kind,
          extension,
          text: '',
          reason: '当前环境无法转换旧版 Office 文档',
        };
      }
      const pdf = await convertOfficeToPdf(officeKit, buffer, extension);
      const text = await extractPdfText(pdf);
      const clipped = clampText(text.text);
      return {
        supported: true,
        kind,
        extension,
        text: clipped.text,
        truncated: clipped.truncated || text.truncated,
        pages: text.pages,
      };
    }
    return { supported: false, kind, extension, text: '', reason: '暂不支持读取这种文件格式' };
  } catch (error) {
    return {
      supported: false,
      kind,
      extension,
      text: '',
      reason: error?.message || '文档解析失败',
    };
  }
}

export async function convertOfficeToPdf(officeKit, buffer, extension) {
  if (!officeKit || typeof officeKit.convert !== 'function') {
    throw new Error('当前环境没有可用的 Office 转换服务');
  }
  if (!OFFICE_EXTENSIONS.has(extension)) {
    throw new Error(`不支持的 Office 格式：${extension || '未知'}`);
  }
  const result = await officeKit.convert({
    extension,
    priority: 'foreground',
    source: officeSource(buffer),
  });
  if (!result?.pdf?.length) throw new Error('Office 转换没有生成 PDF');
  return Buffer.from(result.pdf);
}

export function officeSourceFor(buffer) {
  return officeSource(buffer);
}
