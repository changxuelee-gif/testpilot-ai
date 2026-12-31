function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function inline(text: string): string {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, href) => {
    const safe = /^(https?:\/\/|\/)/.test(href) ? href : '#';
    return `<a href="${safe}" rel="noopener noreferrer">${label}</a>`;
  });
  return out;
}

/** 轻量 Markdown 渲染：支持标题、段落、列表、表格、加粗、代码与链接，输出已转义的安全 HTML */
export function renderMarkdown(markdown: string): string {
  const lines = (markdown || '').replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let inList = false;
  let inTable = false;
  let tableRows: string[][] = [];
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      html.push(`<p>${inline(paragraph.join(' '))}</p>`);
      paragraph = [];
    }
  };
  const flushList = () => {
    if (inList) {
      html.push('</ul>');
      inList = false;
    }
  };
  const flushTable = () => {
    if (inTable && tableRows.length) {
      const rows = tableRows;
      const header = rows[0];
      const body = rows.slice(2);
      html.push('<div class="overflow-x-auto"><table><thead><tr>');
      header.forEach((cell) => html.push(`<th>${inline(cell)}</th>`));
      html.push('</tr></thead><tbody>');
      body.forEach((row) => {
        html.push('<tr>');
        row.forEach((cell) => html.push(`<td>${inline(cell)}</td>`));
        html.push('</tr>');
      });
      html.push('</tbody></table></div>');
    }
    inTable = false;
    tableRows = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      flushList();
      flushTable();
      continue;
    }
    if (/^\|.*\|$/.test(trimmed)) {
      flushParagraph();
      flushList();
      tableRows.push(trimmed.slice(1, -1).split('|').map((cell) => cell.trim()));
      inTable = true;
      continue;
    }
    if (inTable) flushTable();

    const heading = /^(#{1,4})\s+(.*)$/.exec(trimmed);
    if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1].length;
      html.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }
    if (/^[-*]\s+/.test(trimmed)) {
      flushParagraph();
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      html.push(`<li>${inline(trimmed.replace(/^[-*]\s+/, ''))}</li>`);
      continue;
    }
    flushList();
    paragraph.push(trimmed);
  }
  flushParagraph();
  flushList();
  flushTable();
  return html.join('\n');
}
