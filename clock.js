// Точное время по заголовку Date собственного хостинга. Он округлён до секунды,
// поэтому каждый ответ даёт интервал возможных поправок, а несколько ответов его сужают.
let offset = 0;
export const now = () => Date.now() + offset;

export async function sync() {
  let low = -Infinity, high = Infinity;
  for (let i = 0; i < 8; i++) {
    try {
      const sent = Date.now();
      const response = await fetch(`icon.png?now=${sent}`, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(3000) });
      const received = Date.now();
      const server = Date.parse(response.headers.get("date"));
      const age = Number(response.headers.get("age") || 0);
      if (!Number.isFinite(server) || age > 0) continue;
      const a = server - received, b = server + 1000 - sent;
      if (Math.max(a, low) > Math.min(b, high)) { low = a; high = b; } // часы перевели во время замера
      else { low = Math.max(a, low); high = Math.min(b, high); }
    } catch { /* нет сети — остаёмся на часах устройства */ }
    await new Promise(r => setTimeout(r, 130));
  }
  if (!Number.isFinite(low)) return false;
  offset = (low + high) / 2;
  return true;
}

/** Положение момента относительно полуночи 1 января в часовом поясе устройства. */
export function moment(ms) {
  const d = new Date(ms);
  const isNewYearDay = d.getMonth() === 0 && d.getDate() === 1;
  const year = d.getFullYear() + (isNewYearDay ? 0 : 1);
  return { year, isNewYearDay, elapsed: (ms - new Date(year, 0, 1).getTime()) / 1000 };
}
