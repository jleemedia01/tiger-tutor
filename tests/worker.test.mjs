// 타이거튜터 서버(worker.js) 자동 테스트 — 진짜 AI·음성 서버는 부르지 않고 가짜 응답으로 확인
// 실행: node tests/worker.test.mjs   (Node 20 이상)
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const kv = new Map();
const DATA = {
  get: async (k, t) => { const v = kv.get(k); return v == null ? null : (t === "json" ? JSON.parse(v) : v); },
  put: async (k, v) => { kv.set(k, typeof v === "string" ? v : v); },
  delete: async k => kv.delete(k),
  list: async (o = {}) => ({ keys: [...kv.keys()].filter(k => k.startsWith(o.prefix || "")).sort().slice(0, o.limit || 1000).map(name => ({ name })), list_complete: true }),
};

// 가짜 Anthropic: 강의 만들기 요청엔 설명이 빠진 강의를, 설명 채우기 요청엔 설명을 돌려줌
let aiCalls = 0, lastAI = null; const aiLog = [];
globalThis.fetch = async (url, opt) => {
  aiCalls++;
  const body = JSON.parse(opt.body); lastAI = body; aiLog.push(body);
  const p = body.messages[0].content;
  if (typeof p === "string" && p.includes("학교 영어 시험을 보고")) {
    const o = { intro_ko: "Ellie 정리", outro_ko: "화이팅", steps: [{ no: "1", teach_ko: "현재완료", tip_ko: "for", ex_en: "I have lived here.", ex_ko: "여기 살아 왔어", q: { q_en: "I ___ lived here.", q_ko: "알맞은 것", options: ["have", "has", "am", "was"], answer: 0, why_ko: "I" } }, { no: "2", teach_ko: "뜻", q: null }] };
    return new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify(o) }], stop_reason: "end_turn" }), { status: 200 });
  }
  if (Array.isArray(p) && p.some(x => x.type === "text" && x.text.includes("영어 시험지"))) {
    if (globalThis.__examBroken) return new Response(JSON.stringify({ content: [{ type: "text", text: '{"total":3,"summary_ko":"x","items":[{"no":"1","type":"문법","point":"p","level":"중","answer":"③","why_ko":"a"},{"no":"2","type":"어휘","point":"q","level":"하","answer":"②","why_ko":"b",},{"no":"3","type":"문법","point":"cut' }], stop_reason: "max_tokens" }), { status: 200 });
    const o = { total: 3, summary_ko: "Ellie 분석: 무난한 시험", units: ["3과"], items: [{ no: "1", type: "문법", point: "현재완료", level: "중", answer: "③", why_ko: "have p.p.", trap_ko: "" }, { no: "2", type: "어휘", point: "단어", level: "하", answer: "②", why_ko: "뜻" }, { no: "3", type: "서술형-영작", point: "관계대명사", level: "상", answer: "what I want", why_ko: "what" }], top_points: [{ point: "현재완료", n: 1 }], tips_ko: ["복습"], practice: [{ kind: "객관식", q_ko: "알맞은 것", q_en: "I ___ lived here.", options: ["have", "has", "am", "was"], answer: "have", why_ko: "I" }] };
    return new Response(JSON.stringify({ content: [{ type: "text", text: "```json\n" + JSON.stringify(o) + "\n```" }] }), { status: 200 });
  }
  if (p.includes("Split it into teaching units")) {
    const u = { name: "Lesson 3", func: "수동태", grammar: "수동태 be + p.p. + by ~", gex: "The window was broken by Tom yesterday evening.",
      ex: ["be + p.p. + by ~", "The window was broken by Tom yesterday evening.", "Can I ~?"], exs: ["The cake was made by Mina.", "The window was broken by Tom yesterday evening."],
      words: ["break"], text: "톰이 어제 저녁에 창문을 깨뜨렸고 선생님은 누가 그랬는지 묻는다. ".repeat(12) };
    return new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ units: [u] }) }] }), { status: 200 });
  }
  if (p.includes("Rewrite the reading passage")) {
    const lines = Array.from({ length: 10 }, (_, i) => ({ en: "Gall line " + i + ".", ko: "줄 " + i }));
    return new Response(JSON.stringify({ content: [{ type: "tool_use", input: { title_en: "Gall", title_ko: "갈", lines, qs: [{ q_ko: "q", options: ["1", "2", "3", "4"], answer: 1, a_ko: "a" }], teach_ko: "본문 읽자." } }] }), { status: 200 });
  }
  if (p.includes("Rewrite the model dialogue")) {
    const lines = Array.from({ length: 8 }, (_, i) => ({ who: i % 2 ? "Mina" : "Ellie", en: "Line " + i + ".", ko: "줄 " + i }));
    return new Response(JSON.stringify({ content: [{ type: "tool_use", input: { say: "Hi!", partner: "Mina", lines, teach_ko: "자, 대화 들어 보자." } }] }), { status: 200 });
  }
  if (p.includes("SCHOOL SPEAKING TEST PRACTICE") && p.includes("This was the LAST question")) {
    return new Response(JSON.stringify({ content: [{ type: "tool_use", input: { voice: "[warm] Thank you!", rubric: { content: 4, accuracy: 3, fluency: 9, comment_ko: "내용이 좋아요. 과거시제를 더 써 보세요.", tip_ko: "because로 이유를 붙여 보세요.", fixes: [{ said: "I go park", better: "I went to the park.", why: "과거시제" }] } } }] }), { status: 200 });
  }
  if (p.includes("학부모님이 아이의 이번 주")) {
    const ho = p.includes("학부모 질문: 학원비");
    return new Response(JSON.stringify({ content: [{ type: "tool_use", input: { answer: ho ? "선생님께 전달해 드릴게요." : "Ellie가 보기엔 이번 주 잘했어요.", handoff: ho } }] }), { status: 200 });
  }
  if (p.includes("For each lesson step")) {
    const items = [...p.matchAll(/"i":(\d+)/g)].map(m => ({ i: +m[1], teach_ko: "설명 " + m[1] }));
    return new Response(JSON.stringify({ content: [{ type: "tool_use", input: { items } }] }), { status: 200 });
  }
  const steps = [
    { type: "expression", en: "May I ~?" }, { type: "intro", goals_ko: ["허락 구하기"] },
    { type: "words", items: [] }, { type: "check", q_ko: "x", options: ["a", "b"], answer: 0 },
    { type: "reading", title_en: "R", lines: [{ en: "Hi.", ko: "안녕" }], qs: [{ q_ko: "q", options: ["1", "2", "3", "4"], answer: 2, a_ko: "답" }] },
    { type: "summary", points_ko: ["정리"] },
  ];
  return new Response(JSON.stringify({ content: [{ type: "tool_use", input: { title: "테스트 강의", steps } }] }), { status: 200 });
};

