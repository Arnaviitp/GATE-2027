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

export function renderMathHtml(str: string): string {
  if (!str || !str.includes('$')) return str;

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

  return out;
}
