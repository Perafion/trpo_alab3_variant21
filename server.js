import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { boundarySum } from './matrix.js';

function reply(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= 524288) chunks.push(chunk);
  }
  if (size > 524288) {
    const error = new Error('Request body exceeds 512 KiB');
    error.status = 413;
    throw error;
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export async function matrixEndpoint(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return reply(res, 405, { error: 'Use POST' });
  }
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return reply(res, 415, { error: 'Use application/json' });
  }
  try {
    const body = await readJson(req);
    const sum = boundarySum(body?.matrix);
    console.log('Boundary sum:', sum);
    return reply(res, 200, { data: { sum } });
  } catch (error) {
    return reply(res, error.status ?? 400, { error: error.message });
  }
}

export function createApp() {
  return createServer((req, res) => {
    if (req.url === '/api/v1/matrix/boundary-sum') {
      return matrixEndpoint(req, res);
    }
    return reply(res, 404, { error: 'Endpoint not found' });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(3333, '127.0.0.1', () => {
    console.log('Server: http://127.0.0.1:3333');
  });
}
