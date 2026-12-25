// Связь с хостингом может замереть посреди файла, и обычный fetch ждал бы вечно.
// Поэтому качаем частями: зависшая часть запрашивается заново с другого адреса.
const SIZE = 1440750, PART = 131072;
const SOURCES = [
  "show.mp3",
  // Копия этого же файла из репозитория; коммит закреплён, поэтому содержимое не изменится.
  "https://cdn.jsdelivr.net/gh/personage-hub/new-year-clock@0d103c43a8ccdef793eae02430d9332a7b321dcd/show.mp3",
];
const CACHE = "show-v1", KEY = `show-${SIZE}.mp3`;

async function part(start) {
  const end = Math.min(start + PART, SIZE);
  for (let attempt = 0; ; attempt++) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), attempt < 2 ? 5000 : 15000);
    try {
      const response = await fetch(SOURCES[attempt % SOURCES.length], {
        headers: { Range: `bytes=${start}-${end - 1}` }, signal: abort.signal, cache: "no-store",
      });
      let data = await response.arrayBuffer();
      if (response.status === 200) data = data.slice(start, end); // сервер не умеет отдавать части
      if (response.ok && data.byteLength === end - start) return data;
    } catch { /* обрыв или зависание — следующая попытка */ } finally { clearTimeout(timer); }
    await new Promise(r => setTimeout(r, Math.min(300 * (attempt + 1), 3000)));
  }
}

export async function download(onProgress) {
  let cache;
  try {
    cache = await caches.open(CACHE);
    const saved = await (await cache.match(KEY))?.arrayBuffer();
    if (saved?.byteLength === SIZE) { onProgress(1); return saved; }
  } catch { /* хранилище недоступно — просто качаем */ }

  const file = new Uint8Array(SIZE), starts = [];
  for (let s = 0; s < SIZE; s += PART) starts.push(s);
  let next = 0, done = 0;
  await Promise.all([1, 2, 3, 4].map(async () => {
    while (next < starts.length) {
      const start = starts[next++], data = await part(start);
      file.set(new Uint8Array(data), start);
      onProgress((done += data.byteLength) / SIZE);
    }
  }));
  cache?.put(KEY, new Response(file.slice())).catch(() => {});
  return file.buffer;
}