globalThis.__KVQ_MS = 0; globalThis.__KVQ_GAP = 0; // 같은 키 몰아 쓰기 대기 없이 (실제 서버는 0.15초 모으고 같은 키 1.1초 간격)
const w = (await import(path.join(here, "..", "worker", "worker.js"))).default;
// 테스트 환경은 연습 서버(STAGING)처럼 켜 둔다(테스트 계정 자동 생성·0000 고정에 기대는 테스트가 많음). 실제 서버 동작은 STAGING 없는 prodEnv로 따로 확인
const env = { DATA, STAGING: "1", BETA: "0", ACCESS_CODE: "MAINAC", TEACHER_CODE: "TCHFAKE1", ADMIN_CODE: "ADM1", ANTHROPIC_API_KEY: "x" };
const { STAGING: _stg, ...prodEnv } = env;
const pend = [];
const call = async (p, body, code) => {
  const r = await w.fetch(new Request("https://x" + p, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", origin: "https://tiger.jleemedia.co.kr", ...(code ? { "X-Access-Code": code } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }), env, { waitUntil(p) { pend.push(Promise.resolve(p).catch(() => {})); } });
  const out = [r.status, await r.json().catch(() => null)]; await Promise.all(pend.splice(0)); return out;
};

const kdayT = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const handleReport = async tk => { const r = await w.fetch(new Request("https://x/report?t=" + tk, { headers: { origin: "https://tiger.jleemedia.co.kr" } }), env, { waitUntil() {} }); return [r.status, await r.json().catch(() => null)]; };
let passed = 0;
const t = async (name, fn) => { try { await fn(); passed++; console.log("✓", name); } catch (e) { console.error("✗", name, "\n ", e.message); process.exitCode = 1; } };

// ---------- 학원·코드 ----------
let acad;
await t("운영자: 학원 추가", async () => {
  const [s, d] = await call("/admin", { add: { consReq: false, name: "제이리학원", lvl: 2 } }, "ADM1");
  assert.equal(s, 200); acad = d.academies.find(x => x.name === "제이리학원"); assert.ok(acad);
});
await t("운영자: 학원 코드를 쉬운 말로 바꾸기", async () => {
  const [s, d] = await call("/admin", { update: { id: acad.id, access: "jlee", teacher: "jleeT" } }, "ADM1");
  assert.equal(s, 200); assert.equal(d.academies.find(x => x.id === acad.id).access, "JLEE");
});
await t("운영자: 이미 쓰는 코드·잘못된 코드는 거절", async () => {
  assert.equal((await call("/admin", { update: { id: acad.id, access: "tchfake1" } }, "ADM1"))[0], 400);
  assert.equal((await call("/admin", { update: { id: acad.id, access: "j!" } }, "ADM1"))[0], 400);
});

// ---------- 로그인 ----------
await t("선생님: 학생 등록", async () => {
  assert.equal((await call("/students", { add: { name: "홍 길동", lvl: 2 } }, "JLEET"))[0], 200);
  assert.equal((await call("/students", { add: { name: "김철수", lvl: 2 } }, "JLEET"))[0], 200);
});
await t("학생: 학원 코드+이름 첫 로그인 → 비밀번호 정하기", async () => {
  const [, d] = await call("/login", { academy: "j lee", student: "홍길동" });
  assert.equal(d.need, "set");
  assert.equal((await call("/login", { academy: "JLEE", student: "홍길동", newPin: "1234" }))[0], 200);
  const [s2, d2] = await call("/login", { academy: "JLEE", student: "홍길동", pin: "1234" });
  assert.equal(s2, 200); assert.match(d2.token, /^S[A-Z0-9]{24}$/);
});
await t("학생: 학원 이름으로 첫 로그인은 학원 코드(또는 선생님 코드) 한 번 확인", async () => {
  const [, d] = await call("/login", { academy: "제이리 학원", student: "김철수" });
  assert.equal(d.need, "set"); assert.equal(d.code, true);
  assert.equal((await call("/login", { academy: "제이리학원", student: "김철수", newPin: "abcd" }))[0], 401);
  assert.equal((await call("/login", { academy: "제이리학원", student: "김철수", newPin: "abcd", firstCode: "jleet" }))[0], 200);
  assert.equal((await call("/login", { academy: "제이리학원", student: "김철수", pin: "abcd" }))[1].role, "student");
});
await t("학생: 틀린 비밀번호·없는 학원·없는 이름은 거절", async () => {
  assert.equal((await call("/login", { academy: "JLEE", student: "홍길동", pin: "9999" }))[0], 401);
  assert.equal((await call("/login", { academy: "없는학원", student: "김철수", pin: "abcd" }))[0], 401);
  assert.equal((await call("/login", { academy: "JLEE", student: "없는애" }))[0], 401);
});
await t("보안: 비밀번호는 강한 방식(p2)으로 저장, 예전 방식은 로그인 때 바뀜, 5번 틀리면 15분 잠금(명단 문서는 다시 안 씀), 초기화하면 풀림", async () => {
  const sk = "students:" + acad.id; let st = JSON.parse(kv.get(sk)); const code = Object.keys(st).find(c => st[c].name === "홍 길동");
  assert.match(st[code].pin, /^p2:[0-9a-f]{64}$/);
  // 예전 방식(sha 12바이트)으로 저장된 학생도 들어오고, 들어오면 새 방식으로 바뀜
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("pin:" + code + ":1234"));
  st[code].pin = [...new Uint8Array(d)].slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join(""); st[code].fails = 2; kv.set(sk, JSON.stringify(st));
  assert.equal((await call("/login", { academy: "JLEE", student: code, pin: "1234" }))[0], 200);
  st = JSON.parse(kv.get(sk)); assert.match(st[code].pin, /^p2:/); assert.equal("fails" in st[code], false);
  // 틀린 비밀번호: 명단 문서는 그대로, 5번째에 잠김, 잠긴 동안은 맞아도 429
  const before = kv.get(sk);
  for (let i = 0; i < 4; i++) assert.equal((await call("/login", { academy: "JLEE", student: code, pin: "0000" }))[0], 401);
  assert.equal(kv.get(sk), before);
  assert.equal((await call("/login", { academy: "JLEE", student: code, pin: "0000" }))[0], 401);
  assert.equal((await call("/login", { academy: "JLEE", student: code, pin: "1234" }))[0], 429);
  // 선생님이 비밀번호를 초기화하면 잠금도 풀리고 새로 정할 수 있음
  assert.equal((await call("/students", { resetPin: code }, "JLEET"))[0], 200);
  assert.equal(kv.get(`pf:${acad.id}:${code}`), undefined);
  assert.equal((await call("/login", { academy: "JLEE", student: code, newPin: "1234" }))[0], 200);
  // 성공 로그인은 명단 문서를 다시 쓰지 않음
  const b2 = kv.get(sk); assert.equal((await call("/login", { academy: "JLEE", student: code, pin: "1234" }))[0], 200); assert.equal(kv.get(sk), b2);
});
await t("보안: 틀린 선생님 코드를 계속 넣으면 IP별로 막힘(만료된 학생 토큰은 안 셈)", async () => {
  const rq = (c, ip) => w.fetch(new Request("https://x/students", { headers: { origin: "https://tiger.jleemedia.co.kr", "X-Access-Code": c, "CF-Connecting-IP": ip } }), env, { waitUntil(p) { return p; } });
  for (let i = 0; i < 70; i++) await rq("S" + "A".repeat(24), "9.9.9.8");
  assert.equal((await rq("JLEET", "9.9.9.8")).status, 200);
  let last; for (let i = 0; i < 62; i++) last = await rq("WRONG" + i, "9.9.9.9");
  assert.equal(last.status, 429);
});
await t("학생: 같은 이름이 둘이면 이름 로그인 막기", async () => {
  await call("/students", { add: { name: "홍길동", lvl: 2 } }, "JLEET");
  const [s, d] = await call("/login", { academy: "JLEE", student: "홍길동", pin: "1234" });
  assert.equal(s, 401); assert.match(d.detail, /같은 이름/);
});
await t("학생 코드 그대로는 서버를 못 씀 (세션 토큰만)", async () => {
  const [, d] = await call("/students", null, "JLEET"); const code = d.students[0].code;
  assert.equal((await call("/me", null, code))[0], 401);
});
let tok;
await t("테스트 계정: 테스트/테스트/0000", async () => {
  await call("/students", { add: { name: "테스트", lvl: 2 } }, "TCHFAKE1");
  const [s, d] = await call("/login", { academy: "테스트", student: "테스트", pin: "0000" });
  assert.equal(s, 200); tok = d.token;
  assert.equal((await call("/login", { academy: "테스트", student: "테스트", pin: "1111" }))[0], 401);
});

await t("빈 저장소(연습 서버)에서도 테스트/테스트/0000으로 로그인되고 계정이 만들어짐, 다른 이름은 막힘", async () => {
  const kv2 = new Map(), D2 = { get: async (k, ty) => { const v = kv2.get(k); return v == null ? null : (ty === "json" ? JSON.parse(v) : v); }, put: async (k, v) => { kv2.set(k, v); }, delete: async k => kv2.delete(k), list: async () => ({ keys: [] }) };
  const e2 = { ...env, DATA: D2 };
  const login = async b => { const r = await w.fetch(new Request("https://x/login", { method: "POST", headers: { "content-type": "application/json", origin: "https://tiger.jleemedia.co.kr" }, body: JSON.stringify(b) }), e2, { waitUntil() {} }); return [r.status, await r.json().catch(() => null)]; };
  assert.equal((await login({ academy: "테스트", student: "김아무개", pin: "0000" }))[0], 401); assert.equal(Object.keys(JSON.parse(kv2.get("students") || "{}")).length, 0);
  const [s1, d1] = await login({ academy: "테스트", student: "테스트", pin: "0000" }); assert.equal(s1, 200); assert.ok(d1.token);
  const st = JSON.parse(kv2.get("students")); assert.equal(Object.keys(st).length, 1); assert.equal(Object.values(st)[0].name, "테스트");
  assert.equal((await login({ academy: "테스트", student: "테스트", pin: "1111" }))[0], 401); // 비밀번호는 0000만이 아니라 맞는 값이어야 하지만 테스트 계정은 0000으로 고정
  const [s2] = await login({ academy: "테스트", student: "테스트", pin: "0000" }); assert.equal(s2, 200);
  assert.equal(Object.keys(JSON.parse(kv2.get("students"))).length, 1); // 다시 로그인해도 계정이 늘지 않음
});

await t("실제 서버(STAGING 없음): 테스트 계정 자동 생성 안 됨, 같은 이름 학생의 비밀번호를 0000으로 되돌리지 않음", async () => {
  const kv3 = new Map(), D3 = { get: async (k, ty) => { const v = kv3.get(k); return v == null ? null : (ty === "json" ? JSON.parse(v) : v); }, put: async (k, v) => { kv3.set(k, v); }, delete: async k => kv3.delete(k), list: async () => ({ keys: [] }) };
  const e3 = { ...prodEnv, DATA: D3 };
  assert.equal(e3.STAGING, undefined);
  const req = async (p, b, code) => { const r = await w.fetch(new Request("https://x" + p, { method: "POST", headers: { "content-type": "application/json", origin: "https://tiger.jleemedia.co.kr", ...(code ? { "X-Access-Code": code } : {}) }, body: JSON.stringify(b) }), e3, { waitUntil() {} }); return [r.status, await r.json().catch(() => null)]; };
  const n = () => Object.keys(JSON.parse(kv3.get("students") || "{}")).length;
  // 빈 저장소: 자동 생성 없이 거절, 아무것도 저장되지 않음
  assert.equal((await req("/login", { academy: "테스트", student: "테스트", pin: "0000" }))[0], 401);
  assert.equal((await req("/login", { academy: "테스트", student: "테스트", newPin: "0000", firstCode: "MAINAC" }))[0], 401);
  assert.equal(n(), 0);
  // 같은 이름의 진짜 학생: 자기 비밀번호만 통하고 0000으로 재설정되지 않음
  assert.equal((await req("/students", { add: { name: "테스트", lvl: 2 } }, "TCHFAKE1"))[0], 200);
  assert.equal((await req("/login", { academy: "테스트", student: "테스트", newPin: "7777", firstCode: "MAINAC" }))[0], 200);
  assert.equal((await req("/login", { academy: "테스트", student: "테스트", pin: "0000" }))[0], 401);
  assert.equal((await req("/login", { academy: "테스트", student: "테스트", pin: "7777" }))[0], 200);
  assert.equal((await req("/login", { academy: "테스트", student: "테스트", pin: "0000" }))[0], 401); // 한 번 맞게 들어온 뒤에도 0000은 안 됨
  assert.equal(n(), 1);
});

// ---------- 이어 보기 ----------
await t("이어 보기: 서버에 저장·불러오기·지우기", async () => {
  assert.equal((await call("/me", null, tok))[1].resume, null);
  await call("/progress", { resume: { lvl: "2", book: "m2-visang-hwang", unit: "b:6", name: "7과", i: 4, done: "6과", prevUnit: "b:5" } }, tok);
  const r = (await call("/me", null, tok))[1].resume; assert.equal(r.i, 4); assert.equal(r.done, "6과");
  await call("/progress", { resume: null }, tok);
  assert.equal((await call("/me", null, tok))[1].resume, null);
});

// ---------- 오늘의 대화 요약 ----------
await t("오늘의 대화 요약: 글만 저장, 같은 id는 덮어쓰기, 선생님이 봄", async () => {
  const talk = { id: "s1|8과", unit: "8과", n: 5, s: 4, tot: 3, used: ["May I ~?"], fx: [{ said: "I go school", better: "I go to school.", why: "to가 필요해요", audio: "XXX" }, { said: "", better: "" }] };
  await call("/progress", { talk }, tok);
  await call("/progress", { talk: { ...talk, n: 7 } }, tok);
  const [, d] = await call("/students", null, "TCHFAKE1");
  const me = d.students.find(x => x.name === "테스트"); const tk = me.stats.talks;
  assert.equal(tk.length, 1); assert.equal(tk[0].n, 7); assert.equal(tk[0].fx.length, 1); assert.equal(tk[0].fx[0].audio, undefined);
});

await t("체험: 동시에 25개가 와도 상한(15) 안 새고, 같은 키를 반복해서 쓰지 않음", async () => {
  const [, d0] = await call("/trial/start", {}); const dt = d0.token; const wr = [];
  const putOrig = DATA.put; DATA.put = async (k, v, o) => { wr.push(k); return putOrig(k, v, o); };
  const res = await Promise.all(Array.from({ length: 25 }, () => call("/chat", { lvl: 2, topic: "x", hist: [{ r: "Student", t: "Hi there" }] }, dt)));
  DATA.put = putOrig;
  assert.equal(res.filter(r => r[0] === 200).length, 15); assert.equal(res.filter(r => r[0] === 429).length, 10);
  const dc = wr.filter(k => k.startsWith("dc:" + dt)); assert.equal(new Set(dc).size, dc.length); // 기록 키가 모두 서로 다름
  assert.ok(!wr.some(k => k === "demo:" + dt || k.startsWith("demoday:")));
});
await t("체험: 저장소 목록 조회가 실패해도 앱은 멈추지 않음", async () => {
  const [, d0] = await call("/trial/start", {}); const lo = DATA.list; DATA.list = async () => { throw new Error("kv down"); };
  const [s1] = await call("/chat", { lvl: 2, topic: "x", hist: [{ r: "Student", t: "Hi" }] }, d0.token); DATA.list = lo;
  assert.equal(s1, 200);
});

// ---------- 교재 단원 추출 다듬기 (A4) ----------
await t("교재 추출: 교재 문장은 목표 표현에서 빼고 패턴만, 요약 300자, 경고, 새 예문 저장", async () => {
  const doc = "Lesson 3 The window was broken by Tom yesterday evening. Teacher: Who did it? Can you tell me? 톰이 어제 저녁에 창문을 깨뜨렸고 선생님은 누가 그랬는지 묻는다. ".repeat(3);
  const [s1, d1] = await call("/extract", { doc, lvl: 2 }, "TCHFAKE1"); assert.equal(s1, 200); const u = d1.units[0];
  assert.deepEqual(u.ex, ["be + p.p. + by ~", "Can I ~?"]); // 교재 문장(~ 없는 문장)은 제외
  assert.equal(u.gex, ""); assert.deepEqual(u.exs, ["The cake was made by Mina."]);
  assert.ok(u.text.length <= 300); assert.ok(u.warn.length >= 3 && u.warn.some(w => /교재 문장/.test(w)) && u.warn.some(w => /300자/.test(w)));
  assert.equal((await call("/extract", { doc }, tok))[0], 403); // 학생은 못 씀
  const [, c] = await call("/curriculum", { units: [{ name: "L3", ex: u.ex, exs: [...u.exs, ""], text: "요약" }] }, "TCHFAKE1");
  const g = (await call("/curriculum", null, "TCHFAKE1"))[1]; assert.deepEqual(g.units[0].exs, ["The cake was made by Mina."]);
  await call("/chat", { lvl: 2, topic: "x", cur: { name: "L3", ex: u.ex, exs: u.exs }, hist: [] }, "TCHFAKE1");
  assert.match(lastAI.messages[0].content, /Model sentences for these patterns[^:]*: The cake was made by Mina/);
});

// ---------- 영작 첨삭 (B4) ----------
await t("영작: 문장별 교정이 학생 기록·학부모 리포트에 남음", async () => {
  const mission = { q: "오늘 표현으로 3문장", mission: true, n: 4, total: 4 };
  const r = await call("/chat", { lvl: 2, topic: "x", practice: mission, hist: [{ r: "Student", t: "I go school. May I sit? She like pizza." }] }, tok);
  assert.match(lastAI.messages[0].content, /sentence by sentence/);
  assert.ok(lastAI.tools[0].input_schema.properties.fixes);
  await call("/progress", { writing: { unit: "8과 Welcome", n: 3, text: "I go school. May I sit? She like pizza.", used: ["May I ~?"], fx: [{ said: "I go school.", better: "I go to school.", why: "to가 필요해요" }, { said: "She like pizza.", better: "She likes pizza.", why: "3인칭 단수 s", audio: "x" }, { said: "", better: "" }] } }, tok);
  await call("/progress", { writing: { unit: "8과 Welcome", n: 3, text: "again", fx: [{ said: "a", better: "b", why: "c" }] } }, tok); // 같은 날 같은 단원은 덮어씀
  const [, L0] = await call("/students", null, "TCHFAKE1"); const me = L0.students.find(x => x.name === "테스트"); assert.equal(me.stats.writes.length, 1); assert.equal(me.stats.writes[0].text, "again");
  await call("/progress", { writing: { unit: "9과", n: 3, text: "x", fx: [{ said: "I go school.", better: "I go to school.", why: "to가 필요해요" }] } }, tok);
  const [, o] = await call("/students", { share: { code: me.code, week: kdayT } }, "TCHFAKE1"); const rp = (await handleReport(o.share.tok))[1];
  assert.equal(rp.writing.count, 2); assert.equal(rp.writing.sentences, 6); assert.ok(rp.fixes.some(f => f.better === "I go to school."));
  assert.ok(!JSON.stringify(rp).includes("audio"));
});

// ---------- 원장님 체험 ----------
await t("체험: 로그인 없이 시작, 샘플 단원만, 대화 15번 상한, 다른 기능·학원 정보 막힘", async () => {
  const [s0, d0] = await call("/trial/start", {}); assert.equal(s0, 200); const dt = d0.token; assert.match(dt, /^D[A-Z0-9]{24}$/);
  assert.equal((await call("/me", null, dt))[1].role, "demo");
  const cu = (await call("/curriculum", null, dt))[1]; assert.equal(cu.units.length, 1); assert.equal(cu.teacher, false); assert.equal(cu.academy, "");
  assert.ok(!/제이리|JLEET|TCHFAKE1|MAINAC|연락|010-/.test(JSON.stringify(cu)));
  for (const p of ["/students", "/groups", "/alerts", "/admin", "/extract", "/curriculum"]) assert.equal((await call(p, p === "/curriculum" ? { units: [] } : null, dt))[0] >= 400, true, p);
  assert.equal((await call("/students", { add: { name: "해킹", lvl: 2 } }, dt))[0], 403);
  assert.equal((await call("/trial/start", {}))[0], 200);
  await call("/lesson", { lvl: 3, tone: "ban", unit: { name: "내 단원", ex: ["Hi"] } }, dt); // 클라이언트가 보낸 단원은 무시, 샘플 단원으로
  assert.match(lastAI.messages[0].content, /허락 구하기|May I/);
  let last = 0; for (let i = 0; i < 16; i++) last = (await call("/chat", { lvl: 2, topic: "x", hist: [{ r: "Student", t: "I hate you" }] }, dt))[0];
  assert.equal(last, 429); const [, e] = await call("/chat", { lvl: 2, topic: "x", hist: [] }, dt); assert.match(e.detail, /체험/);
  assert.equal((await call("/alerts", null, "TCHFAKE1"))[1].alerts.length, 0); // 체험 중 경고가 학원 알림으로 새지 않음
  assert.equal((await call("/me", null, "D" + "A".repeat(24)))[0], 401);
});
await t("체험: 하루 전체 상한(체험 시작 횟수)", async () => {
  const e2 = { ...env, DEMO_CAPS: JSON.stringify({ start: [0, 2] }) }; let c = 0;
  const hit = async () => (await w.fetch(new Request("https://x/trial/start", { method: "POST", headers: { origin: "https://tiger.jleemedia.co.kr", "content-type": "application/json" }, body: "{}" }), e2, { waitUntil() {} })).status;
  const clr = () => [...kv.keys()].filter(k => k.startsWith("dd:")).forEach(k => kv.delete(k)); clr();
  assert.equal(await hit(), 200); assert.equal(await hit(), 200); assert.equal(await hit(), 429);
  clr();
});

// ---------- 대화 지시문 (A2) ----------
await t("엘리 지시문: 짧은 대답엔 꼬리 질문, 한국어 답엔 영어로 다시 말해 보게, 연습·강의 질문엔 적용 안 함", async () => {
  await call("/chat", { lvl: 2, topic: "food", hist: [{ r: "Ellie", t: "What food do you like?" }, { r: "Student", t: "Pizza" }] }, tok);
  const p = lastAI.messages[0].content;
  assert.match(p, /SHORT ANSWERS/); assert.match(p, /whole sentence/); assert.match(p, /say it once in English themselves/);
  assert.match(p, /Do NOT do this for lesson questions or in PRACTICE MODE/);
  assert.match(p, /CLEAR BUT NOT AN ANSWER/); assert.match(p, /put EVERY real mistake in "fix"/); assert.match(p, /NEVER say you don't understand/);
});

// ---------- 학년 (2026-12-18) ----------
await t("학년: 학년 없이 학생 등록 안 됨, 명단은 학년 없는 줄 건너뜀·기본 학년 적용, 학년 바꾸기", async () => {
  const [s0, d0] = await call("/students", { add: { name: "학년없음" } }, "TCHFAKE1"); assert.equal(s0, 400); assert.equal(d0.error, "lvl");
  const [, b1] = await call("/students", { addMany: [{ name: "가학생", lvl: 1 }, { name: "나학생" }] }, "TCHFAKE1");
  assert.deepEqual(b1.bulk.added.map(x => x.name), ["가학생"]); assert.deepEqual(b1.bulk.nolvl, ["나학생"]);
  const [, b2] = await call("/students", { addMany: [{ name: "나학생" }], lvl: 3 }, "TCHFAKE1"); assert.equal(b2.bulk.added[0].lvl, 3);
  const [, L] = await call("/students", null, "TCHFAKE1"); const ga = L.students.find(x => x.name === "가학생");
  assert.equal((await call("/students", { setLvl: { code: ga.code, lvl: 0 } }, "TCHFAKE1"))[0], 400);
  assert.equal((await call("/students", { setLvl: { code: ga.code, lvl: 2 } }, "TCHFAKE1"))[0], 200);
  assert.equal((await call("/students", null, "TCHFAKE1"))[1].students.find(x => x.name === "가학생").lvl, 2);
  assert.equal((await call("/students", { setLvl: { code: ga.code, lvl: 1 } }, tok))[0], 403); // 학생은 못 바꿈
});
await t("학년: 티아는 선생님이 정한 학생 학년 수준으로 말함 (학생 화면이 다른 학년을 보내도)", async () => {
  const [, L] = await call("/students", null, "TCHFAKE1"); const me = L.students.find(x => x.name === "테스트");
  await call("/students", { setLvl: { code: me.code, lvl: 1 } }, "TCHFAKE1");
  await call("/chat", { lvl: 3, topic: "food", hist: [{ r: "Student", t: "Hi" }] }, tok);
  let p = lastAI.messages[0].content; assert.match(p, /grade 1, 중1/); assert.match(p, /GRADE LEVEL/); assert.match(p, /Do NOT use present perfect/);
  assert.equal((await call("/me", null, tok))[1].lvl, 1);
  await call("/students", { setLvl: { code: me.code, lvl: 2 } }, "TCHFAKE1");
  await call("/chat", { lvl: 3, topic: "food", hist: [{ r: "Student", t: "Hi" }] }, tok);
  p = lastAI.messages[0].content; assert.match(p, /grade 2, 중2/); assert.match(p, /present perfect for experience/);
  await call("/chat", { lvl: 3, topic: "food", hist: [{ r: "Student", t: "Hi" }] }, "TCHFAKE1"); // 선생님 체험은 고른 학년 그대로
  assert.match(lastAI.messages[0].content, /grade 3, 중3/);
});

// ---------- 반·과제 ----------
await t("반 과제: 반 만들기·과제 내기·학생 화면에 보임·완료 현황", async () => {
  await call("/students", { add: { name: "다른아이", lvl: 2 } }, "TCHFAKE1");
  const [, L0] = await call("/students", null, "TCHFAKE1"); const me = L0.students.find(x => x.name === "테스트"), other = L0.students.find(x => x.name === "다른아이");
  const g = [{ id: "g1", name: "중2 A반", members: [me.code, "NOPE"], assign: [{ id: "a1", due: kdayT, steps: ["lesson", "talk"], unit: { k: "t:u1", name: "8과 Welcome", lvl: 2 } }] }];
  const [s1, d1] = await call("/groups", { groups: g }, "TCHFAKE1"); assert.equal(s1, 200); assert.deepEqual(d1.groups[0].members, [me.code]); // 없는 학생 코드는 걸러짐
  assert.equal((await call("/groups", { groups: g }, tok))[0], 403); assert.equal((await call("/groups", null, tok))[0], 403); // 학생은 못 건드림
  let tasks = (await call("/me", null, tok))[1].tasks; assert.equal(tasks.length, 1); assert.equal(tasks[0].state, "none"); assert.equal(tasks[0].unit.name, "8과 Welcome");
  assert.ok(!JSON.stringify(tasks).includes(other.code) && !JSON.stringify(tasks).includes("다른아이")); // 다른 학생 정보 없음
  await call("/progress", { sid: "x", title: "8과 Welcome 강의", unit: "8과 Welcome", step: 3, of: 8, tries: 0, ok: 0 }, tok);
  tasks = (await call("/me", null, tok))[1].tasks; assert.equal(tasks[0].state, "doing");
  await call("/progress", { sid: "x", title: "8과 Welcome 강의", unit: "8과 Welcome", step: 8, of: 8, tries: 2, ok: 2 }, tok);
  for (let i = 0; i < 3; i++) await call("/chat", { lvl: 2, topic: "x", cur: { name: "8과 Welcome", ex: ["May I ~?"] }, hist: [{ r: "Student", t: "May I sit?" }] }, tok);
  tasks = (await call("/me", null, tok))[1].tasks; assert.equal(tasks[0].lesson, true); assert.equal(tasks[0].talk, true); assert.equal(tasks[0].state, "done");
  const [, G] = await call("/groups", null, "TCHFAKE1"); assert.equal(G.status.g1.a1[me.code].state, "done");
  assert.equal((await call("/students", null, "TCHFAKE1"))[1].students.length >= 2, true);
});

// ---------- 학부모 리포트 ----------
await t("학부모 리포트: 링크로만 그 학생 기록, 다른 학생·코드는 안 보임, 새 링크면 예전 링크 닫힘", async () => {
  await call("/students", { add: { name: "다른아이", lvl: 2 } }, "TCHFAKE1");
  const [, L0] = await call("/students", null, "TCHFAKE1"); const me = L0.students.find(x => x.name === "테스트");
  const [s1, o1] = await call("/students", { comment: { code: me.code, week: kdayT, text: "잘했어요!" }, share: { code: me.code, week: kdayT } }, "TCHFAKE1");
  assert.equal(s1, 200); assert.match(o1.share.tok, /^[a-f0-9]{48}$/);
  const pub = tk => handleReport(tk);
  const r1 = await pub(o1.share.tok); assert.equal(r1[0], 200); assert.equal(r1[1].name, "테스트"); assert.equal(r1[1].comment, "잘했어요!");
  const txt = JSON.stringify(r1[1]); assert.ok(!txt.includes("다른아이")); assert.ok(!txt.includes(me.code)); assert.ok(!/TCHFAKE1|pin/i.test(txt));
  assert.equal((await pub("a".repeat(48)))[0], 404); assert.equal((await pub("../x"))[0], 404);
  const [, o2] = await call("/students", { share: { code: me.code, week: kdayT } }, "TCHFAKE1");
  assert.equal((await pub(o1.share.tok))[0], 404); assert.equal((await pub(o2.share.tok))[0], 200);
  await call("/students", { unshare: me.code }, "TCHFAKE1"); assert.equal((await pub(o2.share.tok))[0], 404);
  assert.equal((await call("/students", { share: { code: me.code } }, tok))[0], 403); // 학생은 링크를 못 만듦
});

await t("학부모 상담: 링크 토큰으로만 그 학생 기록에 답함, 민감 질문·상담 요청은 그 학원 알림으로, 하루 10번", async () => {
  const [, L0] = await call("/students", null, "TCHFAKE1"); const me = L0.students.find(x => x.name === "테스트");
  const [, o] = await call("/students", { share: { code: me.code, week: kdayT } }, "TCHFAKE1");
  const ask = async b => { const r = await w.fetch(new Request("https://x/report-ask", { method: "POST", headers: { origin: "https://tiger.jleemedia.co.kr", "content-type": "application/json" }, body: JSON.stringify(b) }), env, { waitUntil(p) { pend.push(p) } }); return [r.status, await r.json()]; };
  assert.equal((await ask({ t: "b".repeat(48), q: "hi" }))[0], 404);
  const [s1, a1] = await ask({ t: o.share.tok, q: "이번 주 어땠나요?" });
  assert.equal(s1, 200); assert.match(a1.answer, /티아|Tia/); assert.ok(!a1.answer.includes("Ellie")); assert.equal(a1.handoff, false);
  assert.ok(!lastAI.messages[0].content.includes('"name"')); assert.ok(!lastAI.messages[0].content.includes(me.code)); // 학생 이름·코드는 AI에 안 보냄
  const [, a2] = await ask({ t: o.share.tok, q: "학원비 환불 되나요?" }); assert.equal(a2.handoff, true);
  const [, a3] = await ask({ t: o.share.tok, q: "통화 가능할까요? 저녁 7시", teacher: true }); assert.equal(a3.sent, true);
  await Promise.all(pend.splice(0));
  const [, al] = await call("/alerts", null, "TCHFAKE1"); const pa = al.alerts.filter(x => x.type === "parent");
  assert.ok(pa.length >= 2); assert.ok(pa.some(x => x.said.includes("저녁 7시")));
  for (let i = 0; i < 7; i++) await ask({ t: o.share.tok, q: "또 " + i });
  assert.equal((await ask({ t: o.share.tok, q: "11번째" }))[0], 429);
});

await t("학생 삭제: 출석·게임 점수·잠금·알림·반 명단까지 지우고, 그 학생 코드는 다시 쓰지 않음", async () => {
  const [, d0] = await call("/students", { add: { name: "지울학생", lvl: 2 } }, "JLEET"); const [, L] = await call("/students", null, "JLEET");
  const c = L.students.find(x => x.name === "지울학생").code, a = acad.id;
  kv.set(`att:${a}:${c}:2026-12`, "{}"); kv.set(`gs:${a}:2026-12-14:${c}`, "{}"); kv.set(`gs:${a}:2026-12-14:OTHER1`, "{}"); kv.set(`pf:${a}:${c}`, "{}");
  kv.set("alerts:" + a, JSON.stringify([{ id: "x1", code: c, said: "위험 문장", at: Date.now() }, { id: "x2", code: "OTHER1", at: Date.now() }, { id: "x3", code: "OLD", at: Date.now() - 200 * 864e5 }]));
  kv.set("groups:" + a, JSON.stringify({ groups: [{ id: "g1", name: "A", members: [c, "OTHER1"], assign: [], perf: [] }] }));
  assert.equal((await call("/students", { remove: c }, "JLEET"))[0], 200);
  for (const k of [`att:${a}:${c}:2026-12`, `gs:${a}:2026-12-14:${c}`, `pf:${a}:${c}`, "stats:" + c]) assert.equal(kv.get(k), undefined, k);
  assert.ok(kv.get(`gs:${a}:2026-12-14:OTHER1`));
  assert.deepEqual(JSON.parse(kv.get("alerts:" + a)).map(x => x.id), ["x2", "x3"]);
  assert.deepEqual(JSON.parse(kv.get("groups:" + a)).groups[0].members, ["OTHER1"]);
  assert.ok(JSON.parse(kv.get("gonecodes"))[c]);
  assert.equal((await call("/students", { add: { name: "새학생", code: c } }, "JLEET"))[0], 400); // 지운 코드는 다시 못 씀
  const [, al] = await call("/alerts", null, "JLEET"); assert.ok(!al.alerts.some(x => x.id === "x3")); // 180일 지난 알림은 안 보임
});

await t("학원 삭제: 운영자만, 이용 중지 + 이름 확인 필요, 내보내기는 비밀번호 빼고, 삭제하면 그 학원 데이터 전부 사라지고 다른 학원은 그대로", async () => {
  const [, a1] = await call("/admin", { add: { consReq: false, name: "지울학원", maxStudents: 10 } }, "ADM1"); const X = a1.academies.find(x => x.name === "지울학원");
  const [, a2] = await call("/admin", { update: { id: X.id, teacher: "DELT1", access: "DELA1" } }, "ADM1");
  await call("/students", { add: { name: "가", lvl: 1 } }, "DELT1"); const [, L] = await call("/students", null, "DELT1"); const c = L.students[0].code;
  await call("/login", { academy: "DELA1", student: c, newPin: "1234" });
  kv.set(`att:${X.id}:${c}:2026-12`, "{}"); kv.set("stats:" + c, JSON.stringify({ talks: ["hi"] })); kv.set("alerts:" + X.id, "[]"); kv.set(`examd:${X.id}:e1`, "{}");
  const other = kv.get("students:" + acad.id);
  // 내보내기: 운영자만, 비밀번호 값은 빠짐
  const ex = await w.fetch(new Request("https://x/admin?export=" + X.id, { headers: { origin: "https://tiger.jleemedia.co.kr", "X-Access-Code": "ADM1" } }), env, { waitUntil() {} });
  const ej = await ex.json(); assert.equal(ex.status, 200); assert.ok(ej.data["students:" + X.id][c]); assert.equal(ej.data["students:" + X.id][c].pin, undefined); assert.ok(ej.data["stats:" + c]); assert.ok(ej.data[`att:${X.id}:${c}:2026-12`]);
  assert.equal((await w.fetch(new Request("https://x/admin?export=" + X.id, { headers: { origin: "https://tiger.jleemedia.co.kr", "X-Access-Code": "DELT1" } }), env, { waitUntil() {} })).status, 403);
  // 삭제: 이용 중인 학원은 안 됨, 이름 틀리면 안 됨
  assert.equal((await call("/admin", { delAcademy: { id: X.id, confirm: "지울학원" } }, "ADM1"))[0], 400);
  await call("/admin", { update: { id: X.id, active: false } }, "ADM1");
  assert.equal((await call("/admin", { delAcademy: { id: X.id, confirm: "다른이름" } }, "ADM1"))[0], 400);
  assert.equal((await call("/admin", { delAcademy: { id: X.id, confirm: "지울학원" } }, "DELT1"))[0], 403);
  const [s, d] = await call("/admin", { delAcademy: { id: X.id, confirm: "지울학원" } }, "ADM1"); assert.equal(s, 200);
  assert.ok(!d.academies.some(x => x.id === X.id));
  assert.equal([...kv.keys()].filter(k => k.includes(X.id)).length, 0, [...kv.keys()].filter(k => k.includes(X.id)).join(","));
  assert.equal(kv.get("stats:" + c), undefined); assert.ok(JSON.parse(kv.get("gonecodes"))[c]);
  assert.equal(kv.get("students:" + acad.id), other);
  assert.equal((await call("/students", null, "DELT1"))[0], 401); // 그 학원 코드는 더 이상 안 통함
});

await t("시험지 분석: 선생님만, 사진 저장 안 함, 문항·유형·난이도 집계, 목록·보기·삭제, 학원별", async () => {
  const img = "data:image/jpeg;base64," + "B".repeat(500);
  assert.equal((await call("/exam", { imgs: [img] }, tok))[0], 403);
  assert.equal((await call("/exam", { imgs: [] }, "TCHFAKE1"))[0], 400);
  const [s1, d1] = await call("/exam", { imgs: [img, img], title: "2학기 기말", grade: "중2" }, "TCHFAKE1");
  assert.equal(s1, 200); assert.equal(d1.exam.total, 3); assert.equal(d1.exam.byLevel["상"], 1); assert.equal(d1.exam.byType["문법"], 1); assert.equal(d1.exam.pages, 2);
  assert.ok(!JSON.stringify(d1).includes("BBBB")); assert.match(d1.exam.summary, /티아|Tia/);
  const [, l] = await call("/exam", null, "TCHFAKE1"); assert.equal(l.list[0].id, d1.exam.id);
  const [, one] = await call("/exam?id=" + d1.exam.id, null, "TCHFAKE1"); assert.equal(one.exam.items.length, 3);
  const [, dl] = await call("/exam", { del: d1.exam.id }, "TCHFAKE1"); assert.equal(dl.list.length, 0);
  assert.equal((await call("/exam?id=" + d1.exam.id, null, "TCHFAKE1"))[0], 404);
});

await t("게임 순위: 학생 최고 점수만, 반끼리, 이름 가림, 선생님·체험은 저장 안 함", async () => {
  assert.equal((await call("/game", { g: "nope", s: 10 }, tok))[0], 400);
  assert.equal((await call("/game", { g: "ox", s: 300 }, tok))[1].best, 300);
  assert.equal((await call("/game", { g: "ox", s: 100 }, tok))[1].best, 300);
  const [, r] = await call("/game?g=ox", null, tok); assert.equal(r.top[0].s, 300); assert.equal(r.top[0].me, true); assert.equal(r.my.rank, 1);
  const [, r2] = await call("/game?g=match", null, tok); assert.equal(r2.top.length, 0);
  assert.equal((await call("/game", { g: "ox", s: 999 }, "TCHFAKE1"))[1].local, true);
});

await t("시험 해설 강의: 선생님이 반/전체에 보내면 그 학생만 보고, 취소·삭제하면 사라짐", async () => {
  const img = "data:image/jpeg;base64," + "C".repeat(500);
  const [, d1] = await call("/exam", { imgs: [img], title: "기말" }, "TCHFAKE1"); const id = d1.exam.id;
  assert.equal((await call("/exam-lec", null, tok))[1].list.length, 0);
  assert.equal((await call("/exam", { share: { id, to: "nogroup" } }, "TCHFAKE1"))[0], 400);
  const [s1, d2] = await call("/exam", { share: { id, to: "all" } }, "TCHFAKE1"); assert.equal(s1, 200); assert.ok(d2.exam.lecture.steps.length >= 1); assert.match(d2.exam.lecture.intro, /티아|Tia/);
  const [, l1] = await call("/exam-lec", null, tok); assert.equal(l1.list[0].id, id);
  const [, e1] = await call("/exam-lec?id=" + id, null, tok); assert.equal(e1.exam.lecture.steps[0].q.answer, 0); assert.ok(e1.exam.items.length);
  assert.equal((await call("/exam-lec?id=zzzzzzzz", null, tok))[0], 404);
  await call("/exam", { share: { id, to: "all", on: false } }, "TCHFAKE1");
  assert.equal((await call("/exam-lec", null, tok))[1].list.length, 0);
  await call("/exam", { share: { id, to: "all" } }, "TCHFAKE1"); await call("/exam", { del: id }, "TCHFAKE1");
  assert.equal((await call("/exam-lec", null, tok))[1].list.length, 0);
});

await t("시험지 분석: 잘린·깨진 JSON도 살려 읽고, 실패하면 오늘 횟수에서 빼지 않음", async () => {
  const img = "data:image/jpeg;base64," + "D".repeat(500);
  globalThis.__examBroken = 1;
  const [s1, d1] = await call("/exam", { imgs: [img], title: "깨짐" }, "TCHFAKE1");
  globalThis.__examBroken = 0;
  assert.equal(s1, 200); assert.equal(d1.exam.items.length, 2);
  await call("/exam", { del: d1.exam.id }, "TCHFAKE1");
});

// ---------- 강의 ----------
await t("강의: 도입이 맨 앞, 모든 단계에 엘리 설명", async () => {
  const [s, d] = await call("/lesson", { lvl: 2, tone: "ban", unit: { name: "8과", grammar: "g", ex: ["May I ~?"] } }, tok);
  assert.equal(s, 200);
  assert.equal(d.steps[0].type, "intro");
  for (const st of d.steps) assert.ok(String(st.teach_ko || "").trim(), "설명 빠짐: " + st.type);
  assert.match(d.steps[0].teach_ko, /얘들아/); // 반말
});
await t("강의: 두 번째 열 때는 저장된 강의 (AI 다시 안 부름)", async () => {
  const before = aiCalls;
  const [s] = await call("/lesson", { lvl: 2, tone: "ban", unit: { name: "8과", grammar: "g", ex: ["May I ~?"] } }, tok);
  assert.equal(s, 200); assert.equal(aiCalls, before);
});

await t("강의 기초 난이도: 따로 저장(표준 강의 그대로), 짧게 쓰라는 규칙·단어 먼저 순서를 보내고 길이 경고(lw)를 남김", async () => {
  const before = aiCalls; const u = { name: "8과", grammar: "g", ex: ["May I ~?"] };
  const [s, d] = await call("/lesson", { lvl: 2, tone: "ban", unit: u, diff: "basic" }, tok);
  assert.equal(s, 200); assert.equal(d.diff, "basic"); assert.ok(Array.isArray(d.lw)); assert.ok(aiCalls > before); // 표준 캐시를 쓰지 않고 새로 만듦
  const p = aiLog.map(b => b.messages[0].content).reverse().find(c => c.includes("Steps, in this exact order")); assert.match(p, /BASIC-level/); assert.match(p, /at most 14 words/); assert.match(p, /BEFORE the dialogue and reading/);
  assert.ok(p.indexOf('{"type":"words"') < p.indexOf('{"type":"dialogue"'));
  const n = aiCalls; const [s2, d2] = await call("/lesson", { lvl: 2, tone: "ban", unit: u }, tok); assert.equal(s2, 200); assert.equal(d2.diff, undefined); assert.equal(aiCalls, n); // 표준은 예전 캐시 그대로
});

await t("반별 강의 난이도: 선생님이 반에 기초를 고르면 그 반 학생 /me에 diff=basic, 반 밖 학생은 표준", async () => {
  const [, L] = await call("/students", null, "JLEET"); const [a1, a2] = L.students.map(x => x.code);
  const [, G0] = await call("/groups", null, "JLEET"); const keep = (G0.groups || []).map(g => ({ ...g, members: (g.members || []).filter(c => c !== a1) }));
  assert.equal((await call("/groups", { groups: [...keep, { id: "gdiff", name: "기초반", members: [a1], assign: [], diff: "basic" }] }, "JLEET"))[0], 200);
  const [, G] = await call("/groups", null, "JLEET"); assert.equal(G.groups.find(g => g.id === "gdiff").diff, "basic");
  const login = async c => (await call("/login", { academy: "JLEE", student: c, pin: "1234" }))[1] || {};
  await call("/students", { resetPin: a1 }, "JLEET"); const t1 = (await call("/login", { academy: "JLEE", student: a1, newPin: "1234" }))[1].token; assert.ok(t1);
  const [, m] = await call("/me", null, t1); assert.equal(m.diff, "basic");
  assert.equal((await call("/groups", { groups: [...keep, { id: "gdiff", name: "기초반", members: [a1], assign: [], diff: "weird" }] }, "JLEET"))[1].groups.find(g => g.id === "gdiff").diff, "std");
  assert.equal((await call("/groups", { groups: keep }, "JLEET"))[0], 200);
});

await t("원장님 직접 가입: 학원 이름만으로 코드가 나오고 바로 선생님 화면, 승인 대기(학생 10명), 같은 이름 거절, IP당 하루 3번, 운영자 승인하면 정식 한도", async () => {
  const J = (b, ip = "7.7.7.7") => w.fetch(new Request("https://x/signup", { method: "POST", headers: { "content-type": "application/json", origin: "https://tiger.jleemedia.co.kr", "CF-Connecting-IP": ip }, body: JSON.stringify(b) }), env, { waitUntil() {} }).then(async r => [r.status, await r.json()]);
  assert.equal((await J({ name: "가입학원" }))[0], 400); // 동의 없음
  const [s, d] = await J({ name: "가입학원", who: "김원장", contact: "010", agree: true }); assert.equal(s, 200); assert.match(d.teacher, /^T/); assert.ok(d.access);
  const [s2, c] = await call("/curriculum", null, d.teacher); assert.equal(s2, 200); assert.equal(c.teacher, true);
  const [, st] = await call("/students", null, d.teacher); assert.equal(st.academy.pending, true); assert.equal(st.academy.maxStudents, 10);
  assert.equal((await J({ name: "가입 학원", agree: true }))[0], 409); // 띄어쓰기만 다른 같은 이름
  await J({ name: "가입학원2", agree: true }); await J({ name: "가입학원3", agree: true });
  assert.equal((await J({ name: "가입학원4", agree: true }))[0], 429); // 같은 IP 하루 3번
  assert.equal((await J({ name: "가입학원4", agree: true }, "7.7.7.8"))[0], 200);
  const [, ad] = await call("/admin", null, "ADM1"); const A = ad.academies.find(x => x.name === "가입학원"); assert.equal(A.pending, true);
  const [, ad2] = await call("/admin", { update: { id: A.id, approve: true } }, "ADM1"); const A2 = ad2.academies.find(x => x.id === A.id);
  assert.equal(A2.pending, undefined); assert.equal(A2.maxStudents, 30); assert.equal(A2.until, "");
});

await t("기본 학원: 선생님이 바꾼 이름으로도 로그인(학원 이름 단계 통과), 없는 이름은 그대로 거절", async () => {
  const old = kv.get("acname:main"); kv.set("acname:main", "제이리영어");
  const [, d] = await call("/login", { academy: "제이리 영어", student: "없는학생" }); assert.notEqual(d.error, "academy");
  const [s2, d2] = await call("/login", { academy: "없는영어", student: "없는학생" }); assert.equal(s2, 401); assert.equal(d2.error, "academy");
  if (old == null) kv.delete("acname:main"); else kv.set("acname:main", old);
});

// ---------- KV 한도 초과 대비 ----------
await t("저장 한도 초과여도 강의는 열림 (캐시 저장 실패 무시)", async () => {
  const realPut = DATA.put; DATA.put = async k => { if (!String(k).startsWith("sess:")) throw new Error("429 limit"); return realPut(k); };
  try {
    const [s] = await call("/lesson", { lvl: 1, tone: "jon", unit: { name: "1과", grammar: "g", ex: ["Hi"] } }, tok);
    assert.equal(s, 200);
  } finally { DATA.put = realPut; }
});

// ---------- 백업·오류 기록 ----------
await t("매일 백업: 학생·학원 기록만 BACKUP에 저장 (캐시 제외)", async () => {
  const bk = new Map();
  DATA.list = async () => ({ keys: [...kv.keys()].map(name => ({ name })), list_complete: true });
  env.BACKUP = { get: async (k, t) => { const v = bk.get(k); return v == null ? null : (t === "json" ? JSON.parse(v) : v); }, put: async (k, v) => { bk.set(k, v); } };
  let waits = []; await w.scheduled({}, env, { waitUntil(p) { waits.push(p); } }); await Promise.all(waits);
  const latest = JSON.parse(bk.get("latest")); assert.ok(latest.n > 0);
  const snap = JSON.parse(bk.get("backup:" + latest.day));
  assert.ok(Object.keys(snap.data).some(k => k.startsWith("students")));
  assert.ok(!Object.keys(snap.data).some(k => /^(tts:|lesson:|sess:)/.test(k)));
});
await t("강의 끝 대화 연습: 엘리에게 다음 질문을 그대로 물으라고 알려 줌", async () => {
  await call("/chat", { lvl: 2, topic: "School", hist: [{ r: "Ellie", t: "May I borrow your pen?" }, { r: "Student", t: "Sure." }], practice: { q: "May I borrow your pen?", next: "Can I open the window?", n: 1, total: 3 } }, "MAINAC");
  const all = JSON.stringify(lastAI);
  assert.ok(all.includes("PRACTICE MODE") && all.includes("Can I open the window?"));
});

await t("학원 진도 단원에 교재 이름(book)이 저장됨", async () => {
  const [st, d] = await call("/curriculum", { units: [{ id: "a1", name: "1강 5형식", book: "구문독해 Part 1", ex: ["x"] }], current: "a1" }, "TCHFAKE1");
  assert.equal(st, 200);
  assert.equal(d.units[0].book, "구문독해 Part 1");
});

await t("예전 강의의 대화는 처음 열 때 한 번만 새 규칙으로 다시 씀", async () => {
  const unit = { name: "옛 단원", ex: ["May I ~?"], grammar: "수동태" };
  const key = "lesson:" + (await (async () => { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([2, { name: "옛 단원", ex: ["May I ~?"], words: [], text: "", grammar: "수동태", gex: "", func: "", book: "", story: "" }, 7, "jon"]))); return [...new Uint8Array(d)].slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join(""); })());
  await DATA.put(key, JSON.stringify({ v: 5, title: "옛", steps: [{ type: "intro", teach_ko: "안녕" }, { type: "dialogue", partner: "Jake", teach_ko: "옛 설명", lines: [{ who: "Ellie", en: "Phrenology?", ko: "골상학?" }] }] }));
  const [, a] = await call("/lesson", { lvl: 2, unit }, "MAINAC");
  const d = a.steps.find(x => x.type === "dialogue");
  assert.equal(d.lines.length, 8); assert.equal(a.dv, 2); assert.equal(d.teach_ko, "자, 대화 들어 보자.");
  const n = aiCalls; const [, b2] = await call("/lesson", { lvl: 2, unit }, "MAINAC");
  assert.equal(aiCalls, n); assert.equal(b2.dv, 2);
});

