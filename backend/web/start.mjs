import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAccounts } from './runtime.mjs';

const root = fileURLToPath(new URL('../../web/dist/', import.meta.url));
const apiOnly = process.argv.includes('--api-only');
if (!apiOnly) await readFile(resolve(root,'index.html'));
const host = process.env.HOST || '127.0.0.1';
const secure = process.env.WORKOUTSMART_HTTPS === '1' || host !== '127.0.0.1';
const api = await openAccounts(secure, {keys:{
  groq:process.env.GROQ_API_KEY,
  openai:process.env.OPENAI_API_KEY,
  gemini:process.env.GEMINI_API_KEY,
  openrouter:process.env.OPENROUTER_API_KEY,
}}, process.env.WORKOUTSMART_TRUST_PROXY === '1');
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.ico':'image/x-icon','.txt':'text/plain'};
const server = createServer(async (req,res) => {
  // Same-origin only: the build ships every script, style, font and icon itself.
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','same-origin');
  res.setHeader('X-Frame-Options','DENY');
  if (secure) res.setHeader('Strict-Transport-Security','max-age=31536000');
  if (req.url?.startsWith('/api/')) return api.handle(req,res);
  if (apiOnly) { res.writeHead(404).end(); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  try {
    const path = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file = resolve(root,'.' + (path === '/' ? '/index.html' : path));
    if (!file.startsWith(resolve(root) + sep)) throw new Error();
    const content = await readFile(file);
    res.setHeader('Content-Type',types[extname(file)] || 'application/octet-stream');
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch { res.writeHead(404).end(); }
});
server.on('close',api.close);
server.listen(Number(process.env.PORT || 8080),host,()=>console.log('WorkoutSmart web listening on',server.address()));
