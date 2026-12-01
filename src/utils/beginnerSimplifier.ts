import type { Question } from '../types';
import { formatCorrectAnswer } from './grading';

const AI_KEY_STORAGE = 'gate_cse_2027_gemini_key_v1';
const AI_CACHE_STORAGE = 'gate_cse_2027_ai_simplify_cache_v1';

const GEMINI_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-3.8-flash',
  'gemini-flash-latest',
];

const CLIENT_TIMEOUT_MS = 7500;

export interface BeginnerGuide {
  source: 'gemini' | 'offline';
  model?: string;
  html: string;
  note?: string;
}

export function loadSavedAiKey(): string {
  try {
    return localStorage.getItem(AI_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function saveAiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (!trimmed) {
      localStorage.removeItem(AI_KEY_STORAGE);
    } else {
      localStorage.setItem(AI_KEY_STORAGE, trimmed);
    }
  } catch {
    // ignore storage errors
  }
}

function loadCachedGuide(cacheKey: string): BeginnerGuide | null {
  try {
    const raw = localStorage.getItem(AI_CACHE_STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, BeginnerGuide>;
    return parsed?.[cacheKey] || null;
  } catch {
    return null;
  }
}

function saveCachedGuide(cacheKey: string, guide: BeginnerGuide): void {
  try {
    const raw = localStorage.getItem(AI_CACHE_STORAGE);
    const parsed: Record<string, BeginnerGuide> = raw ? JSON.parse(raw) : {};
    const keys = Object.keys(parsed);
    if (keys.length > 80) {
      delete parsed[keys[0]];
    }
    parsed[cacheKey] = guide;
    localStorage.setItem(AI_CACHE_STORAGE, JSON.stringify(parsed));
  } catch {
    // ignore quota errors
  }
}

/**
 * Extracts clean readable text (with LaTeX preserved as $...$) from pre-rendered KaTeX HTML.
 */
export function htmlToReadableText(html: string): string {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  // Replace KaTeX rendered spans with their underlying TeX annotation
  root.querySelectorAll('.katex').forEach((katexEl) => {
    const ann = katexEl.querySelector('annotation[encoding="application/x-tex"]');
    const tex = ann?.textContent?.trim();
    const isDisplay = !!katexEl.closest('.katex-display');
    const replacement = doc.createTextNode(
      tex ? (isDisplay ? ` $$${tex}$$ ` : ` $${tex}$ `) : katexEl.textContent || ''
    );
    const outer = katexEl.closest('.katex-display') || katexEl;
    outer.replaceWith(replacement);
  });

  return (root.textContent || '').replace(/\s+/g, ' ').trim();
}

/**
 * Replaces technical shorthand in plain-text segments outside KaTeX spans.
 */
function clarifyPlainTextOutsideKatex(html: string): string {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') return html;

  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return html;

  const replacements: Array<[RegExp, string]> = [
    [/\biff\b/gi, 'if and only if'],
    [/\bLHS\b/g, 'left-hand side'],
    [/\bRHS\b/g, 'right-hand side'],
    [/\bdet\(/gi, 'determinant('],
    [/\bw\.r\.t\.\b/gi, 'with respect to'],
    [/\bnonnegative\b/gi, 'zero or positive'],
    [/\bnonempty\b/gi, 'non-empty (at least one item)'],
    [/\bnontrivial\b/gi, 'non-trivial (meaningful)'],
    [/\bcardinality\b/gi, 'size (number of items)'],
    [/\bdisjoint\b/gi, 'non-overlapping (sharing nothing)'],
    [/\bidempotent\b/gi, 'unchanged when repeated'],
    [/\bamortized\b/gi, 'average per operation over time'],
    [/\basymptotic\b/gi, 'large-input growth'],
    [/\bmodulo\b/gi, 'remainder after dividing by'],
    [/\bmod\b/g, 'remainder mod'],
    [/->/g, ' → '],
    [/=>/g, ' ⇒ '],
    [/!=/g, ' ≠ '],
    [/<=/g, ' ≤ '],
    [/>=/g, ' ≥ '],
  ];

  const walk = (node: Node) => {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      if (el.classList.contains('katex') || el.tagName === 'CODE' || el.tagName === 'PRE') {
        return;
      }
      Array.from(el.childNodes).forEach(walk);
      return;
    }
    if (node.nodeType === Node.TEXT_NODE && node.textContent) {
      let text = node.textContent;
      for (const [pattern, rep] of replacements) {
        text = text.replace(pattern, rep);
      }
      node.textContent = text;
    }
  };

  walk(root);
  return root.innerHTML;
}

const CONCEPT_INTUITION_BANK: Array<{ match: RegExp; title: string; intuition: string }> = [
  {
    match: /eigenvalue|trace|determinant|invertible|singular/i,
    title: 'Matrix Intuition',
    intuition:
      'Think of a square matrix as a transformation of space. Eigenvalues tell you how much it stretches vectors along special directions, the trace is the sum of those stretches, and the determinant is the overall volume scaling factor (if determinant = 0, space collapses and the matrix cannot be inverted).',
  },
  {
    match: /rank|consistency|linear system|rouché|gaussian/i,
    title: 'Linear Systems Intuition',
    intuition:
      'Each equation is a line or plane. Row reduction eliminates variables step by step: a contradiction like 0 = 5 means parallel planes (no solution), a redundant 0 = 0 row means overlapping planes (infinitely many solutions), and independent rows for every variable give one unique solution.',
  },
  {
    match: /mean value theorem|lmvt|rolle/i,
    title: 'Mean Value Theorem Intuition',
    intuition:
      'If you drive 120 km in 2 hours (average speed 60 km/h), at some exact moment your speedometer must read 60 km/h. In calculus, the tangent slope f\'(c) must equal the straight-line secant slope between the endpoints.',
  },
  {
    match: /binomial|poisson|bayes|conditional probability|expectation|variance/i,
    title: 'Probability Intuition',
    intuition:
      'Probability is simply (favorable cases) / (all possible cases) once you respect any given condition. Bayes theorem updates your belief after seeing a clue, Binomial counts successes in fixed trials, and Poisson models rare events occurring at an average rate λ.',
  },
  {
    match: /cache|tag|index|offset|amat|hit ratio|miss penalty|write-through/i,
    title: 'Memory & Cache Intuition',
    intuition:
      'Think of a cache like a fast desk drawer while RAM is a faraway bookshelf. Every memory address splits into [Tag | Index | Offset]: Offset picks the byte inside a block, Index picks which shelf/set in the cache, and Tag confirms whether the stored block is the exact one you asked for.',
  },
  {
    match: /pipeline|hazard|cpi|speedup|forwarding/i,
    title: 'CPU Pipeline Intuition',
    intuition:
      'Pipelining works like a car assembly line: once the line is full (after k − 1 cycles), one finished instruction rolls off every single clock cycle. Hazards happen when one stage needs data (RAW) or a branch target (control) that an earlier instruction has not finished producing yet.',
  },
  {
    match: /paging|page fault|tlb|virtual memory|lru|fifo|thrashing|segmentation/i,
    title: 'Virtual Memory & Paging Intuition',
    intuition:
      'Programs see neat logical pages, while physical RAM holds fixed-size frames. Offset bits stay unchanged during translation (page size = 2^offset), while the page number is looked up in the page table (cached by a fast TLB). If the page is not in RAM yet, a page fault loads it from disk.',
  },
  {
    match: /deadlock|coffman|banker|semaphore|mutex|critical section|race condition/i,
    title: 'Concurrency & Deadlock Intuition',
    intuition:
      'Deadlock is a traffic gridlock where every process holds one resource and waits for another. A semaphore acts like a token counter (1 = only one thread enters at a time). Banker’s algorithm simulates ahead to make sure at least one safe finishing order still exists.',
  },
  {
    match: /scheduling|fcfs|sjf|round.?robin|turnaround|waiting time/i,
    title: 'CPU Scheduling Intuition',
    intuition:
      'Turnaround time is total time from arrival to completion (Wait + Execution). Waiting time is only the time spent sitting idle in the ready queue. FCFS runs in arrival order, SJF picks the shortest burst first, and Round Robin gives everyone a small fixed time slice in turns.',
  },
  {
    match: /normal form|2nf|3nf|bcnf|functional dependenc|candidate key|closure|serializab|2pl|recoverab|b\+\s*tree/i,
    title: 'Database Intuition',
    intuition:
      'Attribute closure X+ is everything you can unlock starting from X using the arrows (FDs). A candidate key unlocks the whole table with no extra attributes. BCNF means every arrow’s left side must be a superkey; 3NF also allows prime attributes on the right. Conflict serializability checks whether swapping non-conflicting operations can make a schedule equivalent to running transactions one by one.',
  },
  {
    match: /dfa|nfa|regular|pumping lemma|context-free|cfg|pda|turing|decidable|undecidable|halting/i,
    title: 'Automata & Computability Intuition',
    intuition:
      'A DFA/NFA only has finite memory (good for fixed patterns, cannot count unboundedly). A PDA adds one stack (good for balanced nesting like a^n b^n). A Turing machine has an infinite tape; "decidable" means a TM always halts with Yes/No, while "recognisable" means it halts on Yes but might loop forever on No.',
  },
  {
    match: /lexical|first|follow|ll\(1\)|lr|shift-reduce|left recursion|three-address|ssa|liveness|constant folding/i,
    title: 'Compiler Design Intuition',
    intuition:
      'Compilation happens in stages: Lexer groups characters into tokens; Parser checks grammar rules using FIRST (what can start a phrase) and FOLLOW (what can come right after); Optimizer removes wasted or repeated work without changing program meaning.',
  },
  {
    match: /cidr|subnet|ipv4|fragmentation|nat|tcp|cwnd|rwnd|crc|transmission delay|bandwidth-delay|dns|http/i,
    title: 'Computer Networks Intuition',
    intuition:
      'In IPv4, /p means p network bits and (32 − p) host bits. Transmission delay is (packet size in bits) / (link speed in bps) — remember 1 byte = 8 bits! TCP uses rwnd to protect the receiver’s buffer and cwnd to avoid overloading the network.',
  },
  {
    match: /heap|bst|binary tree|linked list|stack|queue|pointer|recursion|master theorem|bfs|dfs|dijkstra|bellman|mst|kruskal|prim|dp|knapsack|hashing/i,
    title: 'DSA & Algorithms Intuition',
    intuition:
      'Break big problems down cleanly: pointers store memory addresses (not separate copies), stacks are Last-In-First-Out, queues are First-In-First-Out, BST inorder traversal always yields sorted keys, BFS explores layer-by-layer (shortest unweighted paths), and the Master Theorem compares recursive branching against work done at each level.',
  },
];

function findIntuition(q: Question): { title: string; intuition: string } {
  const haystack = [
    q.chapterName,
    q.subChapter,
    q.topic,
    q.solution?.concept_tested || '',
    q.solution?.prerequisite || '',
  ].join(' ');

  for (const entry of CONCEPT_INTUITION_BANK) {
    if (entry.match.test(haystack)) {
      return { title: entry.title, intuition: entry.intuition };
    }
  }
  return {
    title: 'Core Idea in Plain English',
    intuition:
      'Read what the question gives you first, identify the single governing rule or formula, and solve one small piece at a time without skipping units or edge cases.',
  };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Generates an instant, API-free beginner-friendly explanation from the question's structured solution.
 */
export function buildOfflineBeginnerGuide(question: Question): BeginnerGuide {
  const sol = question.solution;
  const intuition = findIntuition(question);
  const ansStr = formatCorrectAnswer(question);
  const parts: string[] = [];

  parts.push(
    `<div class="ai-sec">
      <div class="ai-sec-title">1. ${escapeHtml(intuition.title)}</div>
      <p>${escapeHtml(intuition.intuition)}</p>
    </div>`
  );

  if (sol?.concept_tested || sol?.prerequisite) {
    const goalHtml = sol.concept_tested
      ? `<p><strong>What this question is testing:</strong> ${clarifyPlainTextOutsideKatex(sol.concept_tested)}</p>`
      : '';
    const preHtml = sol.prerequisite
      ? `<p><strong>What you need to know first:</strong> ${clarifyPlainTextOutsideKatex(sol.prerequisite)}</p>`
      : '';
    parts.push(
      `<div class="ai-sec">
        <div class="ai-sec-title">2. Before You Solve</div>
        ${goalHtml}${preHtml}
      </div>`
    );
  }

  if (sol?.conceptual_explanation) {
    parts.push(
      `<div class="ai-sec">
        <div class="ai-sec-title">3. Why It Works (Simplified)</div>
        <p>${clarifyPlainTextOutsideKatex(sol.conceptual_explanation)}</p>
      </div>`
    );
  }

  if (sol?.step_by_step && sol.step_by_step.length > 0) {
    const stepItems = sol.step_by_step
      .map((s, idx) => {
        const tag =
          idx === 0
            ? 'Start here'
            : idx === sol.step_by_step.length - 1
            ? 'Finish'
            : `Next (Step ${idx + 1})`;
        return `<li><strong>${tag}:</strong> ${clarifyPlainTextOutsideKatex(s)}</li>`;
      })
      .join('');
    parts.push(
      `<div class="ai-sec">
        <div class="ai-sec-title">4. Easy Step-by-Step Walkthrough</div>
        <ol class="ai-steps">${stepItems}</ol>
      </div>`
    );
  }

  const takeAwayBits: string[] = [];
  takeAwayBits.push(`<p><strong>Final Answer:</strong> <span class="ans-highlight">${escapeHtml(ansStr)}</span></p>`);
  if (sol?.why_correct) {
    takeAwayBits.push(`<p>${clarifyPlainTextOutsideKatex(sol.why_correct)}</p>`);
  }
  if (sol?.common_mistakes) {
    takeAwayBits.push(
      `<p><strong>Beginner Trap to Avoid:</strong> ${clarifyPlainTextOutsideKatex(sol.common_mistakes)}</p>`
    );
  }
  if (sol?.exam_shortcut) {
    takeAwayBits.push(
      `<p><strong>Memory Hook:</strong> ${clarifyPlainTextOutsideKatex(sol.exam_shortcut)}</p>`
    );
  }

  parts.push(
    `<div class="ai-sec ai-takeaway">
      <div class="ai-sec-title">5. Quick Takeaway</div>
      ${takeAwayBits.join('')}
    </div>`
  );

  return {
    source: 'offline',
    html: parts.join(''),
  };
}

/**
 * Converts lightweight Markdown from Gemini (headings, bold, inline code, bullet/numbered lists, $...$ math)
 * into safe HTML compatible with <MathHtml />.
 */
function markdownToSafeHtml(md: string): string {
  // Extract math blocks temporarily so markdown formatting doesn't mangle _ or * inside TeX
  const mathSlots: string[] = [];
  let text = md.replace(/\r\n/g, '\n');

  text = text.replace(/(\$\$[\s\S]*?\$\$|\$[^$\n]+?\$)/g, (m) => {
    const idx = mathSlots.length;
    mathSlots.push(m);
    return `@@MATH_${idx}@@`;
  });

  // Escape raw HTML
  text = escapeHtml(text);

  const lines = text.split('\n');
  const htmlLines: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      htmlLines.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      htmlLines.push('</ol>');
      inOl = false;
    }
  };

  const inlineFormat = (line: string) =>
    line
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeLists();
      continue;
    }
    const hMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (hMatch) {
      closeLists();
      htmlLines.push(`<div class="ai-sec-title">${inlineFormat(hMatch[1])}</div>`);
      continue;
    }
    const olMatch = line.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (inUl) {
        htmlLines.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        htmlLines.push('<ol class="ai-steps">');
        inOl = true;
      }
      htmlLines.push(`<li>${inlineFormat(olMatch[1])}</li>`);
      continue;
    }
    const ulMatch = line.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      if (inOl) {
        htmlLines.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        htmlLines.push('<ul class="ai-bullets">');
        inUl = true;
      }
      htmlLines.push(`<li>${inlineFormat(ulMatch[1])}</li>`);
      continue;
    }

    closeLists();
    htmlLines.push(`<p>${inlineFormat(line)}</p>`);
  }
  closeLists();

  let html = htmlLines.join('\n');
  html = html.replace(/@@MATH_(\d+)@@/g, (_, idxStr) => mathSlots[Number(idxStr)] || '');
  return html;
}

