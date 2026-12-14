const http = require('http');
const fs = require('fs');
const path = require('path');
const store = require('./store');

const PORT = Number(process.env.PORT) || 3100;
const ROOT = path.resolve(__dirname, '..', 'wwwroot');

function sendJson(res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1e6) {
        req.destroy();
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
  });
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  header.split(';').forEach((part) => {
    const [key, ...rest] = part.trim().split('=');
    if (key) out[key] = decodeURIComponent(rest.join('='));
  });
  return out;
}

function sessionCookie(token) {
  return `mineconnect=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${12 * 3600}`;
}

function clearCookie() {
  return 'mineconnect=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0';
}

function contentType(file) {
  const ext = path.extname(file).toLowerCase();
  return (
    {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon',
    }[ext] || 'application/octet-stream'
  );
}

function match(pathname, pattern) {
  const keys = [];
  const rx = new RegExp(
    '^' +
      pattern.replace(/:([^/]+)/g, (_, key) => {
        keys.push(key);
        return '([^/]+)';
      }) +
      '$'
  );
  const found = pathname.match(rx);
  if (!found) return null;
  const params = {};
  keys.forEach((key, index) => {
    params[key] = decodeURIComponent(found[index + 1]);
  });
  return params;
}

function reply(res, result, okStatus = 200) {
  if (result && result.error) return sendJson(res, result.status || 400, { error: result.error });
  return sendJson(res, okStatus, result);
}

async function handleApi(req, res, url) {
  const { pathname } = url;
  const method = req.method;

  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, { ok: true, service: 'mine-connect' });
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const result = store.login(await readBody(req));
    if (result.error) return sendJson(res, result.status || 400, { error: result.error });
    return sendJson(res, 200, { user: result.user, context: result.context }, { 'Set-Cookie': sessionCookie(result.token) });
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    store.destroySession(parseCookies(req).mineconnect);
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearCookie() });
  }

  const token = parseCookies(req).mineconnect;
  const user = store.getSession(token);
  if (!user) return sendJson(res, 401, { error: 'Please sign in' });

  if (pathname === '/api/auth/me' && method === 'GET') {
    const result = store.queue(user);
    return sendJson(res, 200, { user: result.context.viewer, context: result.context });
  }

  if (pathname === '/api/queue' && method === 'GET') return reply(res, store.queue(user));
  if (pathname === '/api/devices' && method === 'GET') return reply(res, store.devices(user));
  if (pathname === '/api/devices' && method === 'POST') return reply(res, store.createDevice(user, await readBody(req)), 201);
  if (pathname === '/api/roster' && method === 'GET') return reply(res, store.roster(user));
  if (pathname === '/api/roster/handover' && method === 'POST') return reply(res, store.handover(user));
  if (pathname === '/api/roster/interval' && method === 'POST') {
    return reply(res, store.setIntervalSeconds(user, await readBody(req)));
  }
  if (pathname === '/api/events' && method === 'POST') return reply(res, store.ingest(user, await readBody(req)), 201);
  if (pathname === '/api/bench' && method === 'GET') return reply(res, store.bench(user));
  if (pathname === '/api/report' && method === 'GET') return reply(res, store.report(user));
  if (pathname === '/api/report.csv' && method === 'GET') {
    const file = store.reportCsv(user);
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="' + file.filename + '"',
      'Cache-Control': 'no-store',
    });
    res.end(file.body);
    return;
  }
  if (pathname === '/api/demo/reset' && method === 'POST') return reply(res, store.resetDemo(user, token));

  const jobAction = match(pathname, '/api/jobs/:id/:action');
  if (jobAction && method === 'POST') {
    const body = ['accept', 'reopen'].includes(jobAction.action) ? {} : await readBody(req);
    const id = jobAction.id;
    if (jobAction.action === 'accept') return reply(res, store.accept(user, id));
    if (jobAction.action === 'assign') return reply(res, store.assign(user, id, body));
    if (jobAction.action === 'actions') return reply(res, store.addAction(user, id, body));
    if (jobAction.action === 'close') return reply(res, store.close(user, id, body));
    if (jobAction.action === 'reopen') return reply(res, store.reopen(user, id));
  }

  const jobGet = match(pathname, '/api/jobs/:id');
  if (jobGet && method === 'GET') return reply(res, store.getJob(user, jobGet.id));

  const connectivity = match(pathname, '/api/devices/:id/connectivity');
  if (connectivity && method === 'POST') return reply(res, store.setConnectivity(user, connectivity.id, await readBody(req)));
  const issue = match(pathname, '/api/devices/:id/issue');
  if (issue && method === 'POST') return reply(res, store.issue(user, issue.id, await readBody(req)));
  const returned = match(pathname, '/api/devices/:id/return');
  if (returned && method === 'POST') return reply(res, store.returnDevice(user, returned.id));
  const lookup = match(pathname, '/api/devices/:id/lookup');
  if (lookup && method === 'POST') return reply(res, store.refreshLookup(user, lookup.id));

  return sendJson(res, 404, { error: 'Not found' });
}

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? '/index.html' : pathname;
  const file = path.resolve(ROOT, '.' + rel);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': contentType(file),
      'Cache-Control': 'no-store',
    });
    res.end(buf);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      res.end('Method not allowed');
      return;
    }
    serveStatic(req, res, decodeURIComponent(url.pathname));
  } catch (error) {
    sendJson(res, 400, { error: error.message || 'Request failed' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('Mine Connect  http://localhost:' + PORT);
});