await t("선생님 이름 엘리→티아: 저장된 예전 강의도 보여 줄 때 Tia/티아로, 대화 말하는 사람 표시(who)는 내부 이름 Ellie 유지, 엘리 지시문도 Tia", async () => {
  const unit = { name: "티아 단원", ex: ["Can I ~?"] };
  const key = "lesson:" + (await (async () => { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([2, { name: "티아 단원", ex: ["Can I ~?"], words: [], text: "", grammar: "", gex: "", func: "", book: "", story: "" }, 7, "jon"]))); return [...new Uint8Array(d)].slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join(""); })());
  await DATA.put(key, JSON.stringify({ v: 5, dv: 2, rv: 2, title: "옛", steps: [{ type: "intro", say: "Hi! I'm Ellie.", teach_ko: "엘리 선생님이에요" }, { type: "dialogue", partner: "Jake", teach_ko: "엘리랑 들어요", lines: [{ who: "Ellie", en: "I'm Ellie.", ko: "난 엘리야" }, { who: "Jake", en: "Hi Ellie!", ko: "안녕" }] }] }));
  const [, a] = await call("/lesson", { lvl: 2, unit }, "MAINAC");
  const s = JSON.stringify(a); assert.ok(!/Ellie\./.test(s) && !s.includes("엘리"), s.slice(0, 300));
  const d = a.steps.find(x => x.type === "dialogue"); assert.equal(d.lines[0].who, "Ellie"); assert.equal(d.lines[0].en, "I'm Tia."); assert.equal(d.lines[1].en, "Hi Tia!");
  await call("/chat", { lvl: 2, topic: "food", hist: [{ r: "Ellie", t: "Hi!" }, { r: "Student", t: "Hello" }] }, tok);
  assert.match(lastAI.messages[0].content, /You are "Tia"/); assert.match(lastAI.messages[0].content, /Tia: Hi!/);
});