function buildGeminiPrompt(question: Question, customRequest?: string): string {
  const sol = question.solution;
  const stemText = htmlToReadableText(question.stemHtml);
  const optionsText = question.options
    ? Object.entries(question.options)
        .map(([k, v]) => `${k}. ${htmlToReadableText(v)}`)
        .join('\n')
    : 'Numerical Answer Type (NAT)';

  const stepsText = (sol?.step_by_step || [])
    .map((s, i) => `${i + 1}. ${htmlToReadableText(s)}`)
    .join('\n');

  const extra = customRequest?.trim()
    ? `\nSpecific student request: "${customRequest.trim()}"\nAddress this request directly while keeping the explanation beginner-friendly.`
    : '';

  return `You are a patient, friendly GATE CSE tutor explaining a problem to a complete beginner.
Rewrite and simplify the solution below so anyone learning the topic for the first time understands WHY every step works.

Use this concise structure (use $...$ for math formulas):
### 1. Big Idea (Analogy / Plain English)
### 2. Basics Needed First
### 3. Easy Step-by-Step Walkthrough
### 4. Why Wrong Choices / Common Trap Happen
### 5. One-Line Memory Trick
${extra}

Subject: ${question.chapterName} (${question.topic})
Question (${question.type}, ${question.marks} mark):
${stemText}

Options:
${optionsText}

Correct Answer: ${formatCorrectAnswer(question)}
Concept: ${htmlToReadableText(sol?.concept_tested || '')}
Original Explanation: ${htmlToReadableText(sol?.conceptual_explanation || '')}
Original Steps:
${stepsText}
Common Mistake: ${htmlToReadableText(sol?.common_mistakes || '')}`;
}

