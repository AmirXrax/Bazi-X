const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const PORT = process.env.PORT || 3000;
const LOBBY_SECONDS = Math.max(30, Number(process.env.LOBBY_SECONDS || 720));
const MAX_PLAYERS = 100;
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' }, maxHttpBufferSize: 1e6 });
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req, res) => res.json({ ok: true, game: 'X GAME', phase: state.phase, players: state.players.size }));

const SEASONS = {
  1: [
    'x-duty', 'red-green', 'hide-seek', 'jump-clock', 'chess', 'rps4', 'x-run', 'gta-tag'
  ],
  2: [
    'iranian-roulette', 'crooked-bridge', 'x-duty', 'red-green', 'x-run', 'hide-seek', 'gta-tag'
  ],
  3: [
    'crooked-bridge', 'x-duty', 'sleepy-bus', 'one-laptop', 'iranian-roulette', 'x-run',
    'red-green', 'rps4', 'dig-out', 'skip-ad'
  ],
  4: [
    'crooked-bridge', 'x-duty', 'red-green', 'sleepy-bus', 'jump-clock', 'dig-out',
    'iranian-roulette', 'one-laptop', 'gta-tag'
  ]
};

const GAME_INFO = {
  'x-duty': { title: 'ایکس دیوتی', desc: 'در میدان تمرینی حرکت کن و نشان‌های نورانی را جمع کن.', type: 'steps', goal: 6, button: 'جمع‌آوری نشان' },
  'red-green': { title: 'چراغ قرمز، چراغ سبز', desc: 'فقط وقتی چراغ سبز است حرکت کن. حرکت در چراغ قرمز یعنی حذف کارتونی!', type: 'light', goal: 7, button: 'حرکت' },
  'hide-seek': { title: 'قایم‌موشک', desc: 'به نقطه‌های پناه برو و ۵ بار پنهان شو.', type: 'steps', goal: 5, button: 'پنهان شو' },
  'jump-clock': { title: 'ساعت پرش', desc: 'در پایان شمارش ۲۴ ثانیه‌ای، به‌موقع بپر.', type: 'jump', goal: 1, button: 'پرش!' },
  'chess': { title: 'شطرنج', desc: 'حرکت درست را از میان گزینه‌ها پیدا کن.', type: 'choice', goal: 1, button: 'ثبت حرکت' },
  'rps4': { title: 'سنگ کاغذ قیچی ۴ نفره', desc: 'در گروه‌های چهارنفره حرکتت را انتخاب کن؛ حرکت برنده از قانون کلاسیک سنگ، کاغذ و قیچی مشخص می‌شود.', type: 'rps4', goal: 1, button: 'ثبت انتخاب' },
  'x-run': { title: 'ایکس ران', desc: 'با حرکت‌کردن به خط پایان مسابقه برس.', type: 'steps', goal: 8, button: 'شتاب' },
  'gta-tag': { title: 'جی‌تی‌ای کیل', desc: 'نسخه فانتزیِ تگ: در میدان، نشان‌های حریفان تمرینی را فعال کن؛ بدون سلاح واقعی.', type: 'steps', goal: 6, button: 'تگ فانتزی' },
  'iranian-roulette': { title: 'رولت ایرانی', desc: 'نسخه کاملاً خیالیِ گردونه نور: یکی از شش نشان امن است؛ نشان درست را حدس بزن.', type: 'roulette', goal: 1, button: 'انتخاب نشان' },
  'crooked-bridge': { title: 'پل صراط الکجکی', desc: 'در هر بخش سمت امن پل را انتخاب کن؛ پل با حرکت کارتونی کج می‌شود.', type: 'bridge', goal: 4, button: 'انتخاب مسیر' },
  'sleepy-bus': { title: 'بخواب خوابت می‌بره', desc: 'وقتی نگهبان سر می‌رسد وانمود کن خوابی؛ اما وقتی اتوبوس حرکت می‌کند بیدار شو!', type: 'sleep', goal: 4, button: 'تغییر حالت' },
  'one-laptop': { title: 'یه لپ‌تاپ دو نفر', desc: 'یک معمای سریع روی لپ‌تاپ حل کن و از حریفت جلو بزن.', type: 'choice', goal: 1, button: 'ثبت جواب' },
  'dig-out': { title: 'بکن برو بیرون', desc: 'از زندان سنگی خیالی با پنج حرکت حفاری نمادین خارج شو.', type: 'steps', goal: 5, button: 'کندن' },
  'skip-ad': { title: 'سعی کن رد کنی', desc: 'وقتی دکمه ردکردن ظاهر شد، سریع آن را بزن!', type: 'skip', goal: 1, button: 'رد کن!' }
};

