const GEMINI_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-3.8-flash',
  'gemini-flash-latest',
];

const PER_MODEL_TIMEOUT_MS = 4500;

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(501).json({
      error: 'GEMINI_API_KEY is not configured in Vercel environment variables.',
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
  }

  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 16000) {
    return res.status(400).json({ error: 'Invalid or missing prompt.' });
  }

  let lastStatus = 502;
  let lastError = 'AI service unavailable';

  for (const model of GEMINI_MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PER_MODEL_TIMEOUT_MS);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const upstream = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 900,
          },
        }),
      });

      if (upstream.ok) {
        const data = await upstream.json();
        const text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p?.text || '')
            .join('\n')
            .trim() || '';
        if (text) {
          return res.status(200).json({ text, model });
        }
      } else {
        lastStatus = upstream.status;
        const errJson = await upstream.json().catch(() => null);
        lastError = errJson?.error?.message || `HTTP ${upstream.status}`;
        if (upstream.status === 400 || upstream.status === 401 || upstream.status === 403) {
          break;
        }
      }
    } catch (err) {
      lastError =
        err?.name === 'AbortError'
          ? `Model ${model} timed out`
          : err instanceof Error
          ? err.message
          : 'Network error';
    } finally {
      clearTimeout(timer);
    }
  }

  return res.status(lastStatus).json({ error: lastError });
}
