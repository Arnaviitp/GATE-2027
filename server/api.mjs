import {
  getAttemptById,
  getDb,
  getGlobalState,
  listAttempts,
  saveGlobalState,
  upsertAttempt,
} from './db.mjs';

const MAX_BODY_BYTES = 5 * 1024 * 1024; // 5MB safe limit

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function getUserId(req, urlObj, body) {
  const fromQuery = urlObj.searchParams.get('userId');
  const fromHeader = req.headers['x-user-id'];
  const fromBody = body && typeof body.userId === 'string' ? body.userId : null;
  const raw = fromBody || (Array.isArray(fromHeader) ? fromHeader[0] : fromHeader) || fromQuery || 'local-student';
  return String(raw).trim().slice(0, 128) || 'local-student';
}

export async function handleApiRequest(req, res, dbPath) {
  const urlObj = new URL(req.url || '/', 'http://localhost');
  const pathname = urlObj.pathname;

  if (!pathname.startsWith('/api/')) {
    return false;
  }

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-User-Id');
    res.end();
    return true;
  }

  try {
    const db = getDb(dbPath);

    if (pathname === '/api/health' && req.method === 'GET') {
      sendJson(res, 200, { ok: true, db: 'sqlite', timestamp: Date.now() });
      return true;
    }

    if (pathname === '/api/attempts' && req.method === 'GET') {
      const userId = getUserId(req, urlObj, null);
      const attempts = listAttempts(db, userId);
      sendJson(res, 200, { ok: true, userId, attempts });
      return true;
    }

    if (pathname === '/api/attempts/sync' && req.method === 'POST') {
      const body = await readBody(req);
      const userId = getUserId(req, urlObj, body);
      const list = Array.isArray(body?.attempts)
        ? body.attempts
        : body?.attempt
        ? [body.attempt]
        : [];
      const results = [];
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        results.push(upsertAttempt(db, item, userId));
      }
      sendJson(res, 200, {
        ok: true,
        userId,
        results,
        attempts: listAttempts(db, userId),
      });
      return true;
    }

    const attemptMatch = pathname.match(/^\/api\/attempts\/([^/]+)$/);
    if (attemptMatch) {
      const attemptId = decodeURIComponent(attemptMatch[1]);
      if (req.method === 'GET') {
        const userId = getUserId(req, urlObj, null);
        const attempt = getAttemptById(db, attemptId, userId);
        if (!attempt) {
          sendJson(res, 404, { ok: false, error: 'Attempt not found' });
          return true;
        }
        sendJson(res, 200, { ok: true, attempt });
        return true;
      }

      if (req.method === 'PUT' || req.method === 'POST') {
        const body = await readBody(req);
        const userId = getUserId(req, urlObj, body);
        const payload = body?.attempt ? body.attempt : body;
        const result = upsertAttempt(db, { ...payload, id: attemptId }, userId);
        sendJson(res, 200, { ok: true, ...result });
        return true;
      }
    }

    if (pathname === '/api/stats') {
      if (req.method === 'GET') {
        const userId = getUserId(req, urlObj, null);
        const state = getGlobalState(db, userId);
        sendJson(res, 200, { ok: true, state });
        return true;
      }
      if (req.method === 'PUT' || req.method === 'POST') {
        const body = await readBody(req);
        const userId = getUserId(req, urlObj, body);
        const state = saveGlobalState(db, userId, body);
        sendJson(res, 200, { ok: true, state });
        return true;
      }
    }

    return false;
  } catch (err) {
    console.error('[attempts-api] Error:', err);
    sendJson(res, 400, {
      ok: false,
      error: err instanceof Error ? err.message : 'Internal server error',
    });
    return true;
  }
}
