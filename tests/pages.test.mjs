// 화면 파일(index/teacher/admin.html)의 자바스크립트에 문법 오류가 없는지 + 버전 번호(APPV)가 있는지 확인
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm"; import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let bad = 0;
for (const f of ["index.html", "teacher.html", "admin.html", "intro.html", "report.html", "trial.html", "join.html"]) {
  const html = fs.readFileSync(path.join(root, f), "utf8");
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  scripts.forEach((code, k) => { try { new vm.Script(code, { filename: `${f}#${k}` }); } catch (e) { bad++; console.error("✗", f, "script", k, e.message); } });
  if (f !== "intro.html" && f !== "report.html" && f !== "trial.html" && f !== "join.html" && !/const APPV="\d+"/.test(html)) { bad++; console.error("✗", f, "APPV 버전 번호 없음"); }
  if (!bad) console.log("✓", f, `(스크립트 ${scripts.length}개)`);
}
for (const f of ["textbooks.js", "curriculum.js", "config.js"]) {
  try { new vm.Script(fs.readFileSync(path.join(root, f), "utf8"), { filename: f }); console.log("✓", f); } catch (e) { bad++; console.error("✗", f, e.message); }
}
// 휴대폰 목소리(sayBrowser): 가짜 시계로 — 긴 한국어도 다 읽을 때까지 기다리고, 끝 신호가 없거나 소리가 안 나도 멈춰 있지 않음
{
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const code = html.slice(html.indexOf("function sayBrowser("), html.indexOf("function stopVoice("));
  const run = async (text, { readMs, signal = true, silent = false, stuck = false }) => {
    let now = 0, tick = null, u = null, doneAt = null;
    const ss = { speaking: false, pending: false, cancel() {}, speak(x) { u = x; if (!silent) { ss.speaking = true; x.onstart && x.onstart(); } } };
    const box = vm.createContext({ window: { speechSynthesis: ss }, SpeechSynthesisUtterance: function (t) { this.text = t; }, Date: { now: () => now }, setInterval: f => { tick = f; return 1; }, clearInterval: () => { tick = null; } });
    vm.runInContext(code, box); box.sayBrowser(text, "ko").then(() => { doneAt = now; });
    while (doneAt === null && now < 400000) { now += 400; if (!silent && !stuck && ss.speaking && now >= readMs) { ss.speaking = false; if (signal) u.onend(); } if (tick) tick(); await null; await null; }
    return doneAt;
  };
  const long = "가".repeat(300), slow = 300 * 200; // 1글자 0.2초로 읽으면 60초
  const near = (at, ms) => at !== null && at >= ms && at <= ms + 1200;
  const checks = [["긴 한국어를 끝까지 기다림", near(await run(long, { readMs: slow }), slow)], ["끝 신호가 없어도 말이 멈추면 넘어감", near(await run(long, { readMs: slow, signal: false }), slow)],
    ["소리가 안 나면 오래 붙잡지 않음", near(await run("안녕하세요", { silent: true }), 2950)], ["끝나지 않아도 상한에서 넘어감", near(await run("안녕하세요", { stuck: true }), 6750)]];
  for (const [name, ok] of checks) { if (ok) console.log("✓ 휴대폰 목소리:", name); else { bad++; console.error("✗ 휴대폰 목소리:", name); } }
}
if (bad) process.exitCode = 1;
