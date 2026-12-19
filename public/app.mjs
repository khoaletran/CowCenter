import { setupMusic } from "./music.mjs";
import { layout, art, aimed, installDrag } from "./board.mjs";
import { names, ids, cards } from "./rules.mjs";
const $ = (s) => document.querySelector(s),
  main = $("main"),
  d = $("dialog");
let invitation,
  state,
  selected = Number(localStorage.getItem("cow.id")),
  sound = localStorage.getItem("cow.effects") !== "off",
  ctx,
  busy = false,
  notice,
  fx,
  epoch = 0;
setupMusic($("#music"), () => (ctx ??= new AudioContext()));
$("#audio").setAttribute("aria-pressed", String(sound));
function ping(f = 470) {
  if (!sound || !navigator.userActivation.hasBeenActive) return;
  ctx ??= new AudioContext();
  const now = ctx.currentTime;
  const bell = f === 970 || f === 1120;
  const swish = [245, 356, 412, 580, 680, 147, 76].includes(f);
  if (swish) {
    const a = ctx.createGain(),
      n = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter();
    n.buffer = ctx.createBuffer(
      1,
      Math.floor(ctx.sampleRate * 0.22),
      ctx.sampleRate,
    );
    const buf = n.buffer.getChannelData(0);
    for (let j = 0; j < buf.length; j++) buf[j] = Math.random() * 2 - 1;
    filter.type = "bandpass";
    filter.frequency.value = f * 5;
    filter.frequency.exponentialRampToValueAtTime(f * 1.6, now + 0.21);
    a.gain.value = 0.18;
    a.gain.exponentialRampToValueAtTime(0.001, now + 0.214);
    n.connect(filter).connect(a).connect(ctx.destination);
    n.start();
    if (f > 200) return;
  }
  const duration = bell ? 0.69 : f < 200 ? 0.32 : 0.14;
  for (let h of bell ? [1, 2.028, 3.53] : [1]) {
    const o = ctx.createOscillator(),
      a = ctx.createGain();
    o.connect(a).connect(ctx.destination);
    o.frequency.value = f * h;
    if (f < 200)
      o.frequency.exponentialRampToValueAtTime(f * 0.43, now + duration);
    a.gain.value = (f < 200 ? 0.095 : 0.044) / h;
    a.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    o.start();
    o.stop(now + duration);
  }
}
function toast(t) {
  $("aside").textContent = t;
  clearTimeout(notice);
  notice = setTimeout(() => ($("aside").textContent = ""), 2200);
}
function modal(html) {
  d.innerHTML =
    html + '<br><button data-op="close" aria-label="Đóng">×</button>';
  d.showModal();
}
const fig = (id) =>
  `<span class="figure" data-id="${id}" style="--pic:url(${id === 4 ? "sua" : ids[id]}.png)"></span>`;
let editing = false,
  nickname = localStorage.getItem("cow.name") || "";
