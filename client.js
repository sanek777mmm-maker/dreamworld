const wC = document.getElementById('world');
const wX = wC.getContext('2d');
const pX = document.getElementById('pcanvas').getContext('2d');
const oX = document.getElementById('ocanvas').getContext('2d');

const COLS = 15, ROWS = 10, TW = 40, TH = 40;
let clsId = 'DREAMER';
let ws = null;
let online = false;
let myId = 'loc';
let players = {};
let sec = null;
let tick = 0;
let bState = null;

const EMO = { NEUTRAL: 'НЕЙТРАЛ', ANGRY: 'ЗЛОСТЬ', SAD: 'ГРУСТЬ', HAPPY: 'РАДОСТЬ' };

function pickCls(c, el) {
  clsId = c;
  document.querySelectorAll('.card').forEach(x => x.classList.remove('sel'));
  el.classList.add('sel');
}

function initWS() {
  try {
    const p = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(p + '//' + (location.host || 'localhost:3000'));
    ws.onopen = () => {
      online = true;
      document.getElementById('status').textContent = '🟢 Сервер онлайн';
    };
    ws.onerror = () => {
      online = false;
      document.getElementById('status').textContent = '🟡 Офлайн-режим';
    };
    ws.onmessage = e => onMsg(JSON.parse(e.data));
  } catch (e) {
    online = false;
  }
}
initWS();

function startJoin() {
  const name = document.getElementById('pname').value.trim() || 'Мечтатель';
  document.getElementById('login').style.display = 'none';
  if (online && ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ type: 'JOIN', name: name, classId: clsId }));
  } else {
    const w = { DREAMER: 'Ржавый нож', SLUGGER: 'Бейсбольная бита', MAGE: 'Космо-посох' };
    players[myId] = {
      id: myId, name: name, weapon: w[clsId], hair: '#000', color: '#fff',
      zone: 'FOREST', sx: 0, sy: 0, x: 4, y: 4,
      lvl: 1, hp: 60, maxHp: 60, juice: 35, maxJuice: 35, atk: 15, def: 4, snacks: 2
    };
    const g = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    g[2][6] = 2; g[6][9] = 2; g[3][11] = 5;
    sec = {
      grid: g,
      enemies: {
        '6,2': { id: 'bunny', name: 'ЛЕСНОЙ КРОЛИК', hp: 35, maxHp: 35, atk: 9, xp: 20 },
        '9,6': { id: 'sprout', name: 'КРОТ-РОСТОК', hp: 48, maxHp: 48, atk: 12, xp: 30 }
      }
    };
    addChat('СИСТЕМА', 'Офлайн-режим активен.');
    updHUD();
  }
}

function onMsg(m) {
  if (m.type === 'INIT') { myId = m.myId; players = m.players; sec = m.sector; updHUD(); }
  else if (m.type === 'PLAYERS_UPDATE') { players = m.players; updHUD(); }
  else if (m.type === 'SECTOR_DATA') { sec = m.sector; updHUD(); }
  else if (m.type === 'TOAST') { showToast(m.text); }
  else if (m.type === 'CHAT') { addChat(m.sender, m.text); }
  else if (m.type === 'START_PVE') { startPvE(m.enemyKey, m.enemy); }
  else if (m.type === 'PVP_UPDATE') { onPvP(m); }
  else if (m.type === 'PVP_END') {
    addLog(m.log);
    if (m.loserId === myId) document.getElementById('oppbox').classList.add('flee');
    setTimeout(() => {
      document.getElementById('battle').style.display = 'none';
      bState = null;
    }, 1500);
  }
}

function addChat(s, t) {
  const b = document.getElementById('msgs');
  const d = document.createElement('div');
  const bTag = document.createElement('b');
  bTag.style.color = '#7dd3fc';
  bTag.textContent = '[' + s + ']: ';
  d.appendChild(bTag);
  d.appendChild(document.createTextNode(t));
  b.appendChild(d);
  b.scrollTop = b.scrollHeight;
}

function addLog(text) {
  const log = document.getElementById('blog');
  const line = document.createElement('div');
  line.textContent = '▸ ' + text;
  log.appendChild(line);
  log.scrollTop = log.scrollHeight;
}

