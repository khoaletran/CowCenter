import test from "node:test";
import assert from "node:assert/strict";
import { createRooms } from "./rooms.mjs";
import { start, act, forfeit, bot } from "./game.mjs";
import { seatSlot } from "./public/rules.mjs";
function room(n) {
  let now = 0;
  const { api, tick } = createRooms(() => now);
  const owner = api({ op: "create", id: 0 }),
    code = owner.code;
  const users = [owner];
  const join = (id) => api({ op: "join", id, code });
  for (let i = 1; i < n; i++) users.push(join(i));
  return {
    join,
    call: (i, op = "poll", more = {}) =>
      api({ op, code, token: users[i].token, ...more }),
    advance(ms) {
      now += ms;
      tick();
    },
  };
}
for (const [k, counts] of [
  [1, 3, 3, 4, 2, 3, 1, 1, 3, 2, 1],
  [2, 5, 3, 5, 3, 4, 1, 2, 4, 2, 1],
  [3, 6, 4, 5, 3, 5, 2, 2, 4, 4, 2],
  [4, 7, 5, 6, 5, 6, 2, 3, 5, 5, 2],
].entries()) {
  const n = k + 2,
    ids = Array.from({ length: n }, (_, i) => i);
  test(n + " người, chia bài, chọn ghế, chuyển lượt", () => {
    const { join, call } = room(n);
    assert.throws(() => call(1, "start"));
    const { g } = call(0, "start");
    assert.equal(g.players.length, n);
    assert.equal(g.remaining, [14, 17, 20, 25][k]);
    assert.throws(() => join(4), /đang chơi/);
    for (const i of ids) {
      const p = call(i).g.players[i];
      assert.equal(p.hand[0], 1);
      assert.equal(p.hand.filter((c) => c > 1).length, 4);
      assert.equal(seatSlot(i, i, n), 0);
      assert.equal(new Set(ids.map((j) => seatSlot(j, i, n))).size, n);
    }
    const s = start(ids),
      cards = s.deck.concat(...s.players.map((p) => p.hand));
    assert.deepEqual(
      counts.map((_, c) => cards.filter((v) => v === c).length),
      counts,
    );
    for (let j = 1; j < n; j++) {
      const g = start(ids);
      g.players[0].hand = [7];
      assert(act(g, 0, { index: 0, target: j }));
      assert.equal(g.turn, j);
      assert.equal(g.turns, 2);
    }
    for (let j = 0; j < 50; j++) {
      const g = start(ids);
      for (let step = 0; step < 500 && g.winner === null; step++)
        assert(bot(g));
      assert.notEqual(g.winner, null);
    }
  });
}
test("Giới hạn ghế và nhân vật", async () => {
  assert.throws(() => room(1).call(0, "start"));
  const { join, call } = room(4);
  assert.throws(() => join(1));
  const requests = await Promise.allSettled([0, 1].map(async () => join(4)));
  assert.equal(requests.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(call(0).g, undefined);
  assert.equal(call(0).order.length, 5);
});
test("Giữ ghế, hết hạn, chuyển chủ, chơi lại", () => {
  const { call, advance, join } = room(2);
  const g = call(0, "start").g;
  advance(59000);
  assert.deepEqual(call(0).g.players[0].hand, g.players[0].hand);
  call(1);
  advance(50000);
  call(1);
  advance(10000);
  const winner = call(1);
  assert.equal(winner.g.winner, 1);
  assert(winner.host);
  assert.equal(call(1, "replay").order.length, 1);
  join(3);
  assert.equal(call(1, "start").g.remaining, 14);
});
test("Bỏ ván khi đang đặt lại Mèo Bùm", () => {
  const g = start([0, 1, 2]);
  g.deck.splice(g.deck.indexOf(0), 1);
  g.deck.unshift(0);
  act(g, 0, { draw: true });
  assert(g.pending);
  forfeit(g, 0);
  assert(!g.pending);
  assert.equal(g.turn, 1);
  assert.equal(g.deck.filter((c) => !c).length, 1);
});
test("Rời sảnh chuyển chủ và giữ mã", () => {
  const { call } = room(3);
  const code = call(0).code;
  call(0, "leave");
  assert(call(1).host);
  assert.equal(call(1, "start").code, code);
});