function remember() {
  localStorage.setItem("cow.id", selected);
  localStorage.setItem("cow.name", nickname);
}
function available() {
  return ids
    .map((_, i) => i)
    .filter((id) =>
      editing
        ? !state.order.some((v, j) => j !== state.i && v === id)
        : !invitation?.taken.includes(id),
    );
}
function menu() {
  const free = available();
  if (!free.includes(selected)) selected = free[0];
  const actions = editing
    ? "<div class=actions><button class=primary data-op=profile>Lưu thay đổi</button><button data-op=cancelEdit>Hủy</button></div>"
    : `<div class=actions>${invitation ? "<button class=primary data-op=join>Tham gia</button><button data-op=back>Quay lại</button>" : "<button class=primary data-op=quick>▶ Chơi ngay</button><button data-op=solo>Chơi với bot</button><button data-op=create>＋ Tạo phòng</button><button data-op=enter>Vào phòng</button>"}</div>`;
  main.className = "wardrobe";
  main.innerHTML = `<h1>Bàn Bông <span>Bùm!</span></h1>
 ${editing || invitation ? `<h2>Phòng ${(state || invitation).code}</h2>` : ""}
 <section class=carousel aria-label="Chọn nhân vật">
 <button data-step="-1" aria-label="Nhân vật trước" ${free.length === 1 ? "disabled" : ""}>‹</button>
 <div class="model selected">${fig(selected)}<b aria-live=polite>${names[selected]}</b></div>
 <button data-step="1" aria-label="Nhân vật sau" ${free.length === 1 ? "disabled" : ""}>›</button>
 </section>
 <div class=portraits>${ids.map((id, j) => `<button data-pick="${j}" aria-label="${names[j]}" aria-pressed="${selected === j}" ${free.includes(j) ? "" : "disabled"}><img alt="" src="${j === 4 ? "sua" : id}.png"></button>`).join("")}</div>
 <label class=identity>Tên của bạn<input id=nickname maxlength=16 autocomplete=nickname placeholder="${names[selected]}" spellcheck=false><span aria-hidden=true>✎</span></label>
 ${actions}`;
  const field = $("#nickname");
  field.value = nickname;
  field.oninput = () => {
    nickname = field.value;
    if (!editing) remember();
  };
  field.onkeydown = (e) => {
    if (e.key === "Enter") {
      field.blur();
      if (editing) main.querySelector("[data-op=profile]").click();
    }
  };
}
function render() {
  let { g, order, i, code } = state;
  if (!g) {
    if (editing) {
      const free = available();
      if (!free.includes(selected)) {
        selected = order[i];
        menu();
        toast("Bạn khác vừa chọn nhân vật này");
      }
      for (const button of main.querySelectorAll("[data-pick]"))
        button.disabled = !free.includes(+button.dataset.pick);
      for (const button of main.querySelectorAll("[data-step]"))
        button.disabled = free.length === 1;
      return;
    }
    main.className = "lobby";
    if (state.quick) {
      main.innerHTML = `<h2>Đang ghép trận · ${order.length}/5</h2>
      <div class=row>${order.map((id, j) => `<div class="pick ${j === i ? "selected" : ""}">${fig(id)}<b>${state.labels[j]}</b></div>`).join("")}</div>
      <p aria-live="polite">${state.seconds ? "Bắt đầu sau " + state.seconds + " giây" : "Đang tìm người chơi khác…"}</p>
      <button data-op=leave>Hủy ghép trận</button>`;
      return;
    }
    main.innerHTML = `<h2>Phòng ${code} · ${order.length}/5</h2><input readonly aria-label="Liên kết mời" value="${location.origin}/?room=${code}"><button data-op=copy>Sao chép liên kết</button><div class=row>${order.map((id, j) => `<div class="pick ${j === i ? "selected" : ""}">${fig(id)}<b>${state.labels[j]}${state.hostIndex === j ? " ♛" : ""}</b></div>`).join("")}</div>${state.host ? `<button class=primary data-op=start ${order.length < 2 ? "disabled" : ""}>Bắt đầu · ${order.length} người</button>` : "Chờ chủ phòng bắt đầu"}<div class=roomControls><button data-op=edit>Đổi tên & nhân vật</button><button data-op=leave>Rời phòng</button></div>`;
    return;
  }
  if (editing) {
    selected = order[i];
    nickname = state.nickname;
    editing = false;
  }
  main.className = "match";
  main.innerHTML = layout(g, i, fig, state.host, state.quick);
  fx?.sync(g, i);
  if (g.winner != null) {
    [523, 659, 784, 1046].forEach((n, j) => setTimeout(() => ping(n), 140 * j));
  } else if (g.turn === i && !g.pending) ping(710);
  if (
    g.event?.actor === i &&
    ((g.event.draw && !g.event.boom) || g.event.card === 2)
  ) {
    const newest = main.querySelector(".hand .card:last-child");
    newest?.classList.add("newCard");
    newest?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }
  if (g.turn === i && g.pending) place();
  if (g.peek && g.event?.card === 3) peek();
}
function place() {
  const n = state.g.remaining;
  modal(`<div class=savedPair>${art(1)}<b>→</b>${art(0)}<b>↧</b><img src="card-11.png"></div><div class=insertDeck>
 ${Array.from({ length: n + 1 }, (_, j) => `<button class=slot aria-label="Vị trí ${j + 1}" data-op=insert data-pos="${j}"><span>${j + 1}</span></button>`).join("")}</div>`);
}
let placing = null;
function pickSlot(e) {
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest(".slot");
  d.querySelector(".selected")?.classList.remove("selected");
  el?.classList.add("selected");
  return el;
}
d.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".slot") || !e.isPrimary || busy) return;
  placing = e.pointerId;
  d.setPointerCapture(placing);
  pickSlot(e);
});
d.addEventListener("pointermove", (e) => {
  if (placing === e.pointerId) pickSlot(e);
});
d.addEventListener("pointerup", (e) => {
  if (placing !== e.pointerId) return;
  placing = null;
  const b = pickSlot(e);
  if (b && !busy) api("move", { position: +b.dataset.pos });
});
d.addEventListener("pointercancel", () => (placing = null));
function peek() {
  modal('<div class="preview">' + state.g.peek.map(art).join("") + "</div>");
}
function play(index, target) {
  if (!busy) api("move", { index, target });
}
function clear() {
  main.classList.remove("targeting");
  for (const b of main.querySelectorAll("[data-target],[data-op=cancel]")) {
    b.hidden = true;
    b.classList.remove("aim");
  }
  main.querySelector(".chosen")?.classList.remove("chosen");
}
installDrag(main, choose, clear, play);
async function present(prior, data, e) {
  if (!fx || !data.g || !prior?.g || data.g.version <= prior.g.version) return;
  let events = data.g.events.filter((x) => x.version > prior.g.version);
  if (!events.length) return;
  busy = true;
  clear();
  main.inert = true;
  d.close();
  let skip = false;
  const stop = document.createElement("button");
  stop.className = "skipFx";
  stop.textContent = "⏭";
  stop.ariaLabel = "Bỏ qua";
  stop.onclick = () => {
    skip = true;
    fx.skip();
  };
  document.body.append(stop);
  try {
    for (const event of events) {
      if (skip || epoch !== e) break;
      const actor = data.g.players[event.actor];
      if (
        event.card === 10 ||
        (event.card === 6 && [event.actor, event.target].includes(data.i))
      )
        main.querySelector(".hand").style.visibility = "hidden";
      const reveal =
        event.version === data.g.version &&
        event.actor === data.i &&
        event.draw &&
        !event.boom
          ? actor.hand.at(-1)
          : undefined;
      await fx.play({ ...event, reveal, model: actor.id }, data.i, ping);
    }
  } finally {
    main.inert = false;
    stop.remove();
    busy = false;
  }
}
async function api(op, more = {}) {
  let e = epoch,
    prior = state;
  if (busy && op === "poll") return;
  if (op !== "poll") busy = true;
  try {
    let res = await fetch("/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op,
        id: selected,
        nickname: ["create", "join", "quick", "solo", "profile"].includes(op)
          ? nickname
          : undefined,
        code: state?.code,
        token: state?.token,
        version: state?.g?.version,
        ...more,
      }),
    });
    let data = await res.json();
    if (epoch !== e || (op === "poll" && prior !== state)) return;
    if (data.left) {
      leave();
      return;
    }
    if (data.error) {
      if (op === "inspect") leave();
      if (op === "join") await api("inspect", { code: more.code });
      if (op === "poll") {
        leave();
        if (!prior && more.code) sessionStorage.removeItem(more.code);
      }
      toast(data.error);
      return;
    }
    if (op === "inspect") {
      invitation = data;
      d.close();
      if (data.taken.includes(selected))
        selected = ids.findIndex((_, j) => !data.taken.includes(j));
      menu();
      return;
    }
    if (
      op === "poll" &&
      (busy ||
        (state &&
          state.g?.version === data.g?.version &&
          state.seconds === data.seconds &&
          state.hostIndex === data.hostIndex &&
          state.labels?.join() === data.labels?.join() &&
          state.order.join() === data.order.join()))
    )
      return;
    if (
      op === "move" &&
      prior.g.version < data.g?.version &&
      data.g.event?.actor === prior.i
    ) {
      const idx = data.g.event?.saved
        ? prior.g.players[prior.i].hand.indexOf(1)
        : more.index;
      for (const j of [more.index, idx])
        if (j != null)
          main
            .querySelector('.card[data-index="' + j + '"]')
            ?.classList.add("departed");
    }
    await present(prior, data, e);
    if (epoch !== e || state !== prior) return;
    state = data;
    if (!prior || op === "profile") {
      editing = false;
      nickname = data.nickname || "";
      if (!data.quick) {
        selected = data.order[data.i];
        remember();
      }
    }
    invitation = null;
    if (!prior) {
      sessionStorage.setItem(data.code, data.token);
      history.replaceState(null, "", "/?room=" + data.code);
    }
    if (
      op !== "poll" ||
      !data.g ||
      data.g?.winner != null ||
      prior?.g?.winner != null
    )
      d.close();
    render();
  } catch (err) {
    console.error(err);
    toast("Mất kết nối với máy chủ");
  } finally {
    if (op !== "poll") busy = false;
  }
}
function leave() {
  fx?.skip();
  epoch++;
  if (state) sessionStorage.removeItem(state.code);
  editing = false;
  state = null;
  invitation = null;
  history.replaceState(null, "", "/");
  d.close();
  menu();
}
function choose(index, drag = false, confirmed = false) {
  const { g, i } = state,
    c = g.players[i].hand[index],
    b = main.querySelector('.card[data-index="' + index + '"]');
  if (!b) return;
  if (b.classList.contains("chosen") && !drag) {
    clear();
    return;
  }
  clear();
  const ok = b.classList.contains("usable");
  const touch = matchMedia(
    "(pointer:coarse), (max-width: 740px), (max-height:520px)",
  ).matches;
  if (ok && aimed(c) && (drag || confirmed || !touch)) {
    main.classList.add("targeting");
    b.classList.add("chosen");
    main.querySelector("[data-op=cancel]").hidden = false;
    g.players.forEach((p, j) => {
      if (j === i || !p.alive || (c === 2 && !p.count)) return;
      let btn = main.querySelector('[data-target="' + j + '"]');
      btn.hidden = false;
      btn.dataset.index = index;
    });
  } else if (!drag)
    modal(
      `<div class=inspect>${art(c)}</div>${ok ? `<button class=primary data-op="${aimed(c) ? "aim" : "play"}" data-index="${index}" aria-label="Đánh bài">${touch ? "Đánh bài" : "✓"} </button>` : ""}`,
    );
}
function enter(code = "") {
  modal(
    '<h2>Vào phòng</h2><input maxlength=8 placeholder="Mã phòng"><button class=primary data-op=inspect>Chọn nhân vật</button>',
  );
  $("dialog input").value = code;
}
document.onclick = async (e) => {
  let b = e.target.closest("button");
  if (!b && main.classList.contains("targeting")) clear();
  if (!b || busy) return;
  let { op, pick, index, target } = b.dataset;
  if (b.id === "music") return;
  if (b.id !== "audio") ping();
  if (b.id === "lens")
    b.setAttribute(
      "aria-pressed",
      String(document.body.classList.toggle("closeup")),
    );
  if (b.id === "audio") {
    sound = !sound;
    localStorage.setItem("cow.effects", sound ? "on" : "off");
    b.setAttribute("aria-pressed", String(sound));
    if (sound) ping();
  }
  if (b.id === "help")
    modal(
      "<h2>Cách chơi</h2><p>Mỗi người nhận 1 Nồi Cơm và 4 lá ngẫu nhiên. Số Mèo Bùm bằng số người chơi trừ một.</p><p>Chạm biểu tượng mắt để đổi góc nhìn. Đồng xu dấu chân chỉ người đang chơi. Chạm lá rồi chọn Đánh bài hoặc ✓ hoặc kéo lên bàn. Với Cướp, Đổi, Tấn Công hãy chọn một ghế sáng. Chạm chồng có dấu chân để rút. Mỗi lượt có thể chơi nhiều lá rồi rút 1 lá, hoặc dùng lá kết thúc lượt.</p><p>Rút Mèo Bùm sẽ tự dùng 1 Nồi Cơm để bạn bí mật đặt lại Mèo Bùm. Không có Nồi Cơm thì bị loại. Người cuối cùng còn chơi thắng!</p>" +
        cards
          .map(
            ([name, desc]) =>
              "<p><strong>" + name + "</strong> · " + desc + "</p>",
          )
          .join(""),
    );
  if (b.id === "home" && state)
    modal(
      "<h2>Rời phòng?</h2><p>Bạn sẽ mất chỗ trong ván này.</p><button data-op=leave>Rời phòng</button>",
    );
  if (op === "edit") {
    editing = true;
    selected = state.order[state.i];
    nickname = state.nickname;
    menu();
  }
  if (op === "cancelEdit") {
    editing = false;
    selected = state.order[state.i];
    nickname = state.nickname;
    render();
  }
  if (op === "profile") api(op);
  if (pick !== undefined || b.dataset.step) {
    const free = available();
    selected =
      pick !== undefined
        ? +pick
        : free[
            (free.indexOf(selected) + Number(b.dataset.step) + free.length) %
              free.length
          ];
    if (!editing) remember();
    menu();
    main
      .querySelector(
        b.dataset.step
          ? `[data-step="${b.dataset.step}"]`
          : `[data-pick="${selected}"]`,
      )
      .focus({ preventScroll: true });
  }
  if (b.classList.contains("card")) choose(+index);
  if (op === "aim") {
    d.close();
    choose(+index, false, true);
  }
  if (op === "leave") api(op);
  if (op === "back") leave();
  if (op === "close") d.close();
  if (op === "enter") enter();
  if (op === "join") api(op, { code: invitation.code });
  if (op === "inspect")
    api(op, { code: $("dialog input").value.trim().toUpperCase() });
  if (op === "copy") {
    try {
      await navigator.clipboard.writeText(
        location.origin + "/?room=" + state.code,
      );
      toast("Đã sao chép");
    } catch {
      toast(state.code);
    }
  }
  if (op === "again") {
    await api("leave");
    if (!state) await api("quick");
  }
  if (op === "solo" || op === "replay" || op === "quick") api(op);
  if (op === "create" || op === "start") api(op);
  if (op === "place") place();
  if (op === "insert" && e.detail === 0)
    api("move", { position: +b.dataset.pos });
  if (op === "cancel") clear();
  if (op === "discard")
    modal(
      '<div class="past">' +
        [...state.g.discard].reverse().map(art).join("") +
        "</div>",
    );
  if (op === "draw" && !main.classList.contains("targeting"))
    api("move", { draw: true });
  if (op === "play") play(+index, target === undefined ? undefined : +target);
  if (op === "peek") peek();
  if (op === "log")
    modal(
      "<h2>Gần nhất</h2>" + state.g.log.map((x) => "<p>" + x + "</p>").join(""),
    );
};
setInterval(() => {
  if (state) api("poll");
}, 500);
menu();
let invite = new URLSearchParams(location.search).get("room");
if (invite) {
  const token = sessionStorage.getItem(invite);
  if (token) api("poll", { code: invite, token });
  else api("inspect", { code: invite });
}
import("./scene.mjs")
  .then((m) => m.init())
  .then((fn) => {
    fx = fn;
    if (state?.g) fx.sync(state.g, state.i);
  })
  .catch(console.warn);
