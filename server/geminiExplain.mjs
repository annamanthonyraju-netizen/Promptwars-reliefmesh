#!/usr/bin/env node
/**
 * Optional local helper server for RelayAid.
 *
 * Exposes POST /api/explain which asks Gemini (if GEMINI_API_KEY is set in the
 * server environment) to narrate the validated agent results. The key is read
 * ONLY from the server-side environment — it is never sent to or embedded in
 * the browser bundle. If the key is missing or Gemini is unreachable, the
 * endpoint responds with { text: null } and the dashboard keeps working with
 * its rule-based explanations.
 *
 * Run:  GEMINI_API_KEY=... node server/geminiExplain.mjs
 *       (or `npm run explain` after copying .env.example to .env and filling it in)
 */
import http from 'node:http';

const PORT = Number(process.env.EXPLAIN_PORT || 8787);
const API_KEY = process.env.GEMINI_API_KEY || '';
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash';

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  let data = '';
  for await (const chunk of req) data += chunk;
  return data ? JSON.parse(data) : {};
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/api/health') {
    return send(res, 200, { ok: true, gemini: Boolean(API_KEY) });
  }
  if (req.method !== 'POST' || req.url !== '/api/explain') {
    return send(res, 404, { error: 'not found' });
  }
  if (!API_KEY) {
    return send(res, 200, { text: null, reason: 'GEMINI_API_KEY not set on server' });
  }

  let payload;
  try {
    payload = await readBody(req);
  } catch {
    return send(res, 400, { error: 'invalid JSON body' });
  }

  const prompt = [
    'You are narrating an emergency supply coordination demo. All data is simulated.',
    'Summarize the situation and the proposed deliveries in 2-3 sentences for a relief operator.',
    'Do not invent facts, routes, or quantities that are not in the input.',
    'Input:',
    JSON.stringify(payload).slice(0, 8000),
  ].join('\n');

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(API_KEY)}`;
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 300, temperature: 0.4 },
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!upstream.ok) {
      return send(res, 200, { text: null, reason: `gemini HTTP ${upstream.status}` });
    }
    const data = await upstream.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
    return send(res, 200, { text });
  } catch (err) {
    return send(res, 200, { text: null, reason: `gemini unavailable: ${err.message}` });
  }
});

server.listen(PORT, () => {
  console.log(`RelayAid explain server on http://localhost:${PORT}`);
  console.log(API_KEY ? 'Gemini key detected (server-side only).' : 'No GEMINI_API_KEY — endpoint will return text:null.');
});
