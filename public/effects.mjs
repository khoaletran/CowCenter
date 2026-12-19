// Short, synthesized one-shots. One reusable noise buffer per audio context.
const noise = new WeakMap();
export function cardSound(ctx, card, seconds) {
  const at = ctx.currentTime;
  const length = Math.min(1.45, seconds);
  function voice(
    start,
    span,
    from,
    to,
    level,
    kind = "sine",
    side = 0,
    end = side,
  ) {
    const t = at + length * start,
      d = Math.max(0.035, span * length);
    const gain = ctx.createGain(),
      pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(side, t);
    pan.pan.linearRampToValueAtTime(end, t + d);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + Math.min(0.025, d * 0.12));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + d);
    gain.connect(pan).connect(ctx.destination);
    let source, pitch;
    if (kind === "wind") {
      if (!noise.has(ctx)) {
        const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const a = buffer.getChannelData(0);
        for (let j = 0; j < a.length; j++) a[j] = Math.random() * 2 - 1;
        noise.set(ctx, buffer);
      }
      source = ctx.createBufferSource();
      source.buffer = noise.get(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = 1.35;
      pitch = filter.frequency;
      source.connect(filter).connect(gain);
    } else {
      source = ctx.createOscillator();
      source.type = kind;
      pitch = source.frequency;
      source.connect(gain);
    }
    pitch.setValueAtTime(from, t);
    pitch.exponentialRampToValueAtTime(to, t + d);
    source.start(t);
    source.stop(t + d);
  }
  switch (card) {
    case 0: // blast, low thump, scattering embers
      voice(0, 0.72, 5300, 140, 0.52, "wind");
      voice(0, 0.92, 190, 38, 0.21, "triangle");
      voice(0.04, 0.8, 92, 43, 0.13);
      for (let j = 0; j < 5; j++)
        voice(
          0.12 + j * 0.07,
          0.14,
          2400 + j * 220,
          500,
          0.16,
          "wind",
          j % 2 ? 0.6 : -0.6,
        );
      break;
    case 1: // cooker lid and release
      voice(0, 0.45, 4700, 1450, 0.17, "wind");
      [660, 830, 990].forEach((f, i) => voice(0.1 * i, 0.48, f, f, 0.095));
      break;
    case 2: // snatch
      voice(0, 0.36, 800, 4600, 0.21, "wind", -0.7, 0.7);
      voice(0.08, 0.34, 1250, 440, 0.09);
      break;
    case 3: // three glimpses
      [740, 988, 1480].forEach((f, i) =>
        voice(0.12 * i, 0.48, f, f * 1.02, 0.055, "sine", i * 0.38 - 0.38),
      );
      break;
    case 4: // riffle
      for (let j = 0; j < 9; j++)
        voice(
          j * 0.055,
          0.105,
          2200 + 155 * j,
          680,
          0.21,
          "wind",
          j % 2 ? 0.4 : -0.4,
        );
      break;
    case 5: // hop
      voice(0, 0.36, 265, 760, 0.12, "triangle");
      voice(0.25, 0.34, 495, 215, 0.1);
      break;
    case 6: // swap
      voice(0, 0.44, 330, 1110, 0.092, "sine", -0.85, 0.85);
      voice(0.19, 0.44, 1110, 330, 0.092, "sine", 0.85, -0.85);
      break;
    case 7: // two hits
      for (const beat of [0, 0.25]) {
        voice(beat, 0.31, 260, 65, 0.17, "triangle");
        voice(beat, 0.24, 1800, 320, 0.29, "wind");
      }
      break;
    case 8: // pull up from underneath
      voice(0, 0.49, 120, 520, 0.14, "triangle");
      voice(0.09, 0.4, 460, 3600, 0.22, "wind");
      break;
    case 9: // rewind
      voice(0, 0.37, 810, 225, 0.093, "triangle");
      voice(0.19, 0.41, 225, 810, 0.085, "triangle");
      break;
    case 10: // orbiting gusts, rising whistle
      for (let j = 0; j < 6; j++) {
        const side = j % 2 ? 0.9 : -0.9;
        voice(
          j * 0.12,
          0.45,
          390 + j * 95,
          2400 + j * 300,
          0.31,
          "wind",
          side,
          -side,
        );
        voice(
          j * 0.12,
          0.31,
          210 + j * 52,
          350 + j * 52,
          0.036,
          "sine",
          side,
          -side,
        );
      }
      break;
  }
}
