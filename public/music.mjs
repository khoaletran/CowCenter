// Start the audio context inside a user gesture, including on mobile Safari.
export function setupMusic(button, context) {
  let enabled = localStorage.getItem("cow.music") !== "off";
  const buffers = new Map();
  let ctx, active, pending;
  function fadeOut() {
    if (!active) return;
    const { source, gain } = active;
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, 0.09);
    source.stop(now + 0.55);
    active = null;
  }
  function desired() {
    if (!enabled || document.hidden) return null;
    return document.querySelector(".match") ? "shuffle" : "lounge";
  }
  async function sync() {
    const name = desired();
    if (!ctx) return;
    if (!name) {
      fadeOut();
      return;
    }
    if (active?.name === name || pending === name) return;
    pending = name;
    try {
      if (!buffers.has(name)) {
        const response = await fetch("/" + name + ".mp3");
        if (!response.ok) throw Error("Music unavailable");
        buffers.set(
          name,
          await ctx.decodeAudioData(await response.arrayBuffer()),
        );
      }
      if (desired() !== name || active?.name === name) return;
      fadeOut();
      const source = ctx.createBufferSource(),
        gain = ctx.createGain();
      source.buffer = buffers.get(name);
      source.loop = true;
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(
        name === "lounge" ? 0.16 : 0.115,
        ctx.currentTime,
        0.24,
      );
      source.connect(gain).connect(ctx.destination);
      source.start();
      active = { source, gain, name };
    } catch (error) {
      console.warn("Không thể phát nhạc nền", error);
    } finally {
      if (pending === name) pending = null;
    }
  }
  function unlock(e) {
    if (!enabled || e.target.closest?.("#music")) return;
    ctx ??= context();
    if (ctx.state !== "running") ctx.resume().catch(() => {});
    sync();
  }
  function paint() {
    button.setAttribute("aria-pressed", String(enabled));
    button.title = enabled ? "Tắt nhạc nền" : "Bật nhạc nền";
  }
  button.addEventListener("click", () => {
    enabled = !enabled;
    localStorage.setItem("cow.music", enabled ? "on" : "off");
    paint();
    if (enabled) {
      ctx ??= context();
      ctx.resume().catch(() => {});
    }
    sync();
  });
  paint();
  document.addEventListener("click", unlock, true);
  document.addEventListener("keydown", unlock);
  document.addEventListener("visibilitychange", sync);
  new MutationObserver(sync).observe(document.querySelector("main"), {
    attributes: true,
    attributeFilter: ["class"],
  });
}
