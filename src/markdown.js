import MarkdownIt from 'markdown-it';

export const MAX_MARKDOWN_CHARS = 1_000_000;

const markdown = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
  validateLink: (url) => {
    const value = String(url || '').trim();
    if (!value || value.startsWith('#')) return true;
    if (/^(?:https?:|mailto:)/iu.test(value)) return true;
    return !/^[a-z][a-z0-9+.-]*:/iu.test(value);
  },
});

const defaultLinkOpen = markdown.renderer.rules.link_open
  || ((tokens, index, options, env, renderer) => renderer.renderToken(tokens, index, options));

markdown.renderer.rules.link_open = (tokens, index, options, env, renderer) => {
  const token = tokens[index];
  const href = token.attrGet('href') || '';
  if (/^(?:https?:)/iu.test(href)) {
    token.attrSet('target', '_blank');
    token.attrSet('rel', 'noopener noreferrer');
  }
  return defaultLinkOpen(tokens, index, options, env, renderer);
};

export function renderMarkdown(text) {
  const source = String(text || '').slice(0, MAX_MARKDOWN_CHARS);
  return markdown.render(source);
}