await t("예전 강의의 읽기 본문도 처음 열 때 한 번만 다시 씀", async () => {
  const unit = { name: "옛 읽기 단원", ex: ["It was only years later that ~."], grammar: "수동태" };
  const key = "lesson:" + (await (async () => { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([2, { name: "옛 읽기 단원", ex: ["It was only years later that ~."], words: [], text: "", grammar: "수동태", gex: "", func: "", book: "", story: "" }, 7, "jon"]))); return [...new Uint8Array(d)].slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join(""); })());
  await DATA.put(key, JSON.stringify({ v: 5, dv: 2, title: "옛", steps: [{ type: "intro", teach_ko: "안녕" }, { type: "reading", teach_ko: "옛", title_en: "Moreau", lines: [{ en: "Dr. Henri Moreau.", ko: "모로" }], qs: [] }] }));
  const [, a] = await call("/lesson", { lvl: 2, unit }, "MAINAC");
  const r = a.steps.find(x => x.type === "reading");
  assert.equal(r.lines.length, 10); assert.equal(r.title_en, "Gall"); assert.equal(a.rv, 2); assert.equal(r.qs[0].answer, 1);
  const n = aiCalls; await call("/lesson", { lvl: 2, unit }, "MAINAC"); assert.equal(aiCalls, n);
});

