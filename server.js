
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

const PORT = process.env.PORT || 10000;
const MAX_PLAYERS = 100;
const LOBBY_SECONDS = 720;

const publicDir = path.join(__dirname, 'public');

app.use(express.static(publicDir));

app.get('/', (req, res) => {
  const index = path.join(publicDir, 'index.html');

  if (fs.existsSync(index)) {
    return res.sendFile(index);
  }

  res.status(404).send('X GAME: index.html not found in public folder.');
});

app.get('/health', (req, res) => {
  res.json({
    status: 'online',
    game: 'X GAME'
  });
});

let players = new Map();
let phase = 'lobby';
let season = 1;
let round = 0;
let votes = new Map();

function randomNumber() {
  const used = [...players.values()].map(p => p.number);
  const available = [];

  for (let i = 1; i <= 100; i++) {
    if (!used.includes(i)) available.push(i);
  }

  if (!available.length) return null;

  return available[Math.floor(Math.random() * available.length)];
}

function broadcast() {
  io.emit('state', {
    phase,
    season,
    round,
    players: [...players.values()],
    votes: Object.fromEntries(
      [1, 2, 3, 4].map(s => [
        s,
        [...votes.values()].filter(v => v === s).length
      ])
    )
  });
}

io.on('connection', socket => {

  socket.on('join', data => {
    if (phase !== 'lobby') {
      socket.emit('join-rejected', 'مسابقه شروع شده است.');
      return;
    }

    if (players.size >= MAX_PLAYERS) {
      socket.emit('join-rejected', 'لابی پر است.');
      return;
    }

    const number = randomNumber();

    if (number === null) return;

    const player = {
      id: socket.id,
      name: String(data?.name || 'Player').slice(0, 18),
      number,
      color: '#39b7ff',
      costume: 'classic',
      x: 0,
      z: 0
    };

    players.set(socket.id, player);
    socket.emit('welcome', player);

    broadcast();
  });

  socket.on('vote-season', value => {
    if (phase !== 'lobby') return;

    const s = Number(value);

    if (![1, 2, 3, 4].includes(s)) return;

    votes.set(socket.id, s);
    broadcast();
  });

  socket.on('customize', data => {
    const p = players.get(socket.id);

    if (!p || phase !== 'lobby') return;

    if (/^#[0-9a-fA-F]{6}$/.test(data?.color)) {
      p.color = data.color;
    }

    if (['classic', 'sport', 'neon'].includes(data?.costume)) {
      p.costume = data.costume;
    }

    broadcast();
  });

  socket.on('chat', message => {
    const p = players.get(socket.id);

    if (!p) return;

    io.emit('chat', {
      name: p.name,
      number: p.number,
      message: String(message).slice(0, 240)
    });
  });

  socket.on('move', pos => {
    const p = players.get(socket.id);

    if (!p || !Number.isFinite(pos?.x) ||
        !Number.isFinite(pos?.z)) return;

    p.x = Math.max(-40, Math.min(40, pos.x));
    p.z = Math.max(-40, Math.min(40, pos.z));

    socket.broadcast.emit('player-moved', {
      id: socket.id,
      x: p.x,
      z: p.z
    });
  });

  socket.on('disconnect', () => {
    players.delete(socket.id);
    votes.delete(socket.id);
    broadcast();
  });

});

setInterval(() => {
  if (phase !== 'lobby') return;

  if (Date.now() >= lobbyEndsAt) {
    startMatch();
  }
}, 1000);

let lobbyEndsAt = Date.now() + LOBBY_SECONDS * 1000;

const seasons = {
  1: ['x-duty', 'red-green', 'hide-seek', 'jump-clock', 'chess', 'rps4', 'x-run', 'gta-tag'],
  2: ['iranian-roulette', 'crooked-bridge', 'x-duty', 'red-green', 'x-run', 'hide-seek', 'gta-tag'],
  3: ['crooked-bridge', 'x-duty', 'sleepy-bus', 'one-laptop', 'iranian-roulette', 'x-run', 'red-green', 'rps4', 'dig-out', 'skip-ad'],
  4: ['crooked-bridge', 'x-duty', 'red-green', 'sleepy-bus', 'jump-clock', 'dig-out', 'iranian-roulette', 'one-laptop', 'gta-tag']
};

function startMatch() {
  if (players.size === 0) {
    lobbyEndsAt = Date.now() + LOBBY_SECONDS * 1000;
    return;
  }

  round++;

  const counts = [1, 2, 3, 4].map(s => ({
    season: s,
    votes: [...votes.values()].filter(v => v === s).length
  }));

  const maxVotes = Math.max(...counts.map(x => x.votes));

  const winners = counts.filter(x => x.votes === maxVotes);

  season = winners[Math.floor(Math.random() * winners.length)].season;

  const pool = [...seasons[season]];

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const selectedGames = pool.slice(0, 7);

  phase = 'game';

  io.emit('match-start', {
    round,
    season,
    games: selectedGames,
    players: players.size
  });

  broadcast();

  let index = 0;

  const nextGame = () => {
    if (index >= selectedGames.length) {
      phase = 'golden';

      io.emit('golden-start', {
        message: 'در طلایی باز شد!'
      });

      broadcast();
      return;
    }

    io.emit('game-start', {
      game: selectedGames[index],
      index: index + 1,
      total: 7
    });

    index++;

    setTimeout(nextGame, 55000);
  };

  setTimeout(nextGame, 5000);
}

server.listen(PORT, '0.0.0.0', () => {
  console.log('X GAME is running on port ' + PORT);
});
