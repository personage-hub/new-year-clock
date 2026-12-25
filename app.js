import { now, sync, moment } from "./clock.js";
import * as sound from "./sound.js";
import { Scene } from "./scene.js";
import { Roller } from "./roller.js";
import { count, together } from "./stats.js";

const $ = id => document.getElementById(id);
const scene = new Scene($("scene"));
const clock = new Roller($("time"), "up"), left = new Roller($("left"), "down"), last10 = new Roller($("count"), "down");
const dateFormat = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long" });
const COLORS = ["#ffd966", "#ff668c", "#66ffff", "#70ff66", "#ffb066"];
let shift = 0, rehearsing = false, synced = false, crowd = null, audio = "off"; // off | loading | on | muted | error

const two = n => String(n).padStart(2, "0");
const set = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
const time = () => now() + shift;

function countdown(seconds) {
  const s = Math.ceil(seconds), clock = `${two(Math.floor(s / 3600) % 24)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
  return s >= 86400 ? `${Math.floor(s / 86400)} д  ${clock}` : clock;
}

function crowdText(m) {
  if (!crowd) return "";
  const met = crowd.met.toLocaleString("ru-RU"), here = crowd.here.toLocaleString("ru-RU");
  if (m.isNewYearDay) return crowd.met ? `С нами Новый год уже встретили: ${met}` : "";
  const parts = [];
  if (crowd.here > 1) parts.push(`${crowd.festive ? "С нами Новый год встречают" : "Сегодня с нами"}: ${here}`);
  if (crowd.met) parts.push(`уже встретили: ${met}`);
  return parts.join(" · ");
}

function render(ms, m) {
  const d = new Date(ms), final = m.elapsed >= -10 && m.elapsed < 0;
  set("date", dateFormat.format(d));
  // Вокруг полуночи часы идут с секундами, чтобы было видно, как всё сменяется нулями.
  const precise = m.elapsed >= -60 && m.elapsed < sound.DURATION;
  $("time").classList.toggle("seconds", precise);
  clock.set(`${two(d.getHours())}:${two(d.getMinutes())}${precise ? ":" + two(d.getSeconds()) : ""}`);
  $("label").hidden = $("left").hidden = m.isNewYearDay;
  $("greeting").hidden = $("credit").hidden = !m.isNewYearDay;
  if (m.isNewYearDay) set("greeting", `С Новым ${m.year} годом!`);
  else left.set(countdown(-m.elapsed));
  set("status", synced ? "точное время" : "время устройства");
  set("together", crowdText(m));
  $("info").classList.toggle("away", final);
  $("count").hidden = !final;
  if (final) {
    const second = Math.ceil(-m.elapsed);
    last10.set(String(second));
    $("count").style.color = COLORS[second % 5];
  }
  const show = m.elapsed > -15 && m.elapsed < sound.DURATION;
  $("finish").hidden = !rehearsing;
  $("more").hidden = show || rehearsing;
  set("sound", { off: "Включить звук", loading: `Загружаю звук ${Math.floor(sound.progress * 100)}%`, on: "Звук включён", muted: "Звук выключен", error: "Нет звука, повторить" }[audio]);
  $("sound").classList.toggle("primary", audio === "off" || audio === "error");
}

let last = 0;
function frame(stamp) {
  requestAnimationFrame(frame);
  const ms = time(), m = moment(ms), show = m.elapsed > -15 && m.elapsed < sound.DURATION + 4;
  // Вне праздника хватает 30 кадров/с — экран может гореть весь вечер.
  if (!show && stamp - last < 30) return;
  last = stamp;
  scene.draw((ms / 1000) % 100000, m.elapsed);
  render(ms, m);
}

let before = 0;
/** Настоящая полночь на глазах у зрителя: не репетиция и не открытие после праздника. */
function noticeMidnight() {
  const { elapsed } = moment(now());
  if (before < 0 && before > -5 && elapsed >= 0 && elapsed < 5 && !document.hidden) {
    setTimeout(() => count("midnight", "Встретили полночь"), Math.random() * 15000); // не все разом
  }
  before = elapsed;
}

// Отдельный таймер: музыка не должна зависеть от частоты кадров.
setInterval(() => {
  const { elapsed } = moment(time());
  sound.follow(elapsed);
  noticeMidnight();
  if (rehearsing && elapsed > sound.DURATION) endRehearsal();
}, 200);

function endRehearsal() {
  rehearsing = false;
  shift = 0;
  sound.stop();
}

async function enableSound() {
  keepAwake();
  if (audio === "on" || audio === "muted" || audio === "loading") return sound.resume();
  audio = "loading";
  try { await sound.enable(); audio = "on"; count("sound", "Включили звук"); } catch { audio = "error"; }
}

$("sound").onclick = () => {
  if (audio === "on" || audio === "muted") {
    audio = audio === "on" ? "muted" : "on";
    sound.setMuted(audio === "muted");
    sound.resume();
  } else enableSound();
};
$("more").onclick = () => $("ask").showModal();
$("finish").onclick = endRehearsal;
$("rehearse").onclick = () => {
  enableSound();
  count("rehearsal", "Посмотрели репетицию");
  rehearsing = true;
  shift = new Date(moment(now()).year, 0, 1).getTime() - 12000 - now();
};

let lock;
async function keepAwake() {
  if (lock && !lock.released) return;
  try { lock = await navigator.wakeLock?.request("screen"); } catch { /* не везде разрешено */ }
}

async function resync() { if (await sync()) synced = true; }
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  keepAwake(); sound.resume(); resync();
});
setInterval(resync, 15 * 60 * 1000);

async function updateCrowd() { crowd = await together(moment(now()), now()) ?? crowd; }
setInterval(updateCrowd, 5 * 60 * 1000);

function telegram() {
  const app = window.Telegram?.WebApp;
  if (!app?.initData) return count("/browser", "Открыли в браузере", false);
  count("/telegram", "Открыли в Telegram", false);
  app.ready();
  app.expand();
  if (app.isVersionAtLeast("6.1")) { app.setHeaderColor("#04081a"); app.setBackgroundColor("#04081a"); }
  if (app.isVersionAtLeast("7.7")) app.disableVerticalSwipes();
  if (app.isVersionAtLeast("8.0") && ["ios", "android"].includes(app.platform)) app.requestFullscreen();
}
if (window.Telegram) telegram(); else {
  $("tg").addEventListener("load", telegram);
  $("tg").addEventListener("error", telegram);
}

keepAwake();
resync();
updateCrowd();
sound.preload().catch(() => {}); // не вышло — повторим по нажатию
requestAnimationFrame(frame);