// ---------- 내신 말하기 수행평가 대비 ----------
await t("수행평가: 반에 주제·조건·질문 넣기 → 학생 화면에 보임 → 마지막 답에서 채점 기록 → 선생님이 반별로 봄", async () => {
  const [, L0] = await call("/students", null, "TCHFAKE1"); const me = L0.students.find(x => x.name === "테스트"), other = L0.students.find(x => x.name === "다른아이");
  const perf = [{ id: "p1", title: "내가 좋아하는 장소 소개", conds: "5문장 이상, 과거시제 1번 이상", qs: ["Where do you like to go?", "Why do you like it?", "", "What did you do there last weekend?"], due: kdayT }];
  const [s1, d1] = await call("/groups", { groups: [{ id: "g9", name: "중2 B반", members: [me.code], assign: [], perf }] }, "TCHFAKE1");
  assert.equal(s1, 200); assert.equal(d1.groups[0].perf[0].qs.length, 3); // 빈 질문은 걸러짐
  const [, m] = await call("/me", null, tok); assert.equal(m.perf.length, 1); assert.equal(m.perf[0].title, "내가 좋아하는 장소 소개"); assert.equal(m.perf[0].result, null);
  // 중간 질문: 고치지 않고 다음 질문을 그대로 묻게
  await call("/chat", { lvl: 2, topic: "x", practice: { q: "Where do you like to go?", next: "Why do you like it?" }, perf: { id: "p1", title: "내가 좋아하는 장소 소개", conds: "5문장 이상", answers: ["I like park."], last: false }, hist: [{ r: "Student", t: "I like park." }] }, tok);
  assert.match(lastAI.messages[0].content, /SCHOOL SPEAKING TEST PRACTICE/); assert.match(lastAI.messages[0].content, /Do NOT correct mistakes during the test/); assert.match(lastAI.messages[0].content, /ask EXACTLY this next question/);
  assert.equal((await call("/me", null, tok))[1].perf[0].result, null); // 아직 기록 없음
  const n0 = aiCalls;
  const [, a] = await call("/chat", { lvl: 2, topic: "x", practice: { q: "What did you do there?", next: "" }, perf: { id: "p1", title: "내가 좋아하는 장소 소개", conds: "5문장 이상", answers: ["I like park.", "It is quiet.", "I went there."], last: true }, hist: [{ r: "Student", t: "I went there." }] }, tok);
  assert.equal(aiCalls - n0, 1); // 채점도 같은 한 번의 호출
  assert.equal(a.rubric.content, 4); assert.equal(a.rubric.fluency, 5); assert.equal(a.rubric.fixes[0].better, "I went to the park."); // 점수는 1~5로 맞춤
  const [, m2] = await call("/me", null, tok); assert.equal(m2.perf[0].result.c, 4); assert.equal(m2.perf[0].result.a, 3); assert.equal(m2.perf[0].result.f, 5); assert.match(m2.perf[0].result.cm, /과거시제/);
  const [, G] = await call("/groups", null, "TCHFAKE1"); assert.equal(G.pstatus.g9.p1[me.code].c, 4); assert.ok(!G.pstatus.g9.p1[other.code]);
  assert.equal((await call("/groups", { groups: [] }, tok))[0], 403);
  await call("/groups", { groups: [] }, "TCHFAKE1");
});

