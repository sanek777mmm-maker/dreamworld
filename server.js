const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const PORT = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/index.html') {
    fs.readFile(path.join(__dirname, 'index.html'), (err, data) => {
      if (err) { res.writeHead(500); return res.end('Error'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(data);
    });
  } else if (req.url === '/client.js') {
    fs.readFile(path.join(__dirname, 'client.js'), (err, data) => {
      if (err) { res.writeHead(500); return res.end('Error'); }
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(data);
    });
  } else {
    res.writeHead(404);
    res.end('Not found');
  }

});

const wss = new WebSocket.Server({ server });

const CLASSES = {
  DREAMER: {
    name: 'Мечтатель',
    weapon: 'Ржавый нож',
    hp: 60, juice: 35, atk: 15, def: 4, critBonus: 0.15,
    hair: '#000000', color: '#ffffff'
  },
  SLUGGER: {
    name: 'Хулиган',
    weapon: 'Бейсбольная бита',
    hp: 80, juice: 20, atk: 18, def: 6, critBonus: 0.05,
    hair: '#f472b6', color: '#fbcfe8'
  },
  MAGE: {
    name: 'Звездочёт',
    weapon: 'Космо-посох',
    hp: 50, juice: 60, atk: 12, def: 3, critBonus: 0.10,
    hair: '#38bdf8', color: '#bae6fd'
  }
};

const players = {};
const clients = {};
const sectors = {};
const pvpBattles = {};

const COLS = 15;
const ROWS = 10;

function getSector(zone, sx, sy) {
  const key = zone + ':' + sx + ',' + sy;
  if (sectors[key]) return sectors[key];

  let seed = Math.abs(sx * 73856093 ^ sy * 19349663 ^ (zone === 'FOREST' ? 12345 : 98765));
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const grid = [];
  const enemies = {};

  for (let y = 0; y < ROWS; y++) {
    const row = [];
    for (let x = 0; x < COLS; x++) {
      if (x === 0 || x === COLS - 1 || y === 0 || y === ROWS - 1) {
        row.push(0);
        continue;
      }
      if (sx === 0 && sy === 0 && x >= 2 && x <= 7 && y >= 2 && y <= 6) {
        row.push(0);
        continue;
      }
      const r = rand();
      if (r < 0.14) {
        row.push(1);
      } else if (r < 0.21) {
        row.push(2);
        enemies[x + ',' + y] = makeEnemy(zone, sx, sy, rand());
      } else if (r < 0.23) {
        row.push(4);
      } else {
        row.push(0);
      }
    }
    grid.push(row);
  }

  const px = 2 + Math.floor(rand() * (COLS - 4));
  const py = 2 + Math.floor(rand() * (ROWS - 4));
  delete enemies[px + ',' + py];
  grid[py][px] = 5;

    if (sx === 0 && sy === 0) {
    grid[4][4] = 6; // Белая лампочка
    grid[2][2] = 7; // Магазин на стартовой поляне
  } else if (rand() < 0.35) {
    grid[2][2] = 7; // Магазины в других секторах
  }


  sectors[key] = { grid, enemies };
  return sectors[key];
}

function makeEnemy(zone, sx, sy, r) {
  const dist = Math.abs(sx) + Math.abs(sy);
  if (zone === 'FOREST') {
    const list = [
      { id: 'bunny', name: 'ЛЕСНОЙ КРОЛИК', hp: 35, atk: 9, xp: 18 },
      { id: 'sprout', name: 'КРОТ-РОСТОК', hp: 48, atk: 12, xp: 26 },
      { id: 'spider', name: 'ПАУЧОК-ПУГОВКА', hp: 58, atk: 14, xp: 34 }
    ];
    const t = list[Math.floor(r * list.length)];
    const mult = 1 + dist * 0.25;
    return {
      id: t.id,
      name: dist > 0 ? t.name + ' +' + dist : t.name,
      hp: Math.round(t.hp * mult),
      maxHp: Math.round(t.hp * mult),
      atk: Math.round(t.atk * mult),
      xp: Math.round(t.xp * mult)
    };
  } else {
    const list = [
      { id: 'ufo', name: 'КОСМО-ПИРАТ', hp: 75, atk: 18, xp: 50 },
      { id: 'planet', name: 'СЕРДИТЫЙ ПЛУТОН', hp: 95, atk: 22, xp: 70 },
      { id: 'alien', name: 'ЗВЁЗДНЫЙ ПРИЗРАК', hp: 85, atk: 25, xp: 62 }
    ];
    const t = list[Math.floor(r * list.length)];
    const mult = 1 + dist * 0.3;
    return {
      id: t.id,
      name: dist > 0 ? t.name + ' +' + dist : t.name,
      hp: Math.round(t.hp * mult),
      maxHp: Math.round(t.hp * mult),
      atk: Math.round(t.atk * mult),
      xp: Math.round(t.xp * mult)
    };
  }
}