function combineSignalWithTimeout(externalSignal: AbortSignal | undefined, timeoutMs: number): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(new Error('Request timed out')), timeoutMs);
  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      window.clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

async function callGeminiDirect(
  prompt: string,
  apiKey: string,
  externalSignal?: AbortSignal
): Promise<{ text: string; model: string }> {
  let lastErr = 'Gemini API request failed';
  for (const model of GEMINI_MODELS) {
    if (externalSignal?.aborted) throw new Error('Cancelled');
    const { signal, cleanup } = combineSignalWithTimeout(externalSignal, 4500);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.35, maxOutputTokens: 900 },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p?.text || '')
            .join('\n')
            .trim() || '';
        if (text) return { text, model };
      } else {
        const errData = await res.json().catch(() => null);
        lastErr = errData?.error?.message || `HTTP ${res.status}`;
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          throw new Error(lastErr);
        }
      }
    } catch (e) {
      if (externalSignal?.aborted) throw new Error('Cancelled');
      lastErr = e instanceof Error ? e.message : String(e);
      if (/API key|permission|403|401/i.test(lastErr)) throw new Error(lastErr);
    } finally {
      cleanup();
    }
  }
  throw new Error(lastErr);
}

async function callServerProxy(
  prompt: string,
  externalSignal?: AbortSignal
): Promise<{ text: string; model: string }> {
  const endpoints = ['/api/simplify-solution', '/.netlify/functions/simplify-solution'];
  let lastErr = 'Server AI proxy unavailable';

  for (const endpoint of endpoints) {
    if (externalSignal?.aborted) throw new Error('Cancelled');
    const { signal, cleanup } = combineSignalWithTimeout(externalSignal, CLIENT_TIMEOUT_MS);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({ prompt }),
      });

      if (res.status === 404) {
        lastErr = `Endpoint ${endpoint} not found`;
        continue;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.error || `HTTP ${res.status}`);
      }

      const data = await res.json();
      if (!data?.text) throw new Error('Empty AI response');
      return { text: data.text, model: data.model || 'gemini' };
    } catch (err) {
      if (externalSignal?.aborted) throw new Error('Cancelled');
      if (err instanceof Error && err.name === 'AbortError') {
        lastErr = 'AI server timed out';
        break;
      }
      throw err;
    } finally {
      cleanup();
    }
  }

  throw new Error(lastErr);
}