// ---------- 연습 서버 same-origin GET / 학원 이름 바꾸기 ----------
await t("연습 서버(STAGING)만 Origin 없는 same-origin 요청 허용, 실제 서버는 그대로 403", async () => {
  const g = (e, hdr) => w.fetch(new Request("https://x/curriculum", { headers: { "X-Access-Code": "MAINAC", ...hdr } }), e, { waitUntil() {} });
  assert.equal((await g({ ...env, STAGING: "1" }, { "Sec-Fetch-Site": "same-origin" })).status, 200);
  assert.equal((await g({ ...env, STAGING: "1" }, { "Sec-Fetch-Site": "cross-site" })).status, 403);
  assert.equal((await g({ ...env, STAGING: "1" }, {})).status, 403);
  assert.equal((await g(prodEnv, { "Sec-Fetch-Site": "same-origin" })).status, 403);
  assert.equal((await g({ ...env, STAGING: "1" }, { "Sec-Fetch-Site": "same-origin", Origin: "https://evil.example" })).status, 403);
});

await t("선생님이 학원 이름을 직접 바꿈: 학생 화면(/me)에 반영, 같은 이름 다른 학원·빈 이름은 거절, 학생은 못 바꿈", async () => {
  await call("/admin", { add: { consReq: false, name: "다른학원", lvl: 2 } }, "ADM1");
  const [s0, d0] = await call("/students", { academyName: "  가산 타이거영어 " }, "JLEET"); assert.equal(s0, 200); assert.equal(d0.name, "가산 타이거영어");
  const [, L] = await call("/students", null, "JLEET"); assert.equal(L.academy.name, "가산 타이거영어");
  assert.equal((await call("/students", { academyName: "다른 학원" }, "JLEET"))[0], 400);
  assert.equal((await call("/students", { academyName: "   " }, "JLEET"))[0], 400);
  assert.equal((await call("/students", { academyName: "x" }, "MAINAC"))[0], 403);
  const [, lg] = await call("/login", { academy: "JLEE", student: "김철수", pin: "abcd" }); const [, me] = await call("/me", null, lg.token); assert.equal(me.academy, "가산 타이거영어");
  assert.equal((await call("/students", { academyName: "x" }, lg.token))[0], 403);
  assert.equal((await call("/students", { academyName: "테스트 영어" }, "TCHFAKE1"))[0], 200); assert.equal((await call("/students", null, "TCHFAKE1"))[1].academy.name, "테스트 영어");
});