function sendChat(e) {
  e.preventDefault();
  const i = document.getElementById('cinp');
  const t = i.value.trim();
  if (!t) return;
  i.value = '';
  i.blur();
  if (online) ws.send(JSON.stringify({ type: 'CHAT', text: t }));
  else if (players[myId]) addChat(players[myId].name, t);
}

function sendEmote(em) {
  if (online) ws.send(JSON.stringify({ type: 'EMOTE_BUBBLE', emote: em }));
  else if (players[myId]) {
    players[myId].bubble = em;
    players[myId].bubbleTime = Date.now() + 3500;
  }
}

function showToast(t) {
  const el = document.getElementById('toast');
  el.textContent = t;
  el.style.display = 'block';
  clearTimeout(el._t);
  el._t = setTimeout(() => el.style.display = 'none', 2500);
}

function updHUD() {
  const me = players[myId];
  if (!me) return;
  document.getElementById('hlvl').textContent = me.lvl;
  document.getElementById('hwep').textContent = me.weapon;
  document.getElementById('hhp').textContent = me.hp;
  document.getElementById('hmhp').textContent = me.maxHp;
  document.getElementById('hj').textContent = me.juice;
  document.getElementById('hzone').textContent = (me.zone === 'FOREST' ? 'БЕСКРАЙНИЙ ЛЕС' : 'ВНЕЗЕМЕЛЬЕ') + ' [' + me.sx + ',' + me.sy + ']';
}

function draw() {
  const me = players[myId];
  if (!me || !sec) return;
  wX.clearRect(0, 0, 600, 400);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const rx = x * TW, ry = y * TH, cx = rx + 20, cy = ry + 20;
      wX.fillStyle = me.zone === 'FOREST' ? ((x + y) % 2 ? '#2f254a' : '#271e3d') : ((x + y) % 2 ? '#112240' : '#0c192e');
      wX.fillRect(rx, ry, TW, TH);
      const t = sec.grid[y][x];
      if (t === 1) {
        wX.fillStyle = me.zone === 'FOREST' ? '#07050c' : '#1e1b4b';
        wX.strokeStyle = me.zone === 'FOREST' ? '#fff' : '#38bdf8';
        wX.lineWidth = 2; wX.beginPath(); wX.arc(cx, cy - 3, 13, 0, 6.28); wX.fill(); wX.stroke();
      } else if (t === 2) {
        wX.fillStyle = me.zone === 'FOREST' ? '#fff' : '#7dd3fc';
        wX.strokeStyle = '#000'; wX.lineWidth = 2; wX.beginPath(); wX.arc(cx, cy, 10, 0, 6.28); wX.fill(); wX.stroke();
      } else if (t === 4) {
        wX.fillStyle = '#ff4d6d'; wX.fillRect(cx - 10, cy - 7, 20, 14);
        wX.strokeStyle = '#fff'; wX.strokeRect(cx - 10, cy - 7, 20, 14);
      } else if (t === 5) {
        wX.strokeStyle = '#38bdf8'; wX.lineWidth = 2.5; wX.beginPath(); wX.arc(cx, cy, 13 + Math.sin(tick * 0.12) * 3, 0, 6.28); wX.stroke();
      } else if (t === 6) {
        wX.fillStyle = '#fff'; wX.beginPath(); wX.arc(cx, cy, 6, 0, 6.28); wX.fill();
      }
    }
  }
  Object.values(players).forEach(p => {
    if (p.zone !== me.zone || p.sx !== me.sx || p.sy !== me.sy) return;
    const cx = p.x * TW + 20, cy = p.y * TH + 20, bob = Math.sin(tick * 0.15) * 1.5;
    wX.fillStyle = '#000'; wX.fillRect(cx - 7, cy + 2 + bob, 14, 11);
    wX.strokeStyle = p.color; wX.lineWidth = 2; wX.strokeRect(cx - 7, cy + 2 + bob, 14, 11);
    wX.fillStyle = '#fff'; wX.beginPath(); wX.arc(cx, cy - 6 + bob, 9, 0, 6.28); wX.fill(); wX.strokeStyle = '#000'; wX.stroke();
    wX.fillStyle = p.hair; wX.beginPath(); wX.arc(cx, cy - 9 + bob, 9, 3.14, 0); wX.fill();
    wX.fillStyle = p.color; wX.font = 'bold 12px monospace'; wX.textAlign = 'center';
    wX.fillText(p.name + ' [' + p.lvl + ']', cx, cy - 18 + bob);
    if (p.bubble && p.bubbleTime > Date.now()) {
      wX.fillStyle = '#000'; wX.strokeStyle = '#fff'; wX.lineWidth = 1.5;
      wX.fillRect(cx - 14, cy - 42 + bob, 28, 20); wX.strokeRect(cx - 14, cy - 42 + bob, 28, 20);
      wX.font = '14px sans-serif'; wX.fillText(p.bubble, cx, cy - 27 + bob);
    }
  });
}

