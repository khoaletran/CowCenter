import { randomBytes } from "node:crypto";
import { playerLabels, start, act, bot, view, forfeit } from "./game.mjs";
import { ids } from "./public/rules.mjs";
function cleanName(value = "") {
  if (typeof value !== "string") throw Error("Tên không hợp lệ");
  const name = value.normalize("NFC").trim().replace(/\s+/gu, " ");
  if (
    name.length > 16 ||
    (name && !/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._-]*$/u.test(name))
  )
    throw Error("Tên tối đa 16 ký tự, bắt đầu bằng chữ hoặc số");
  return name;
}
const characters = ids.map((_, i) => i);
export function createRooms(clock = Date.now) {
  const rooms = new Map();
  let waiting;
  function match(r, now) {
    r.users = r.users.filter((u) => !u.left && now - u.last < 8000);
    if (r.users.length < 2) {
      r.deadline = null;
      return;
    }
    r.deadline ??= now + 10000;
    if (r.users.length === 5 || now >= r.deadline) {
      r.game = start(
        r.users.map((u) => u.id),
        r.users.map((u) => u.nickname),
      );
      r.since = now;
      r.deadline = null;
      if (waiting === r) waiting = null;
    }
  }
  function settle(r, now) {
    if (!r.inviteUntil) return;
    const seated = r.users.filter((u) => !u.left && now - u.last < 60000);
    const ready = seated.filter((u) => u.ready);
    if (!ready.length) {
      r.inviteUntil = null;
      return;
    }
    if (ready.length < seated.length && now < r.inviteUntil) return;
    r.users = ready;
    for (const u of ready) u.ready = false;
    r.inviteUntil = null;
    r.serial = r.game.version;
    r.game = null;
    r.quick = false;
    if (!ready.includes(r.host)) r.host = ready[0];
  }
  function maintain(r, now) {
    settle(r, now);
    if (r.quick && !r.game) return match(r, now);
    const g = r.game;
    if (!g) r.users = r.users.filter((u) => !u.left && now - u.last < 60000);
    const online = (u) => !u.left && now - u.last < 12000;
    if (!r.users.some((u) => u === r.host && online(u)))
      r.host = r.users.find(online) ?? r.users.find((u) => !u.left);
    if (!g || g.winner !== null) return;
    const u = r.users[g.turn];
    if (!u && r.solo) {
      const delay = g.event?.boom
        ? 4900
        : g.event?.card === 8
          ? 2950
          : g.event?.card != null
            ? 2480
            : 1500;
      if (now - r.since >= delay) {
        bot(g);
        r.since = now;
      }
    } else if (u && now - Math.max(u.last, r.since) >= 60000) {
      forfeit(g, g.turn);
      r.since = now;
    }
  }
  function tick() {
    const now = clock();
    for (const [code, r] of rooms) {
      maintain(r, now);
      notify(code);
      if (
        !r.users.length ||
        r.users.every((u) => u.left) ||
        now - r.last > 1800000
      ) {
        if (waiting === r) waiting = null;
        rooms.delete(code);
      }
    }
  }
  function api({ op, code, token, id, nickname, version, ...move }) {
    const now = clock();
    let r = rooms.get(code);
    if (op === "quick" && waiting) maintain(waiting, now);
    if (op === "quick" && waiting) {
      code = waiting.code;
      r = waiting;
    } else if (op === "create" || op === "solo" || op === "quick") {
      do code = randomBytes(4).toString("hex").toUpperCase();
      while (rooms.has(code));
      r = {
        code,
        quick: op === "quick",
        users: [],
        solo: op === "solo",
        last: now,
        serial: 0,
      };
    }
    if (!r) throw Error("Không tìm thấy phòng");
    maintain(r, now);
    let u = r.users.find((x) => !x.left && x.token === token);
    if (!u && ["join", "create", "solo", "inspect", "quick"].includes(op)) {
      if (r.quick && op !== "quick")
        throw Error("Hãy chọn Chơi ngay để ghép trận");
      if (r.game) throw Error("Phòng đang chơi. Hãy chờ ván sau.");
      if (r.users.length >= 5) throw Error("Phòng đã đủ 5 người");
      if (op === "inspect") return { code };
      if (!characters.includes(id)) throw Error("Nhân vật không hợp lệ");
      u = {
        token: randomBytes(18).toString("hex"),
        id,
        nickname: cleanName(nickname),
        last: now,
      };
      r.users.push(u);
      r.host ??= u;
      rooms.set(code, r);
      if (r.quick) {
        waiting = r;
        match(r, now);
      }
    }
    if (!u) throw Error("Phiên chơi đã hết");
    u.last = r.last = now;
    if (op === "profile") {
      if (r.game || r.quick) throw Error("Chỉ đổi được trong sảnh bạn bè");
      if (!characters.includes(id)) throw Error("Nhân vật không hợp lệ");
      u.nickname = cleanName(nickname);
      u.id = id;
    }
    if (op === "leave") {
      u.left = true;
      if (r.game) {
        const j = r.users.indexOf(u);
        const active = r.game.turn === j;
        forfeit(r.game, j);
        if (active) r.since = now;
      }
      maintain(r, now);
      return { left: true };
    }
    if (op === "replay" && !r.solo) {
      if (
        r.game?.winner == null ||
        (version != null && version !== r.game.version)
      )
        throw Error("Ván đã thay đổi");
      u.ready = true;
      r.inviteUntil ??= now + 30000;
      settle(r, now);
    } else if (op === "replay" || op === "start" || op === "solo") {
      if (r.quick) throw Error("Trận ghép tự động bắt đầu");
      if (u !== r.host) throw Error("Chỉ chủ phòng có thể bắt đầu");
      if (op === "replay") {
        if (r.game?.winner == null) throw Error("Ván chưa kết thúc");
        r.serial = r.game.version;
        r.game = null;
        maintain(r, now);
      } else if (r.game) throw Error("Ván đã bắt đầu");
      if (op !== "replay" || r.solo) {
        const order = r.users.map((x) => x.id);
        if (r.solo)
          order.push(...characters.filter((x) => x !== u.id).slice(0, 3));
        if (order.length < 2) throw Error("Cần ít nhất 2 người");
        r.game = start(
          order,
          r.users.map((u) => u.nickname),
        );
        r.game.version = r.serial + 1;
        r.since = now;
      }
    }
    const g = r.game,
      i = r.users.indexOf(u);
    if (op === "move" && g && version === g.version && act(g, i, move))
      r.since = now;
    return {
      code,
      token: u.token,
      rematch:
        g?.winner != null && !r.solo
          ? {
              remaining: r.inviteUntil
                ? Math.ceil((r.inviteUntil - now) / 1000)
                : null,
              ready: r.users.flatMap((x, j) => (x.ready && !x.left ? [j] : [])),
              total: r.users.filter((x) => !x.left).length,
            }
          : null,
      host: r.host === u,
      hostIndex: r.users.indexOf(r.host),
      solo: r.solo,
      quick: r.quick,
      seconds: r.deadline ? Math.ceil((r.deadline - now) / 1000) : null,
      i,
      labels: playerLabels(
        r.users.map((x) => x.id),
        r.users.map((x) => x.nickname),
      ),
      nickname: u.nickname,
      order: r.users.map((x) => x.id),
      g: g && view(g, i),
    };
  }
  // Only hold authenticated in-game polls. Never advance last-seen on a timer.
  function watch(request, reply, send) {
    const room = rooms.get(reply.code);
    const game = room?.game;
    if (
      !game ||
      !reply.g ||
      game.winner !== null ||
      request.version !== game.version ||
      request.hostIndex !== reply.hostIndex
    )
      return false;
    const revision = game.version,
      host = room.host;
    const finish = () => {
      clearTimeout(timer);
      if (room.watchers.get(reply.token) === check)
        room.watchers.delete(reply.token);
      send();
    };
    const check = () => {
      if (game !== room.game || game.version !== revision || room.host !== host)
        finish();
    };
    room.watchers ??= new Map();
    if (room.watchers.has(reply.token)) return false;
    const timer = setTimeout(finish, 4000);
    room.watchers.set(reply.token, check);
    return () => {
      clearTimeout(timer);
      if (room.watchers.get(reply.token) === check)
        room.watchers.delete(reply.token);
    };
  }
  function notify(code) {
    rooms.get(code)?.watchers?.forEach((check) => check());
  }
  return { api, tick, watch, notify };
}