// ---------- 연습 서버 샘플 데이터 ----------
await t("샘플 데이터: 연습 서버에서만, 선생님만. 학생 6명·반·과제·수행평가·어제 기록, 다시 눌러도 샘플만 새로 만듦", async () => {
  const stg = { ...env, STAGING: "1" };
  const cs = async (p, body, code, e) => { const r = await w.fetch(new Request("https://x" + p, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", origin: "https://tiger.jleemedia.co.kr", "X-Access-Code": code }, body: body ? JSON.stringify(body) : undefined }), e, { waitUntil() {} }); return [r.status, await r.json().catch(() => null)]; };
  const before = Object.keys(JSON.parse(await DATA.get("students") || "{}")).length;
  assert.equal((await cs("/sample", {}, "TCHFAKE1", prodEnv))[0], 403); // 실제 서버: 막힘
  assert.equal(Object.keys(JSON.parse(await DATA.get("students") || "{}")).length, before); // 아무것도 안 만들어짐
  assert.equal((await cs("/sample", {}, "MAINAC", stg))[0], 403); // 학생·공용 코드는 못 함
  const [s1, d1] = await cs("/sample", {}, "TCHFAKE1", stg); assert.equal(s1, 200); assert.equal(d1.students, 6);
  const [, L] = await cs("/students", null, "TCHFAKE1", stg); const sm = L.students.filter(x => x.sample); assert.equal(sm.length, 6); assert.equal(L.students.length, before + 6);
  const [, G] = await cs("/groups", null, "TCHFAKE1", stg); const g = G.groups.find(x => x.id === "gsample"); assert.equal(g.members.length, 6); assert.equal(g.assign.length, 1); assert.equal(g.perf.length, 1);
  assert.equal(G.pstatus.gsample.sp1[sm.find(x => x.name.startsWith("김가온")).code].c, 4);
  const st = G.status.gsample.asample, state = n => st[sm.find(x => x.name.startsWith(n)).code].state;
  assert.equal(state("김가온"), "done"); assert.equal(state("최하준"), "none"); assert.equal(state("이서윤"), "doing");
  const yest = new Date(Date.now() + 9 * 3600e3 - 864e5).toISOString().slice(0, 10);
  assert.ok(sm.find(x => x.name.startsWith("김가온")).stats.days.includes(yest)); assert.ok(!(sm.find(x => x.name.startsWith("박도윤")).stats.days.includes(yest)));
  const [, o] = await cs("/students", { share: { code: sm.find(x => x.name.startsWith("김가온")).code, week: kdayT } }, "TCHFAKE1", stg); assert.ok(o.share.tok); // 학부모 리포트 링크 만들어짐
  await cs("/sample", {}, "TCHFAKE1", stg); const [, L2] = await cs("/students", null, "TCHFAKE1", stg); assert.equal(L2.students.filter(x => x.sample).length, 6); assert.equal(L2.students.length, before + 6); // 중복 없음
  assert.equal((await cs("/groups", null, "TCHFAKE1", stg))[1].groups.filter(x => x.id === "gsample").length, 1);
});

await t("학원 이름을 바꿔도 예전 이름으로 로그인됨(최대 5개), 다른 학원의 지금 이름과 겹치면 그쪽이 우선", async () => {
  const [, a0] = await call("/admin", { add: { consReq: false, name: "옛이름학원", lvl: 2 } }, "ADM1"); const A = a0.academies.find(x => x.name === "옛이름학원"); const T = A.teacher;
  await call("/students", { add: { name: "소라", lvl: 2 } }, T);
  assert.equal((await call("/students", { academyName: "새이름학원" }, T))[0], 200);
  const [, g] = await call("/login", { academy: "옛 이름 학원", student: "소라" }); assert.equal(g.need, "set"); // 예전 이름
  assert.equal((await call("/login", { academy: "새이름학원", student: "소라" }))[1].need, "set"); // 새 이름
  assert.equal((await call("/login", { academy: "전혀없는학원", student: "소라" }))[0], 401);
  // 다른 학원이 예전 이름을 지금 이름으로 쓰면 그 학원이 우선(소라는 거기 없으니 학생 오류)
  const [, b0] = await call("/admin", { add: { consReq: false, name: "옛이름학원", lvl: 2 } }, "ADM1"); assert.ok(b0.academies.filter(x => x.name === "옛이름학원").length === 1);
  const [s2, d2] = await call("/login", { academy: "옛이름학원", student: "소라" }); assert.equal(s2, 401); assert.ok(!d2.need);
  // 예전 이름이 6개 넘게 쌓이면 오래된 것부터 잊음
  for (const n of ["이름1", "이름2", "이름3", "이름4", "이름5", "이름6"]) await call("/students", { academyName: n }, T);
  assert.equal((await call("/login", { academy: "새이름학원", student: "소라" }))[0], 401); // 6번 바꾸면 가장 오래된 이름은 잊음
  assert.equal((await call("/login", { academy: "이름1", student: "소라" }))[1].need, "set");
  assert.equal((await call("/login", { academy: "이름6", student: "소라" }))[1].need, "set");
});

await t("별칭 경로: /report-data·/admin-data 도 예전 /report·/admin 처럼 동작(연습 서버에서 정적 파일과 겹치지 않게)", async () => {
  const [, L0] = await call("/students", null, "TCHFAKE1"); const me = L0.students.find(x => x.name === "테스트");
  const [, o] = await call("/students", { share: { code: me.code, week: kdayT } }, "TCHFAKE1");
  const get = async (p, code) => { const r = await w.fetch(new Request("https://x" + p, { headers: { origin: "https://tiger.jleemedia.co.kr", ...(code ? { "X-Access-Code": code } : {}) } }), env, { waitUntil() {} }); return [r.status, await r.json().catch(() => null)]; };
  const a = await get("/report?t=" + o.share.tok), b2 = await get("/report-data?t=" + o.share.tok);
  assert.equal(b2[0], 200); assert.equal(b2[1].name, a[1].name); assert.ok(!JSON.stringify(b2[1]).includes("code"));
  assert.equal((await get("/report-data?t=" + "0".repeat(48)))[0], 404); // 틀린 토큰은 그대로 404
  const ad = await get("/admin", "ADM1"), ad2 = await get("/admin-data", "ADM1"); assert.equal(ad2[0], 200); assert.equal(ad2[1].academies.length, ad[1].academies.length);
  assert.equal((await get("/admin-data", "TCHFAKE1"))[0] >= 400, true); // 운영자 코드 아니면 막힘
  assert.equal((await get("/admin-data"))[0] >= 400, true);
});

await t("학생 명단 한 번에 등록: 같은 이름 건너뛰고, 코드는 서로 다르고, 학년 인식", async () => {
  await call("/students", { add: { name: "일괄기존", lvl: 2 } }, "JLEET");
  const [st, a] = await call("/students", { addMany: [{ name: "일괄가", lvl: 2 }, { name: "일괄 나", lvl: 9 }, { name: "일괄기존" }, { name: "일괄가" }, { name: "" }], lvl: 1 }, "JLEET"); // 학년이 이상하거나 없는 줄은 기본 학년(lvl)
  assert.equal(st, 200); assert.equal(a.bulk.added.length, 2); assert.equal(a.bulk.skipped.length, 2);
  assert.equal(new Set(a.bulk.added.map(x => x.code)).size, 2);
  assert.equal(a.bulk.added.find(x => x.name === "일괄가").lvl, 2); assert.equal(a.bulk.added.find(x => x.name === "일괄 나").lvl, 1);
  const [, l] = await call("/students", null, "JLEET"); assert.equal(l.students.filter(x => /^일괄/.test(x.name)).length, 3);
  const [s2] = await call("/students", { addMany: [{ name: "학생용" }] }, "MAINAC"); assert.equal(s2, 403);
});

await t("서버 오류는 기록되고 /health 에 개수로 나옴", async () => {
  const waits = []; const ctx = { waitUntil(p) { waits.push(p); } };
  const realGet = DATA.get; DATA.get = async (k, ty) => { if (k === "boom") throw new Error("x"); return realGet(k, ty); };
  const r = await w.fetch(new Request("https://x/students", { headers: { origin: "https://tiger.jleemedia.co.kr", "X-Access-Code": "JLEET" } }), { ...env, DATA: { ...DATA, get: async () => { throw new Error("db down"); } } }, ctx);
  await Promise.all(waits); DATA.get = realGet;
  assert.ok(r.status >= 400);
  const pub = await (await w.fetch(new Request("https://x/health"), env, { waitUntil() {} })).json();
  assert.equal(pub.kv, "ok"); assert.equal(pub.errors, undefined); assert.equal(pub.lastBackup, undefined); assert.equal(pub.bindings, undefined); // 공개 응답엔 자세한 내용 없음
  const h = await (await w.fetch(new Request("https://x/health", { headers: { "X-Access-Code": "ADM1" } }), env, { waitUntil() {} })).json();
  assert.ok(h.errors && typeof h.errors.hour === "number");
});

await t("자유 대화 하루 10분: 쓴 시간이 쌓이고, 다 쓰면 자유 대화만 막힘(강의 질문·연습은 계속), 남은 시간을 알려 줌", async () => {
  const [s1, d1] = await call("/chat", { lvl: 2, topic: "food", hist: [{ r: "Student", t: "I like pizza very much." }] }, tok);
  assert.equal(s1, 200); assert.ok(typeof d1.freeLeft === "number" && d1.freeLeft < 600 && d1.freeLeft > 500, String(d1.freeLeft));
  const k = [...kv.keys()].find(x => x.startsWith("stats:") && JSON.parse(kv.get(x)).today?.fs > 0); assert.ok(k);
  const st = JSON.parse(kv.get(k)); st.today.fs = 600; kv.set(k, JSON.stringify(st));
  const [s2, d2] = await call("/chat", { lvl: 2, tone: "ban", topic: "food", hist: [{ r: "Student", t: "Hi" }] }, tok);
  assert.equal(s2, 429); assert.equal(d2.free, true); assert.match(d2.detail, /10분/);
  const [s3] = await call("/chat", { lvl: 2, topic: "food", lesson: { step: 1 }, hist: [{ r: "Student", t: "Hi" }] }, tok); assert.equal(s3, 200); // 강의 중 질문은 계속
  const [s4] = await call("/chat", { lvl: 2, topic: "food", hist: [{ r: "Student", t: "Hi" }] }, "TCHFAKE1"); assert.equal(s4, 200); // 선생님은 한도 없음
  st.today.fs = 0; kv.set(k, JSON.stringify(st));
});

await t("학생 관리: 출석(자동 지각 판단)·숙제·수강료 납부 기록·등록 정보·퇴원(로그인 막힘)·학생 등원 코드", async () => {
  const [, l0] = await call("/students", null, "TCHFAKE1"); const me = l0.students.find(x => x.name === "테스트");
  // 반 시간표: 매일 00:00 시작, 지각 기준 0분 → 지금 시각이면 지각(00:00이 아니면)
  const [, g0] = await call("/groups", null, "TCHFAKE1"); const gs = (g0.groups || []).map(g => ({ ...g }));
  gs.push({ id: "gatt", name: "출석반", members: [me.code], assign: [], sched: { days: [0, 1, 2, 3, 4, 5, 6], start: "00:00", grace: 0 } });
  assert.equal((await call("/groups", { groups: gs }, "TCHFAKE1"))[0], 200);
  const [s1, d1] = await call("/mgmt", { att: { code: me.code, st: "auto" } }, "TCHFAKE1"); assert.equal(s1, 200); assert.ok(/^\d\d:\d\d$/.test(d1.rec.in));
  assert.equal(d1.rec.st, d1.rec.in === "00:00" ? "ok" : "late");
  assert.equal((await call("/mgmt", { att: { code: me.code, hw: 1 } }, "TCHFAKE1"))[1].rec.hw, 1);
  assert.equal((await call("/mgmt", { att: { code: me.code, hs: " 95 " } }, "TCHFAKE1"))[1].rec.hs, "95"); assert.equal((await call("/mgmt", { att: { code: me.code, hs: "" } }, "TCHFAKE1"))[1].rec.hs, undefined);
  assert.equal((await call("/mgmt", { att: { code: me.code, st: "absent" } }, "TCHFAKE1"))[1].rec.in, undefined);
  assert.equal((await call("/mgmt", { att: { code: me.code, st: "bogus" } }, "TCHFAKE1"))[0], 400);
  assert.equal((await call("/mgmt", { info: { code: me.code, reg: "2026-03-02", fee: 250000 } }, "TCHFAKE1"))[1].student.fee, 250000);
  const [, p1] = await call("/mgmt", { pay: { code: me.code, month: "2026-12", paid: true } }, "TCHFAKE1"); assert.equal(p1.student.pay["2026-12"].amt, 250000);
  assert.equal((await call("/mgmt", { att: { code: me.code, st: "ok" } }, tok))[0], 403); // 학생은 못 바꿈
  const [gs1, m1] = await call("/mgmt?month=" + new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7), null, "TCHFAKE1"); assert.equal(gs1, 200);
  const r = m1.students.find(x => x.code === me.code); assert.equal(r.reg, "2026-03-02"); assert.ok(Object.keys(r.att).length === 1); assert.deepEqual(r.grp.includes("출석반"), true); assert.ok(/^\d{4}$/.test(m1.dayCode));
  // 학생 등원 체크: 틀린 코드 → 400, 맞는 코드 → 기록
  await call("/mgmt", { att: { code: me.code, st: "" } }, "TCHFAKE1");
  assert.equal((await call("/checkin", { pin: m1.dayCode === "0000" ? "0001" : "0000" }, tok))[0], 400);
  const [c2, d2] = await call("/checkin", { pin: m1.dayCode }, tok); assert.equal(c2, 200); assert.equal(d2.rec.by, "s"); assert.ok(d2.rec.in);
  // 퇴원 → 로그인·세션 막힘, 재등록 → 다시 됨
  await call("/mgmt", { leave: { code: me.code, left: true } }, "TCHFAKE1");
  assert.equal((await call("/me", null, tok))[0], 401);
  assert.equal((await call("/login", { academy: "테스트", student: "테스트", pin: "0000" }))[0], 403);
  await call("/mgmt", { leave: { code: me.code, left: false } }, "TCHFAKE1");
  assert.equal((await call("/me", null, tok))[0], 200);
  await call("/groups", { groups: g0.groups || [] }, "TCHFAKE1");
});

await t("보안: 운영자가 학원 화면을 대신 열면 기록이 남고, 다른 사람은 대신 열 수 없음, 로그인 실패가 많으면 잠시 막힘, 응답에 보안 헤더", async () => {
  const [, a0] = await call("/admin", null, "ADM1"); const A = a0.academies.find(x => x.id !== "main");
  const r1 = await w.fetch(new Request("https://x/students", { headers: { origin: "https://tiger.jleemedia.co.kr", "X-Access-Code": "ADM1", "X-Act-As": A.id } }), env, { waitUntil(p) { pend.push(p) } }); await Promise.all(pend.splice(0));
  assert.equal(r1.status, 200); assert.equal(r1.headers.get("x-content-type-options"), "nosniff"); assert.equal(r1.headers.get("cache-control"), "no-store");
  const [aus, au] = await call("/admin?audit=1", null, "ADM1"); assert.ok(au.audit.some(x => x.aid === A.id && x.path === "/students"));
  const r2 = await w.fetch(new Request("https://x/students", { headers: { origin: "https://tiger.jleemedia.co.kr", "X-Access-Code": "TCHFAKE1", "X-Act-As": A.id } }), env, { waitUntil() {} });
  const d2 = await r2.json(); assert.equal(d2.academy.main, true); // 선생님 코드는 X-Act-As를 무시 (자기 학원만)
  const ip = { origin: "https://tiger.jleemedia.co.kr", "content-type": "application/json", "CF-Connecting-IP": "9.9.9.9" };
  for (let i = 0; i < 60; i++) { await w.fetch(new Request("https://x/login", { method: "POST", headers: ip, body: JSON.stringify({ academy: "없는학원" + i, student: "a" }) }), env, { waitUntil(p) { pend.push(p) } }); await Promise.all(pend.splice(0)); }
  const r3 = await w.fetch(new Request("https://x/login", { method: "POST", headers: ip, body: JSON.stringify({ academy: "테스트", student: "테스트", pin: "0000" }) }), env, { waitUntil() {} });
  assert.equal(r3.status, 429);
  const r4 = await w.fetch(new Request("https://x/login", { method: "POST", headers: { ...ip, "CF-Connecting-IP": "8.8.8.8" }, body: JSON.stringify({ academy: "테스트", student: "테스트", pin: "0000" }) }), env, { waitUntil() {} });
  assert.equal(r4.status, 200);
});

await t("베타 체험: 체험 아이디가 오래 유지되고 상한은 하루 기준, 의견 보내기(학생·체험)는 운영자 화면에서 모아 봄", async () => {
  const benv = { ...env, BETA: "1" };
  const st = await w.fetch(new Request("https://x/trial/start", { method: "POST", headers: { origin: "https://tiger.jleemedia.co.kr", "content-type": "application/json" }, body: "{}" }), benv, { waitUntil(p) { pend.push(p) } }); await Promise.all(pend.splice(0));
  const { token } = await st.json(); assert.ok(/^D/.test(token)); const doc = JSON.parse(kv.get("demo:" + token)); assert.equal(doc.beta, true);
  const fb = await w.fetch(new Request("https://x/feedback", { method: "POST", headers: { origin: "https://tiger.jleemedia.co.kr", "content-type": "application/json", "X-Access-Code": token }, body: JSON.stringify({ stars: 5, text: "티아 재밌어요", where: "lesson" }) }), benv, { waitUntil() {} });
  assert.equal(fb.status, 200);
  assert.equal((await call("/feedback", { stars: 4, text: "좋아요" }, tok))[0], 200);
  assert.equal((await call("/feedback", {}, tok))[0], 400);
  const [s1, d1] = await call("/admin?fb=1", null, "ADM1"); assert.equal(s1, 200);
  assert.ok(d1.feedback.some(x => x.text === "티아 재밌어요" && x.name === "체험") && d1.feedback.some(x => x.text === "좋아요"));
  assert.ok(!JSON.stringify(d1.feedback).includes("테스트\""), "학생 이름은 저장 안 함");
});

await t("AI·음성 업체가 바쁘면(429·529) 잠깐 쉬고 다시 시도, 바쁨 횟수는 /health 에 나옴", async () => {
  globalThis.__UP_DELAY = 1; const real = globalThis.fetch; let n = 0;
  globalThis.fetch = async (u, o) => { n++; if (n <= 2) return new Response("{}", { status: n === 1 ? 429 : 529 }); return real(u, o); };
  const [s] = await call("/chat", { lvl: 2, topic: "food", hist: [{ r: "Student", t: "Hi" }] }, tok);
  assert.equal(s, 200); assert.equal(n, 3);
  n = -100; const [s2] = await call("/chat", { lvl: 2, topic: "food", hist: [{ r: "Student", t: "Hi" }] }, tok); // 계속 바쁘면 3번 시도 후 포기
  assert.equal(s2, 502);
  globalThis.fetch = real;
  const h = await (await w.fetch(new Request("https://x/health", { headers: { "X-Access-Code": "ADM1" } }), env, { waitUntil() {} })).json();
  assert.ok(h.busy && h.busy.day >= 2, JSON.stringify(h.busy));
});

await t("음성 업체가 계속 바쁘면 한 문장·받아쓰기에 3번까지만 부름, 다른 오류면 다른 모델로 한 번씩만 더", async () => {
  globalThis.__UP_DELAY = 1; const real = globalThis.fetch; let n = 0, st = 429;
  globalThis.fetch = async () => { n++; return new Response("{}", { status: st }); };
  const count = async f => { n = 0; const s = await f(); return [s, n]; };
  const say = b => async () => (await call("/tts", b, tok))[0];
  const hear = async () => (await w.fetch(new Request("https://x/stt", { method: "POST", headers: { origin: "https://tiger.jleemedia.co.kr", "content-type": "audio/webm", "X-Access-Code": tok }, body: "abc" }), env, { waitUntil() {} })).status;
  try {
    for (st of [429, 503, 529]) {
      assert.deepEqual(await count(say({ text: "Busy test one." })), [502, 3]);
      assert.deepEqual(await count(say({ text: "Busy test two.", fast: true })), [502, 3]);
      assert.deepEqual(await count(say({ text: "바쁠 때 한국어 설명이에요", lang: "ko" })), [502, 3]);
      assert.deepEqual(await count(hear), [502, 3]);
    }
    st = 500;
    assert.deepEqual(await count(say({ text: "Error test.", fast: true })), [502, 5]);
    assert.deepEqual(await count(say({ text: "오류일 때 한국어 설명이에요", lang: "ko" })), [502, 5]);
    assert.deepEqual(await count(hear), [502, 4]);
    // 첫 모델만 안 되면(400) 다른 모델 목소리로 이어짐
    globalThis.fetch = async (u, o) => JSON.parse(o.body).model_id === "eleven_v3" ? new Response(new Uint8Array([1, 2])) : new Response("{}", { status: 400 });
    assert.equal(await say({ text: "Fallback model test." })(), 200);
  } finally { globalThis.fetch = real; }
});

await t("빠른 대화: 첫 문장·나머지 목소리와 답 전체를 한 줄씩 보내고, 위험 발언 알림도 그대로", async () => {
  const real = globalThis.fetch; const said = [];
  const mk = o => { const j = JSON.stringify(o); const ev = []; for (let i = 0; i < j.length; i += 7) ev.push("data: " + JSON.stringify({ type: "content_block_delta", delta: { type: "input_json_delta", partial_json: j.slice(i, i + 7) } }) + "\n\n"); return new Response(ev.join("")); };
  let o = { voice: "[excited] Wow, that is \"so\" cool! What did you do there?", fix: { better: "I went.", why: "과거" }, cheer: "좋아", flag: "" };
  globalThis.fetch = async (u, q) => { const b = JSON.parse(q.body); if (/elevenlabs/.test(u)) { said.push(b.text); return new Response(new Uint8Array([1, 2, 3])); } assert.equal(b.stream, true); return o ? mk(o) : new Response("data: {\"type\":\"error\"}\n\n"); };
  const go = async sp => { const r = await w.fetch(new Request("https://x/chat", { method: "POST", headers: { "content-type": "application/json", origin: "https://tiger.jleemedia.co.kr", "X-Access-Code": tok }, body: JSON.stringify({ stream: true, speak: sp, lvl: 2, topic: "food", hist: [{ r: "Student", t: "I go there" }] }) }), env, { waitUntil(p) { pend.push(Promise.resolve(p).catch(() => {})); } });
    const L = (await r.text()).trim().split("\n").map(x => JSON.parse(x)); await Promise.all(pend.splice(0)); return [r, L]; };
  let [r, L] = await go(true); assert.match(r.headers.get("content-type"), /ndjson/);
  assert.equal(L.find(x => x.done).done.fix.better, "I went."); assert.deepEqual([...said].sort(), ["What did you do there?", 'Wow, that is "so" cool!']); // 두 문장은 동시에 만들어 부르는 순서가 바뀔 수 있음
  assert.equal(L.find(x => x.part === 0).audio, "AQID"); assert.equal(L.find(x => x.part === 1).text, "What did you do there?");
  said.length = 0; [r, L] = await go(false); assert.equal(said.length, 0); assert.ok(L.find(x => x.done));
  o = { voice: "말해 줘서 고마워.", flag: "safety", risk: "high", alert_ko: "비밀" }; [r, L] = await go(false); const d = L.find(x => x.done).done; assert.equal(d.flag, "safety"); assert.ok(!("alert_ko" in d));
  o = null; [r, L] = await go(true); assert.ok(L.find(x => x.error));
  globalThis.fetch = real;
});

await t("보호자 동의: 켜면 확인한 학생만 로그인·이용, 이미 들어온 학생도 막힘, 끄면 그대로", async () => {
  const [, a] = await call("/admin", { add: { name: "동의학원" } }, "ADM1"); const A = Object.values(JSON.parse(kv.get("academies"))).find(x => x.name === "동의학원"); assert.equal(A.consReq, true);
  await call("/students", { addMany: [{ name: "가나", lvl: 2 }, { name: "다라", lvl: 1 }] }, A.teacher);
  let [, d] = await call("/students", null, A.teacher); assert.equal(d.consReq, true); const c = d.students.find(x => x.name === "가나").code;
  const L = b => call("/login", { academy: A.access, student: "가나", ...b });
  let [s, r] = await L({ newPin: "1234" }); assert.equal(s, 403); assert.equal(r.error, "consent");
  assert.equal((await call("/students", { consent: { codes: [c], on: true } }, A.access))[0], 403); // 학생 공용 코드로는 못 바꿈
  await call("/students", { consent: { codes: [c, "없음"], on: true } }, A.teacher);
  [s, r] = await L({ newPin: "1234" }); assert.equal(s, 200); assert.equal((await call("/me", null, r.token))[0], 200);
  await call("/students", { consent: { codes: [c], on: false } }, A.teacher); assert.equal((await call("/me", null, r.token))[0], 401);
  await call("/students", { consReq: false }, A.teacher); assert.equal((await call("/me", null, r.token))[0], 200);
  [, d] = await call("/students", null, "MAINT").catch(() => [0, {}]); assert.ok(!d || !d.consReq); // 기본 학원은 꺼진 채 시작
});

await t("받아쓰기 위스퍼: 켜면 ElevenLabs를 부르지 않음(실패해도), 다른 언어로 들으면 영어로 다시", async () => {
  const real = globalThis.fetch; let ext = 0; globalThis.fetch = async () => { ext++; return new Response("{}"); }; const opts = [];
  const e2 = { ...env, STAGING: "", STT_ENGINE: "whisper", AI: { run: async (m, o) => { opts.push(o); return o.language ? { text: " I am  hungry. " } : { text: "x", transcription_info: { language: "ja" } }; } } };
  const go = async e => { const r = await w.fetch(new Request("https://x/stt?engine=eleven", { method: "POST", headers: { origin: "https://tiger.jleemedia.co.kr", "content-type": "audio/mp4", "X-Access-Code": tok }, body: "abc" }), e, { waitUntil() {} }); return [r.status, await r.json()]; };
  let [s, d] = await go(e2); assert.equal(s, 200); assert.equal(d.text, "I am hungry."); assert.equal(opts[0].audio, "YWJj"); assert.equal(opts.length, 2);
  e2.AI = { run: async () => { throw new Error("busy"); } }; [s, d] = await go(e2); assert.equal(s, 502); assert.ok(!d.detail); assert.equal(ext, 0);
  globalThis.fetch = real;
});

await t("목소리 비교는 연습 서버에서만, 정해진 문장·목소리만", async () => {
  let n = 0; const AI = { run: async () => { n++; return new Response("m".repeat(900)); } };
  const go = async (q, e) => (await w.fetch(new Request("https://x/voice-sample?" + q, { headers: { origin: "https://tiger.jleemedia.co.kr", "X-Access-Code": "x" } }), { ...env, AI, ...e }, { waitUntil() {} })).status;
  assert.equal(await go("v=luna&s=0", { STAGING: "1" }), 200); assert.equal(await go("v=luna&s=0", { STAGING: "1" }), 200); assert.equal(n, 1);
  assert.equal(await go("v=zeus&s=0", { STAGING: "1" }), 400); assert.equal(await go("v=luna&s=9", { STAGING: "1" }), 400);
  assert.notEqual(await go("v=luna&s=1", { STAGING: "" }), 200); assert.equal(n, 1);
});

await t("예비 목소리(오로라): 바쁘거나 늦으면 바로 대신, 한국어는 제외, 끄면 예전대로, 한 답은 한 목소리", async () => {
  const real = globalThis.fetch; let st = 429, delay = 0, up = 0; const ai = [];
  globalThis.fetch = async (u, o) => { up++; if (delay) await new Promise(k => setTimeout(k, delay)); return st === 200 ? new Response("e".repeat(300)) : new Response("{}", { status: st }); };
  const AI = { run: async (m, o) => { ai.push(o.speaker); return new Response("a".repeat(400)); } };
  const go = async (b, e = {}) => { const r = await w.fetch(new Request("https://x/tts", { method: "POST", headers: { origin: "https://tiger.jleemedia.co.kr", "content-type": "application/json", "X-Access-Code": tok }, body: JSON.stringify(b) }), { ...env, STAGING: "", AI, ...e }, { waitUntil() {} }); return [r.status, r.headers.get("x-tts"), (await r.text()).length]; };
  const now = Date.now; let skip = 0; Date.now = () => now() + skip; const rest = () => { skip += 31000; };
  try {
    assert.deepEqual(await go({ text: "Aurora one, please.", fast: true }), [200, "aurora", 400]); assert.equal(up, 1); assert.deepEqual(ai, ["aurora"]); // 바쁨 → 재시도 없이 바로
    up = 0; assert.equal((await go({ text: "Aurora two, please.", fast: true }))[1], "aurora"); assert.equal(up, 0); // 쉬는 동안은 바로 예비로
    rest(); st = 200; assert.deepEqual(await go({ text: "Tia is back now.", fast: true }), [200, null, 300]);
    globalThis.__AURA_WAIT = 20; delay = 120; assert.equal((await go({ text: "Slow one here.", fast: true }))[1], "aurora"); // 늦음
    rest(); assert.equal((await go({ text: "Slow friend here.", fast: true, voice: "pNInz6obpgDQGcFmaJgB" }))[1], "aurora"); assert.equal(ai.at(-1), "apollo");
    rest(); assert.deepEqual(await go({ text: "Slow and backup broken.", fast: true }, { AI: { run: async () => { throw new Error("x"); } } }), [200, null, 300]); // 예비도 안 되면 늦게라도 티아
    rest(); delay = 0; st = 429; ai.length = 0; globalThis.__UP_DELAY = 1;
    assert.equal((await go({ text: "예비 목소리는 한국어를 못 읽어요", lang: "ko" }))[0], 502); assert.equal((await go({ text: "Backup is off.", fast: true }, { BACKUP_VOICE: "0" }))[0], 502); assert.equal(ai.length, 0);
  } finally { globalThis.fetch = real; Date.now = now; delete globalThis.__AURA_WAIT; }
});

await t("예비 목소리: 첫 문장이 오로라였으면 나머지 문장도 오로라", async () => {
  const real = globalThis.fetch; let n = 0; globalThis.__AURA_WAIT = 30; const now = Date.now; Date.now = () => now() + 200000;
  const J = JSON.stringify({ voice: "That sounds really great! What did you eat there with your family?", cheer: "좋아요" });
  globalThis.fetch = async (u, o) => { if (!/elevenlabs/.test(u)) return new Response("data: " + JSON.stringify({ type: "content_block_delta", delta: { type: "input_json_delta", partial_json: J } }) + "\n\n");
    const mine = JSON.parse(o.body).text; if (/great/.test(mine)) await new Promise(k => setTimeout(k, 200)); return new Response("e".repeat(300)); };
  try {
    const said = []; const AI = { run: async (m, o) => { said.push(o.text); return new Response("a".repeat(400)); } };
    const r = await w.fetch(new Request("https://x/chat", { method: "POST", headers: { origin: "https://tiger.jleemedia.co.kr", "content-type": "application/json", "X-Access-Code": tok }, body: JSON.stringify({ stream: true, speak: true, lvl: 2, text: "I went out.", hist: [] }) }), { ...env, STAGING: "", AI }, { waitUntil() {} });
    const parts = (await r.text()).trim().split("\n").map(x => JSON.parse(x)).filter(x => "part" in x);
    assert.equal(parts.length, 2); for (const p of parts) assert.equal(atob(p.audio)[0], "a"); assert.equal(said.length, 2);
  } finally { globalThis.fetch = real; Date.now = now; delete globalThis.__AURA_WAIT; }
});

await t("퇴원 90일 지난 학생만 새벽에 자동 삭제(기록까지), 89일·재등록·다니는 학생은 그대로", async () => {
  await call("/admin", { add: { consReq: false, name: "퇴원학원" } }, "ADM1"); const [aid, A] = Object.entries(JSON.parse(kv.get("academies"))).find(([, x]) => x.name === "퇴원학원");
  await call("/students", { addMany: ["구십", "팔구", "다시", "재학"].map(name => ({ name, lvl: 2 })) }, A.teacher);
  const k = "students:" + aid, st = JSON.parse(kv.get(k)), code = n => Object.keys(st).find(c => st[c].name === n), D = 864e5;
  st[code("구십")].left = Date.now() - 90 * D - 1000; st[code("팔구")].left = Date.now() - 89 * D; st[code("다시")].left = Date.now() - 200 * D; kv.set(k, JSON.stringify(st));
  await call("/mgmt", { leave: { code: code("다시"), left: false } }, A.teacher);
  for (const n of ["구십", "팔구", "다시"]) { kv.set("stats:" + code(n), "{}"); kv.set(`att:${aid}:${code(n)}:2026-01`, "{}"); }
  const mainBefore = kv.get("students"), W = []; await w.scheduled({}, env, { waitUntil(p) { W.push(p); } }); await Promise.all(W);
  assert.deepEqual(Object.values(JSON.parse(kv.get(k))).map(x => x.name).sort(), ["다시", "재학", "팔구"]);
  assert.ok(!kv.has("stats:" + code("구십")) && !kv.has(`att:${aid}:${code("구십")}:2026-01`)); assert.ok(kv.has("stats:" + code("팔구")) && kv.has(`att:${aid}:${code("다시")}:2026-01`));
  assert.ok(!(code("구십") in JSON.parse(kv.get("scodes")))); assert.ok(JSON.parse(kv.get("gonecodes"))[code("구십")]); assert.equal(kv.get("students"), mainBefore);
});

console.log(`\n${passed}개 통과${process.exitCode ? " (실패 있음)" : ""}`);