/**
 * Generates a beginner-friendly simplified solution.
 * Tries live Gemini AI (via user-saved key or Vercel/Netlify serverless proxy) when preferLiveAi is true,
 * and seamlessly falls back to the instant API-free beginner guide if no key is available or AI is busy.
 */
export async function generateBeginnerGuide(
  question: Question,
  options: {
    preferLiveAi?: boolean;
    customRequest?: string;
    forceRefresh?: boolean;
    signal?: AbortSignal;
  } = {}
): Promise<BeginnerGuide> {
  const { preferLiveAi = true, customRequest = '', forceRefresh = false, signal } = options;
  const cacheKey = `${question.id}::${customRequest.trim().toLowerCase()}`;

  if (!forceRefresh) {
    const cached = loadCachedGuide(cacheKey);
    if (cached && (!preferLiveAi || cached.source === 'gemini')) {
      return cached;
    }
  }

  if (preferLiveAi) {
    const prompt = buildGeminiPrompt(question, customRequest);
    const savedKey = loadSavedAiKey();

    try {
      const res = savedKey
        ? await callGeminiDirect(prompt, savedKey, signal)
        : await callServerProxy(prompt, signal);
      const guide: BeginnerGuide = {
        source: 'gemini',
        model: res.model,
        html: markdownToSafeHtml(res.text),
      };
      saveCachedGuide(cacheKey, guide);
      return guide;
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Live AI unavailable';
      const offline = buildOfflineBeginnerGuide(question);
      return {
        ...offline,
        note: savedKey
          ? `Live Gemini AI could not respond (${reason}), so the instant built-in beginner breakdown is shown below.`
          : 'Showing the instant built-in beginner guide (no API key needed). Add a Gemini API key in AI Settings if you also want live custom follow-ups.',
      };
    }
  }

  return buildOfflineBeginnerGuide(question);
}
