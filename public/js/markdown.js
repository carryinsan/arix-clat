// Rich XSS-Safe Markdown + GFM Tables + LaTeX/KaTeX Math Renderer for ArixCLAT AI Analyst

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderLatex(expr, displayMode = false) {
  const clean = String(expr || '').trim();
  if (!clean) return '';
  if (typeof window !== 'undefined' && window.katex && typeof window.katex.renderToString === 'function') {
    try {
      return window.katex.renderToString(clean, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false
      });
    } catch {
      // Fall through to clean styled math fallback
    }
  }
  const tag = displayMode ? 'div' : 'span';
  const cls = displayMode ? 'md-math-block mono' : 'md-math-inline mono';
  return `<${tag} class="${cls}">${escapeHtml(clean)}</${tag}>`;
}

function renderInline(text, mathTokens) {
  if (!text) return '';

  // Temporarily protect inline code spans
  const codeTokens = [];
  let s = String(text).replace(/`([^`\n]+)`/g, (_, code) => {
    const idx = codeTokens.push(`<code>${escapeHtml(code)}</code>`) - 1;
    return `\u0002CODE${idx}\u0003`;
  });

  // Escape HTML, then restore intentional <br> line breaks (commonly emitted inside GFM table cells)
  s = escapeHtml(s).replace(/&lt;br\s*\/?&gt;/gi, '<br>');

  // Bold + italic, bold, italic, strikethrough
  s = s.replace(/\*\*\*([^*\n]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  s = s.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
  s = s.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');
  s = s.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');

  // Safe markdown links [label](https://...)
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });

  // Restore inline code
  s = s.replace(/\u0002CODE(\d+)\u0003/g, (_, i) => codeTokens[Number(i)] || '');

  // Restore math placeholders
  s = s.replace(/\u0002MATH(\d+)\u0003/g, (_, i) => mathTokens[Number(i)] || '');

  return s;
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line) {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseAlignments(sepLine) {
  return splitTableRow(sepLine).map((c) => {
    const left = c.startsWith(':');
    const right = c.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    return 'left';
  });
}

function healMarkdownInput(raw) {
  let s = String(raw ?? '').replace(/\r\n?/g, '\n');
  s = s.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '').trim();
  if (s.startsWith('{') && s.endsWith('}')) {
    try {
      const obj = JSON.parse(s);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        const readable = obj.teaching_explanation || obj.answer || obj.direct_answer || obj.student_facing_summary || obj.short_answer || obj.explanation;
        if (readable) s = String(readable);
      }
    } catch { /* keep as text */ }
  }
  const fenceCount = (s.match(/^```/gm) || []).length;
  if (fenceCount % 2 === 1) s += '\n```';
  const ddCount = (s.match(/\$\$/g) || []).length;
  if (ddCount % 2 === 1) s += '\n$';
  return s;
}

export function renderRichMarkdown(raw) {
  if (!raw || !String(raw).trim()) {
    return '<p class="muted small">No response content.</p>';
  }

  let src = healMarkdownInput(raw);

  // 1. Protect fenced code blocks before math/markdown extraction
  const fencedBlocks = [];
  src = src.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const langTag = lang ? `<div class="md-code-lang">${escapeHtml(lang)}</div>` : '';
    const html = `<div class="md-code-wrap">${langTag}<pre class="md-pre"><code>${escapeHtml(code.replace(/\n$/, ''))}</code></pre></div>`;
    const idx = fencedBlocks.push(html) - 1;
    return `\n\u0002FENCE${idx}\u0003\n`;
  });

  // 2. Protect display & inline LaTeX math
  const mathTokens = [];
  const stashMath = (expr, display) => {
    const idx = mathTokens.push(renderLatex(expr, display)) - 1;
    return `\u0002MATH${idx}\u0003`;
  };

  // Display math: $$ ... $$ and \[ ... \]
  src = src.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => `\n${stashMath(expr, true)}\n`);
  src = src.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => `\n${stashMath(expr, true)}\n`);

  // Inline math: \( ... \) and $ ... $ (avoid currency like $10 or $50–$100)
  src = src.replace(/\\\((.+?)\\\)/g, (_, expr) => stashMath(expr, false));
  src = src.replace(/(^|[^\\$])\$(?!\s)([^\n$]+?)(?<!\s)\$/g, (match, prefix, expr) => {
    // Skip pure currency numbers like $120 or $12.50
    if (/^\d[\d,]*(\.\d+)?$/.test(expr.trim())) return match;
    return `${prefix}${stashMath(expr, false)}`;
  });

  // 3. Block-by-block parser
  const lines = src.split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block placeholder
    const fenceMatch = trimmed.match(/^\u0002FENCE(\d+)\u0003$/);
    if (fenceMatch) {
      out.push(fencedBlocks[Number(fenceMatch[1])] || '');
      i++;
      continue;
    }

    // Standalone display math block
    const mathMatch = trimmed.match(/^\u0002MATH(\d+)\u0003$/);
    if (mathMatch) {
      out.push(`<div class="md-math-wrap">${mathTokens[Number(mathMatch[1])] || ''}</div>`);
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr class="md-hr" />');
      i++;
      continue;
    }

    // Headings (# to ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const tag = `h${Math.min(level + 1, 5)}`;
      out.push(`<${tag} class="md-h md-h${level}">${renderInline(headingMatch[2], mathTokens)}</${tag}>`);
      i++;
      continue;
    }

    // GFM Table: header row + separator row + 1+ body rows
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(lines[i]);
      const aligns = parseAlignments(lines[i + 1]);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      const thead = `<thead><tr>${headers
        .map((h, idx) => `<th style="text-align:${aligns[idx] || 'left'}">${renderInline(h, mathTokens)}</th>`)
        .join('')}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map(
          (r) =>
            `<tr>${headers
              .map((_, idx) => `<td style="text-align:${aligns[idx] || 'left'}">${renderInline(r[idx] || '', mathTokens)}</td>`)
              .join('')}</tr>`
        )
        .join('')}</tbody>`;
      out.push(`<div class="md-table-wrap"><table class="md-table">${thead}${tbody}</table></div>`);
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      out.push(`<blockquote class="md-quote">${renderInline(qLines.join('<br>'), mathTokens)}</blockquote>`);
      continue;
    }

    // Unordered list (-, *, •)
    if (/^([-*•])\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^([-*•])\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^([-*•])\s+/, ''), mathTokens)}</li>`);
        i++;
      }
      out.push(`<ul class="md-ul">${items.join('')}</ul>`);
      continue;
    }

    // Ordered list (1. , 2. )
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^\d+[.)]\s+/, ''), mathTokens)}</li>`);
        i++;
      }
      out.push(`<ol class="md-ol">${items.join('')}</ol>`);
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s+|[-*•]\s+|\d+[.)]\s+|>\s?|(-{3,}|\*{3,}|_{3,})$|\u0002FENCE\d+\u0003$|\u0002MATH\d+\u0003$)/.test(lines[i].trim()) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      pLines.push(lines[i].trim());
      i++;
    }
    if (pLines.length) {
      out.push(`<p class="md-p">${renderInline(pLines.join('<br>'), mathTokens)}</p>`);
    } else {
      i++;
    }
  }

  return `<div class="md-render">${out.join('')}</div>`;
}
