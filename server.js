const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DATA_FILE = path.join(ROOT, 'data', 'games.json');
const PORT = Number(process.env.PORT) || 3000;

function readGames() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return [];
  }
}

function writeGames(games) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(games, null, 2));
}

function sendJson(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', chunk => {
      body += chunk;
      if (body.length > 1_000_000) request.destroy(new Error('Požadavek je příliš velký.'));
    });
    request.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Neplatná data požadavku.'));
      }
    });
    request.on('error', reject);
  });
}

function bestDate(game) {
  const counts = game.dates.map(date => ({
    date,
    count: game.players.filter(player => player.availableDates.includes(date)).length
  }));
  const unanimous = counts.filter(item => item.count === game.players.length);
  const candidates = unanimous.length ? unanimous : counts;
  return candidates.sort((a, b) => b.count - a.count || a.date.localeCompare(b.date))[0] || null;
}

function serveStatic(request, response, pathname) {
  const requested = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
  const file = path.resolve(PUBLIC, requested);
  if (!file.startsWith(`${PUBLIC}${path.sep}`) && file !== path.join(PUBLIC, 'index.html')) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  fs.readFile(file, (error, content) => {
    if (error) {
      response.writeHead(404);
      response.end('Not found');
      return;
    }
    const type = file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : 'text/html';
    response.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
    response.end(content);
  });
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  const parts = url.pathname.split('/').filter(Boolean);

  if (url.pathname.startsWith('/api/')) {
    try {
      const games = readGames();
      if (request.method === 'GET' && url.pathname === '/api/games') {
        sendJson(response, 200, games);
        return;
      }

      if (request.method === 'POST' && url.pathname === '/api/games') {
        const body = await readBody(request);
        const players = [...new Set((body.players || []).map(name => String(name).trim()).filter(Boolean))];
        const dates = [...new Set((body.dates || []).filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)))].sort();
        const storyteller = String(body.storyteller || '').trim();
        if (!String(body.title || '').trim() || !storyteller || !players.length || !dates.length) {
          sendJson(response, 400, { error: 'Vyplň název, vypravěče, alespoň jednoho hráče a termín.' });
          return;
        }
        const game = {
          id: crypto.randomUUID(),
          title: String(body.title).trim(),
          storyteller,
          createdAt: new Date().toISOString(),
          dates,
          players: players.map(name => ({ id: crypto.randomUUID(), name, availableDates: [], submitted: false })),
          selectedDate: null,
          status: 'collecting',
          reservation: { status: 'pending', reservedBy: '', updatedAt: null }
        };
        games.unshift(game);
        writeGames(games);
        sendJson(response, 201, game);
        return;
      }

      const gameIndex = games.findIndex(game => game.id === parts[2]);
      if (parts[1] !== 'games' || gameIndex < 0) {
        sendJson(response, 404, { error: 'Hra nebyla nalezena.' });
        return;
      }
      const game = games[gameIndex];
      const playerIndex = game.players.findIndex(player => player.id === parts[4]);

      if (request.method === 'PUT' && parts[3] === 'availability' && playerIndex >= 0) {
        const body = await readBody(request);
        game.players[playerIndex].availableDates = [...new Set((body.dates || []).filter(date => game.dates.includes(date)))];
        game.players[playerIndex].submitted = true;
        writeGames(games);
        sendJson(response, 200, game);
        return;
      }

      if (request.method === 'POST' && parts[3] === 'select-date') {
        if (!game.players.length) {
          sendJson(response, 400, { error: 'Hra zatím nemá žádné hráče.' });
          return;
        }
        if (game.players.some(player => !player.submitted)) {
          sendJson(response, 400, { error: 'Počkej, až svou dostupnost vyplní všichni hráči.' });
          return;
        }
        const selected = bestDate(game);
        if (!selected || selected.count === 0) {
          sendJson(response, 400, { error: 'Nikdo není dostupný v navržených termínech. Upravte dostupnost nebo založte novou hru.' });
          return;
        }
        game.selectedDate = selected?.date || null;
        game.status = game.selectedDate ? 'selected' : 'collecting';
        writeGames(games);
        sendJson(response, 200, { game, count: selected?.count || 0, unanimous: selected?.count === game.players.length });
        return;
      }

      if (request.method === 'POST' && parts[3] === 'confirm-date') {
        if (!game.selectedDate) {
          sendJson(response, 400, { error: 'Nejdřív vyber datum hry.' });
          return;
        }
        game.status = 'confirmed';
        writeGames(games);
        sendJson(response, 200, game);
        return;
      }

      if (request.method === 'POST' && parts[3] === 'reservation') {
        const body = await readBody(request);
        if (!game.selectedDate || game.status !== 'confirmed') {
          sendJson(response, 400, { error: 'Rezervaci lze zadat až po potvrzení data.' });
          return;
        }
        if (!['reserved', 'failed'].includes(body.status)) {
          sendJson(response, 400, { error: 'Neplatný výsledek rezervace.' });
          return;
        }
        game.reservation = {
          status: body.status,
          reservedBy: String(body.reservedBy || '').trim(),
          updatedAt: new Date().toISOString()
        };
        writeGames(games);
        sendJson(response, 200, game);
        return;
      }

      sendJson(response, 404, { error: 'Požadavek nebyl nalezen.' });
    } catch (error) {
      sendJson(response, 500, { error: error.message || 'Interní chyba serveru.' });
    }
    return;
  }

  serveStatic(request, response, url.pathname);
});

server.listen(PORT, () => {
  console.log(`DnD plánovač běží na http://localhost:${PORT}`);
});
