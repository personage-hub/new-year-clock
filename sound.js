// Звук запускается по часам аудиосистемы, поэтому музыка вступает ровно в полночь.
let context, gain, buffer, source, startedAt = 0, startedFrom = 0, file, loading;
export const DURATION = 120;

/** Скачивает музыку заранее, чтобы к нажатию и тем более к полуночи она уже была на устройстве. */
export function preload() {
  file ||= fetch("show.mp3")
    .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .catch(error => { file = null; throw error; });
  return file;
}

/** Вызывать из обработчика нажатия: иначе браузер не разрешит звук. */
export async function enable() {
  if (!context) {
    // iOS: играть и при выключенном звонке.
    if (navigator.audioSession) navigator.audioSession.type = "playback";
    context = new (window.AudioContext || window.webkitAudioContext)();
    gain = context.createGain();
    gain.connect(context.destination);
  }
  const resumed = context.resume();
  loading ||= preload()
    .then(data => new Promise((ok, fail) => context.decodeAudioData(data, ok, fail)))
    .then(decoded => { buffer = decoded; })
    .catch(error => { file = loading = null; throw error; });
  await Promise.all([resumed, loading]);
}

export const resume = () => context?.state !== "running" && context?.resume().catch(() => {});
export const setMuted = muted => { if (gain) gain.gain.value = muted ? 0 : 1; };

export function stop() {
  source?.stop();
  source = null;
}

/** Держит музыку в согласии с часами: ставит старт заранее, догоняет после паузы. */
export function follow(elapsed) {
  if (!buffer || context.state !== "running") return;
  if (elapsed < -3 || elapsed > DURATION - 0.5) return stop();
  if (source && Math.abs(context.currentTime - startedAt + startedFrom - elapsed) < 0.15) return;
  stop();
  source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(gain);
  startedAt = context.currentTime + Math.max(0, -elapsed);
  startedFrom = Math.max(0, elapsed);
  source.start(startedAt, startedFrom);
}
