import { download } from "./download.js";
import { LEAD, countdownSamples } from "./ticks.js";

// Звук запускается по часам аудиосистемы, поэтому музыка вступает ровно в полночь.
let context, gain, buffer, source, startedAt = 0, startedFrom = 0, drift = 0, file, loading;
export const DURATION = 120;
/** Доля скачанной музыки, 0…1. */
export let progress = 0;

/** Скачивает музыку заранее, чтобы к нажатию и тем более к полуночи она уже была на устройстве. */
export function preload() {
  file ||= download(value => { progress = value; });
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
    .then(decoded => { buffer = withCountdown(decoded); })
    .catch(error => { file = loading = null; throw error; });
  await Promise.all([resumed, loading]);
}

/** Приклеивает отсчёт перед музыкой: одна дорожка не может разойтись сама с собой. */
function withCountdown(music) {
  const lead = countdownSamples(music.sampleRate);
  const whole = context.createBuffer(music.numberOfChannels, lead.length + music.length, music.sampleRate);
  for (let c = 0; c < music.numberOfChannels; c++) {
    const channel = whole.getChannelData(c);
    channel.set(lead);
    channel.set(music.getChannelData(c), lead.length);
  }
  return whole;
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
  const position = elapsed + LEAD; // место на дорожке; отрицательное — ещё рано
  if (position < -3 || elapsed > DURATION - 0.5) return stop();
  if (source) {
    // На загруженном телефоне часы аудио ненадолго сбиваются. Перезапуск слышен как заикание,
    // поэтому терпим секунду и начинаем заново, только если расхождение не прошло само.
    const drifted = Math.abs(context.currentTime - startedAt + startedFrom - position) > 0.15;
    drift = drifted ? drift + 1 : 0;
    if (drift < 5) return;
  }
  drift = 0;
  stop();
  source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(gain);
  startedAt = context.currentTime + Math.max(0, -position);
  startedFrom = Math.max(0, position);
  source.start(startedAt, startedFrom);
}
