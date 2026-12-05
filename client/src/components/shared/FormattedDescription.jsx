import React from 'react';
import DOMPurify from 'dompurify';

const HAS_HTML_REGEX = /<(p|div|ul|ol|li|h[1-6]|br|strong|em|b|i|table)\b[^>]*>/i;

export function getPlainDescriptionSummary(raw, maxLen = 185) {
  if (!raw) return '';
  let text = String(raw);

  if (HAS_HTML_REGEX.test(text)) {
    text = text.replace(/<[^>]+>/g, ' ');
  }

  // Pick prose lines first (skip markdown headings and bullet lines when extracting a lead)
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const proseLines = lines.filter(
    (l) => !/^#{1,6}\s+/.test(l) && !/^[-*•]\s+/.test(l) && !/^\d+\.\s+/.test(l)
  );
  const source = proseLines.length > 0 ? proseLines.slice(0, 2).join(' ') : lines.join(' ');

  const cleaned = source
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function renderInlineMarkdown(text) {
  if (!text) return null;
  const tokens = [];
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|`[^`\n]+`)/g;
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if ((token.startsWith('**') && token.endsWith('**')) || (token.startsWith('__') && token.endsWith('__'))) {
      tokens.push(
        <strong key={key++} className="font-bold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={key++} className="italic text-slate-700">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code key={key++} className="px-1.5 py-0.5 rounded bg-slate-100 text-indigo-700 text-[11px] font-mono">
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

function parseMarkdownBlocks(raw) {
  const lines = String(raw).split(/\r?\n/);
  const blocks = [];
  let paragraphLines = [];
  let listBlock = null;

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      blocks.push({ type: 'p', text: paragraphLines.join(' ') });
      paragraphLines = [];
    }
  };

  const flushList = () => {
    if (listBlock) {
      blocks.push(listBlock);
      listBlock = null;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      });
      continue;
    }

    const ulMatch = line.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      flushParagraph();
      if (!listBlock || listBlock.type !== 'ul') {
        flushList();
        listBlock = { type: 'ul', items: [] };
      }
      listBlock.items.push(ulMatch[1].trim());
      continue;
    }

    const olMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (olMatch) {
      flushParagraph();
      if (!listBlock || listBlock.type !== 'ol') {
        flushList();
        listBlock = { type: 'ol', items: [] };
      }
      listBlock.items.push(olMatch[1].trim());
      continue;
    }

    flushList();
    paragraphLines.push(line);
  }

  flushParagraph();
  flushList();
  return blocks;
}

export default function FormattedDescription({ content, className = '' }) {
  if (!content) return null;
  const raw = String(content).trim();
  if (!raw) return null;

  if (HAS_HTML_REGEX.test(raw)) {
    const cleanHtml = DOMPurify.sanitize(raw);
    return (
      <div
        className={`text-slate-700 text-[13px] leading-relaxed space-y-2.5 [&_h1]:text-base [&_h1]:font-bold [&_h1]:text-slate-900 [&_h2]:text-sm [&_h2]:font-bold [&_h2]:text-slate-900 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:text-slate-900 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1 ${className}`}
        dangerouslySetInnerHTML={{ __html: cleanHtml }}
      />
    );
  }

  const blocks = parseMarkdownBlocks(raw);

  return (
    <div className={`space-y-3 text-slate-700 text-[13px] leading-relaxed ${className}`}>
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h3
              key={idx}
              className="flex items-center gap-2 text-[13px] font-bold text-slate-900 pt-2 first:pt-0 border-t border-slate-100 first:border-t-0"
            >
              <span className="w-1 h-4 rounded-full bg-indigo-500 flex-shrink-0" aria-hidden="true" />
              <span>{renderInlineMarkdown(block.text)}</span>
            </h3>
          );
        }

        if (block.type === 'ul') {
          const compactGrid = block.items.length >= 4 && block.items.every((it) => it.length <= 58);
          return (
            <ul
              key={idx}
              className={
                compactGrid
                  ? 'grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2 bg-slate-50/80 border border-slate-200/70 rounded-xl p-3.5'
                  : 'space-y-1.5 pl-1'
              }
            >
              {block.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2 text-[12.5px] text-slate-700 leading-snug">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1.5 flex-shrink-0"
                    aria-hidden="true"
                  />
                  <span>{renderInlineMarkdown(item)}</span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol key={idx} className="space-y-1.5 pl-1">
              {block.items.map((item, i) => (
                <li key={i} className="flex items-start gap-2.5 text-[12.5px] text-slate-700 leading-snug">
                  <span className="min-w-[18px] h-[18px] rounded bg-indigo-50 text-indigo-700 font-bold text-[10px] flex items-center justify-center flex-shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span>{renderInlineMarkdown(item)}</span>
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={idx} className="text-[13px] text-slate-700 leading-relaxed">
            {renderInlineMarkdown(block.text)}
          </p>
        );
      })}
    </div>
  );
}
