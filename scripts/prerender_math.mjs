import fs from 'node:fs';
import path from 'node:path';
import katex from 'katex';

const RAW_DIR = 'D:\\Gate Very Imp\\scripts\\extracted';
const OUT_DIR = 'D:\\Gate Very Imp\\src\\data';

fs.mkdirSync(OUT_DIR, { recursive: true });

function decodeMathEntities(tex) {
  return tex
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"');
}

function renderMathSafe(str, qid, fieldName) {
  if (typeof str !== 'string' || !str.includes('$')) return str;

  let out = '';
  let i = 0;
  const n = str.length;

  while (i < n) {
    // Escaped dollar outside math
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
        if (str[j] === '\\' && str[j + 1] === '$') {
          j += 2;
          continue;
        }
        if (str[j] === '\\' && str[j + 1] === '\\') {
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
            throwOnError: true,
            strict: false,
          });
          i = j + delimLen;
          continue;
        } catch (err) {
          throw new Error(`KaTeX error in ${qid}.${fieldName}: ${err.message}\nRaw: ${str.slice(i, j + delimLen)}`);
        }
      }
    }

    out += str[i];
    i++;
  }

  return out;
}

function transformObj(val, qid, fieldName) {
  if (typeof val === 'string') return renderMathSafe(val, qid, fieldName);
  if (Array.isArray(val)) return val.map((item, idx) => transformObj(item, qid, `${fieldName}[${idx}]`));
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = transformObj(v, qid, `${fieldName}.${k}`);
    }
    return out;
  }
  return val;
}

const chapters = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'chapters.raw.json'), 'utf8'));
const questions = JSON.parse(fs.readFileSync(path.join(RAW_DIR, 'questions.raw.json'), 'utf8'));

let renderedCount = 0;
const rendered = questions.map((q) => {
  const copy = { ...q };
  for (const field of ['stemHtml', 'selectionReason', 'patternSimilarity']) {
    if (copy[field]) {
      copy[field] = renderMathSafe(copy[field], q.id, field);
    }
  }
  if (copy.options) {
    copy.options = transformObj(copy.options, q.id, 'options');
  }
  if (copy.solution) {
    copy.solution = transformObj(copy.solution, q.id, 'solution');
  }
  renderedCount++;
  return copy;
});

fs.writeFileSync(path.join(OUT_DIR, 'chapters.json'), JSON.stringify(chapters, null, 2), 'utf8');
fs.writeFileSync(path.join(OUT_DIR, 'questions.json'), JSON.stringify(rendered), 'utf8');

console.log(`Pre-rendered KaTeX cleanly for all ${renderedCount} questions -> ${OUT_DIR}`);
