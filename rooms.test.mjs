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
  assert.throws(() => join(5));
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
test("Ghép nhanh đếm ngược, hủy, ghép lại và tách phòng riêng", () => {
  let now = 0;
  const { api, tick } = createRooms(() => now);
  const quick = () => api({ op: "quick", id: 0 });
  const a = quick(),
    b = quick();
  const call = (u, op = "poll") => api({ op, code: u.code, token: u.token });
  assert.equal(a.code, b.code);
  assert.deepEqual(b.order, [0, 0]);
  assert.equal(b.seconds, 10);
  assert.throws(() => call(a, "start"));
  assert.throws(() => api({ op: "join", code: a.code, id: 3 }));
  call(b, "leave");
  assert.equal(call(a).seconds, null);
  const c = quick();
  now = 6000;
  call(a);
  call(c);
  now = 9999;
  tick();
  assert.equal(call(c).seconds, 1);
  now = 10000;
  tick();
  assert.equal(call(a).g.remaining, 14);
  assert.notEqual(quick().code, a.code);
});
test("Ghép đủ 5 chạy ngay, người mất kết nối không chiếm hàng chờ", () => {
  let now = 0;
  const { api, tick } = createRooms(() => now);
  const quick = () => api({ op: "quick", id: 4 });
  const old = quick();
  now = 9000;
  tick();
  const list = Array.from({ length: 5 }, quick);
  assert.notEqual(list[0].code, old.code);
  assert.equal(list[4].g.remaining, 25);
  assert.equal(new Set(list[4].order).size, 1);
  assert.notEqual(quick().code, list[4].code);
});
test("Đổi tên và nhân vật trong sảnh, đồng bộ và khóa khi chia", () => {
  const { api } = createRooms();
  const owner = api({ op: "create", id: 0, nickname: "  Bé   Gấu  " });
  const { code, token } = owner;
  const guest = api({ op: "join", code, id: 2, nickname: "Bắp" });
  assert.deepEqual(guest.labels, ["Bé Gấu", "Bắp"]);
  const update = (id, nickname) =>
    api({ op: "profile", code, token, id, nickname });
  assert.deepEqual(update(2, "Mây").order, [2, 2]);
  assert.throws(() => update(4, "<svg>"));
  assert.throws(() => update(4, "a".repeat(17)));
  assert.deepEqual(update(4, "Mây").order, [4, 2]);
  assert.deepEqual(api({ op: "poll", code, token: guest.token }).labels, [
    "Mây",
    "Bắp",
  ]);
  const { g } = api({ op: "start", code, token });
  assert.equal(g.players[0].label, "Mây");
  assert.throws(() => update(0, "Trà"));
  assert.match(
    api({ op: "move", code, token, version: g.version, draw: true }).g.log[0],
    /^Mây /,
  );
});
test("Hai người cùng nhân vật và tên vẫn có số ghế riêng", async () => {
  const { api } = createRooms();
  const a = api({ op: "create", id: 0 }),
    b = api({ op: "join", id: 1, code: a.code });
  const result = await Promise.allSettled(
    [a, b].map(async ({ code, token }) =>
      api({ op: "profile", code, token, id: 3, nickname: "Nguyễn Hoàng Anh" }),
    ),
  );
  assert.equal(result.filter((x) => x.status === "fulfilled").length, 2);
  const s = api({ op: "poll", code: b.code, token: b.token });
  assert.deepEqual(s.labels, ["1 · Nguyễn Hoàng Anh", "2 · Nguyễn Hoàng Anh"]);
  assert.deepEqual(s.order, [3, 3]);
});
test("Đánh bài báo ngay cho đúng phòng, hủy chờ và giữ kín tay bài", () => {
  const { api, watch, notify } = createRooms();
  const host = api({ op: "create", id: 1 }),
    code = host.code;
  const guest = api({ op: "join", id: 1, code });
  const { g } = api({ op: "start", code, token: host.token });
  const request = {
    op: "poll",
    token: guest.token,
    version: g.version,
    hostIndex: 0,
    code,
  };
  const reply = api(request);
  let received;
  const send = () => {
    received = api(request);
  };
  const cancel = watch(request, reply, send);
  assert.equal(watch(request, reply, send), false);
  cancel();
  watch(request, reply, send);
  notify(code);
  assert.equal(received, undefined);
  api({ op: "move", code, token: host.token, version: g.version, draw: true });
  notify(code);
  assert.equal(received.g.version, g.version + 1);
  assert.equal(received.g.players[0].hand, undefined);
  assert.equal(watch(request, received, send), false);
});
function finished(quick = false) {
  let now = 0;
  const { api, tick } = createRooms(() => now);
  const a = api({ op: quick ? "quick" : "create", id: 0 });
  const b = api({ op: quick ? "quick" : "join", id: 1, code: a.code });
  const call = (u, op = "poll", more = {}) =>
    api({ op, code: u.code, token: u.token, ...more });
  if (quick) {
    now = 5000;
    call(a);
    call(b);
    now = 10000;
    tick();
  } else call(a, "start");
  for (let n = 0; n < 160; n++) {
    const { g } = call(a);
    if (g.winner != null)
      return {
        a,
        b,
        call,
        advance: (ms) => {
          now += ms;
          tick();
        },
      };
    call([a, b][g.turn], "move", {
      version: g.version,
      ...(g.pending ? { position: 0 } : { draw: true }),
    });
  }
  assert.fail("Ván chưa kết thúc");
}
for (const quick of [false, true])
  test("Mời lại và nhận lời giữ mã, bàn " + (quick ? "ghép" : "bạn bè"), () => {
    const { a, b, call } = finished(quick);
    const invite = call(b, "replay");
    assert.deepEqual(invite.rematch.ready, [1]);
    assert.equal(call(a).rematch.remaining, 30);
    const lobby = call(a, "replay");
    assert.equal(lobby.code, a.code);
    assert.equal(lobby.quick, false);
    assert.equal(lobby.g, null);
    assert.equal(call(a, "start").g.remaining, 14);
  });
test("Hết giờ mời chỉ giữ người đồng ý", () => {
  const { a, b, call, advance } = finished();
  call(b, "replay");
  advance(30000);
  assert.deepEqual(call(b).order, [1]);
  assert(call(b).host);
  assert.throws(() => call(a));
});
test("Rời bàn khi được mời không giữ ghế", () => {
  const { a, b, call } = finished();
  call(a, "replay");
  call(b, "leave");
  assert.deepEqual(call(a).order, [0]);
  assert.equal(call(a).g, null);
});
