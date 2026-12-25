// Обезличенный счётчик GoatCounter: без cookies, без имён и данных Telegram.
const COUNTER = "https://newyearclock.goatcounter.com/count";
const sent = new Set();

/** Считает событие не больше раза за открытие. Сбой счётчика ни на что не влияет. */
export function count(path, title, isEvent = true) {
  if (sent.has(path) || !location.hostname.endsWith("github.io")) return;
  sent.add(path);
  const query = new URLSearchParams({ p: path, t: title, s: `${screen.width},${screen.height},${devicePixelRatio || 1}`, rnd: Math.random().toString(36).slice(2) });
  if (isEvent) query.set("e", "true");
  fetch(`${COUNTER}?${query}`, { mode: "no-cors", keepalive: true, credentials: "omit", referrerPolicy: "origin" }).catch(() => {});
}

/** Посетители страницы или события с указанной даты; null — счётчик недоступен. */
async function visitors(path, start) {
  // Ответы кэшируются на часы. Метка раз в 10 минут одна на всех, поэтому запросов мало.
  const query = new URLSearchParams({ start, v: Math.floor(Date.now() / 600000) });
  const response = await fetch(`https://newyearclock.goatcounter.com/counter/${encodeURIComponent(path)}.json?${query}`,
    { credentials: "omit", referrerPolicy: "origin", signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (response?.status === 404) return 0; // событий ещё не было
  if (!response?.ok) return null;
  return Number(String((await response.json()).count).replace(/\D/g, "")) || 0;
}

/** Сколько человек с нами и сколько уже встретили полночь — по всем часовым поясам. */
export async function together({ year, isNewYearDay }, ms) {
  const eve = `${year - 1}-12-31`, today = new Date(ms).toISOString().slice(0, 10);
  const since = isNewYearDay || today > eve ? eve : today;
  try {
    const [telegram, browser, met] = await Promise.all([visitors("/telegram", since), visitors("/browser", since), visitors("midnight", eve)]);
    if (telegram === null || browser === null || met === null) return null;
    return { here: telegram + browser, met, festive: since === eve };
  } catch { return null; }
}
