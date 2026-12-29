// 동시 접속 모의 시험: 한 반 N명이 한꺼번에 로그인 → /me → 대화 여러 번 → 진도 저장.
// AI·음성 업체는 가짜 응답(지연만 흉내). Cloudflare KV의 "같은 키는 1초에 1번 쓰기" 한도를 흉내 내서 어느 키가 막히는지 셈.
// 실행: node scripts/load-sim.mjs [학생 수=30] [학원 수=1] [대화 횟수=4]
import path from "node:path"; import { fileURLToPath } from "node:url";
const N = +process.argv[2] || 30, ACADS = +process.argv[3] || 1, TURNS = +process.argv[4] || 4;
const kv = new Map(), lastPut = new Map(), fails = {}, writes = {};
const fam = k => k.replace(/:[A-Z0-9]{6}$/, ":<학생>").replace(/^stats:.*/, "stats:<학생>").replace(/^sess:.*/, "sess:<토큰>").replace(/^(tts:[a-z]+:).*/, "$1…").replace(/^lesson:.*/, "lesson:…").replace(/^(audit|err|busy|lf|dc|dd|fb|pq|eq):.*/, "$1:…").replace(/^pf:[^:]+:.*/, "pf:<학원>:<학생>");
const DATA = {
  get: async (k, t) => { await sleep(3); const v = kv.get(k); return v == null ? null : (t === "json" ? JSON.parse(v) : v); },
  put: async (k, v) => { await sleep(5); const now = Date.now(), f = fam(k); writes[f] = (writes[f] || 0) + 1;
    if (now - (lastPut.get(k) || 0) < 1000) { fails[f] = (fails[f] || 0) + 1; throw new Error("429 limit"); }
    lastPut.set(k, now); kv.set(k, typeof v === "string" ? v : JSON.stringify(v)); },
  delete: async k => kv.delete(k),
  list: async (o = {}) => ({ keys: [...kv.keys()].filter(k => k.startsWith(o.prefix || "")).sort().map(name => ({ name })), list_complete: true }),
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ai = 0;
globalThis.fetch = async (url, opt) => { ai++; await sleep(400 + Math.random() * 600);
  return new Response(JSON.stringify({ content: [{ type: "tool_use", input: { reply: "Nice! What else?", voice: "Nice! What else?", ko: "좋아요", fix: null } }] }), { status: 200 }); };
const here = path.dirname(fileURLToPath(import.meta.url));
const w = (await import(path.join(here, "..", "worker", "worker.js"))).default;
const env = { DATA, ACCESS_CODE: "MAINAC", TEACHER_CODE: "TCHFAKE1", ADMIN_CODE: "ADM1", ANTHROPIC_API_KEY: "x" };
const pend = [];
const call = async (p, body, code, ip = "1.1.1.1") => { const t0 = Date.now();
  const r = await w.fetch(new Request("https://x" + p, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", origin: "https://tiger.jleemedia.co.kr", "CF-Connecting-IP": ip, ...(code ? { "X-Access-Code": code } : {}) }, body: body ? JSON.stringify(body) : undefined }), env, { waitUntil(p) { pend.push(Promise.resolve(p).catch(() => {})); } });
  return [r.status, await r.json().catch(() => null), Date.now() - t0]; };
// 준비: 학원·학생 등록, 비밀번호 정하기 (준비 단계 쓰기는 셈에서 뺌)
const acads = [];
for (let a = 0; a < ACADS; a++) { const [, d] = await call("/admin", { add: { consReq: false, name: "부하" + a, maxStudents: 500, daily: 100000, perStudent: 5000 } }, "ADM1");
  const A = d.academies.find(x => x.name === "부하" + a); await sleep(1100); await call("/admin", { update: { id: A.id, teacher: "LT" + a, access: "LA" + a } }, "ADM1"); await sleep(1100);
  await call("/students", { addMany: Array.from({ length: N }, (_, i) => ({ name: "학생" + a + "_" + i, lvl: 2 })) }, "LT" + a); await sleep(1100);
  const [, L] = await call("/students", null, "LT" + a); acads.push({ id: A.id, acc: "LA" + a, codes: L.students.map(s => s.code) }); }
for (const A of acads) for (const c of A.codes) { await call("/login", { academy: A.acc, student: c, newPin: "1234" }); await sleep(1050); }
await Promise.all(pend.splice(0)); for (const k in fails) delete fails[k]; for (const k in writes) delete writes[k];
// 본 시험: 모든 학생이 거의 동시에
const lat = {}, errs = {}; const rec = (k, s, ms) => { (lat[k] = lat[k] || []).push(ms); if (s >= 400) errs[k + " " + s] = (errs[k + " " + s] || 0) + 1; };
const T0 = Date.now();
await Promise.all(acads.flatMap(A => A.codes.map(async (c, i) => {
  await sleep(Math.random() * 3000); const ip = "10.0." + acads.indexOf(A) + ".1"; // 학원 와이파이: IP 하나를 같이 씀
  const [s, d, ms] = await call("/login", { academy: A.acc, student: c, pin: "1234" }, null, ip); rec("login", s, ms); if (s !== 200) return;
  const tok = d.token; let r = await call("/me", null, tok, ip); rec("me", r[0], r[2]);
  const hist = [{ r: "Ellie", t: "Hi! What did you do yesterday?" }];
  for (let k = 0; k < TURNS; k++) { await sleep(2000 + Math.random() * 4000); hist.push({ r: "Student", t: "I played soccer with my friends " + k });
    r = await call("/chat", { lvl: 2, tone: "jon", topic: "free", hist }, tok, ip); rec("chat", r[0], r[2]); hist.push({ r: "Ellie", t: "Nice!" }); }
  r = await call("/progress", { talk: { s: "축구 이야기", n: TURNS } }, tok, ip); rec("progress", r[0], r[2]);
})));
await Promise.all(pend.splice(0));
const p95 = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length * .95) - 1] || a[0];
console.log(`학생 ${N}명 × 학원 ${ACADS}곳, 대화 ${TURNS}번씩, 걸린 시간 ${((Date.now() - T0) / 1000).toFixed(1)}초, 가짜 AI 호출 ${ai}번`);
for (const [k, a] of Object.entries(lat)) console.log(`  ${k}: ${a.length}번, p95 ${p95(a)}ms`);
console.log("  오류 응답:", Object.keys(errs).length ? errs : "없음");
console.log("  KV 쓰기(키 종류별):", writes);
console.log("  KV 쓰기 막힘(같은 키 1초 안에 다시 씀):", Object.keys(fails).length ? fails : "없음");
for (const A of acads) { const u = [...kv.entries()].find(([k]) => k.startsWith("use:" + A.id + ":")); const d = u ? Object.values(JSON.parse(u[1]).d)[0] : {};
  console.log(`  학원 ${A.id} 사용량 기록: 대화 ${d.chat || 0}번 (실제 ${A.codes.length * TURNS}번), 접속 학생 ${Object.keys(d.act || {}).length}명`); }
