import { seatSlot } from "./rules.mjs";
import { names, cards } from "./rules.mjs";
export const art = (c) =>
  `<img draggable=false src="card-${c}.png" alt="${cards[c][0]}">`;
export const aimed = (c) => [2, 6, 7].includes(c);
export function layout(g, i, fig, host = !i, quick = false) {
  const me = g.players[i],
    mine = g.turn === i,
    won = g.winner !== null;
  const locked = !mine || won || g.pending;
  const seats = g.players
    .map(
      (
        { id, alive, count, label = names[id] },
        j,
      ) => `<div data-player="${j}" data-count="${count}" class="seat s${seatSlot(j, i, g.players.length)} ${g.winner === j ? "champion" : ""} ${j === g.turn ? "active" : ""} ${alive ? "" : "dead"}">${fig(id)}
 <b aria-label="${label}">${won && g.winner === j ? "🏆" : ""}<span>${label}</span> <small>▥ ${count}</small>${j === g.turn && !won ? "<i></i>".repeat(g.turns) : ""}</b>
 <button hidden data-op=play data-target="${j}" aria-label="${label}">◎</button></div>`,
    )
    .join("");
  const allowed = (c) =>
    !locked &&
    c > 1 &&
    (c !== 7 || g.turns === 1) &&
    (c !== 2 || g.players.some((p, j) => j !== i && p.alive && p.count));
  return `<div class="board size${g.players.length}">${seats}
 <button class="pile draw" data-op=draw aria-label="Rút bài" ${locked ? "disabled" : ""}><img src="card-11.png"><b>${g.remaining}</b></button>
 <button class="pile discard" data-op=discard aria-label="Bài đã đánh" ${g.discard.length ? "" : "disabled"}>${g.discard.length ? art(g.discard.at(-1)) : ""}<b>${g.discard.length}</b></button>
 <div class=center>${won ? (quick ? "<button class=primary data-op=again>Ghép trận mới</button>" : host ? '<button class=primary data-op=replay aria-label="Chơi lại">Chơi lại</button>' : "") : g.pending && mine ? '<button class=primary data-op=place aria-label="Đặt lại Mèo Bùm">🐾 ↧</button>' : ""}</div>
 <button hidden data-op=cancel aria-label="Hủy">×</button>
 </div>
 <div class=line><button data-op=log aria-label="Lịch sử">☷</button>${g.peek ? '<button data-op=peek aria-label="Xem lại">◉</button>' : ""}</div>
 <div class=hand>${me.hand.map((c, index) => `<button class="card ${allowed(c) ? "usable" : ""}" data-index="${index}" aria-label="${cards[c][0]}" style="--fan:${Math.max(-3, Math.min(3, index - (me.hand.length - 1) / 2))}">${art(c)}</button>`).join("")}</div>`;
}
export function installDrag(main, select, clear, play) {
  let gesture,
    block = false;
  main.addEventListener("pointerdown", (e) => {
    const card = e.target.closest(".usable");
    if (!card || e.button || !e.isPrimary || main.inert) return;
    gesture = {
      card,
      index: +card.dataset.index,
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
    };
    card.setPointerCapture(e.pointerId);
  });
  main.addEventListener("pointermove", (e) => {
    const a = gesture;
    if (!a || e.pointerId !== a.id) return;
    if (!a.ghost) {
      if (a.y - e.clientY < 14) return;
      a.ghost = a.card.querySelector("img").cloneNode();
      a.ghost.className = "ghost";
      document.body.append(a.ghost);
      select(a.index, true);
    }
    a.ghost.style.left = e.clientX + "px";
    a.ghost.style.top = e.clientY + "px";
    document.querySelector(".aim")?.classList.remove("aim");
    document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest("[data-target]")
      ?.classList.add("aim");
  });
  function finish(e) {
    let a = gesture;
    if (!a || a.id !== e.pointerId) return;
    gesture = null;
    if (!a.ghost) return;
    block = true;
    setTimeout(() => (block = false), 120);
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const target = hit?.closest("[data-target]");
    const aimed = !!main.querySelector("[data-target]:not([hidden])");
    a.ghost.remove();
    clear();
    if (e.type === "pointerup" && a.card.isConnected && !main.inert) {
      if (target) play(a.index, +target.dataset.target);
      else if (hit?.closest(".board") && e.clientY < innerHeight * 0.79) {
        if (aimed) select(a.index);
        else play(a.index);
      }
    }
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    main.addEventListener(type, finish);
  main.addEventListener(
    "click",
    (e) => {
      if (block) e.stopPropagation();
    },
    true,
  );
}
