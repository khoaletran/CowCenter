import { names, cards } from "./public/rules.mjs";
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// IDs 2-10: steal, peek, shuffle, skip, swap, attack, bottom, reverse, cyclone.
const decks = {
  2: [1, 3, 3, 4, 2, 3, 1, 1, 3, 2, 1],
  3: [2, 5, 3, 5, 3, 4, 1, 2, 4, 2, 1],
  4: [3, 6, 4, 5, 3, 5, 2, 2, 4, 4, 2],
  5: [4, 7, 5, 6, 5, 6, 2, 3, 5, 5, 2],
};
export function playerLabels(order, nicknames = []) {
  const labels = order.map((id, i) => nicknames[i] || names[id]);
  return labels.map((label, i) =>
    labels.filter((x) => x === label).length > 1
      ? `${i + 1} · ${label}`
      : label,
  );
}
export function start(order, nicknames = []) {
  const labels = playerLabels(order, nicknames);
  const [bombs, pots, ...actionCounts] = decks[order.length];
  const deck = shuffle(
    actionCounts.flatMap((count, slot) => Array(count).fill(slot + 2)),
  );
  const players = order.map((id, i) => ({
    label: labels[i],
    id,
    alive: true,
    hand: [1, ...deck.splice(0, 4)],
  }));
  deck.push(...Array(pots - order.length).fill(1), ...Array(bombs).fill(0));
  return {
    players,
    deck: shuffle(deck),
    turn: 0,
    direction: 1,
    turns: 1,
    pending: false,
    discard: [],
    events: [],
    round: 1,
    log: ["Bắt đầu!"],
    winner: null,
    version: 1,
  };
}
export function view(g, i) {
  const { deck, players, peek, ...rest } = g;
  return {
    ...rest,
    remaining: deck.length,
    players: players.map(({ hand, ...p }, j) => ({
      ...p,
      count: hand.length,
      hand: i === j ? hand : undefined,
    })),
    peek: i === g.turn ? peek : undefined,
  };
}
function endTurn(g, attack) {
  g.peek = null;
  g.round++;
  if (--g.turns && g.players[g.turn].alive) return;
  if (attack !== undefined) {
    g.turn = attack;
    g.turns = 2;
    return;
  }
  g.turns = 1;
  const n = g.players.length;
  do g.turn = (g.turn + g.direction + n) % n;
  while (!g.players[g.turn].alive);
  if (g.players.filter((p) => p.alive).length === 1) g.winner = g.turn;
}
export function act(g, i, { index, target, draw, position }) {
  if (g.winner !== null || g.turn !== i) return false;
  const p = g.players[i],
    h = p.hand,
    q = g.players[target];
  let msg = p.label;
  const event = {
    actor: i,
    card: null,
    before: g.players.map((x) => x.hand.length),
    live: g.players.map((x) => x.alive),
  };
  if (g.pending) {
    if (!Number.isInteger(position) || position < 0 || position > g.deck.length)
      return false;
    g.deck.splice(position, 0, 0);
    g.pending = false;
    event.insert = true;
    msg += " đã đặt lại Mèo Bùm";
    endTurn(g);
  } else {
    const c = draw === true ? null : h[index];
    if (c !== null) {
      if (!Number.isInteger(index) || !(c >= 2) || (c === 7 && g.turns !== 1))
        return false;
      if (
        [2, 6, 7].includes(c) &&
        (!Number.isInteger(target) ||
          i === target ||
          !q?.alive ||
          (c === 2 && !q.hand.length))
      )
        return false;
      h.splice(index, 1);
      event.card = c;
      g.discard.push(c);
      msg += " dùng " + cards[c][0];
      if ([2, 6, 7].includes(c)) {
        event.target = target;
        msg += " → " + q.label;
      }
      switch (c) {
        case 2:
          h.push(
            ...q.hand.splice(Math.floor(Math.random() * q.hand.length), 1),
          );
          break;
        case 3:
          g.peek = g.deck.slice(0, 3);
          break;
        case 4:
          shuffle(g.deck);
          g.peek = null;
          break;
        case 5:
          endTurn(g);
          break;
        case 6:
          [p.hand, q.hand] = [q.hand, h];
          break;
        case 7:
          endTurn(g, target);
          break;
        case 9:
          if (g.players.filter((x) => x.alive).length > 2) g.direction *= -1;
          endTurn(g);
          break;
        case 10: {
          const live = shuffle(g.players.filter((x) => x.alive));
          const pool = shuffle(live.flatMap((x) => x.hand.splice(0)));
          pool.forEach((card, k) => live[k % live.length].hand.push(card));
          break;
        }
      }
    } else msg += " rút bài";
    if (c === null || c === 8) {
      event.draw = true;
      const card = c === 8 ? g.deck.pop() : g.deck.shift();
      g.peek = null;
      if (card === 0) {
        event.boom = true;

        msg += " • Mèo Bùm!";
        if (h.includes(1)) {
          h.splice(h.indexOf(1), 1);
          g.pending = true;
          g.discard.push(1);
          event.saved = true;
          msg += " Nồi Cơm cứu!";
        } else {
          p.alive = false;
          p.hand = [];
          msg += " Bị loại";
        }
      } else h.push(card);
      if (!g.pending) endTurn(g);
    }
  }
  Object.assign(event, {
    version: g.version + 1,
    next: g.turn,
    direction: g.direction,
    turns: g.turns,
    counts: g.players.map((p) => p.hand.length),
  });
  g.events = [...g.events.slice(-15), event];
  g.event = event;
  g.log = [msg, ...g.log.slice(0, 11)];
  g.version++;
  return true;
}
export function forfeit(g, i) {
  const p = g.players[i];
  if (!p.alive || g.winner !== null) return;
  // One bomb leaves play per eliminated player, including a pending bomb.
  if (g.pending && g.turn === i) g.pending = false;
  else {
    const bombs = g.deck.flatMap((c, j) => (c === 0 ? [j] : []));
    if (bombs.length)
      g.deck.splice(bombs[Math.floor(Math.random() * bombs.length)], 1);
    else g.pending = false;
  }
  p.alive = false;
  p.hand = [];
  g.peek = null;
  if (g.turn === i) endTurn(g);
  if (g.players.filter((x) => x.alive).length === 1) {
    g.winner = g.turn;
    g.pending = false;
  }
  g.log = [p.label + " đã bỏ ván", ...g.log.slice(0, 11)];
  g.event = null;
  g.version++;
}
export function bot(g) {
  const i = g.turn,
    h = g.players[i].hand;
  if (g.pending)
    return act(g, i, {
      position: Math.floor(Math.random() * (g.deck.length + 1)),
    });
  const counts = g.players.map((p, j) =>
    p.alive && j !== i ? p.hand.length : -1,
  );
  const target = counts.indexOf(Math.max(...counts));
  const danger = g.peek?.[0] === 0 || g.deck.length <= 4;
  const choices = danger ? [7, 5, 9, 8, 4, 2, 6] : [3, 2, 7, 10, 6, 9, 5, 8, 4];
  if (danger || (!g.peek && Math.random() < 0.58)) {
    for (const c of choices) {
      if (c === 6 && counts[target] < h.length) continue;
      const index = h.indexOf(c);
      if (index >= 0 && act(g, i, { index, target })) return true;
    }
  }
  return act(g, i, { draw: true });
}
