export function reply(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

export async function readBody(req, maxBytes) {
  if (Number(req.headers['content-length']) > maxBytes) throw new Error('Body too large');
  const body = req.body;
  if (body !== undefined) return typeof body === 'string' ? JSON.parse(body) : body;
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Body too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