function startPvE(key, en) {
  bState = { mode: 'PVE', key: key, en: Object.assign({}, en, { emotion: 'NEUTRAL' }), myEmo: 'NEUTRAL' };
  document.getElementById('oppbox').classList.remove('flee');
  document.getElementById('battle').style.display = 'flex';
  document.getElementById('blog').textContent = 'На пути встаёт ' + en.name + '!';
  renderBattle();
}

function onPvP(d) {
  const is1 = d.p1.id === myId;
  bState = { mode: 'PVP', bid: d.battleId, turn: d.turn === myId, myEmo: (is1 ? d.p1 : d.p2).emotion, opp: is1 ? d.p2 : d.p1 };
  document.getElementById('oppbox').classList.remove('flee');
  document.getElementById('battle').style.display = 'flex';
  document.getElementById('blog').textContent = d.log;
  renderBattle();
}

function renderBattle() {
  const me = players[myId];
  if (!me || !bState) return;
  const opp = bState.mode === 'PVE' ? bState.en : bState.opp;
  document.getElementById('otitle').textContent = opp.name;
  document.getElementById('ohp').textContent = opp.hp;
  document.getElementById('omhp').textContent = opp.maxHp;
  const oe = document.getElementById('oemo'); oe.textContent = EMO[opp.emotion]; oe.className = 'etag e-' + opp.emotion;
  const he = document.getElementById('hemo'); he.textContent = EMO[bState.myEmo]; he.className = 'e-' + bState.myEmo;
  document.getElementById('bhp').textContent = me.hp; document.getElementById('bj').textContent = me.juice;

  pX.fillStyle = { NEUTRAL: '#fff', ANGRY: '#fda4af', SAD: '#93c5fd', HAPPY: '#fde047' }[bState.myEmo];
  pX.fillRect(0, 0, 68, 68);
  pX.fillStyle = '#fff'; pX.strokeStyle = '#000'; pX.lineWidth = 2; pX.beginPath(); pX.arc(34, 36, 18, 0, 6.28); pX.fill(); pX.stroke();
  pX.fillStyle = me.hair; pX.beginPath(); pX.arc(34, 30, 18, 3.14, 0); pX.fill();
  pX.fillStyle = '#000'; pX.fillRect(27, 36, 3, 4); pX.fillRect(39, 36, 3, 4);

  oX.clearRect(0, 0, 96, 96); oX.fillStyle = '#fff'; oX.strokeStyle = '#000'; oX.lineWidth = 3;
  oX.beginPath(); oX.arc(48, 50, 26, 0, 6.28); oX.fill(); oX.stroke();
  oX.fillStyle = '#000'; oX.fillRect(38, 45, 4, 4); oX.fillRect(54, 45, 4, 4);

  const g = document.getElementById('cmds');
  g.innerHTML = '';
  if (bState.mode === 'PVP' && !bState.turn) {
    g.textContent = 'Ожидание хода соперника...';
    return;
  }
  mkBtn(g, 'АТАКА', false, () => bCmd('ATTACK'));
  mkBtn(g, 'ЭМОЦИИ', false, () => emoMenu());
  mkBtn(g, 'ПЕРЕКУС (' + me.snacks + ')', me.snacks <= 0, () => bCmd('SNACK'));
  mkBtn(g, 'УБЕЖАТЬ', false, () => bCmd('ESCAPE'));
}

function mkBtn(p, txt, dis, fn) {
  const b = document.createElement('button');
  b.className = 'btn';
  b.textContent = txt;
  b.disabled = dis;
  b.onclick = fn;
  p.appendChild(b);
}