function broadcast(data) {
  const msg = JSON.stringify(data);
  Object.values(clients).forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) ws.send(msg);
  });
}

function sendTo(id, data) {
  const ws = clients[id];
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

function getEmoMult(atkEmo, defEmo) {
  if (atkEmo === 'ANGRY' && defEmo === 'SAD') return 1.5;
  if (atkEmo === 'SAD' && defEmo === 'HAPPY') return 1.5;
  if (atkEmo === 'HAPPY' && defEmo === 'ANGRY') return 1.5;
  if (atkEmo === 'SAD' && defEmo === 'ANGRY') return 0.65;
  if (atkEmo === 'HAPPY' && defEmo === 'SAD') return 0.65;
  if (atkEmo === 'ANGRY' && defEmo === 'HAPPY') return 0.65;
  return 1.0;
}

function gainXP(p, amount) {
  p.xp += amount;
  let leveled = false;
  while (p.xp >= p.nextXp) {
    p.lvl++;
    p.xp -= p.nextXp;
    p.nextXp = Math.round(p.nextXp * 1.45);
    p.maxHp += 15;
    p.hp = p.maxHp;
    p.maxJuice += 10;
    p.juice = p.maxJuice;
    p.atk += 4;
    p.def += 2;
    leveled = true;
  }
  return leveled;
}

wss.on('connection', (ws) => {
  const id = 'p_' + Math.random().toString(36).substr(2, 6);
  clients[id] = ws;

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.type === 'JOIN') {
      const cls = CLASSES[msg.classId] || CLASSES.DREAMER;
      players[id] = {
        id,
        name: (msg.name || 'Мечтатель').slice(0, 14),
        classId: msg.classId || 'DREAMER',
        className: cls.name,
        weapon: cls.weapon,
        hair: cls.hair,
        color: cls.color,
        zone: 'FOREST',
        sx: 0, sy: 0,
        x: 3 + Math.floor(Math.random() * 3),
        y: 3 + Math.floor(Math.random() * 3),
        lvl: 1, xp: 0, nextXp: 30,
        hp: cls.hp, maxHp: cls.hp,
        juice: cls.juice, maxJuice: cls.juice,
        atk: cls.atk, def: cls.def, critBonus: cls.critBonus,
        snacks: 2,
        gold: 20,
        partyId: null,
        inBattle: false,
        bubble: null,
        bubbleTime: 0
      };

      const sec = getSector('FOREST', 0, 0);
      sendTo(id, { type: 'INIT', myId: id, players, sector: sec });
      broadcast({ type: 'PLAYERS_UPDATE', players });
      broadcast({ type: 'CHAT', sender: 'СИСТЕМА', text: players[id].name + ' (' + cls.name + ') вошёл в Пространство Снов!' });
    }

    const p = players[id];
    if (!p) return;

    if (msg.type === 'MOVE' && !p.inBattle) {
      let nx = p.x + msg.dx;
      let ny = p.y + msg.dy;

      if (nx < 0) { p.sx--; p.x = COLS - 1; }
      else if (nx >= COLS) { p.sx++; p.x = 0; }
      else if (ny < 0) { p.sy--; p.y = ROWS - 1; }
      else if (ny >= ROWS) { p.sy++; p.y = 0; }
      else {
        const sec = getSector(p.zone, p.sx, p.sy);
        const tile = sec.grid[ny][nx];
        if (tile === 1) return;

        const targetPlayer = Object.values(players).find(
          other => other.id !== id && !other.inBattle &&
          other.zone === p.zone && other.sx === p.sx && other.sy === p.sy &&
          other.x === nx && other.y === ny
        );

        if (targetPlayer) {
          startPvP(p, targetPlayer);
          return;
        }

        p.x = nx;
        p.y = ny;

        const posKey = nx + ',' + ny;
        if (tile === 2 && sec.enemies[posKey]) {
          p.inBattle = true;
          sendTo(id, {
            type: 'START_PVE',
            enemyKey: posKey,
            enemy: sec.enemies[posKey]
          });
        } else if (tile === 4) {
          sec.grid[ny][nx] = 0;
          p.snacks++;
          p.hp = Math.min(p.maxHp, p.hp + 25);
          sendTo(id, { type: 'TOAST', text: 'Найдена корзина пикника! (+1 Перекус, +25♥)' });
        } else if (tile === 5) {
          p.zone = p.zone === 'FOREST' ? 'OTHERWORLD' : 'FOREST';
          sendTo(id, {
            type: 'TOAST',
            text: p.zone === 'OTHERWORLD' ? '🌀 Портал перенёс вас во ВНЕЗЕМЕЛЬЕ!' : '🌲 Вы вернулись в БЕСКРАЙНИЙ ЛЕС!'
          });
        } else if (tile === 6) {
          p.hp = p.maxHp;
          p.juice = p.maxJuice;
          sendTo(id, { type: 'TOAST', text: '💡 Белая лампочка полностью восстановила силы!' });
        }
      }

      const currentSec = getSector(p.zone, p.sx, p.sy);
      sendTo(id, { type: 'SECTOR_DATA', sector: currentSec });
      broadcast({ type: 'PLAYERS_UPDATE', players });
    }

    if (msg.type === 'PVE_WIN') {
      p.inBattle = false;
      const sec = getSector(p.zone, p.sx, p.sy);
      const enemy = sec.enemies[msg.enemyKey];
      if (enemy) {
        const [ex, ey] = msg.enemyKey.split(',').map(Number);
        sec.grid[ey][ex] = 0;
        delete sec.enemies[msg.enemyKey];
        const lvlUp = gainXP(p, enemy.xp);
        if (lvlUp) {
          broadcast({ type: 'CHAT', sender: 'СИСТЕМА', text: '★ ' + p.name + ' повысил уровень до ' + p.lvl + '!' });
        }
      }
      p.hp = Math.max(1, msg.hp);
      p.juice = Math.max(0, msg.juice);
      p.snacks = msg.snacks;
      sendTo(id, { type: 'SECTOR_DATA', sector: sec });
      broadcast({ type: 'PLAYERS_UPDATE', players });
    }

    if (msg.type === 'PVE_END') {
      p.inBattle = false;
      if (msg.died) {
        p.zone = 'FOREST'; p.sx = 0; p.sy = 0; p.x = 4; p.y = 5;
        p.hp = p.maxHp; p.juice = p.maxJuice;
        sendTo(id, { type: 'SECTOR_DATA', sector: getSector('FOREST', 0, 0) });
      } else {
        p.hp = Math.max(1, msg.hp);
        p.juice = Math.max(0, msg.juice);
        p.snacks = msg.snacks;
      }
      broadcast({ type: 'PLAYERS_UPDATE', players });
    }

    if (msg.type === 'PVP_ACTION') {
      handlePvPAction(id, msg);
    }

    if (msg.type === 'CHAT') {
      const clean = String(msg.text || '').trim().slice(0, 80);
      if (clean) {
        broadcast({ type: 'CHAT', sender: p.name, text: clean });
      }
    }

    if (msg.type === 'EMOTE_BUBBLE') {
      p.bubble = String(msg.emote || '🙂').slice(0, 6);
      p.bubbleTime = Date.now() + 3500;
      broadcast({ type: 'PLAYERS_UPDATE', players });
    }
  });

  ws.on('close', () => {
    if (players[id]) {
      const leftName = players[id].name;
      delete players[id];
      delete clients[id];
      broadcast({ type: 'PLAYERS_UPDATE', players });

broadcast({ type: 'CHAT', sender: 'СИСТЕМА', text: leftName + ' покинул сон.' });
}
});
});
function startPvP(p1, p2) {
const bId = 'pvp_' + Date.now();
p1.inBattle = true;
p2.inBattle = true;
pvpBattles[bId] = {
id: bId,
turn: p1.id,
p1: { id: p1.id, emotion: 'NEUTRAL' },
p2: { id: p2.id, emotion: 'NEUTRAL' },
log: '⚔️ PvP-дуэль: ' + p1.name + ' против ' + p2.name + '! Первым ходит ' + p1.name + '.'
};
broadcast({ type: 'PLAYERS_UPDATE', players });
syncPvP(bId);
}
function syncPvP(bId) {
const b = pvpBattles[bId];
if (!b) return;
const p1 = players[b.p1.id];
const p2 = players[b.p2.id];
if (!p1 || !p2) return;
const payload = {
type: 'PVP_UPDATE',
battleId: bId,
turn: b.turn,
log: b.log,
p1: { ...p1, emotion: b.p1.emotion },
p2: { ...p2, emotion: b.p2.emotion }
};
sendTo(p1.id, payload);
sendTo(p2.id, payload);
}
function handlePvPAction(playerId, msg) {
const b = pvpBattles[msg.battleId];
if (!b || b.turn !== playerId) return;
const isP1 = b.p1.id === playerId;
const actState = isP1 ? b.p1 : b.p2;
const defState = isP1 ? b.p2 : b.p1;
const act = players[actState.id];
const def = players[defState.id];
if (!act || !def) return;
if (msg.action === 'ATTACK') {
const mult = getEmoMult(actState.emotion, defState.emotion);
const angerBoost = actState.emotion === 'ANGRY' ? 1.3 : 1.0;
const critChance = (actState.emotion === 'HAPPY' ? 0.35 : 0.05) + act.critBonus;
const crit = Math.random() < critChance ? 1.5 : 1.0;
const dmg = Math.max(2, Math.round((act.atk * angerBoost - def.def * 0.35) * mult * crit));
def.hp = Math.max(0, def.hp - dmg);
let note = mult > 1 ? ' (Слабость!)' : '';
if (crit > 1) note += ' КРИТ!';
b.log = act.name + ' бьёт оружием «' + act.weapon + '» и наносит ' + dmg + ' урона!' + note;
if (def.hp <= 0) {
b.log = '🏆 ' + act.name + ' побеждает! ' + def.name + ' убегает с поля боя!';
gainXP(act, 30 * def.lvl);
def.hp = def.maxHp;
def.juice = def.maxJuice;
act.inBattle = false;
def.inBattle = false;
const endData = {
type: 'PVP_END',
winnerId: act.id,
loserId: def.id,
log: b.log
};
sendTo(act.id, endData);
sendTo(def.id, endData);
delete pvpBattles[b.id];
broadcast({ type: 'PLAYERS_UPDATE', players });
return;
}
} else if (msg.action === 'EMOTION') {
const cost = msg.emotion === 'HAPPY' ? 8 : 5;
if (act.juice < cost) return;
act.juice -= cost;
actState.emotion = msg.emotion;
b.log = act.name + ' меняет эмоцию на ' + msg.emotion + '!';
} else if (msg.action === 'SNACK') {
if (act.snacks <= 0) return;
act.snacks--;
act.hp = Math.min(act.maxHp, act.hp + 35);
act.juice = Math.min(act.maxJuice, act.juice + 20);
b.log = act.name + ' перекусил (+35♥, +20✦)!';
} else if (msg.action === 'ESCAPE') {
act.inBattle = false;
def.inBattle = false;
const endData = {
type: 'PVP_END',
winnerId: def.id,
loserId: act.id,
log: act.name + ' сбежал из дуэли!'
};
sendTo(act.id, endData);
sendTo(def.id, endData);
delete pvpBattles[b.id];
broadcast({ type: 'PLAYERS_UPDATE', players });
return;
}
b.turn = def.id;
syncPvP(b.id);
}
server.listen(PORT, () => {
console.log('Сервер OMORI RPG запущен: http://localhost:' + PORT);
});