const state = {
  phase: 'lobby',
  phaseEndsAt: Date.now() + LOBBY_SECONDS * 1000,
  players: new Map(),
  votes: new Map(),
  participants: [],
  alive: new Set(),
  season: 1,
  games: [],
  gameIndex: -1,
  currentGame: null,
  task: new Map(),
  light: 'green',
  bridgeSides: [],
  sleepChecks: [],
  nextLightChangeAt: 0,
  winner: null,
  resultText: '',
  round: 0,
  nextNumber: 1,
  timer: null
};

function shuffled(items) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function getUsedNumbers() { return new Set([...state.players.values()].map(p => p.number)); }
function pickNumber() {
  const used = getUsedNumbers();
  const free = Array.from({ length: 100 }, (_, i) => i + 1).filter(n => !used.has(n));
  return free.length ? free[Math.floor(Math.random() * free.length)] : null;
}
function publicPlayers() {
  return [...state.players.values()].map(p => ({
    id: p.id, name: p.name, number: p.number, color: p.color, costume: p.costume,
    x: p.x, z: p.z, alive: state.phase === 'lobby' || state.alive.has(p.id),
    connected: true, isSelf: false
  }));
}
function snapshot() {
  return {
    phase: state.phase,
    remainingSeconds: Math.max(0, Math.ceil((state.phaseEndsAt - Date.now()) / 1000)),
    players: publicPlayers(),
    playerCount: state.players.size,
    maxPlayers: MAX_PLAYERS,
    votes: Object.fromEntries([1,2,3,4].map(s => [s, [...state.votes.values()].filter(v => v === s).length])),
    season: state.season,
    games: state.games,
    gameIndex: state.gameIndex,
    currentGame: state.currentGame,
    gameInfo: state.currentGame ? GAME_INFO[state.currentGame] : null,
    aliveCount: state.alive.size,
    participantsCount: state.participants.length,
    light: state.light,
    winner: state.winner,
    resultText: state.resultText,
    round: state.round
  };
}
function broadcast() { io.emit('state', snapshot()); }
function sendPrivateState(socket) {
  const p = state.players.get(socket.id);
  socket.emit('welcome', { id: socket.id, player: p, state: snapshot(), lobbySeconds: LOBBY_SECONDS });
}
function setPhase(phase, seconds) {
  state.phase = phase;
  state.phaseEndsAt = Date.now() + seconds * 1000;
}
function beginLobby() {
  state.phase = 'lobby';
  state.phaseEndsAt = Date.now() + LOBBY_SECONDS * 1000;
  state.votes.clear();
  state.participants = [];
  state.alive.clear();
  state.games = [];
  state.gameIndex = -1;
  state.currentGame = null;
  state.task.clear();
  state.winner = null;
  state.resultText = '';
  state.light = 'green';
  io.emit('notice', `لابی باز شد؛ ${Math.floor(LOBBY_SECONDS / 60)} دقیقه تا شروع دور بعدی.`);
  broadcast();
}
function endMatch(winnerId, reason) {
  clearTimeout(state.timer);
  const winner = winnerId ? state.players.get(winnerId) : null;
  state.winner = winner ? { id: winner.id, name: winner.name, number: winner.number } : null;
  state.resultText = winner
    ? `برنده مسابقه: ${winner.name} (شماره ${winner.number})`
    : 'این دور بدون برنده به پایان رسید.';
  setPhase('result', 12);
  io.emit('match-result', { winner: state.winner, text: state.resultText, reason });
  broadcast();
  state.timer = setTimeout(beginLobby, 12000);
}
function countSurvivors() { return [...state.alive].filter(id => state.players.has(id)); }
function runGoldenDoor() {
  if (state.alive.size === 1) return endMatch([...state.alive][0], 'تنها بازمانده پس از بازی هفتم');
  if (state.alive.size === 0) return endMatch(null, 'همه بازیکنان از چالش‌ها خارج شدند');
  setPhase('golden', 100);
  state.currentGame = 'golden-door';
  state.light = 'green';
  for (const id of state.alive) io.to(id).emit('golden-start', { goal: { x: 0, z: -34 }, seconds: 100, aliveCount: state.alive.size });
  io.emit('notice', `در طلایی باز شد! ${state.alive.size} بازیکن باقی مانده‌اند؛ اولین نفری که به در برسد برنده است.`);
  broadcast();
  state.timer = setTimeout(() => {
    const alive = countSurvivors();
    endMatch(alive.length ? alive[Math.floor(Math.random() * alive.length)] : null, 'پایان زمان در طلایی');
  }, 100000);
}
function startGame() {
  if (state.gameIndex >= state.games.length) return runGoldenDoor();
  if (state.alive.size === 0) return endMatch(null, 'هیچ بازیکنی باقی نماند');
  state.currentGame = state.games[state.gameIndex];
  const info = GAME_INFO[state.currentGame];
  const duration = state.currentGame === 'skip-ad' ? 35 : (state.currentGame === 'jump-clock' ? 30 : 55);
  setPhase('game', duration);
  state.task = new Map();
  state.light = Math.random() < 0.5 ? 'green' : 'red';
  state.bridgeSides = Array.from({ length: info.type === 'bridge' ? 4 : 0 }, () => Math.random() < 0.5 ? 'left' : 'right');
  state.sleepChecks = Array.from({ length: info.type === 'sleep' ? 4 : 0 }, () => Math.random() < 0.5 ? 'guard' : 'bus');
  for (const id of state.alive) {
    state.task.set(id, { progress: 0, completed: false, failed: false, stage: 0, sleep: false, choice: null });
    const playerSocket = io.sockets.sockets.get(id);
    if (playerSocket) {
      playerSocket.data.safeToken = info.type === 'roulette' ? Math.floor(Math.random() * 6) : undefined;
      playerSocket.data.choiceAnswer = Math.random() < 0.5 ? 'A' : 'B';
      playerSocket.data.skipShown = false;
    }
  }
  const gamePayload = {
    game: state.currentGame, index: state.gameIndex + 1, total: 7,
    info, duration, light: state.light,
    sleepSignal: state.sleepChecks[0] || null
  };
  // Only active survivors receive playable challenge controls.
  for (const id of state.alive) io.to(id).emit('game-start', { ...gamePayload, sleepSignal: state.sleepChecks[0] || null });
  broadcast();
  state.nextLightChangeAt = state.currentGame === 'red-green' ? Date.now() + 2500 : 0;
  if (state.currentGame === 'skip-ad') {
    const delay = 12000 + Math.floor(Math.random() * 9000);
    setTimeout(() => {
      if (state.phase === 'game' && state.currentGame === 'skip-ad') {
        for (const id of state.alive) io.to(id).emit('skip-ad-show', { after: delay });
      }
    }, delay);
  }
  state.timer = setTimeout(finishGame, duration * 1000);
}
function finishGame() {
  if (state.phase !== 'game') return;
  const failed = [];
  for (const id of state.alive) {
    const t = state.task.get(id);
    if (!t || (!t.completed && !t.failed)) failed.push(id);
  }
  for (const id of failed) state.alive.delete(id);
  io.emit('game-ended', { game: state.currentGame, eliminated: failed.length, aliveCount: state.alive.size });
  if (state.alive.size === 0) return endMatch(null, 'هیچ بازیکنی باقی نماند');
  state.gameIndex++;
  const intermission = state.gameIndex >= 7 ? 3 : 5;
  setPhase('intro', intermission);
  broadcast();
  state.timer = setTimeout(state.gameIndex >= 7 ? runGoldenDoor : startGame, intermission * 1000);
}
function startMatch() {
  const ids = [...state.players.keys()];
  if (!ids.length) return beginLobby();
  state.round++;
  const votes = [1,2,3,4].map(s => ({ s, n: [...state.votes.values()].filter(v => v === s).length }));
  const high = Math.max(...votes.map(v => v.n));
  const tied = votes.filter(v => v.n === high).map(v => v.s);
  state.season = tied[Math.floor(Math.random() * tied.length)];
  state.games = shuffled(SEASONS[state.season]).slice(0, 7);
  state.participants = ids;
  state.alive = new Set(ids);
  state.gameIndex = 0;
  state.currentGame = null;
  setPhase('intro', 5);
  io.emit('match-start', { season: state.season, games: state.games, participants: ids.length, round: state.round });
  broadcast();
  state.timer = setTimeout(startGame, 5000);
}
function taskFor(socketId) { return state.task.get(socketId); }
function eliminate(id, reason) {
  state.alive.delete(id);
  const t = state.task.get(id);
  if (t) t.failed = true;
  io.to(id).emit('eliminated', { reason, message: 'این مرحله را از دست دادی؛ می‌توانی نتیجه مسابقه را تماشا کنی.' });
  if (state.phase === 'game' && state.alive.size === 0) endMatch(null, 'هیچ بازیکنی باقی نماند');
  broadcast();
}
function completeTask(id) {
  const t = taskFor(id);
  if (!t || t.failed || t.completed) return;
  t.completed = true;
  io.to(id).emit('task-complete', { game: state.currentGame, message: 'چالش را با موفقیت گذراندی!' });
  io.to(id).emit('player-alive', { alive: true });
  broadcast();
}

