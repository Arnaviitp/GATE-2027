import katex from 'katex';

function decodeMathEntities(tex: string): string {
  return tex
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"');
}

function protectBalancedSpan(
  html: string,
  classMarker: string,
  stash: (block: string) => string
): string {
  let result = '';
  let i = 0;
  while (i < html.length) {
    const idx = html.indexOf(classMarker, i);
    if (idx === -1) {
      result += html.slice(i);
      break;
    }
    const openStart = html.lastIndexOf('<span', idx);
    if (openStart === -1 || openStart < i) {
      result += html.slice(i, idx + classMarker.length);
      i = idx + classMarker.length;
      continue;
    }
    result += html.slice(i, openStart);
    let depth = 0;
    let pos = openStart;
    let end = html.length;
    while (pos < html.length) {
      const nextOpen = html.indexOf('<span', pos);
      const nextClose = html.indexOf('</span>', pos);
      if (nextClose === -1) break;
      if (nextOpen !== -1 && nextOpen < nextClose) {
        depth++;
        pos = nextOpen + 5;
      } else {
        depth--;
        pos = nextClose + 7;
        if (depth <= 0) {
          end = pos;
          break;
        }
      }
    }
    result += stash(html.slice(openStart, end));
    i = end;
  }
  return result;
}

function formatInlineMarkdown(html: string): string {
  if (!html) return html;
  const needsFormat =
    html.includes('`') ||
    html.includes('*') ||
    html.includes('->') ||
    html.includes('-&gt;');
  if (!needsFormat) return html;

  const blocks: string[] = [];
  const stashBlock = (s: string) => {
    const id = `\uE000B${blocks.length}\uE001`;
    blocks.push(s);
    return id;
  };

  // Protect <pre>, <code>, and KaTeX spans so we never alter code/math contents
  let work = html
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, stashBlock)
    .replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, stashBlock);
  work = protectBalancedSpan(work, 'class="katex"', stashBlock);

  // Protect remaining HTML tags so attributes are untouched
  const tags: string[] = [];
  work = work.replace(/<[^>]+>/g, (tag) => {
    const id = `\uE000T${tags.length}\uE001`;
    tags.push(tag);
    return id;
  });

  // Format backticks first and stash them so arrows/asterisks inside `code` are untouched
  work = work.replace(/`([^`\n]+?)`/g, (_, code) => stashBlock(`<code>${code}</code>`));

  // Format bold, italic, and spaced arrow separators on remaining plain text
  work = work.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
  work = work.replace(
    /(^|[\s(])\*([^\s*\n][^*\n]*?[^\s*\n]|[^\s*\n])\*(?=[\s).,;:!?]|$)/g,
    '$1<em>$2</em>'
  );
  work = work.replace(/\s+(?:->|-&gt;)\s+/g, ' &rarr; ');

  // Restore tags then protected blocks
  work = work.replace(/\uE000T(\d+)\uE001/g, (_, idx) => tags[Number(idx)] ?? '');
  work = work.replace(/\uE000B(\d+)\uE001/g, (_, idx) => blocks[Number(idx)] ?? '');
  return work;
}

export function renderMathHtml(str: string): string {
  if (!str) return str;
  if (!str.includes('$')) return formatInlineMarkdown(str);

  let out = '';
  let i = 0;
  const n = str.length;

  while (i < n) {
    if (str[i] === '\\' && str[i + 1] === '$') {
      out += '$';
      i += 2;
      continue;
    }

    if (str[i] === '$') {
      const isDisplay = str[i + 1] === '$';
      const delimLen = isDisplay ? 2 : 1;
      let j = i + delimLen;
      let found = false;

      while (j < n) {
        if (str[j] === '\\' && (str[j + 1] === '$' || str[j + 1] === '\\')) {
          j += 2;
          continue;
        }
        if (isDisplay) {
          if (str[j] === '$' && str[j + 1] === '$') {
            found = true;
            break;
          }
        } else {
          if (str[j] === '\n') break;
          if (str[j] === '$') {
            found = true;
            break;
          }
        }
        j++;
      }

      if (found) {
        const rawTex = str.slice(i + delimLen, j);
        const cleanTex = decodeMathEntities(rawTex.trim());
        try {
          out += katex.renderToString(cleanTex, {
            displayMode: isDisplay,
            output: 'html',
            throwOnError: false,
            strict: false,
          });
          i = j + delimLen;
          continue;
        } catch {
          out += str.slice(i, j + delimLen);
          i = j + delimLen;
          continue;
        }
      }
    }

    out += str[i];
    i++;
  }

  return formatInlineMarkdown(out);
}