function emoMenu() {
  const me = players[myId], g = document.getElementById('cmds');
  g.innerHTML = '';
mkBtn(g, 'ЗЛОСТЬ (5✦)', me.juice < 5, () => bCmd('EMOTION', 'ANGRY'));
mkBtn(g, 'ГРУСТЬ (5✦)', me.juice < 5, () => bCmd('EMOTION', 'SAD'));
mkBtn(g, 'РАДОСТЬ (8✦)', me.juice < 8, () => bCmd('EMOTION', 'HAPPY'));
mkBtn(g, 'НАЗАД', false, () => renderBattle());
}
function bCmd(act, em) {
if (bState.mode === 'PVP') {
ws.send(JSON.stringify({ type: 'PVP_ACTION', battleId: bState.bid, action: act, emotion: em }));
return;
}
const me = players[myId], en = bState.en;
if (act === 'ATTACK') {
const m = emoMult(bState.myEmo, en.emotion);
const dmg = Math.max(2, Math.round(me.atk * (bState.myEmo === 'ANGRY' ? 1.3 : 1) * m));
en.hp = Math.max(0, en.hp - dmg);
addLog('Вы бьёте (' + me.weapon + ') на ' + dmg + '!');
if (en.hp <= 0) {
addLog(en.name + ' испугался и убежал прочь!');
document.getElementById('oppbox').classList.add('flee');
setTimeout(() => {
document.getElementById('battle').style.display = 'none';
if (online) ws.send(JSON.stringify({ type: 'PVE_WIN', enemyKey: bState.key, hp: me.hp, juice: me.juice, snacks: me.snacks }));
else { const c = bState.key.split(',').map(Number); sec.grid[c[1]][c[0]] = 0; }
bState = null;
}, 1400);
renderBattle();
return;
}
} else if (act === 'EMOTION') {
me.juice -= em === 'HAPPY' ? 8 : 5;
bState.myEmo = em;
addLog('Вы сменили эмоцию на ' + EMO[em] + '!');
} else if (act === 'SNACK') {
me.snacks--;
me.hp = Math.min(me.maxHp, me.hp + 35);
me.juice = Math.min(me.maxJuice, me.juice + 20);
addLog('Перекус (+35♥, +20✦)!');
} else if (act === 'ESCAPE') {
document.getElementById('battle').style.display = 'none';
if (online) ws.send(JSON.stringify({ type: 'PVE_END', died: false, hp: me.hp, juice: me.juice, snacks: me.snacks }));
bState = null;
return;
}
const edmg = Math.max(1, Math.round((en.atk - me.def * 0.4) * emoMult(en.emotion, bState.myEmo)));
me.hp = Math.max(0, me.hp - edmg);
addLog(en.name + ' бьёт на ' + edmg + '!');
if (me.hp <= 0) {
addLog('Вы выбились из сил...');
setTimeout(() => {
document.getElementById('battle').style.display = 'none';
if (online) ws.send(JSON.stringify({ type: 'PVE_END', died: true }));
else { me.hp = me.maxHp; me.juice = me.maxJuice; }
bState = null;
}, 1300);
}
renderBattle();
}
function emoMult(a, d) {
if ((a === 'ANGRY' && d === 'SAD') || (a === 'SAD' && d === 'HAPPY') || (a === 'HAPPY' && d === 'ANGRY')) return 1.5;
if ((a === 'SAD' && d === 'ANGRY') || (a === 'HAPPY' && d === 'SAD') || (a === 'ANGRY' && d === 'HAPPY')) return 0.65;
return 1.0;
}
function step(dx, dy) {
if (bState || !players[myId]) return;
if (online) ws.send(JSON.stringify({ type: 'MOVE', dx: dx, dy: dy }));
else {
const me = players[myId];
me.x = Math.max(0, Math.min(COLS - 1, me.x + dx));
me.y = Math.max(0, Math.min(ROWS - 1, me.y + dy));
if (sec.grid[me.y][me.x] === 2) startPvE(me.x + ',' + me.y, sec.enemies[me.x + ',' + me.y]);
else if (sec.grid[me.y][me.x] === 5) { me.zone = me.zone === 'FOREST' ? 'OTHERWORLD' : 'FOREST'; updHUD(); }
}
}
window.addEventListener('keydown', e => {
if (document.activeElement === document.getElementById('cinp')) return;
let dx = 0, dy = 0;
if (['w','W','ц','Ц','ArrowUp'].includes(e.key)) dy = -1;
if (['s','S','ы','Ы','ArrowDown'].includes(e.key)) dy = 1;
if (['a','A','ф','Ф','ArrowLeft'].includes(e.key)) dx = -1;
if (['d','D','в','В','ArrowRight'].includes(e.key)) dx = 1;
if (dx || dy) step(dx, dy);
});
function loop() { tick++; if (!bState) draw(); requestAnimationFrame(loop); }
loop();

