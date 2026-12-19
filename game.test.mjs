import test from "node:test";
import assert from "node:assert/strict";
import { act, start, view, bot } from "./game.mjs";
function game(...hand) {
  const g = start([0, 1, 2, 3]);
  g.players[0].hand = hand;
  return g;
}
test("Bộ bài và thông tin riêng", () => {
  const g = start([0, 1, 2, 3]);
  const all = [...g.deck, ...g.players.flatMap((p) => p.hand)];
  assert.equal(g.deck.length, 20);
  assert.equal(g.deck.filter((c) => c === 0).length, 3);
  assert.equal(g.deck.filter((c) => c === 1).length, 2);
  assert.equal(all.length, 40);
  assert.deepEqual(
    Array.from({ length: 11 }, (_, c) => all.filter((id) => id === c).length),
    [3, 6, 4, 5, 3, 5, 2, 2, 4, 4, 2],
  );
  for (const p of g.players) {
    assert.equal(p.hand.length, 5);
    assert.equal(p.hand[0], 1);
    assert(!p.hand.includes(0));
  }
  assert(!view(g, 1).players[0].hand);
  assert(!view(g, 1).deck);
  assert(!act(g, 1, { draw: true }));
});
test("Xem trước rồi xáo", () => {
  const g = game(3, 4);
  const old = [...g.deck];
  act(g, 0, { index: 0 });
  assert.deepEqual(view(g, 0).peek, old.slice(0, 3));
  assert.deepEqual(g.deck, old);
  assert(!view(g, 1).peek);
  act(g, 0, { index: 0 });
  assert(!g.peek);
  assert.deepEqual(g.deck.sort(), old.sort());
});
test("Cướp và đổi cả tay", () => {
  const g = game(2, 6, 1);
  g.players[1].hand = [9];
  for (const target of [0, -1, 4, null])
    assert(!act(g, 0, { index: 0, target }));
  act(g, 0, { index: 0, target: 1 });
  assert.deepEqual(g.players[0].hand, [6, 1, 9]);
  act(g, 0, { index: 0, target: 1 });
  assert.deepEqual(g.players[1].hand, [1, 9]);
  assert.deepEqual(g.players[0].hand, []);
});
test("Tấn công, đảo chiều, bỏ lượt", () => {
  const g = game(7);
  g.players[1].hand = [7, 9, 5];
  act(g, 0, { index: 0, target: 1 });
  assert.equal(g.turns, 2);
  assert(!act(g, 1, { index: 0, target: 2 }));
  act(g, 1, { index: 1 });
  assert.equal(g.turn, 1);
  assert.equal(g.turns, 1);
  act(g, 1, { index: 1 });
  assert.equal(g.turn, 0);
  assert.equal(g.deck.length, 20);
});
test("Rút đáy và đặt bí mật", () => {
  const g = game(8, 1);
  g.deck = [3, 4, 0];
  assert(!act(g, 0, { index: 1 }));
  act(g, 0, { index: 0 });
  assert(g.pending);
  assert(!act(g, 0, { draw: true }));
  assert(!act(g, 0, { position: 3 }));
  assert(act(g, 0, { position: 1 }));
  assert.deepEqual(g.deck, [3, 0, 4]);
  assert.equal(g.turn, 1);
  assert.deepEqual(g.players[0].hand, []);
  assert.equal(view(g, 1).position, undefined);
});
test("Lốc xoáy chỉ chia cho người còn chơi", () => {
  const g = game(10, 1, 2);
  g.players[2].alive = false;
  const deck = [...g.deck],
    all = () => g.players.flatMap((p) => p.hand).sort();
  const before = all(),
    dead = [...g.players[2].hand];
  before.splice(before.indexOf(10), 1);
  act(g, 0, { index: 0 });
  assert.deepEqual(all(), before);
  assert.deepEqual(g.deck, deck);
  assert.deepEqual(g.players[2].hand, dead);
  assert(g.players.filter((p) => p.alive).every((p) => p.hand.length === 4));
});
test("100 ván bot kết thúc với đúng một người thắng", () => {
  for (let n = 0; n < 100; n++) {
    const g = start([0, 1, 2, 3]);
    while (g.winner === null && g.version < 250) {
      assert(bot(g));
      assert.equal(
        g.deck.filter((c) => c === 0).length + Number(g.pending),
        g.players.filter((p) => p.alive).length - 1,
      );
    }
    assert.deepEqual(
      g.players.filter((p) => p.alive),
      [g.players[g.winner]],
    );
  }
});

test("Chọn ghế tấn công, kể cả tay trống", () => {
  const g = game(7);
  g.players[2].hand = [5];
  g.players[1].alive = false;
  for (const target of [undefined, 0, 1, 5, null])
    assert(!act(g, 0, { index: 0, target }));
  assert(act(g, 0, { index: 0, target: 2 }));
  assert.equal(g.turn, 2);
  assert.equal(g.turns, 2);
  assert(act(g, 2, { index: 0 }));
  assert.equal(g.event.next, 2);
  assert.equal(g.turns, 1);
  assert.deepEqual(g.discard, [7, 5]);
  assert.equal(g.events[0].target, 2);
});
test("Đảo chiều khi còn hai người", () => {
  const g = game(9);
  g.players[1].alive = g.players[3].alive = false;
  act(g, 0, { index: 0 });
  assert.equal(g.turn, 2);
  assert.equal(g.direction, 1);
});
test("Rút đáy, cứu và chèn không tiết lộ vị trí", () => {
  const g = game(8, 1);
  g.deck = [2, 4, 0];
  act(g, 0, { index: 0 });
  assert(g.event.boom && g.event.saved && g.event.card === 8);
  assert.deepEqual(g.discard, [8, 1]);
  assert(g.pending);
  const other = structuredClone(g);
  act(g, 0, { position: 0 });
  act(other, 0, { position: 2 });
  assert.deepEqual(view(g, 1), view(other, 1));
});