io.on('connection', socket => {
  socket.on('join', data => {
    if (state.phase !== 'lobby' || Date.now() >= state.phaseEndsAt) return socket.emit('join-rejected', 'لابی بسته شده؛ برای دور بعدی در لابی منتظر بمان.');
    if (state.players.size >= MAX_PLAYERS) return socket.emit('join-rejected', 'ظرفیت لابی تکمیل است.');
    const number = pickNumber();
    if (number === null) return socket.emit('join-rejected', 'ظرفیت شماره بازیکنان تکمیل است.');
    const player = {
      id: socket.id,
      name: String(data?.name || 'Player').trim().slice(0, 18) || 'Player',
      number,
      color: /^#[0-9a-fA-F]{6}$/.test(data?.color) ? data.color : '#39b7ff',
      costume: ['classic','sport','neon'].includes(data?.costume) ? data.costume : 'classic',
      x: (Math.random() - 0.5) * 14,
      z: (Math.random() - 0.5) * 14
    };
    state.players.set(socket.id, player);
    socket.join('game-room');
    sendPrivateState(socket);
    io.emit('player-joined', { player, playerCount: state.players.size });
    broadcast();
    io.emit('voice-roster', [...state.players.keys()]);
  });

  socket.on('vote-season', season => {
    if (state.phase !== 'lobby' || Date.now() >= state.phaseEndsAt || !state.players.has(socket.id)) return;
    const s = Number(season);
    if (![1,2,3,4].includes(s)) return;
    state.votes.set(socket.id, s);
    socket.emit('notice', `رأی تو برای فصل ${s} ثبت شد.`);
    broadcast();
  });

  socket.on('customize', data => {
    const p = state.players.get(socket.id);
    if (!p || state.phase !== 'lobby') return;
    if (/^#[0-9a-fA-F]{6}$/.test(data?.color)) p.color = data.color;
    if (['classic','sport','neon'].includes(data?.costume)) p.costume = data.costume;
    io.emit('player-customized', p);
    broadcast();
  });

  socket.on('chat', raw => {
    const p = state.players.get(socket.id);
    if (!p) return;
    if (Date.now() - (socket.data.lastChatAt || 0) < 500) return;
    socket.data.lastChatAt = Date.now();
    const message = String(raw || '').trim().slice(0, 240);
    if (!message) return;
    io.emit('chat', { id: socket.id, name: p.name, number: p.number, message, at: Date.now() });
  });

  socket.on('move', pos => {
    const p = state.players.get(socket.id);
    if (!p || !pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return;
    if (state.phase !== 'lobby' && !state.alive.has(socket.id)) return;
    p.x = Math.max(-42, Math.min(42, pos.x));
    p.z = Math.max(-42, Math.min(42, pos.z));
    socket.to('game-room').emit('player-moved', { id: socket.id, x: p.x, z: p.z });
    if (state.phase === 'golden' && state.alive.has(socket.id) && Math.hypot(p.x, p.z + 34) < 3.2) {
      endMatch(socket.id, 'اولین بازیکن در را پیدا کرد');
    }
  });

  socket.on('task-action', payload => {
    if (state.phase !== 'game' || !state.alive.has(socket.id)) return;
    const t = taskFor(socket.id);
    if (!t || t.completed || t.failed) return;
    const game = state.currentGame;
    const info = GAME_INFO[game];
    const data = payload || {};

    if (info.type === 'light') {
      if (state.light !== 'green') return eliminate(socket.id, 'در چراغ قرمز حرکت کردی.');
      t.progress++;
      if (t.progress >= info.goal) completeTask(socket.id);
    } else if (info.type === 'roulette') {
      const choice = Number(data.choice);
      if (!Number.isInteger(choice) || choice < 0 || choice > 5) return;
      // Safe fictional light token; no real-world explosive props or instructions.
      if (choice !== socket.data.safeToken) eliminate(socket.id, 'نشان نورانی امن را پیدا نکردی.');
      else completeTask(socket.id);
    } else if (info.type === 'bridge') {
      const choice = data.choice === 'left' ? 'left' : data.choice === 'right' ? 'right' : null;
      if (!choice) return;
      const stage = t.stage;
      if (choice !== state.bridgeSides[stage]) return eliminate(socket.id, 'مسیر امن پل را اشتباه انتخاب کردی.');
      t.stage++;
      t.progress++;
      socket.emit('task-progress', { progress: t.progress, goal: info.goal, stage: t.stage });
      if (t.stage >= info.goal) completeTask(socket.id);
    } else if (info.type === 'jump') {
      if (data.action !== 'jump') return;
      if (Date.now() < state.phaseEndsAt - 8000) return;
      completeTask(socket.id);
    } else if (info.type === 'rps4') {
      if (!['rock','paper','scissors'].includes(data.choice)) return;
      t.choice = data.choice;
      const group = [...state.alive].sort().filter(id => {
        const ids = [...state.alive].sort();
        const groupStart = Math.floor(ids.indexOf(socket.id) / 4) * 4;
        return ids.slice(groupStart, groupStart + 4).includes(id);
      });
      const chosen = group.filter(id => taskFor(id)?.choice);
      socket.emit('task-progress', { progress: 1, goal: 1 });
      if (chosen.length < group.length) { socket.emit('notice', 'انتخابت ثبت شد؛ منتظر گروهت بمان.'); return; }
      const moves = chosen.map(id => taskFor(id).choice);
      const unique = [...new Set(moves)];
      let winningMove = unique[0];
      if (unique.length === 2) {
        const beats = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
        winningMove = beats[unique[0]] === unique[1] ? unique[0] : unique[1];
      } else if (unique.length === 3) {
        winningMove = unique[Math.floor(Math.random() * unique.length)];
      }
      for (const id of group) {
        if (taskFor(id)?.choice === winningMove) completeTask(id);
        else eliminate(id, 'حرکت گروهت برنده نشد.');
      }
    } else if (info.type === 'choice') {
      if (!['A','B'].includes(data.choice)) return;
      // The choice challenge is a short, fictional skill check; the server sets the answer.
      const choice = data.choice;
      if (choice === socket.data.choiceAnswer) completeTask(socket.id);
      else eliminate(socket.id, 'پاسخ این دور درست نبود.');
    } else if (info.type === 'sleep') {
      const choice = data.choice === 'sleep' ? 'sleep' : 'wake';
      const check = t.stage;
      const expected = state.sleepChecks[check] === 'guard' ? 'sleep' : 'wake';
      if (choice !== expected) return eliminate(socket.id, 'زمان‌بندی این مرحله را اشتباه تشخیص دادی.');
      t.stage++;
      t.progress++;
      socket.emit('task-progress', { progress: t.progress, goal: info.goal, stage: t.stage, signal: state.sleepChecks[t.stage] || null });
      if (t.stage >= info.goal) completeTask(socket.id);
    } else if (info.type === 'skip') {
      if (!socket.data.skipShown) return;
      completeTask(socket.id);
    } else {
      t.progress++;
      socket.emit('task-progress', { progress: t.progress, goal: info.goal });
      if (t.progress >= info.goal) completeTask(socket.id);
    }
  });

  socket.on('golden-reach', () => {
    if (state.phase === 'golden' && state.alive.has(socket.id)) endMatch(socket.id, 'اولین بازیکن در طلایی را پیدا کرد');
  });
  socket.on('skip-ad-ready', () => { socket.data.skipShown = true; });

  socket.on('voice-roster-request', () => {
    socket.emit('voice-roster', [...state.players.keys()]);
  });

  socket.on('voice-signal', payload => {
    if (!payload || typeof payload.to !== 'string' || !state.players.has(payload.to)) return;
    io.to(payload.to).emit('voice-signal', { from: socket.id, data: payload.data });
  });

  socket.on('disconnect', () => {
    state.players.delete(socket.id);
    state.votes.delete(socket.id);
    state.alive.delete(socket.id);
    state.task.delete(socket.id);
    io.emit('player-left', socket.id);
    io.emit('voice-roster', [...state.players.keys()]);
    broadcast();
    if (state.phase === 'game' && state.alive.size <= 1) {
      const left = countSurvivors();
      if (left.length) endMatch(left[0], 'تنها بازمانده');
    }
  });
});

setInterval(() => {
  if (state.phase === 'lobby' && Date.now() >= state.phaseEndsAt) startMatch();
  if (state.phase === 'game' && state.currentGame === 'red-green' && Date.now() >= state.nextLightChangeAt) {
    state.light = state.light === 'green' ? 'red' : 'green';
    state.nextLightChangeAt = Date.now() + 2500 + Math.floor(Math.random() * 1800);
    io.emit('light-change', state.light);
  }
  broadcast();
}, 1000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`X GAME is running at http://localhost:${PORT}`);
  console.log(`Lobby cycle: ${LOBBY_SECONDS} seconds; max players: ${MAX_PLAYERS}`);
});