// Команды и магазин
function partyCmd(cmd) {
  if (online) ws.send(JSON.stringify({ type: 'PARTY', cmd: cmd }));
}
function buyItem(item) {
  if (online) ws.send(JSON.stringify({ type: 'BUY', item: item }));
}

// Перехват открытия магазина и обновления HUD с координатами
const _oldOnMsg = onMsg;
onMsg = function(m) {
  if (m.type === 'OPEN_SHOP') {
    document.getElementById('shop-modal').style.display = 'flex';
    return;
  }
  _oldOnMsg(m);
  if (m.type === 'START_PVE' && m.partyCount > 1) {
    addLog('👥 Командный бой! С вами сражаются союзники (' + m.partyCount + ' чел.)!');
  }
};

const _oldUpdHUD = updHUD;
updHUD = function() {
  _oldUpdHUD();
  const me = players[myId];
  if (!me) return;
  document.getElementById('coords-overlay').textContent =
    'Сектор: [' + me.sx + ', ' + me.sy + '] | Поз: (' + me.x + ', ' + me.y + ')';
  document.getElementById('hgold').textContent = me.gold || 0;
  const count = me.partyId ? Object.values(players).filter(x => x.partyId === me.partyId).length : 0;
  document.getElementById('hparty').textContent = count > 0 ? count + '/4' : 'Нет';
};

