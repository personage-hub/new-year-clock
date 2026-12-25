// Связь с хостингом может замереть посреди файла, и обычный fetch ждал бы вечно.
// Поэтому качаем частями: зависшая часть запрашивается заново с другого адреса.
const SIZE = 1440750, PART = 131072;
const SOURCES = [
  "show.mp3",
  // Копия этого же файла из репозитория; коммит закреплён, поэтому содержимое не изменится.
  "https://cdn.jsdelivr.net/gh/personage-hub/new-year-clock@0d103c43a8ccdef793eae02430d9332a7b321dcd/show.mp3",
];
const CACHE = "show-v1", KEY = `show-${SIZE}.mp3`;

// Общие для всех частей: зависает обычно всё соединение сразу, поэтому после сбоя
// остальные части тоже уходят на другой адрес, а терпение растёт для медленных сетей.
let source = 0, patience = 3000;

async function part(start) {
  const end = Math.min(start + PART, SIZE);
  for (;;) {
    const used = source, abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), patience);
    try {
      const response = await fetch(SOURCES[used], {
        headers: { Range: `bytes=${start}-${end - 1}` }, signal: abort.signal, cache: "no-store",
      });
      let data = await response.arrayBuffer();
      if (response.status === 200) data = data.slice(start, end); // сервер не умеет отдавать части
      if (response.ok && data.byteLength === end - start) return data;
    } catch { /* обрыв или зависание — следующая попытка */ } finally { clearTimeout(timer); }
    if (source === used) { // первый заметивший переключает всех
      source = (used + 1) % SOURCES.length;
      patience = Math.min(patience * 1.5, 20000);
    }
    await new Promise(r => setTimeout(r, 300));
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
