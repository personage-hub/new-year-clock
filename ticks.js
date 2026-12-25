// Звук последних секунд: мягкий удар с бубенцами на каждую секунду, под конец — чаще,
// и нарастающий шорох перед полуночью. Без звонких нот, чтобы не напоминать будильник.
export const LEAD = 10;

export function countdownSamples(rate) {
  const out = new Float32Array(LEAD * rate);
  const add = (time, length, voice) => {
    const start = Math.round(time * rate);
    for (let i = 0; i < length * rate && start + i < out.length; i++) out[start + i] += voice(i / rate);
  };
  const thump = (time, level) => {
    let phase = 0;
    add(time, 0.35, t => {
      phase += 2 * Math.PI * (62 + 90 * Math.exp(-t / 0.03)) / rate;
      return level * Math.sin(phase) * Math.exp(-t / 0.11) * Math.min(1, t / 0.003);
    });
  };
  const jingle = (time, level) => {
    let previous = 0;
    add(time, 0.3, t => {
      const noise = Math.random() * 2 - 1, high = noise - previous;
      previous = noise;
      const metal = Math.sin(2 * Math.PI * 5230 * t) + Math.sin(2 * Math.PI * 6870 * t) + Math.sin(2 * Math.PI * 8410 * t);
      return level * (0.5 * high + 0.18 * metal) * Math.exp(-t / 0.06) * Math.min(1, t / 0.004);
    });
  };
  for (let s = 0; s < LEAD; s++) {
    const growth = s / (LEAD - 1);
    thump(s, 0.4 + 0.3 * growth);
    jingle(s, 0.1 + 0.08 * growth);
    if (s >= 5) jingle(s + 0.5, 0.09);
    if (s >= 7) { jingle(s + 0.25, 0.06); jingle(s + 0.75, 0.06); }
  }
  let low = 0;
  add(LEAD - 3, 3, t => {
    const k = t / 3;
    low += (0.02 + 0.3 * k * k) * (Math.random() * 2 - 1 - low);
    return 0.35 * k * k * low * Math.min(1, (3 - t) / 0.02);
  });
  return out;
}
