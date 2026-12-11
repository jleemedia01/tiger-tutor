// 모든 교과서·기본 교육과정 단원의 강의를 미리 만들어 서버에 저장한다 (이미 있으면 바로 넘어감).
import fs from "node:fs";
const API = "https://tiger-api.jleemedia.co.kr", CODE = process.env.ACCESS_CODE, PAR = +(process.env.PAR || 6);
const load = f => { const window = {}; new Function("window", fs.readFileSync(f, "utf8"))(window); return window; };
const B = load("textbooks.js").TT_TEXTBOOKS, S = load("curriculum.js").TT_CURRICULUM;
const jobs = [];
for (const bk of Object.values(B)) for (const x of bk.units)
  jobs.push({ lvl: String(bk.grade), tag: `${bk.name} 중${bk.grade} ${x.name}`, unit: { name: x.name, ex: [], words: [], grammar: x.grammar, gex: "", func: x.func || "", book: bk.name, est: x.est } });
for (const [l, list] of Object.entries(S)) for (const x of list)
  jobs.push({ lvl: l, tag: `기본 중${l} ${x.name}`, unit: { name: x.name, ex: x.ex, words: x.words, grammar: x.grammar, gex: x.gex } });
console.log("단원", jobs.length, "개");
let i = 0, ok = 0, fail = [];
async function one(j) {
  for (let t = 1; t <= 3; t++) {
    const t0 = Date.now();
    try {
      const r = await fetch(API + "/lesson", { method: "POST", headers: { "Content-Type": "application/json", "X-Access-Code": CODE }, body: JSON.stringify({ lvl: j.lvl, unit: j.unit }), signal: AbortSignal.timeout(600000) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.steps && d.steps.length >= 5) { ok++; console.log(`✓ ${j.tag} (${((Date.now() - t0) / 1000) | 0}s, ${d.steps.length}단계, ${d.m || "cache"})`); return; }
      console.log(`… ${j.tag} 실패 ${r.status} ${String(d.detail || d.error || "").slice(0, 150)} (시도 ${t})`);
    } catch (e) { console.log(`… ${j.tag} 오류 ${e.message} (시도 ${t})`); }
  }
  fail.push(j.tag);
}
await Promise.all(Array.from({ length: PAR }, async () => { while (i < jobs.length) await one(jobs[i++]); }));
console.log(`완료 ${ok}/${jobs.length}`); if (fail.length) console.log("실패:\n" + fail.join("\n"));