// Улучшенный визуал для Бескрайнего Леса и Внеземелья
draw = function() {
  const me = players[myId];
  if (!me || !sec) return;
  wX.clearRect(0, 0, 600, 400);

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const rx = x * TW, ry = y * TH, cx = rx + 20, cy = ry + 20;

      if (me.zone === 'FOREST') {
        // Пастельный фиолетово-лавандовый пол Headspace с цветочками
        wX.fillStyle = (x + y) % 2 ? '#342854' : '#2b2047';
        wX.fillRect(rx, ry, TW, TH);
        if ((x * 7 + y * 13) % 5 === 0) {
          wX.fillStyle = '#f472b6';
          wX.fillRect(cx - 2, cy - 2, 3, 3);
          wX.fillStyle = '#fde047';
          wX.fillRect(cx, cy, 2, 2);
        }
      } else {
        // Глубокий космос Внеземелья со звёздами и туманностью
        wX.fillStyle = (x + y) % 2 ? '#0f172a' : '#090d16';
        wX.fillRect(rx, ry, TW, TH);
        if ((x * 11 + y * 5 + tick * 0.02) % 4 < 1) {
          wX.fillStyle = (x + y) % 2 ? '#38bdf8' : '#fef08a';
          wX.fillRect(cx - 4, cy - 4, 2, 2);
        }
      }

      const t = sec.grid[y][x];
      if (t === 1) {
        if (me.zone === 'FOREST') {
          // Скетч-дерево с пышной кроной
          wX.fillStyle = '#1e1b4b';
          wX.fillRect(cx - 3, cy + 4, 6, 12);
          wX.fillStyle = '#09070f';
          wX.strokeStyle = '#c084fc';
          wX.lineWidth = 2;
          wX.beginPath(); wX.arc(cx, cy - 4, 14, 0, 6.28); wX.fill(); wX.stroke();
        } else {
          // Светящийся космический кристалл Внеземелья
          wX.fillStyle = '#1d4ed8';
          wX.strokeStyle = '#7dd3fc';
          wX.lineWidth = 2;
          wX.beginPath();
          wX.moveTo(cx, cy - 15); wX.lineTo(cx + 12, cy);
          wX.lineTo(cx, cy + 15); wX.lineTo(cx - 12, cy);
          wX.closePath(); wX.fill(); wX.stroke();
        }
      } else if (t === 2) {
        // Враги с ушками / антеннами
        const hop = Math.abs(Math.sin(tick * 0.12)) * 2.5;
        wX.fillStyle = me.zone === 'FOREST' ? '#fff' : '#38bdf8';
        wX.strokeStyle = '#000'; wX.lineWidth = 2;
        wX.beginPath(); wX.arc(cx, cy - hop, 10, 0, 6.28); wX.fill(); wX.stroke();
        wX.fillRect(cx - 5, cy - 16 - hop, 3, 7);
        wX.fillRect(cx + 2, cy - 16 - hop, 3, 7);
        wX.fillStyle = '#000';
        wX.fillRect(cx - 4, cy - 2 - hop, 2, 2);
        wX.fillRect(cx + 2, cy - 2 - hop, 2, 2);
      } else if (t === 4) {
        // Корзина пикника
        wX.fillStyle = '#ff4d6d'; wX.fillRect(cx - 10, cy - 7, 20, 14);
        wX.strokeStyle = '#fff'; wX.strokeRect(cx - 10, cy - 7, 20, 14);
      } else if (t === 5) {
        // Двойной вращающийся портал
        wX.strokeStyle = '#38bdf8'; wX.lineWidth = 2.5;
        wX.beginPath(); wX.arc(cx, cy, 14 + Math.sin(tick * 0.12) * 2, 0, 6.28); wX.stroke();
        wX.strokeStyle = '#f472b6';
        wX.beginPath(); wX.arc(cx, cy, 8 - Math.sin(tick * 0.12) * 2, 0, 6.28); wX.stroke();
      } else if (t === 6) {
        // Белая лампочка со свечением
        wX.fillStyle = 'rgba(255,255,255,0.2)';
        wX.beginPath(); wX.arc(cx, cy, 13, 0, 6.28); wX.fill();
        wX.fillStyle = '#fff';
        wX.beginPath(); wX.arc(cx, cy, 6, 0, 6.28); wX.fill();
      } else if (t === 7) {
        // Магазин (палатка с полосатым навесом)
        wX.fillStyle = '#f59e0b'; wX.fillRect(cx - 13, cy - 6, 26, 18);
        wX.fillStyle = '#ef4444'; wX.fillRect(cx - 15, cy - 12, 30, 7);
        wX.strokeStyle = '#fff'; wX.lineWidth = 1.5;
        wX.strokeRect(cx - 13, cy - 6, 26, 18);
      }
    }
  }

  // Игроки и подсветка союзников по команде
  Object.values(players).forEach(p => {
    if (p.zone !== me.zone || p.sx !== me.sx || p.sy !== me.sy) return;
    const cx = p.x * TW + 20, cy = p.y * TH + 20, bob = Math.sin(tick * 0.15) * 1.5;

    // Зелёное кольцо под ногами у участников одной команды
    if (me.partyId && p.partyId === me.partyId) {
      wX.strokeStyle = '#4ade80'; wX.lineWidth = 2;
      wX.beginPath(); wX.ellipse(cx, cy + 12, 12, 5, 0, 0, 6.28); wX.stroke();
    }

    wX.fillStyle = '#000'; wX.fillRect(cx - 7, cy + 2 + bob, 14, 11);
    wX.strokeStyle = p.color; wX.lineWidth = 2; wX.strokeRect(cx - 7, cy + 2 + bob, 14, 11);
    wX.fillStyle = '#fff'; wX.beginPath(); wX.arc(cx, cy - 6 + bob, 9, 0, 6.28); wX.fill(); wX.strokeStyle = '#000'; wX.stroke();
    wX.fillStyle = p.hair; wX.beginPath(); wX.arc(cx, cy - 9 + bob, 9, 3.14, 0); wX.fill();
    wX.fillStyle = p.color; wX.font = 'bold 12px monospace'; wX.textAlign = 'center';
    wX.fillText(p.name + ' [' + p.lvl + ']', cx, cy - 18 + bob);

    if (p.bubble && p.bubbleTime > Date.now()) {
      wX.fillStyle = '#000'; wX.strokeStyle = '#fff'; wX.lineWidth = 1.5;
      wX.fillRect(cx - 14, cy - 42 + bob, 28, 20); wX.strokeRect(cx - 14, cy - 42 + bob, 28, 20);
      wX.font = '14px sans-serif'; wX.fillText(p.bubble, cx, cy - 27 + bob);
    }
  });
};
