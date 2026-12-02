import { createServer } from 'node:http';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { randomBytes } from 'node:crypto';
import { api } from './api.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const localEnv = resolve(root, '.env');
if (existsSync(localEnv)) process.loadEnvFile(localEnv);
const demo = process.argv.includes('--demo');
const databasePath = demo ? (process.env.DEMO_DATABASE_PATH || join(root, 'data', 'demo.sqlite')) :
  (process.env.DATABASE_PATH || join(root, 'data', 'restaurant.sqlite'));
mkdirSync(dirname(resolve(databasePath)), { recursive: true });
const sqlite = new DatabaseSync(databasePath);
sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
sqlite.exec(readFileSync(join(root, 'drizzle', '0000_restaurant.sql'), 'utf8'));

class Statement {
  constructor(statement, args = []) {
    this.statement = statement;
    this.args = args;
  }
  bind(...args) { return new Statement(this.statement, args); }
  first() { return this.statement.get(...this.args) ?? null; }
  all() { return { results: this.statement.all(...this.args) }; }
  run() { return { meta: { changes: this.statement.run(...this.args).changes } }; }
}

const environment = {
  DEMO_MODE: demo ? '1' : '0',
  OWNER_PASSWORD: demo ? 'SaffronOwner24!' : process.env.OWNER_PASSWORD,
  STAFF_PASSWORD: demo ? 'EmberKitchen24!' : process.env.STAFF_PASSWORD,
  SESSION_SECRET: demo ? (process.env.SESSION_SECRET || randomBytes(32).toString('hex')) : process.env.SESSION_SECRET,
  DB: {
    prepare(query) { return new Statement(sqlite.prepare(query)); },
    batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map(statement => statement.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  },
};

if (!demo && ([environment.OWNER_PASSWORD, environment.STAFF_PASSWORD].some(password => !password || password.length < 14 || password.length > 256 || password.startsWith('replace-with-')) ||
  environment.OWNER_PASSWORD === environment.STAFF_PASSWORD || !environment.SESSION_SECRET || environment.SESSION_SECRET.length < 32 || environment.SESSION_SECRET.startsWith('replace-with-'))) {
  console.error('Set distinct OWNER_PASSWORD and STAFF_PASSWORD values (14+ characters) and a random SESSION_SECRET (32+ characters) in .env or the host environment.');
  process.exit(1);
}

const contentTypes = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png', jpg: 'image/jpeg',
};
const pages = new Set(['/', '/staff', '/admin', '/track']);
const staticHeaders = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'self'; img-src 'self' data: https:; style-src 'self'; script-src 'self'; font-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
};

const server = createServer(async (incoming, outgoing) => {
  try {
    const secure = process.env.TRUST_PROXY === '1' && incoming.headers['x-forwarded-proto'] === 'https';
    const url = new URL(incoming.url, `${secure ? 'https' : 'http'}://${incoming.headers.host}`);
    let response;
    if (url.pathname.startsWith('/api/')) {
      const request = new Request(url, {
        method: incoming.method,
        headers: incoming.headers,
        ...(incoming.method === 'GET' || incoming.method === 'HEAD' ? {} : { body: Readable.toWeb(incoming), duplex: 'half' }),
      });
      // Render passes the client IP as the last forwarded value. Direct local requests use the TCP peer.
      const forwarded = process.env.TRUST_PROXY === '1' && typeof incoming.headers['x-forwarded-for'] === 'string' ? incoming.headers['x-forwarded-for'].split(',').at(-1).trim() : '';
      response = await api(request, { ...environment, CLIENT_ADDRESS: forwarded || incoming.socket.remoteAddress });
    } else if (incoming.method === 'GET' || incoming.method === 'HEAD') {
      const path = pages.has(url.pathname) ? '/index.html' : url.pathname;
      const type = contentTypes[path.split('.').at(-1)];
      if (type && /^\/(?:assets\/)?[a-zA-Z0-9._-]+$/.test(path)) {
        try {
          const data = readFileSync(join(root, 'public', path));
          response = new Response(data, { headers: { 'content-type': type, ...staticHeaders } });
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
      }
    }
    response ??= new Response('Page not found', { status: 404 });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body && incoming.method !== 'HEAD') Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch (error) {
    console.error(error.message);
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end('Server error');
  }
});

function argument(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}
const port = Number(argument('--port') ?? process.env.PORT ?? 3000);
const host = argument('--host') ?? '0.0.0.0';
server.listen(port, host, () => console.log(`Saffron & Ember ${demo ? 'demo' : 'restaurant'} running on http://localhost:${server.address().port}`));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => { sqlite.close(); process.exit(0); }));
}
