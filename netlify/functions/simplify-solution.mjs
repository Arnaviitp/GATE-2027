const GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-flash-latest',
  'gemini-3.6-flash',
  'gemma-4-31b-it',
];

export default async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }

  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: 'GEMINI_API_KEY is not configured on the server.' },
      { status: 501 }
    );
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 16000) {
    return Response.json({ error: 'Invalid or missing prompt.' }, { status: 400 });
  }

  let lastStatus = 502;
  let lastError = 'AI service unavailable';

  for (const model of GEMINI_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 1200,
          },
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p?.text || '')
            .join('\n')
            .trim() || '';
        if (text) {
          return Response.json({ text, model });
        }
      } else {
        lastStatus = res.status;
        const errJson = await res.json().catch(() => null);
        lastError = errJson?.error?.message || `HTTP ${res.status}`;
        // If invalid key, stop trying further models
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          break;
        }
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network error';
    }
  }

  return Response.json({ error: lastError }, { status: lastStatus });
};
