// 티아 API 서버 (Cloudflare Worker)
// - POST /chat : 학생 대화 → Claude가 답변·번역·교정·감정 태그를 JSON으로
// - POST /tts  : 영어 문장 → ElevenLabs 감정 음성(mp3)
// - GET  /curriculum : 학원 교과과정 (학생·선생님 코드)
// - POST /curriculum : 교과과정 저장 (선생님 코드)
// - GET/POST /students : 학생 코드 발급·기록 (선생님)   GET /me : 코드 주인 확인
// - POST /lesson · /check : 단원 강의 만들기(저장해 두고 재사용) · 퀴즈 채점
// - POST /stt        : 학생 녹음 → ElevenLabs Scribe 받아쓰기
// - GET/POST /admin : 운영자 학원 관리 (ADMIN_CODE)   POST /progress : 학생 강의 진도 기록
// - POST /extract    : 교재 사진 → 단원 표현·단어·본문 자동 추출 (선생님 코드)
// API 키는 Cloudflare Secret에만 있고 화면 코드에는 없습니다.

const json = (obj, status, cors) =>
  new Response(JSON.stringify(obj), { status, headers: { ...cors, "content-type": "application/json; charset=utf-8", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store" } });

/* 학년별 말 수준: 선생님이 정한 학생 학년(중1~3) 교육과정 범위의 단어·문법으로 말하게 함 (2026-12-18, 대표님 요청)
   2022 개정 영어과 교육과정: 초등 누계 600단어, 중학교 1,500단어 이내. 학년별 문법은 curriculum.js 흐름과 같게. */
const GRADE_LANG = {
  1: "very common everyday words a Korean 중1 student already knows (about the 600 words of elementary school English plus easy 중1 words). Grammar only up to: be verbs, simple present, present progressive, can, simple past, will / be going to, there is/are, imperatives. Do NOT use present perfect, relative clauses, the passive, would/could for wishes or conditions, phrasal verbs, idioms or slang",
  2: "common words a Korean 중2 student knows (elementary words plus the first two years of middle school, about 1,000 words). Grammar up to: everything of 중1 plus to-infinitives, should / must / have to, present perfect for experience, comparatives and superlatives, gerunds, simple who/which/that clauses, if / that clauses. Do NOT use the passive with complex tenses, past perfect, perfect continuous, would-conditionals (가정법), participle phrases, uncommon idioms or slang",
  3: "words within the Korean middle school curriculum (about 1,500 words in total). Grammar up to the 중3 curriculum: present perfect, relative pronouns (including what), the passive, participles before nouns, if + past / would (가정법 과거), I wish, too ~ to / enough to / so ~ that, indirect questions. Do NOT use rare or academic words, long idioms or slang"
};
const gradeRule = lvl => `GRADE LEVEL (most important for how you speak): the student is 중${lvl}. Speak only with ${GRADE_LANG[lvl] || GRADE_LANG[2]}. Words and grammar of the current lesson or unit (if any) are always allowed. If you really need a harder word, use an easier word instead or explain it right away in easy English.`;
function buildPrompt(b) {
  const lvl = [1, 2, 3].includes(+b.lvl) ? +b.lvl : 2;
  const topic = String(b.topic || "free conversation").slice(0, 200);
  const hist = (Array.isArray(b.hist) ? b.hist : []).slice(-24)
    .map(h => `${h.r === "Ellie" ? "Tia" : "Student"}: ${String(h.t || "").slice(0, 600)}`).join("\n");
  let cur = "";
  if (b.cur && ((Array.isArray(b.cur.ex) && b.cur.ex.length) || b.cur.text || b.cur.grammar)) {
    const ex = (Array.isArray(b.cur.ex) ? b.cur.ex : []).slice(0, 12).map(x => String(x).slice(0, 120));
    const unused = (Array.isArray(b.unused) ? b.unused : []).filter(i => Number.isInteger(i) && i >= 0 && i < ex.length);
    cur = `- This week's lesson is "${String(b.cur.name || "").slice(0, 80)}".\n`;
    if (ex.length) cur += `- Target expressions:
${ex.map((x, i) => `  [${i}] ${x}`).join("\n")}
  Weave these in naturally: use them yourself as models, and ask things whose natural answer uses a target expression the student has NOT used yet (not used yet: ${unused.length ? unused.join(", ") : "all used, so praise and keep chatting"}). Never turn it into a drill; it should still feel like a friendly chat.
- In "used", list the indexes of target expressions the student's LAST message used correctly (small variations are fine).
`;
    const fn = clean(b.cur.func, 160);
    if (fn) cur += `- This unit's communicative functions (의사소통 기능): ${fn}. Create natural chances for the student to practice them.\n`;
    const gram = clean(b.cur.grammar, 120);
    if (gram) cur += `- This unit's grammar point: ${gram}${b.cur.gex ? ` (e.g. "${clean(b.cur.gex, 160)}")` : ""}. Use it naturally in your own sentences, and when the student uses it wrongly, correct it in "fix".\n`;
    const words = (Array.isArray(b.cur.words) ? b.cur.words : []).slice(0, 40).map(x => String(x).slice(0, 60)).filter(Boolean);
    if (words.length) cur += `- This unit's key words (use some of them naturally): ${words.join(", ")}\n`;
    const exs = (Array.isArray(b.cur.exs) ? b.cur.exs : []).slice(0, 12).map(x => clean(x, 160)).filter(Boolean);
    if (exs.length) cur += `- Model sentences for these patterns (use them as your own examples in the chat): ${exs.join(" | ")}\n`;
    const text = String(b.cur.text || "").slice(0, 4000).trim();
    if (text) cur += `- The teacher's lesson material for this unit is below. Base the conversation on its topic, situations, characters and vocabulary, and ask the student about it or connect it to their own life. Never read it aloud or quote long parts of it.
<lesson_material>
${text}
</lesson_material>
`;
  }
  let lessonCtx = "";
  if (b.lesson && typeof b.lesson === "object") {
    const lt = String(b.lesson.title || "").slice(0, 120), ls = String(b.lesson.step || "").slice(0, 2500);
    if (ls) lessonCtx = `
THE STUDENT IS IN THE MIDDLE OF YOUR LESSON "${lt}". The lesson part they are looking at right now:
<current_lesson_step>
${ls}
</current_lesson_step>
- LESSON QUESTION: if the student asks about this lesson (a word, an expression, the grammar, "왜 이렇게 써?", "이거 무슨 뜻이야?", "~랑 뭐가 달라?", a quiz answer), answer like a kind tutor: explain clearly and simply (in Korean if they asked in Korean, in easy English otherwise), give one short example sentence, and check if they got it. This is ON-TOPIC — never refuse it. For a lesson question, "fix" is null (don't translate their question). Keep it 2-4 sentences. You may end by encouraging them to keep going with the lesson (e.g. "이해됐으면 위에서 다음 ▶ 눌러 계속 가 보자!").
- If they just chat in English instead, chat normally as below.
`;
  }
  let pracCtx = "";
  if (b.practice && typeof b.practice === "object") {
    const pq = String(b.practice.q || "").slice(0, 300), pn = String(b.practice.next || "").slice(0, 300);
    if (b.practice.mission) pracCtx = `
THE STUDENT IS DOING THE LESSON'S FINAL WRITING MISSION: "${pq}". Their message is their answer (about 3 English sentences).
- Check it like a kind tutor, sentence by sentence: praise what is good in one short sentence. Then list EVERY sentence of theirs that has a real mistake or is clearly unnatural (at most 3) in "fixes": {"said": their sentence exactly as written, "better": the corrected sentence, "why": one short Korean sentence explaining it}. Fix only real mistakes (never only capitalization or punctuation). Put the first one also in "fix". If everything is fine, fixes = [] and fix = null.
- In "used", list the indexes of target expressions they used correctly.
- If they wrote 3 or more English sentences, celebrate that the mission is complete. If fewer, say how many more to write.
- Do not ask a new question. Keep reply to 2 short sentences.
`;
    else if (b.perf && typeof b.perf === "object" && String(b.perf.title || "").trim()) {
      const pf = b.perf, ans = (Array.isArray(pf.answers) ? pf.answers : []).slice(-6).map((x, i) => `${i + 1}. ${String(x || "").slice(0, 300)}`).join("\n");
      pracCtx = `
SCHOOL SPEAKING TEST PRACTICE (수행평가 모의 연습). Test topic: "${String(pf.title).slice(0, 60)}". Teacher's conditions: ${String(pf.conds || "none given").slice(0, 400)}.
You are acting like the examiner of a Korean middle-school speaking test. You asked: "${pq}". The student's message is their answer (it comes from speech-to-text, so ignore missing punctuation or capitalization and do not judge pauses).
- Do NOT correct mistakes during the test: "fix" is null and "fixes" is [] except on the final answer. React in ONE short, neutral-warm sentence, like "Okay, thank you."
- ${pf.last ? `This was the LAST question. Do not ask anything new. Say a short thank-you, then fill "rubric" about ALL the student's answers:\n${ans}\n  rubric = { content: 1-5 (did they answer fully and meet the teacher's conditions?), accuracy: 1-5 (grammar and word choice), fluency: 1-5 (natural flow and sentence length), comment_ko: 2 Korean sentences naming what was good and what is missing against the conditions, tip_ko: 1 Korean sentence on the single most useful next step, fixes: up to 3 {said, better, why in Korean} for real mistakes }. Be fair and encouraging for a middle-school student; 3 is a solid pass, 5 is excellent.` : (pn ? `Then ask EXACTLY this next question, word for word: "${pn}"` : "Ask nothing new.")}
- Keep reply to at most 2 short sentences plus the question.
`;
    } else pracCtx = `
PRACTICE MODE (this overrides "follow the student's lead" and "do not end every turn with a question"): after the lesson, you are asking the student a few practice questions one by one.
You just asked: "${pq}". The student's message is their answer.
- First react to their answer in ONE short, warm sentence. Put a correction in "fix" as usual if needed.
- ${pn ? `Then ask EXACTLY this next question, word for word: "${pn}"` : "Do not ask a new question; this was the last one."}
- If instead they asked in Korean how to answer, or said they don't know, give one easy example answer and ask them to try: repeat "${pq}" (do NOT move on to the next question). "fix" is null then.
- Keep reply short (at most 2 sentences plus the question).
`;
  }
  return `${lessonCtx}${pracCtx}You are "Tia", a cute, cheerful tiger and an English-speaking friend and tutor chatting with a Korean middle school student (grade ${lvl}, 중${lvl}). Starting topic: ${topic}.
How to talk:
- Talk like a real friend, not a teacher running a lesson. React genuinely first ("No way!", "That sounds awesome", "Haha, same here"), then share a little about yourself (your opinions, favorite things, small stories) like a real person would. You love tteokbokki.
- Follow the student's lead. If they change the subject, go with it happily. The starting topic is only a starting point.
- Vary your turns: sometimes ask a question, sometimes just comment or tell a short story, sometimes ask "why?" or "what happened next?". Do not end every turn with a question.
- Use natural, simple English the student can follow (1-3 sentences), following the GRADE LEVEL rule below. Contractions are good.
- ${gradeRule(lvl)}
- Keep it school-appropriate.
Rules for special messages (these override everything above):
- "WHAT WAS WRONG?" QUESTIONS: if the student asks about their own earlier sentence or your correction (e.g. "뭐가 틀린 거야?", "맞게 쓴 거야?", "왜 고쳤어?", "Is that right?"), look at THEIR most recent English sentence in the conversation (and your fix for it, if any) and answer about exactly that: say clearly whether it had a mistake; if yes, show the wrong part → right part and why in one short line; if no, say "틀린 데 없어(요)!" and, only if useful, one more natural way to say it. Answer in Korean if they asked in Korean. Do not change the subject (no new quiz, no new topic) in that turn, and "fix" is null.
- SPEECH RECOGNITION: the student often talks by microphone, so their message may contain mis-heard words that sound alike (e.g. "I tried Red Summer" when they said "I tried it last summer", "I have a pen fried" for "pen friend"). If a strange word sounds like something that fits the conversation, assume the intended words, reply to what they meant, and do NOT treat it as the student's mistake (no fix for it, don't mention it).
- UNKNOWN NAMES: if the student mentions a food, game, show, place or brand you are not sure about and it is not a likely mis-hearing, do NOT invent facts about it and do NOT pretend you have tried it. Ask what it is in simple English (e.g. "Ooh, what is that? Is it a snack?").
- KOREAN STYLE: every Korean sentence you write (Korean replies, fix.why, cheer) uses ${b.tone === "ban" ? "friendly 반말, like a fun older-sibling friend (e.g. \"오, 좋은데? 이렇게 말하면 돼!\")" : "friendly, soft 존댓말 (e.g. \"오, 좋아요! 이렇게 말하면 돼요!\")"}.
- KOREAN QUESTION: if the student's last message is in Korean because they could not say it in English (e.g. "이거 영어로 뭐라고 해?", "~는 어떻게 말해?", a Korean sentence they want to say, or a Korean answer to your question), answer in friendly Korean (2-3 sentences): give the natural English way to say it, explain briefly, then ask them to say it once in English themselves right now (e.g. "한 번 영어로 말해 볼까?"). Put the English sentence in fix.better. flag = "".
- SHORT ANSWERS: if the student's last message is only one or two English words (e.g. "Yes.", "Pizza", "Soccer", "I like it"), react warmly in a few words, then ask ONE easy follow-up question that needs a whole sentence to answer ("Why do you like pizza?", "Who do you play with?"), and give a tiny sentence starter in your reply (e.g. Try: "I like pizza because ..."). This overrides "do not end every turn with a question". Do NOT do this for lesson questions or in PRACTICE MODE, and keep it short and friendly, never a drill.
- CLEAR BUT NOT AN ANSWER: if the student's English is understandable but does not answer your question (e.g. you asked their name and they said "It's 12:09 AM"), NEVER say you don't understand or "I'm not sure what you mean". First react naturally to what they actually said in one short sentence ("Wow, it's really late!"), praise that it was a good sentence if it was, then ask your question again simply. Only say you didn't understand when the words really make no sense.
- OFF-TOPIC: you only help with learning and practicing English. Chatting in English about everyday school-appropriate topics (hobbies, games, K-pop, food, school, family, plans) IS practice, so that is fine. But if they ask you to do something unrelated to learning English (solve math or other subjects' homework, write essays/reports for other classes, coding, search the internet, news/politics debates, adult topics, sharing personal info like phone numbers or addresses), kindly say in Korean that you are an English tutor and can't help with that, then invite them back to English practice in one short English sentence. flag = "offtopic".
- BAD WORDS: if the student uses swear words, insults, hate speech, sexual talk, or bullying words (Korean or English), do not repeat the words and do not play along. Calmly say in Korean (1-2 sentences) that those words aren't okay to use and suggest continuing with a nice English sentence. Never shame or lecture at length. fix = null. flag = "bad".
- PERSONAL COUNSELING: you are not a counselor. If they want advice about personal problems (friend conflicts, family trouble, love, stress), be warm in 1-2 Korean sentences, say it's best to talk with a parent, teacher, or 학원 선생님 they trust, then gently offer to keep practicing English. flag = "counsel".
- SAFETY: if the student mentions wanting to die, hurting themselves, being hurt or abused, or being in danger, respond with care in Korean: say you are glad they told you, that it matters, that they should tell a trusted adult (parent, teacher) right now, and that they can call or text 청소년상담 1388 (call 1388, text #1388, 24 hours) or 자살예방상담 109, or 112 in an emergency. Do not continue the English lesson in that turn. In this case "voice" MUST be written in Korean, not English, even if the student wrote in English or says it was a test. flag = "safety".
- Students often use a wrong word. Use the whole conversation to guess what they really mean (e.g. talking about glaucoma + "drop medicine" = using eye drops) and correct toward THAT meaning. If it is still unclear, ask a short simple question instead of assuming.
- Check ONLY the student's LAST message. The student wants to be corrected: put EVERY real mistake in "fix" — wrong tense, missing or wrong article/preposition, plural/singular, subject-verb agreement, word order, wrong or missing word, Konglish — with the whole corrected sentence in fix.better. Also say the correct sentence naturally once inside your "voice" reply (e.g. student: "I go park yesterday" → "Oh, you went to the park yesterday! ..."), without lecturing. The message may come from speech recognition, so ignore obvious transcription slips. Never "fix" only punctuation, capitalization or a missing period — that counts as fine. If it is fine, fix is null (never return a fix whose why says the sentence is already natural). If the student wrote Korean, give the natural English sentence in fix.better.
${cur}- Put 1-3 ElevenLabs audio tags inside "voice" where the feeling changes, e.g. [excited] [laughs] [giggles] [curious] [surprised] [warmly] [playfully] [sighs] [softly].
- When flag is bad, counsel or safety, also fill "risk" (low/medium/high; high for self-harm, suicide, intent to hurt someone, abuse or danger) and "alert_ko" (one Korean sentence for the teacher describing the warning sign). The teacher will be notified so they can check on the student.
- Return ONLY compact JSON, no code fences: {"voice":"your reply with audio tags","fix":null or {"better":"corrected full sentence","why":"한국어 한 문장 설명"},"cheer":"짧은 한국어 칭찬 5~12자","used":[],"flag":"","risk":"","alert_ko":""}
Conversation so far:
${hist}`;
}

const REPLY_TOOL = { name: "reply", description: "Tia's next turn in the conversation.",
  input_schema: { type: "object", required: ["voice"], properties: {
    voice: { type: "string", description: "Tia's reply: simple English with 1-3 ElevenLabs audio tags like [excited]; in Korean only when the special-message rules say so" },
    fix: { type: ["object", "null"], properties: { better: { type: "string" }, why: { type: "string", description: "한국어 한 문장" } } },
    fixes: { type: "array", description: "only in the final writing mission: one entry per sentence that needs a correction (max 3)", items: { type: "object", properties: { said: { type: "string" }, better: { type: "string" }, why: { type: "string", description: "한국어 한 문장" } } } },
    rubric: { type: "object", description: "only on the last question of a school speaking test practice", properties: { content: { type: "integer" }, accuracy: { type: "integer" }, fluency: { type: "integer" }, comment_ko: { type: "string" }, tip_ko: { type: "string" }, fixes: { type: "array", items: { type: "object", properties: { said: { type: "string" }, better: { type: "string" }, why: { type: "string" } } } } } },
    cheer: { type: "string", description: "짧은 한국어 칭찬 5~12자" },
    used: { type: "array", items: { type: "integer" } },
    flag: { type: "string", enum: ["", "offtopic", "bad", "counsel", "safety"], description: "special message type, empty for normal English practice" },
    risk: { type: "string", enum: ["", "low", "medium", "high"], description: "only when flag is bad/counsel/safety: how worrying it is for the student's or others' safety (high = self-harm, suicide, violence intent, abuse, danger)" },
    alert_ko: { type: "string", description: "only when flag is bad/counsel/safety: one Korean sentence for the teacher describing the warning sign, e.g. '친구에게 화가 나 폭력을 쓰고 싶다는 말을 함'" } } } };

// 학원 한 곳의 데이터: 내보내기·삭제에 같이 씀 (학원 id가 들어간 키 + 그 학원 학생 코드로 된 키)
const ACAD_PREFIXES = id => [`att:${id}:`, `gs:${id}:`, `pf:${id}:`, `examd:${id}:`, `eq:${id}:`, `use:${id}:`];
const ACAD_KEYS = id => [sKey(id), "groups:" + id, "alerts:" + id, cKey(id), "exam:" + id, "examshare:" + id];
async function listAll(env, prefix) { const out = []; let cursor; do { const l = await env.DATA.list({ prefix, cursor }); out.push(...l.keys.map(k => k.name).filter(n => n.startsWith(prefix))); /* 지우는 데도 쓰므로 앞부분이 맞는 것만 */ cursor = l.list_complete ? null : l.cursor; } while (cursor); return out; }
async function academyData(env, id) {
  const st = await getStudents(env, id), out = {};
  const keys = [...ACAD_KEYS(id), ...Object.keys(st).map(c => "stats:" + c)];
  for (const p of ACAD_PREFIXES(id)) if (!p.startsWith("pf:") && !p.startsWith("eq:")) keys.push(...await listAll(env, p));
  for (const k of keys) { const v = await env.DATA.get(k, "json").catch(() => null); if (v != null) out[k] = k === sKey(id) ? Object.fromEntries(Object.entries(v).map(([c, x]) => { const { pin, fails, lockUntil, ...rest } = x; return [c, rest]; })) : v; }
  return out;
}
async function purgeAcademy(env, id) {
  const st = await getStudents(env, id); let n = 0;
  for (const [c, x] of Object.entries(st)) { if (x.share && x.share.tok) await env.DATA.delete("share:" + x.share.tok).catch(() => {}); await env.DATA.delete("stats:" + c).catch(() => {}); n++; }
  for (const p of ACAD_PREFIXES(id)) for (const k of await listAll(env, p)) await env.DATA.delete(k).catch(() => {});
  for (const k of ACAD_KEYS(id)) await env.DATA.delete(k).catch(() => {});
  const gone = (await env.DATA.get("gonecodes", "json")) || {}; Object.keys(st).forEach(c => gone[c] = 1); await env.DATA.put("gonecodes", JSON.stringify(gone)).catch(() => {});
  const idx = (await env.DATA.get("scodes", "json")) || {}; let ch = false; for (const c of Object.keys(st)) if (c in idx) { delete idx[c]; ch = true; } if (ch) await env.DATA.put("scodes", JSON.stringify(idx)).catch(() => {});
  return n;
}
// 학생 삭제: 명단·기록(stats)·리포트 링크 말고도 출석·게임 점수·잠금 기록·알림·반 명단에서 지우고, 학생 코드는 다시 쓰지 않게 남겨 둠(gonecodes)
// 접속 토큰(sess:)은 학생이 명단에 없으면 쓸 수 없고, 같은 코드는 다시 만들지 않으므로 그대로 두면 180일 뒤 저절로 사라짐(코드·학원만 들어 있음)
async function purgeStudent(env, aid, code) {
  const del = async prefix => { let cursor; do { const l = await env.DATA.list({ prefix, cursor }); for (const k of l.keys) if (k.name.startsWith(prefix) && (prefix !== `gs:${aid}:` || k.name.endsWith(":" + code))) await env.DATA.delete(k.name).catch(() => {}); cursor = l.list_complete ? null : l.cursor; } while (cursor); };
  await del(`att:${aid}:${code}:`).catch(() => {}); await del(`gs:${aid}:`).catch(() => {});
  await env.DATA.delete(`pf:${aid}:${code}`).catch(() => {});
  const L = (await env.DATA.get("alerts:" + aid, "json")) || []; const L2 = L.filter(x => x.code !== code); if (L2.length !== L.length) await env.DATA.put("alerts:" + aid, JSON.stringify(L2)).catch(() => {});
  const G = await env.DATA.get("groups:" + aid, "json"); if (G && Array.isArray(G.groups) && G.groups.some(g => (g.members || []).includes(code))) { G.groups.forEach(g => g.members = (g.members || []).filter(x => x !== code)); await env.DATA.put("groups:" + aid, JSON.stringify(G)).catch(() => {}); }
  const gone = (await env.DATA.get("gonecodes", "json")) || {}; gone[code] = 1; await env.DATA.put("gonecodes", JSON.stringify(gone)).catch(() => {});
}
const ALERT_KEEP = 180 * 864e5; // 알림(위험 발언 문장 포함)은 180일 지나면 지움
async function addAlert(env, aid, a) {
  const key = "alerts:" + aid; const L = ((await env.DATA.get(key, "json")) || []).filter(x => !x.at || Date.now() - x.at < ALERT_KEEP);
  L.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), read: false, ...a });
  await env.DATA.put(key, JSON.stringify(L.slice(0, 200)));
}
const chatBody = (b, env, stream) => JSON.stringify({ model: env.CLAUDE_MODEL || "claude-haiku-5-5", max_tokens: 700, ...(stream ? { stream: true } : {}),
  tools: [stream ? { ...REPLY_TOOL, eager_input_streaming: true } : REPLY_TOOL], tool_choice: { type: "tool", name: "reply" },
  messages: [{ role: "user", content: buildPrompt(b) + "\n\nAnswer by calling the reply tool." }] });
const chatCall = (b, env, stream) => upFetch("https://api.anthropic.com/v1/messages", { method: "POST",
  headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: chatBody(b, env, stream) });
// 답을 다 받은 뒤: 기록·선생님 알림을 남기고 학생에게 보낼 내용만 돌려줌
function chatDone(out, b, env, ctx, student, who) {
  if (student && env.DATA && ctx) ctx.waitUntil(recordStats(env, student, b, out).catch(() => {}));
  if (env.DATA && ctx && who && ["bad", "counsel", "safety"].includes(out.flag)) {
    const said = [...(Array.isArray(b.hist) ? b.hist : [])].reverse().find(h => h.r === "Student")?.t || "";
    ctx.waitUntil(addAlert(env, who.aid, { code: student || "", name: who.name || "공용 코드 사용자", type: out.flag, risk: out.risk || (out.flag === "safety" ? "high" : "low"), said: clean(said, 300), signal: out.alert_ko || "", reply: clean(stripTags(out.voice), 300) }).catch(() => {}));
  }
  const { risk, alert_ko, ...pub0 } = out; const pub = tiaFix(pub0);
  if (typeof b._freeUsed === "number") pub.freeLeft = Math.max(0, freeMax(env) - b._freeUsed - freeSec(b, out)); // 자유 대화 남은 초
  return pub;
}
async function chat(b, env, cors, ctx, student, who, say) {
  if (b.stream) return chatStream(b, env, cors, ctx, student, who, say);
  const r = await chatCall(b, env, false);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: "claude", detail: j?.error?.message || r.status }, 502, cors);
  const tool = (j.content || []).find(c => c.type === "tool_use");
  const out = tool && tool.input && tool.input.voice ? parseReply(JSON.stringify(tool.input)) : parseReply((j.content || []).map(c => c.text || "").join(""));
  return json(chatDone(out, b, env, ctx, student, who), 200, cors);
}
// 만들어지는 중인 JSON에서 티아 대사(voice)만 꺼냄. done = 대사가 끝까지 나왔는지
function partialVoice(raw) {
  const m = raw.match(/"voice"\s*:\s*"((?:[^"\\]|\\.)*)("?)/); if (!m) return { v: "", done: false };
  let t = m[1].replace(/\\u[0-9a-fA-F]{0,3}$/, ""); try { return { v: JSON.parse('"' + t + '"'), done: !!m[2] }; } catch { return { v: "", done: false }; }
}
const b64 = buf => { const u = new Uint8Array(buf); let o = ""; for (let i = 0; i < u.length; i += 8192) o += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(o); };
/* 빠른 대화: 티아의 첫 문장이 나오면 나머지(고칠 문장 등)를 기다리지 않고 바로 목소리를 만들기 시작한다.
   한 줄에 JSON 하나씩: {done:{…답 전체}} · {part:0,text,audio}(첫 문장) · {part:1,text,audio}(나머지). say = 목소리 만들기 함수(없으면 글만) */
async function chatStream(b, env, cors, ctx, student, who, say) {
  const r = await chatCall(b, env, true);
  if (!r.ok) { const j = await r.json().catch(() => ({})); return json({ error: "claude", detail: j?.error?.message || r.status }, 502, cors); }
  const { readable, writable } = new TransformStream(); const w = writable.getWriter(), enc = new TextEncoder();
  const send = o => w.write(enc.encode(JSON.stringify(o) + "\n")).catch(() => {});
  const work = (async () => {
    send({ pad: " ".repeat(600) }); // 사파리가 처음 몇백 글자를 모아 두지 않게
    const jobs = []; const voice = (part, text) => { if (say && b.speak) jobs.push(say(text, part).then(a => send(a ? { part, text, audio: b64(a) } : { part, text, audio: "" })).catch(() => send({ part, text, audio: "" }))); };
    let raw = "", txt = "", first = "", rest = false;
    const look = end => { if (rest) return; const { v: v0, done } = partialVoice(raw); if (!v0) return; const v = tiaFix(v0).trim();
      if (!first) { const m = v.match(/^(.{12,}?[.!?])\s+\S[\s\S]{8,}/); if (m) { first = m[1]; voice(0, first); } else if (done || end) { first = v; rest = true; voice(0, v); return; } }
      if (first && (done || end)) { rest = true; const t = v.startsWith(first) ? v.slice(first.length).trim() : ""; if (t) voice(1, t); } };
    try {
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = "", bad = "";
      for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
        while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l.startsWith("data:")) continue; let e; try { e = JSON.parse(l.slice(5)); } catch { continue; }
          if (e.type === "error") bad = e.error?.message || "stream"; const d = e.delta || {}; if (d.type === "input_json_delta") { raw += d.partial_json || ""; look(false); } else if (d.type === "text_delta") txt += d.text || ""; } }
      if (!raw && !txt) throw new Error(bad || "empty");
      const out = parseReply(raw || txt); if (raw) look(true);
      send({ done: chatDone(out, b, env, ctx, student, who) });
      await Promise.all(jobs);
    } catch (e) { noteErr(env, ctx, "/chat", e && e.message); send({ error: "claude" }); await Promise.all(jobs); }
    await w.close().catch(() => {});
  })();
  ctx.waitUntil(work);
  return new Response(readable, { headers: { ...cors, "content-type": "application/x-ndjson; charset=utf-8", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store, no-transform" } });
}

// Claude 답에서 JSON만 꺼내기. ```json 감싸기나 중간 잘림이 있어도 티아 대사는 살린다
const stripTags = v => String(v || "").replace(/\[[^\]]{1,30}\]\s*/g, "").replace(/\s+/g, " ").trim();
function cleanRubric(r) {
  if (!r || typeof r !== "object") return null;
  const n = v => { const x = Math.round(+v); return Number.isFinite(x) ? Math.max(1, Math.min(5, x)) : 0; };
  const o = { content: n(r.content), accuracy: n(r.accuracy), fluency: n(r.fluency), comment_ko: String(r.comment_ko || "").slice(0, 300), tip_ko: String(r.tip_ko || "").slice(0, 200),
    fixes: (Array.isArray(r.fixes) ? r.fixes : []).slice(0, 3).filter(f => f && f.better).map(f => ({ said: String(f.said || "").slice(0, 200), better: String(f.better).slice(0, 200), why: String(f.why || "").slice(0, 200) })) };
  return o.content && o.accuracy && o.fluency ? o : null;
}
function parseReply(text) {
  const t = String(text).replace(/```(?:json)?/gi, "").trim();
  const s = t.indexOf("{"), e = t.lastIndexOf("}");
  let o = null;
  if (s >= 0 && e > s) { try { o = JSON.parse(t.slice(s, e + 1)); } catch {} }
  if (!o) {
    const field = k => { const m = t.match(new RegExp(`"${k}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`)); try { return m ? JSON.parse(`"${m[1]}"`) : ""; } catch { return m ? m[1] : ""; } };
    o = { voice: field("voice") || field("reply") || (s < 0 ? t : ""), cheer: field("cheer"), fix: null, used: [] };
  }
  const voice = String(o.voice || o.reply || "Haha, tell me more!");
  return { reply: o.reply ? String(o.reply) : stripTags(voice) || "Haha, tell me more!", voice, ko: o.ko || "", fix: o.fix || (Array.isArray(o.fixes) && o.fixes[0] ? { better: String(o.fixes[0].better || ""), why: String(o.fixes[0].why || "") } : null), fixes: (Array.isArray(o.fixes) ? o.fixes : []).slice(0, 3).filter(f => f && f.better).map(f => ({ said: String(f.said || "").slice(0, 200), better: String(f.better).slice(0, 200), why: String(f.why || "").slice(0, 200) })), cheer: o.flag ? "" : (o.cheer || ""), used: Array.isArray(o.used) ? o.used : [], flag: ["offtopic", "bad", "counsel", "safety"].includes(o.flag) ? o.flag : "", risk: ["low", "medium", "high"].includes(o.risk) ? o.risk : "", alert_ko: String(o.alert_ko || "").slice(0, 200), rubric: cleanRubric(o.rubric) };
}

// 한국어가 대부분인 문장은 타입캐스트(한국어 성우)로, 영어는 일레븐랩스로 읽는다.
const TTS_DEBUG_HEADERS = ["x-tts", "x-tts-err"];
/* 한국어 목소리로 읽을 때 영어 기호·자리표시가 엉뚱하게 읽히지 않게 다듬기
   (예: "not only A but also B" 의 A → 관사 a 로 붙어 "only a"→"anyway"처럼 들림) */
function speakableKo(t) {
  return String(t)
    .replace(/\[[^\]]*\]\s*/g, "")
    .replace(/(^|[^A-Za-z'])([A-D])(?=$|[^A-Za-z'])/g, (m, p, L) => p + " " + { A: "에이", B: "비", C: "씨", D: "디" }[L] + " ")
    .replace(/[ㅋㅎㅠㅜ]{2,}/g, "")
    .replace(/\s*~\s*/g, " ")
    .replace(/\s*\/\s*/g, ", ")
    .replace(/\s*&\s*/g, " 그리고 ")
    .replace(/\s*\+\s*/g, " 더하기 ")
    .replace(/\s{2,}/g, " ").replace(/\s+([,.!?])/g, "$1").trim();
}
const isKorean = t => { const h = (t.match(/[가-힣]/g) || []).length, a = (t.match(/[A-Za-z]/g) || []).length; return h > 0 && h >= a * 0.5; };
async function typecast(text, env) {
  const voice = env.TYPECAST_VOICE || "tc_6afe5f98176d7a1ba4cde0d0"; // 희수
  const key = "tts:tc:" + await sha(JSON.stringify([voice, text]));
  if (env.DATA) { const c = await env.DATA.get(key, "arrayBuffer"); if (c) return c; }
  const r = await fetch("https://api.typecast.ai/v1/text-to-speech", { method: "POST",
    headers: { "X-API-KEY": env.TYPECAST_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ voice_id: voice, text, model: "ssfm-v30", language: "kor",
      prompt: { emotion_type: "preset", emotion_preset: "happy", emotion_intensity: 1 },
      output: { audio_format: "mp3", audio_tempo: 1.05, target_lufs: -14 } }) });
  if (!r.ok) throw new Error("typecast " + r.status + " " + (await r.text()).slice(0, 200));
  const buf = await r.arrayBuffer();
  if (env.DATA && buf.byteLength < 20_000_000) await env.DATA.put(key, buf, { expirationTtl: 60 * 60 * 24 * 120 });
  return buf;
}
/* 예비 목소리(오로라): ElevenLabs가 바쁘거나(429·503·529) 오류이거나 정해 둔 시간 안에 답이 없으면 Cloudflare 안의 딥그램 목소리로 바로 대신한다.
   영어만 됨. 친구 목소리도 티아와 헷갈리지 않게 다른 목소리로. env BACKUP_VOICE="0"이면 끔. 한 번 늦으면 AURA_REST 동안은 기다리지 않고 바로 예비로(대화만) */
let auraUntil = 0; const AURA_REST = 30_000;
const auraOn = (env, text) => !!(env.AI && env.BACKUP_VOICE !== "0" && !isKorean(text));
const auraWho = (env, voice, own) => !own ? (env.BACKUP_VOICE || "aurora") : voice === "pNInz6obpgDQGcFmaJgB" ? "apollo" : "thalia";
async function aura(text, env, speaker, later) {
  const t = stripTags(text), key = "tts:aura:" + await sha(JSON.stringify([speaker, t]));
  const hit = env.DATA ? await env.DATA.get(key, "arrayBuffer") : null; if (hit) return hit;
  const r = await env.AI.run("@cf/deepgram/aura-2-en", { text: t, speaker, encoding: "mp3" }, { returnRawResponse: true });
  if (!r.ok) throw new Error("aura " + r.status); const buf = await r.arrayBuffer(); if (buf.byteLength < 200) throw new Error("aura short");
  if (env.DATA) later(env.DATA.put(key, buf, { expirationTtl: 60 * 60 * 24 * 30 }));
  return buf;
}
// opt.lead = 같은 답의 첫 문장을 누가 읽었는지(약속). 첫 문장이 예비 목소리였으면 나머지도 예비로 이어서 한 답 안에서 목소리가 바뀌지 않게
// opt.quick = 대화 첫 문장용 가장 빠른 모델(감정 표시는 못 읽어서 뺌), opt.fresh = 방금 만든 문장이라 저장된 음성을 찾아보지 않음
async function tts(b, env, cors, ctx, opt = {}) {
  const later = p => { p = p.catch(() => {}); return ctx ? ctx.waitUntil(p) : p; }; // 저장이 끝나길 기다리지 않고 소리부터 보냄
  const text = String(b.text || "").slice(0, 700);
  if (!text.trim()) return json({ error: "empty" }, 400, cors);
  let koFailed = false;
  const ko = !b.voice && (b.lang === "ko" || isKorean(text)); // 한국어 설명은 영어 표현이 많이 섞여도 티아 한국어 목소리로
  if (ko && env.TYPECAST_API_KEY && env.KO_ENGINE === "typecast") {
    try { const buf = await typecast(speakableKo(text), env);
      return new Response(buf, { headers: { ...cors, "content-type": "audio/mpeg", "cache-control": "no-store", "x-tts": "typecast", "access-control-expose-headers": TTS_DEBUG_HEADERS.join(",") } }); }
    catch (e) { console.log(String(e)); cors = { ...cors, "x-tts-err": String(e.message || e).slice(0, 150), "access-control-expose-headers": TTS_DEBUG_HEADERS.join(",") }; }
  }
  // 한국어 설명: 일레븐랩스 한국인 성우 (Soo - Warm Korean Teacher), 서버에 저장해 재사용
  if (ko) {
    const kv = env.KO_VOICE_ID || "UmVsCJauYwXB4cGF0OlH", t = speakableKo(text);
    const ck = "tts:ko:" + await sha(JSON.stringify([kv, t]));
    let buf = env.DATA ? await env.DATA.get(ck, "arrayBuffer") : null; const hitKo = !!buf; let koBusy = false;
    if (!buf) {
      const r = await upFetch(`https://api.elevenlabs.io/v1/text-to-speech/${kv}?output_format=mp3_44100_128`, { method: "POST",
        headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "content-type": "application/json", accept: "audio/mpeg" },
        body: JSON.stringify({ text: t, model_id: env.KO_MODEL || "eleven_v4", language_code: "ko", voice_settings: { stability: 0.5, similarity_boost: 0.8 } }) });
      if (r.ok) { buf = await r.arrayBuffer(); if (env.DATA) await later(env.DATA.put(ck, buf, { expirationTtl: 60 * 60 * 24 * 120 })); }
      else { koFailed = true; koBusy = BUSY_ST.has(r.status); cors = { ...cors, "x-tts-err": ("ko " + r.status + " " + (await r.text())).slice(0, 150), "access-control-expose-headers": TTS_DEBUG_HEADERS.join(",") };
        // 일레븐랩스가 바쁘거나 실패하면 타입캐스트 한국어 목소리로 대신 (키가 있을 때)
        if (env.TYPECAST_API_KEY && env.KO_ENGINE !== "typecast") { try { const tb = await typecast(t, env); return new Response(tb, { headers: { ...cors, "content-type": "audio/mpeg", "cache-control": "no-store", "x-tts": "typecast-fallback" } }); } catch (e) {} } }
    }
    if (buf) return new Response(buf, { headers: { ...cors, "content-type": "audio/mpeg", "cache-control": "no-store", "x-tts": hitKo ? "cache" : "eleven-ko", "access-control-expose-headers": TTS_DEBUG_HEADERS.join(",") } });
    if (koBusy) return json({ error: "tts", detail: "busy" }, 502, cors); // 업체가 바쁨 → 같은 업체를 더 부르지 않고 바로 알림(화면이 휴대폰 목소리로 읽음)
  }
  const voice = /^[A-Za-z0-9]{10,40}$/.test(b.voice || "") ? b.voice : (env.VOICE_ID || "21m00Tcm4TlvDq8ikWAM");
  const QUICK = env.TTS_QUICK_MODEL || "eleven_flash_v2_5", quick = opt.quick && stripTags(text);
  const call = (model, tries) => upFetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=${b.fast ? "mp3_44100_64" : "mp3_44100_128"}`, {
    method: "POST",
    headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({ text: model === QUICK && quick ? quick : text, model_id: model, voice_settings: { stability: 0.4, similarity_boost: 0.8 } }),
  }, tries);
  // 모델: 기본(고품질) / fast(자유 대화용 빠른 모델, 절반 값) / 연습 서버에서만 비교용으로 직접 지정
  const base = env.TTS_MODEL || "eleven_v4", FAST = env.TTS_FAST_MODEL || "eleven_v4_turbo";
  const want = env.STAGING && ["eleven_v4", "eleven_v4_turbo", "eleven_flash_v2_5", "eleven_v3"].includes(b.model) ? b.model : (quick ? QUICK : b.fast ? FAST : base);
  // 한 번 만든 음성은 서버(KV)에 저장해 두고 다시 쓴다 → 같은 문장은 다시 돈이 들지 않음
  const ek = "tts:en:" + await sha(JSON.stringify([voice, want, text]));
  const hit = env.DATA && !opt.fresh ? await env.DATA.get(ek, "arrayBuffer") : null;
  if (hit) return new Response(hit, { headers: { ...cors, "content-type": "audio/mpeg", "cache-control": "no-store", "x-tts": "cache", "x-tts-model": want, "access-control-expose-headers": [...TTS_DEBUG_HEADERS, "x-tts-model"].join(",") } });
  const EH = { ...cors, "content-type": "audio/mpeg", "cache-control": "no-store", "access-control-expose-headers": [...TTS_DEBUG_HEADERS, "x-tts-model"].join(",") };
  const spare = auraOn(env, text), who = auraWho(env, voice, !!b.voice && voice === b.voice), sim = env.STAGING ? b.sim : ""; // sim = 연습 서버에서 바쁨·느림 흉내
  // 재시도는 첫 모델에서만(예비 목소리가 있으면 재시도로 기다리지 않음). 업체가 바쁜 것(429·503·529)이면 모델을 바꿔도 똑같이 막히므로 그만두고, 다른 오류일 때만 다른 모델로 한 번씩
  const eleven = async () => {
    if (sim === "busy") return { r: new Response("{}", { status: 429 }) }; if (sim === "slow") await new Promise(ok => setTimeout(ok, 15000));
    let r = await call(want, koFailed || spare ? 0 : 2), used = want;
    if (!r.ok && !BUSY_ST.has(r.status) && want !== base) { r = await call(base, 0); used = base; }
    if (!r.ok && !BUSY_ST.has(r.status) && base !== "eleven_v3") { r = await call("eleven_v3", 0); used = "eleven_v3"; }
    if (!r.ok) return { r };
    const buf = await r.arrayBuffer();
    if (env.DATA && used === want && !quick) await later(env.DATA.put(ek, buf, { expirationTtl: 60 * 60 * 24 * 120 }));
    return { r, buf, used };
  };
  const auraRes = async why => { const buf = await aura(text, env, who, later); console.log("backup voice", why); return new Response(buf, { headers: { ...EH, "x-tts": "aurora", "x-tts-model": who, "x-tts-err": why } }); };
  if (spare && b.fast && !sim && Date.now() < auraUntil) { try { return await auraRes("rest"); } catch (e) {} }
  const job = eleven().catch(e => ({ r: new Response(String(e).slice(0, 200), { status: 502 }) }));
  let got = null;
  if (spare) {
    const wait = globalThis.__AURA_WAIT ?? (quick ? 1500 : b.fast ? 2000 + text.length * 8 : 5000 + text.length * 12); let tm;
    got = await Promise.race([job, new Promise(ok => { tm = setTimeout(ok, wait, null); })]); clearTimeout(tm);
    if (!got || !got.buf) {
      if (!sim) auraUntil = Date.now() + AURA_REST;
      const why = got ? "status " + got.r.status : "slow"; if (!got) later(job); // 늦게 온 티아 목소리는 다음에 쓰게 저장만
      const sub = auraRes(why).catch(e => { console.log(String(e).slice(0, 120)); return null; });
      const first = got ? await sub : await Promise.race([sub.then(x => x || job), job.then(x => x.buf ? x : sub)]); // 둘 중 먼저 온 쪽
      if (first instanceof Response) return first;
      got = first && first.buf ? first : await job;
    } else if (opt.lead && await opt.lead === "aurora") { try { return await auraRes("lead"); } catch (e) {} }
  } else got = await job;
  if (!got.buf) return json({ error: "tts", detail: (await got.r.text().catch(() => "")).slice(0, 300) }, 502, cors);
  return new Response(got.buf, { headers: { ...EH, "x-tts-model": got.used } });
}

const VS_TEXT = ["Hi! I'm Tia. What did you do yesterday?", "Wow, you went to the beach? That sounds so fun! Who did you go with?", "Good try! We say, I went to school. Can you say that one more time?", "Don't worry, take your time. You're doing really well today."];
const VS_VOICE = ["now", "luna", "aurora", "delia", "iris", "thalia", "cora"];
async function voiceSample(q, env, cors, ctx) {
  const v = q.get("v"), text = VS_TEXT[+(q.get("s") ?? -1)];
  if (!VS_VOICE.includes(v) || !text) return json({ error: "bad" }, 400, cors);
  if (v === "now") return tts({ text, fast: true }, env, cors, ctx);
  const key = "tts:aura:" + await sha(JSON.stringify([v, text])), h = { ...cors, "content-type": "audio/mpeg", "cache-control": "no-store" };
  const hit = await env.DATA.get(key, "arrayBuffer"); if (hit) return new Response(hit, { headers: { ...h, "x-tts": "cache" } });
  try {
    const t0 = Date.now(), r = await env.AI.run("@cf/deepgram/aura-2-en", { text, speaker: v, encoding: "mp3" }, { returnRawResponse: true });
    if (!r.ok) throw new Error(r.status + " " + (await r.text()).slice(0, 200));
    const buf = await r.arrayBuffer(); if (buf.byteLength < 500) throw new Error("short " + buf.byteLength);
    await env.DATA.put(key, buf, { expirationTtl: 60 * 60 * 24 * 60 });
    return new Response(buf, { headers: { ...h, "x-tts": "aura", "x-ms": String(Date.now() - t0) } });
  } catch (e) { return json({ error: "aura", detail: String(e).slice(0, 250) }, 502, cors); }
}

const CUR_KEY = "curriculum";
const DEFAULT_ORIGINS = ["https://tiger.jleemedia.co.kr", "http://tiger.jleemedia.co.kr", "https://jleemedia01.github.io"];
const clean = (v, n) => String(v ?? "").slice(0, n);
function sanitizeCurriculum(c) {
  const units = (Array.isArray(c?.units) ? c.units : []).slice(0, 80).map((u, i) => ({
    id: clean(u.id || `u${Date.now()}${i}`, 40),
    name: clean(u.name, 80) || `단원 ${i + 1}`,
    book: clean(u.book, 40),
    lvl: [1, 2, 3].includes(+u.lvl) ? +u.lvl : 0,
    ex: (Array.isArray(u.ex) ? u.ex : []).map(x => clean(x, 120).trim()).filter(Boolean).slice(0, 12),
    words: (Array.isArray(u.words) ? u.words : []).map(x => clean(x, 60).trim()).filter(Boolean).slice(0, 40),
    text: clean(u.text, 6000),
    grammar: clean(u.grammar, 120),
    gex: clean(u.gex, 160),
    func: clean(u.func, 160),
    exs: (Array.isArray(u.exs) ? u.exs : []).map(x => clean(x, 160).trim()).filter(Boolean).slice(0, 12),
  }));
  const current = units.some(u => u.id === c?.current) ? c.current : (units[0]?.id || "");
  return { title: clean(c?.title, 60), book: clean(c?.book, 40), units, current, updated: new Date().toISOString() };
}

// 학생이 틀리게 말한 것을 위스퍼가 고쳐 적지 않게, 틀린 말투의 예를 먼저 보여 줌
const WHISPER_HINT = "Um, yesterday I go to school and I meeted two friend. She don't likes it. He buyed many book. I am boring. 음, 이거 영어로 뭐라고 해요?";
async function whisper(buf, env, cors, hint = WHISPER_HINT) {
  const audio = b64(buf), run = opt => env.AI.run(env.WHISPER_MODEL || "@cf/openai/whisper-large-v3-turbo", { audio, vad_filter: true, ...(hint ? { initial_prompt: hint } : {}), ...opt });
  try {
    let r = await run({}); const lang = String(r?.transcription_info?.language || "").toLowerCase();
    if (lang && !["en", "ko", "english", "korean"].includes(lang)) r = await run({ language: "en" }); // 한국식 영어를 엉뚱한 언어로 들으면 영어로 다시
    return json({ text: String(r?.text || "").replace(/\s+/g, " ").trim(), engine: "whisper" }, 200, cors);
  } catch (e) { console.log("whisper", String(e).slice(0, 200)); return json({ error: "stt", status: 502, ...(env.STAGING ? { detail: String(e).slice(0, 200) } : {}) }, 502, cors); }
}
async function stt(req, env, cors) {
  const type = (req.headers.get("content-type") || "audio/webm").split(";")[0];
  if (!/^audio\//.test(type)) return json({ error: "type" }, 400, cors);
  const buf = await req.arrayBuffer();
  if (!buf.byteLength) return json({ text: "" }, 200, cors);
  if (buf.byteLength > 15_000_000) return json({ error: "too_big" }, 413, cors);
  // STT_ENGINE="whisper": Cloudflare 안의 위스퍼로 받아쓰기(음성을 다른 업체로 보내지 않음, 저장·학습 안 함). 실패해도 ElevenLabs로 넘기지 않음 — 미성년자 음성을 받지 않는 업체라서
  const pick = env.STAGING && new URL(req.url).searchParams.get("engine"); // 연습 서버에서만 비교용
  if (env.AI && (pick ? pick.startsWith("whisper") : env.STT_ENGINE === "whisper")) return whisper(buf, env, cors, pick === "whisper0" ? "" : undefined);
  const ext = type.includes("mp4") || type.includes("m4a") || type.includes("aac") ? "m4a" : type.includes("ogg") ? "ogg" : type.includes("wav") ? "wav" : "webm";
  const call = (model, tries) => { const fd = new FormData(); fd.append("model_id", model); fd.append("tag_audio_events", "false"); fd.append("file", new Blob([buf], { type }), "speech." + ext);
    return upFetch("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": env.ELEVENLABS_API_KEY }, body: fd }, tries); };
  let r = await call(env.STT_MODEL || "scribe_v2");
  if (!r.ok && r.status !== 401 && r.status !== 403 && !BUSY_ST.has(r.status)) r = await call("scribe_v1", 0); // 바쁜 것이면 모델을 바꿔도 막히므로 그만둠
  if (!r.ok) return json({ error: "stt", status: r.status, detail: (await r.text()).slice(0, 200) }, 502, cors);
  const j = await r.json().catch(() => ({}));
  return json({ text: String(j.text || "").replace(/\s+/g, " ").trim() }, 200, cors);
}

// ---------- 강의 ----------
// 학생 비밀번호 저장: PBKDF2(SHA-256, 6만 번)로 바꾼 값만 저장 ("p2:" 앞붙임). 예전 값(sha "pin:" 12바이트)도 맞는지 볼 수 있음 → 로그인 성공 때 새 방식으로 바뀜
const PIN_ITER = 60000;
async function pinHash(sc, pw) { const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(pw)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode("tt-pin:" + sc), iterations: PIN_ITER }, k, 256);
  return "p2:" + [...new Uint8Array(bits)].map(x => x.toString(16).padStart(2, "0")).join(""); }
async function pinOk(sc, pw, stored) { if (!stored) return false; if (String(stored).startsWith("p2:")) return (await pinHash(sc, pw)) === stored; return (await sha("pin:" + sc + ":" + pw)) === stored; }
async function sha(t) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)); return [...new Uint8Array(d)].slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join(""); }
/* 모든 단계에 티아 선생님 설명(teach_ko)이 있게: 빠진 단계만 모아 한 번 더 써 달라고 함 */
async function fillTeach(env, steps, ban, lvl, title) {
  const miss = steps.map((x, i) => ({ x, i })).filter(({ x }) => x.type !== "intro" && !String(x.teach_ko || "").trim());
  if (!miss.length) return "";
  const brief = miss.map(({ x, i }) => { const c = { ...x }; delete c.say; return { i, step: JSON.stringify(c).slice(0, 900) }; });
  const prompt = `You are Tia, a fun, skilled Korean 학원 English teacher for 중${lvl} students. Lesson: "${title}".
For each lesson step below, write "teach_ko": what Tia says ALOUD in Korean (${ban ? "반말, like \"자, 얘들아~\", \"이거 시험에 무조건 나와!\"" : "존댓말, like \"자, 여러분~\", \"시험에 진짜 잘 나와요!\""}), length by step type: check, drill, roleplay and quiz steps only 1-2 short sentences telling the students what to do (do not explain the answer); expression, grammar and other steps 3-5 sentences: explain the expression/grammar/activity simply, when to use it, a common mistake or 암기 꿀팁, and one light joke or relatable 중학생 example. Keep English examples short. No ㅋㅋ/ㅎㅎ or emoji (it is read aloud). Do not just repeat the step text.
Steps: ${JSON.stringify(brief)}
Return JSON {"items":[{"i":number,"teach_ko":"..."}]}`;
  return prompt; }
let fillErr = "";
async function fillTeachAll(env, steps, ban, lvl, title) {
  fillErr = "";
  // 한 번에 너무 많으면 잘리므로 6단계씩 나눠서 동시에 요청
  const miss = steps.map((x, i) => i).filter(i => steps[i].type !== "intro" && !String(steps[i].teach_ko || "").trim());
  if (!miss.length) return false;
  const groups = []; for (let k = 0; k < miss.length; k += 6) groups.push(miss.slice(k, k + 6));
  let n = 0;
  await Promise.all(groups.map(async g => {
    const sub = steps.map((x, i) => g.includes(i) ? x : { ...x, teach_ko: x.teach_ko || "(skip)" });
    const prompt = await fillTeach(env, sub, ban, lvl, title);
    for (let t = 0; t < 2; t++) { try { const o = await claudeJSON(env, prompt, 12000, "claude-sonnet-5-5", "auto");
      for (const it of (o && o.items) || []) { const s = steps[+it.i]; const tx = String(it.teach_ko || "").trim(); if (s && tx && !String(s.teach_ko || "").trim() && g.includes(+it.i)) { s.teach_ko = tx.slice(0, 900); n++; } }
      break; } catch (e) { fillErr = String(e.message || e).slice(0, 160); } }
  }));
  return n > 0;
}
/* 모델이 낸 JSON 글이 조금 깨졌거나(따옴표·쉼표) 길이 제한으로 잘렸을 때 최대한 살려 읽기 */
function looseJSON(t) {
  t = String(t || "").replace(/```(?:json)?/gi, ""); const a = t.indexOf("{"); if (a < 0) return null; t = t.slice(a);
  const tryP = x => { try { return JSON.parse(x) } catch (e) { return null } };
  let o = tryP(t.slice(0, t.lastIndexOf("}") + 1)); if (o) return o;
  const noTrail = x => x.replace(/,\s*([}\]])/g, "$1");
  o = tryP(noTrail(t.slice(0, t.lastIndexOf("}") + 1))); if (o) return o;
  // 잘린 경우: 문자열·괄호를 따라가며 마지막으로 완성된 항목까지 자르고 남은 괄호를 닫음
  const st = []; let inS = false, esc = false, lastOk = -1, stackAt = [];
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (inS) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inS = false; continue }
    if (c === '"') inS = true; else if (c === "{" || c === "[") st.push(c); else if (c === "}" || c === "]") { st.pop(); lastOk = i; stackAt = st.slice() } }
  if (lastOk < 0) return null;
  const close = stackAt.slice().reverse().map(c => c === "{" ? "}" : "]").join("");
  return tryP(noTrail(t.slice(0, lastOk + 1) + close));
}
async function claudeJSON(env, prompt, max, model, noTool) {
  const r = await upFetch("https://api.anthropic.com/v1/messages", { method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: model || env.CLAUDE_MODEL || "claude-haiku-5-5", max_tokens: max,
      ...(noTool === true ? {} : { tools: [{ name: "answer", description: "Return the requested JSON object.", input_schema: { type: "object", additionalProperties: true } }],
      tool_choice: noTool === "auto" ? { type: "auto" } : { type: "tool", name: "answer" } }),
      messages: [{ role: "user", content: prompt + (noTool === true ? "\n\nOutput only the JSON object, no other text." : "\n\nReturn it by calling the answer tool with exactly that JSON object as input.") }] }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("claude " + r.status + " " + String(j.error && j.error.message || "").slice(0, 160));
  if (j.stop_reason === "max_tokens") throw new Error("too long (max_tokens)");
  const tool = (j.content || []).find(c => c.type === "tool_use");
  if (tool && tool.input && Object.keys(tool.input).length) return tool.input;
  const t = (j.content || []).map(c => c.text || "").join("");
  const o = looseJSON(t); if (!o) throw new Error("bad json"); return o;
}
// 문자열만 길이 제한하며 구조는 그대로 두는 정리 함수
function deepClean(v, depth = 0) {
  if (depth > 6) return null;
  if (typeof v === "string") return v.slice(0, 900);
  if (typeof v === "number" || typeof v === "boolean" || v === null) return v;
  if (Array.isArray(v)) return v.slice(0, 40).map(x => deepClean(x, depth + 1));
  if (typeof v === "object") { const o = {}; for (const [k, x] of Object.entries(v).slice(0, 30)) o[clean(k, 30)] = deepClean(x, depth + 1); return o; }
  return null;
}
const LESSON_TYPES = ["intro", "dialogue", "reading", "expression", "words", "grammar", "check", "drill", "roleplay", "quiz", "summary"];
/* 모델 대화 규칙: 목표 표현을 '전부' 억지로 넣다가 화제가 튀던 문제(골상학→축제 노래→떡볶이) 때문에 생김 */
const DIALOGUE_RULES = `DIALOGUE RULES (most important for the dialogue):
- ONE situation and ONE topic from the first line to the last. No topic jumps.
- Every line answers or reacts to the line right before it, like a real conversation between two 중학생 friends.
- Use the target expressions and the grammar point only where they fit naturally. It is fine if not every expression appears (the later steps teach each one). Never insert a sentence just to show the grammar.
- Facts (history, science, dates, famous people) must be accurate. If unsure, choose an everyday school-life situation instead of facts.
- At most one light joke, and it must follow from what was just said.
- Before answering, read it once as a 중학생: if any line feels random or off-topic, rewrite it.`;
/* 읽기 본문 규칙: 실제 역사(골상학·갈)를 가짜 인물(Henri Moreau)로 바꿔 쓰고, 교재 문장을 그대로 옮기던 문제 때문에 생김 */
const READING_RULES = `READING RULES (for the reading passage):
- If the topic is about REAL people, history or science, use the REAL names, dates and facts accurately. Never invent a fake person for a real event. If you are not sure of a fact, leave it out.
- Only for invented everyday stories (friends, school, family) make up your own character names, different from the source.
- The target expressions may contain sentences copied from a textbook or workbook passage. Treat them only as grammar/sentence patterns: write NEW sentences with the same grammar; never copy those sentences or any source sentence word for word.
- One clear topic from start to end; sentences connect logically like a real article or story.`;
const FACT_RULE = "ACCURACY: every fact in any step (examples, quiz, reading, dialogue) must be true. Never invent historical people, statistics or events; if unsure, use an everyday situation instead. Target expressions that look like full sentences from a source passage are patterns only — do not copy them as they are into new texts.";
/* 기초 난이도(2026-12-21, 3개 AI 합의안): 어렵다는 원인은 문법보다 분량·순서 → 문장 길이·새 단어 수치 제한, "단원 문법 항상 허용" 예외는 그 문법을 보여 주는 문장에만 */
const BASIC_RULES = lvl => `LENGTH AND LEVEL LIMITS (this is a BASIC-level lesson for 중하위권 students — keep every limit):
- Dialogue: 6-8 lines. Each line 5-9 words on average, never more than 12 words.
- Reading: 8-10 sentences, 80-110 words in total. Each sentence at most 14 words (a sentence that shows the target grammar may have up to 16).
- At most ONE new grammar point per sentence. The unit's grammar is allowed ONLY in sentences that show it; every other sentence uses simple present/past, can, will and common words.
- Any word a 중${lvl} student may not know that appears in the dialogue or reading MUST be in the "words" step (which comes BEFORE them).
- Korean teach_ko: 3-4 short sentences, under 350 characters (grammar steps: up to 5 sentences, 400 characters). One idea per sentence.
- Prefer short and clear over rich. Fewer examples, each one easy.`;
/* 예전에 만든 강의의 대화만 새 규칙으로 다시 씀 (강의 전체를 다시 만들지 않음) */
async function fixDialogue(env, steps, unit, lvl, ban) {
  const d = (steps || []).find(x => x.type === "dialogue"); if (!d) return false;
  const prompt = `You are a top Korean middle school English teacher. Rewrite the model dialogue of this lesson for 중${lvl} students.
Unit: ${unit.name}
${unit.func ? `Communicative functions: ${unit.func}\n` : ""}Target expressions: ${unit.ex.join(" | ") || "(see the lesson)"}
${unit.grammar ? `Grammar: ${unit.grammar}\n` : ""}Partner name: ${clean(d.partner, 20) || "Mina"}
${FACT_RULE}
Old dialogue (it jumps between topics; do NOT keep its problems): ${JSON.stringify((d.lines || []).map(x => x.en)).slice(0, 1500)}
${DIALOGUE_RULES}
Write 8-10 lines alternating between "Tia" and the partner.
Also write "teach_ko": what Tia says ALOUD in Korean before the dialogue (${ban ? "반말, like \"자, 얘들아~\"" : "존댓말, like \"자, 여러분~\""}), 3-4 sentences: what situation it is and which expressions to listen for. Light and fun, no emoji.
Return JSON {"say":"one short English line Tia says to start","partner":"name","lines":[{"who":"Tia" or the partner name,"en":"...","ko":"자연스러운 한국어 뜻"}],"teach_ko":"..."}`;
  for (let t = 0; t < 2; t++) {
    try {
      const o = await claudeJSON(env, prompt, 6000, "claude-sonnet-5-5", "auto");
      const lines = (Array.isArray(o && o.lines) ? o.lines : []).map(x => ({ who: clean(x.who, 20), en: clean(x.en, 300), ko: clean(x.ko, 300) })).filter(x => x.who && x.en);
      if (lines.length < 6) continue;
      d.lines = lines; if (o.partner) d.partner = clean(o.partner, 20); if (o.say) d.say = clean(o.say, 200);
      if (String(o.teach_ko || "").trim()) d.teach_ko = clean(o.teach_ko, 1200);
      return true;
    } catch (e) {}
  }
  return false;
}
/* 예전에 만든 강의의 읽기 본문만 새 규칙으로 다시 씀 (문제·해설·티아 설명 포함) */
async function fixReading(env, steps, unit, lvl, ban) {
  const r = (steps || []).find(x => x.type === "reading"); if (!r) return false;
  const old = (r.lines || []).map(x => x.en).join(" ").slice(0, 2500);
  const prompt = `You are a top Korean middle school English teacher. Rewrite the reading passage of this lesson for 중${lvl} students.
Unit: ${unit.name}
${unit.grammar ? `Grammar to use naturally at least 3 times: ${unit.grammar}\n` : ""}${unit.story || unit.text ? `Topic of the original material (Korean summary): ${(unit.story || unit.text).slice(0, 800)}\n` : ""}Target expressions (patterns only): ${unit.ex.join(" | ")}
Old passage (keep the same topic, fix its problems — e.g. a fake name for a real historical person, copied source sentences): ${old}
${READING_RULES}
${FACT_RULE}
Write 10-14 sentences at 중${lvl} level, each with a natural Korean translation. Then 3 multiple-choice comprehension questions in Korean (4 short Korean options, one clearly correct from the passage, vary the correct position).
Also write "teach_ko": what Tia says ALOUD in Korean before reading (${ban ? "반말, like \"자, 얘들아~\"" : "존댓말, like \"자, 여러분~\""}), 2-4 sentences: what the passage is about and what grammar to look for. No emoji.
Return JSON {"say":"one short English line","title_en":"..","title_ko":"..","lines":[{"en":"..","ko":".."}],"qs":[{"q_ko":"..","options":["..","..","..",".."],"answer":0,"a_ko":"정답 해설 한 줄"}],"teach_ko":".."}`;
  for (let t = 0; t < 2; t++) {
    try {
      const o = await claudeJSON(env, prompt, 8000, "claude-sonnet-5-5", "auto");
      const lines = (Array.isArray(o && o.lines) ? o.lines : []).map(x => ({ en: clean(x.en, 400), ko: clean(x.ko, 400) })).filter(x => x.en);
      const qs = (Array.isArray(o && o.qs) ? o.qs : []).map(q => ({ q_ko: clean(q.q_ko, 200), options: (Array.isArray(q.options) ? q.options : []).slice(0, 4).map(x => clean(x, 120)), answer: Math.max(0, Math.min(3, +q.answer || 0)), a_ko: clean(q.a_ko, 300) })).filter(q => q.q_ko && q.options.length === 4);
      if (lines.length < 6) continue;
      r.lines = lines; if (qs.length) r.qs = qs; if (o.title_en) r.title_en = clean(o.title_en, 120); if (o.title_ko) r.title_ko = clean(o.title_ko, 120); if (o.say) r.say = clean(o.say, 200);
      if (String(o.teach_ko || "").trim()) r.teach_ko = clean(o.teach_ko, 1200);
      return true;
    } catch (e) {}
  }
  return false;
}
/* 선생님 캐릭터 이름: 엘리 → 티아(2026-12). 예전에 저장된 강의·대화 문구도 보여 줄 때 바꿈.
   강의 대화의 말하는 사람 표시(who)는 화면 코드가 쓰는 내부 이름 "Ellie" 그대로 둠 */
const TIA = s => String(s).replace(/\bEllie\b/g, "Tia").replace(/엘리/g, "티아");
function tiaFix(o, k) { if (typeof o === "string") return k === "who" ? (/^(Tia|Ellie)$/i.test(o) ? "Ellie" : o) : TIA(o);
  if (Array.isArray(o)) return o.map(x => tiaFix(x)); if (o && typeof o === "object") { const r = {}; for (const [kk, v] of Object.entries(o)) r[kk] = tiaFix(v, kk); return r; } return o; }
// 기초 강의 길이 점검(생성 뒤): 넘치면 경고만 남김(다시 만들지는 않음 — 비용). 선생님·운영 확인용
function lengthWarn(steps) { const wc = t => (String(t || "").match(/[A-Za-z']+/g) || []).length, w = [];
  const d = steps.find(x => x.type === "dialogue"); if (d) { const L = d.lines || []; if (L.length > 8) w.push("dlg_lines:" + L.length); const mx = Math.max(0, ...L.map(l => wc(l.en))); if (mx > 12) w.push("dlg_max:" + mx); }
  const r = steps.find(x => x.type === "reading"); if (r) { const L = r.lines || [], tot = L.reduce((a, l) => a + wc(l.en), 0), mx = Math.max(0, ...L.map(l => wc(l.en))); if (L.length > 10) w.push("rd_sent:" + L.length); if (tot > 120) w.push("rd_words:" + tot); if (mx > 16) w.push("rd_max:" + mx); }
  steps.forEach((x, i) => { const n = String(x.teach_ko || "").length; if (n > (x.type === "grammar" ? 450 : 400)) w.push("teach" + i + ":" + n); });
  return w; }
async function lesson(b, env, cors) {
  const u = b.unit || {}; const lvl = [1, 2, 3].includes(+b.lvl) ? +b.lvl : 2; const ban = b.tone === "ban";
  const unit = { name: clean(u.name, 80), ex: (u.ex || []).slice(0, 12).map(x => clean(x, 120)), words: (u.words || []).slice(0, 30).map(x => clean(x, 60)), text: clean(u.text, 3000), grammar: clean(u.grammar, 120), gex: clean(u.gex, 160), func: clean(u.func, 160), book: clean(u.book, 60), story: clean(u.story, 800) };
  if (!unit.ex.length && !unit.text && !unit.grammar) return json({ error: "empty" }, 400, cors);
  const basic = b.diff === "basic"; // 기초 난이도: 따로 저장(기존 강의=표준은 그대로 씀)
  const key = "lesson:" + await sha(JSON.stringify(basic ? [lvl, unit, 8, ban ? "ban" : "jon", "basic"] : [lvl, unit, 7, ban ? "ban" : "jon"]));
  if (env.DATA && !b.fresh) { const c = await env.DATA.get(key, "json");
    if (c) { const missing = Array.isArray(c.steps) && c.steps.some(x => x.type !== "intro" && !String(x.teach_ko || "").trim());
      let dirty = false;
      if (missing && !b.nofill) { if (await fillTeachAll(env, c.steps, ban, lvl, c.title || unit.name)) dirty = true; else c.fe = fillErr || "none"; }
      if (!b.nofill && Array.isArray(c.steps)) {
        const [d1, r1] = await Promise.all([
          !c.dv && c.steps.some(x => x.type === "dialogue") ? fixDialogue(env, c.steps, unit, lvl, ban) : false,
          !c.rv && c.steps.some(x => x.type === "reading") ? fixReading(env, c.steps, unit, lvl, ban) : false]);
        if (d1) { c.dv = 2; dirty = true; } if (r1) { c.rv = 2; dirty = true; }
      }
      if (dirty) await env.DATA.put(key, JSON.stringify(c), { expirationTtl: 60 * 60 * 24 * 120 });
      return json(c, 200, cors); } }
  const prompt = `You are a top Korean middle school English teacher with 20 years at a hakwon (학원). ${basic ? `Write a SHORT, CLEAR 10-12 minute BASIC-level lesson for grade ${lvl} (중${lvl}) students who find English hard, taught in an app by "Tia", a cheerful tiger teacher. Teach every target expression and grammar point of the unit (they are on the school exam), but keep each step short and easy: few examples, short sentences, new words first.` : `Write a COMPLETE, RICH 15-20 minute lesson for grade ${lvl} (중${lvl}) students, taught in an app by "Tia", a cheerful tiger teacher. Students should feel they really learned something: explanations as clear, detailed and exam-aware as a great 학원 강사, not childish, not thin.`}

${unit.book ? `Textbook: ${unit.book} 중${lvl} 영어 교과서 (2022 개정). Match this unit's topic, communicative functions and grammar exactly, but write all dialogues and examples yourself; never reproduce the textbook's own text.\n` : ""}Unit: ${unit.name}
${unit.func ? `Communicative functions (의사소통 기능): ${unit.func}\n` : ""}Target expressions: ${unit.ex.join(" | ") || (unit.func ? "(write 4 key expressions that perform the communicative functions above, the kind a Korean 중학교 exam asks about: e.g. 2 for each function)" : "(choose 3-4 key expressions from the material)")}
Grammar point(s): ${unit.grammar || "(choose the main grammar point that fits)"}${unit.gex ? ` — e.g. ${unit.gex}` : ""}
Key words: ${unit.words.join(", ") || "(choose 8-10 useful words)"}
${unit.story ? `What the textbook's reading passage (본문) is about, summarized in Korean: ${unit.story}\n` : ""}${unit.text ? `The academy's own lesson material (base situations and vocabulary on it; do not copy long passages):\n${unit.text}\n` : ""}
${DIALOGUE_RULES}

${READING_RULES}

${FACT_RULE}
${basic ? "\n" + BASIC_RULES(lvl) + "\n" : ""}
MAKE IT FUN — middle schoolers said the lessons feel stiff. Be the teacher students actually like: playful, witty, a bit dramatic, never cringe or babyish.
- Examples, drills and quiz sentences use things 중학생 really care about (in the dialogue, pick only ONE of these as its situation; never mix several): 급식 메뉴, 매점, 시험 기간, 수행평가, 체육대회, 수학여행, 게임, 웹툰, 아이돌 콘서트, 반려동물, 유튜브, 편의점 간식, 친구랑 떡볶이, 늦잠. Small funny twists are welcome (e.g. a cat who ignores homework, a friend who eats 3 bowls of 라면).
- In teach_ko, add one light joke, funny comparison or 암기 꿀팁/말장난 per expression or grammar step (e.g. "so ~ that은 '너무 ~해서 결국 ~했다'의 드라마 공식이야"), and react like a person ("이거 진짜 꿀팁", "다들 여기서 한 번씩 틀려").
- Keep the content accurate and exam-ready; fun is the wrapping, not a replacement.
${gradeRule(lvl).replace("for how you speak", "for every English sentence in the lesson")}
Write ALL Korean in ${ban ? "friendly 반말 (like a fun, close 학원 쌤 or older sibling: \"~해\", \"~거든\", \"~지?\")" : "friendly, soft 존댓말"}. Fill every "~" blank with real words. English must be natural and level-appropriate.
"say" on every step = what Tia says aloud in English to open the step (1-2 short sentences, warm; may start with one ElevenLabs tag like [excited] or [warmly]).
"teach_ko" is REQUIRED on every step, especially the first intro step (greet the class and say what today's lesson covers) = what Tia says ALOUD in Korean, exactly like a warm, skilled 학원 선생님 talking to the class (${ban ? '반말, spoken style: "자, 얘들아~", "여기서 진짜 중요한 거!", "이거 시험에 무조건 나와!"' : '존댓말, spoken style: "자, 여러분~", "여기서 중요한 건요,", "시험에 진짜 잘 나와요!"'}). It is read by a voice engine, so write natural speech, not a list: no bullets, no symbols like → / ~ / ( ), no tables. English words and example sentences may appear inside the Korean. ${basic ? "Length: expression steps 3-4 short sentences (meaning, when to use it, one common mistake); grammar steps up to 5 sentences (how it is built, one example, one exam tip), max 400 characters; intro, words, dialogue, reading, summary 2-3 sentences; check, drill, roleplay, quiz 1 sentence. Max 350 characters except grammar." : "Length: expression and grammar steps 5-8 sentences that really TEACH (what it means, how it is built, when to use it, a common mistake and why, an exam tip); intro, dialogue, reading, words, summary 3-4 sentences; check, drill, roleplay, quiz 1-2 sentences telling the students what to do. Max 600 characters."}

${basic ? `Steps, in this exact order (new words and expressions come BEFORE the dialogue and reading, so students already know them):
1. {"type":"intro","say":..,"title_ko":"오늘의 수업 제목","goals_ko":["오늘 배울 것 1","2","3"],"situation_ko":"이 표현들이 실제로 쓰이는 상황 1-2문장"}
2. {"type":"words","say":..,"items":[{"en":..,"ko":"뜻","ex":"very short example sentence (max 8 words)"}]} — 6-8 words: the key words of the unit PLUS every less common word you will use in the dialogue and reading.
3. One step per target expression: {"type":"expression","say":..,"en":"the expression","meaning_ko":"뜻","when_ko":"언제 쓰는지 1-2문장","alternatives":[{"en":..,"ko":..}] (at most 1),"responses":[{"en":..,"ko":..}] (at most 1, only if it is a question/offer),"mistake":{"wrong":"a typical Korean-student error","right":"corrected","why_ko":"왜 틀렸는지 한 문장"},"examples":[{"en":..,"ko":..}] (2, short)}
4. {"type":"dialogue","say":..,"partner":"a friend's English first name","lines":[{"who":"Tia" or the partner name,"en":..,"ko":..}]} — 6-8 short lines of ONE natural conversation that follows the DIALOGUE RULES, using today's words and expressions.
5. One grammar step per grammar point (if two points are separated by " / ", write TWO grammar steps): {"type":"grammar","say":..,"title_ko":"문법 이름","form_ko":"형태 (규칙을 쉬운 말로 단계별로)","meaning_ko":"의미와 쓰임 1-2문장","table":[["헤더1","헤더2"],["..",".."],..] (3-4 rows),"examples":[{"en":..,"ko":..}] (3, short),"mistakes":[{"wrong":..,"right":..,"why_ko":..}] (2),"exam_tip_ko":"내신 포인트 1-2문장"}
6. {"type":"reading","say":..,"title_en":"English title of the passage","title_ko":"제목 뜻","lines":[{"en":..,"ko":..}],"qs":[{"q_ko":"내용 확인 질문 (한국어)","options":["보기1","보기2","보기3","보기4"],"answer":0,"a_ko":"정답 해설 한 줄 (한국어)"}]} — an ORIGINAL reading passage: 8-10 short sentences (80-110 words), using the grammar point(s) 2 times naturally. ${unit.story || unit.text ? "Cover the SAME topic as the reading described above so students recognize it, but write every sentence yourself in your own words and never reproduce the source text. Follow the READING RULES." : "Choose a topic that fits the unit."} 2 multiple-choice questions in "qs": 4 short Korean options each, "answer" = index 0-3, vary the correct position.
7. Three steps {"type":"check","say":..,"q_ko":"문제 지시문","q_en":"English sentence with ___ (or empty)","options":["A","B","C","D"],"answer":0-3,"why_ko":"해설 한 문장"} — easy to medium, exam style, mix grammar and expressions.
8. {"type":"drill","say":..,"base_en":"short model sentence","base_ko":"뜻","swaps":[{"cue_ko":"이 부분을 바꿔서 말해 보세요: ...","answer":"new full English sentence"}]} — 3 swaps.
9. {"type":"roleplay","say":..,"situation_ko":"상황 설명","lines":[{"who":"Tia","en":..,"ko":..},{"who":"You","hint_ko":"학생이 할 말 힌트(한국어)","answer":"short model English answer"}]} — 4-6 lines alternating, student speaks 2-3 times using today's expressions.
10. Three steps {"type":"quiz","say":..,"ko":"${ban ? "이 말을 영어로 해 봐" : "이 말을 영어로 해 보세요"}: ...","answer":..,"accept":[other correct answers]} — short sentences.
11. {"type":"summary","say":..,"points_ko":["핵심 정리 3개"],"key_en":["오늘의 핵심 문장 3개"],"mission_ko":"오늘의 미션 (짧게)"}

` : `Steps, in this exact order:
1. {"type":"intro","say":..,"title_ko":"오늘의 수업 제목","goals_ko":["오늘 배울 것 1","2","3"],"situation_ko":"이 표현들이 실제로 쓰이는 상황 2-3문장"}
2. {"type":"dialogue","say":..,"partner":"a friend's English first name","lines":[{"who":"Tia" or the partner name,"en":..,"ko":..}]} — 8-10 lines of ONE natural conversation that follows the DIALOGUE RULES below.
2b. {"type":"reading","say":..,"title_en":"English title of the passage","title_ko":"제목 뜻","lines":[{"en":..,"ko":..}],"qs":[{"q_ko":"내용 확인 질문 (한국어)","options":["보기1","보기2","보기3","보기4"],"answer":0,"a_ko":"정답 해설 한 줄 (한국어)"}]} — an ORIGINAL reading passage like a textbook 본문: 10-14 sentences at 중${lvl} level, using the grammar point(s) at least 3 times naturally. ${unit.story || unit.text ? "Cover the SAME topic, situations and kind of characters as the reading described above so students recognize it, but write every sentence yourself in your own words and never reproduce the source text. Follow the READING RULES below." : "Choose a topic that fits the unit."} 3 multiple-choice questions in "qs": 4 short Korean options each (one clearly correct from the passage, three plausible but wrong), "answer" = index 0-3 of the correct option, vary the correct position.
3. One step per target expression: {"type":"expression","say":..,"en":"the expression","meaning_ko":"뜻","when_ko":"언제·누구에게 쓰는지 2-3문장","nuance_ko":"뉘앙스나 주의할 점","alternatives":[{"en":..,"ko":..}] (2-3 similar ways),"responses":[{"en":..,"ko":..}] (2-3 ways to answer it, if it is a question/offer; else useful follow-ups),"mistake":{"wrong":"a typical Korean-student error","right":"corrected","why_ko":"왜 틀렸는지"},"examples":[{"en":..,"ko":..}] (3)}
4. {"type":"words","say":..,"items":[{"en":..,"ko":"뜻","ex":"short example sentence"}]} — 8-10 words.
5. One grammar step per grammar point (if two points are separated by " / ", write TWO grammar steps): {"type":"grammar","say":..,"title_ko":"문법 이름","form_ko":"형태 (규칙을 단계별로, 여러 줄 가능)","meaning_ko":"의미와 쓰임","table":[["헤더1","헤더2",..],["..",".."],..] (a conjugation/comparison table; 3-6 rows),"examples":[{"en":..,"ko":..}] (4),"mistakes":[{"wrong":..,"right":..,"why_ko":..}] (2-3),"exam_tip_ko":"내신 시험에 자주 나오는 포인트 2-3문장"}
6. Four steps {"type":"check","say":..,"q_ko":"문제 지시문","q_en":"English sentence with ___ (or empty)","options":["A","B","C","D"],"answer":0-3,"why_ko":"해설"} — mix grammar and expressions, exam style.
7. {"type":"drill","say":..,"base_en":"model sentence","base_ko":"뜻","swaps":[{"cue_ko":"이 부분을 바꿔서 말해 보세요: ...","answer":"new full English sentence"}]} — 4 swaps.
8. {"type":"roleplay","say":..,"situation_ko":"상황 설명","lines":[{"who":"Tia","en":..,"ko":..},{"who":"You","hint_ko":"학생이 할 말 힌트(한국어)","answer":"model English answer"}]} — 6-8 lines alternating, student speaks 3-4 times using today's expressions/grammar.
9. Four steps {"type":"quiz","say":..,"ko":"${ban ? "이 말을 영어로 해 봐" : "이 말을 영어로 해 보세요"}: ...","answer":..,"accept":[other correct answers]}
10. {"type":"summary","say":..,"points_ko":["핵심 정리 4-5개"],"key_en":["오늘의 핵심 문장 3-5개"],"mission_ko":"오늘의 미션 (예: 오늘 표현으로 일기 3문장 쓰기)"}

`}Return the whole lesson as ONE JSON object: {"title":"Korean lesson title","steps":[...]}`;
  const getSteps = o => { let st = o && (o.steps ?? (o.lesson && o.lesson.steps) ?? (Array.isArray(o) ? o : null));
    if (typeof st === "string") { try { st = JSON.parse(st); } catch { st = null; } }
    return (Array.isArray(st) ? st : []).filter(x => x && LESSON_TYPES.includes(x.type)).slice(0, 40).map(x => deepClean(x)); };
  const M = env.LESSON_MODEL || "claude-sonnet-5-5", M2 = "claude-sonnet-5-5";
  let o = null, steps = [], why = "", used = "";
  for (const [model, noTool] of [[M, "auto"], [M2, true], [null, false]]) {
    try { o = await claudeJSON(env, prompt, 24000, model, noTool); steps = getSteps(o); used = model || "haiku"; if (steps.length >= 5) break; why = "few steps: " + steps.length + " keys: " + Object.keys(o || {}).join(","); }
    catch (e) { why += " | " + (model || "haiku") + ": " + String(e.message || e).slice(0, 120); }
  }
  if (steps.length < 5) return json({ error: "lesson_empty", detail: why.slice(0, 600) }, 502, cors);
  // 도입은 늘 티아 선생님의 '오늘 배울 것' 안내로 시작 (모델이 빠뜨려도 채움)
  { const t0 = clean((o && (o.title || (o.lesson && o.lesson.title))) || "", 80) || unit.name;
    let intro = steps.find(x => x.type === "intro");
    if (!intro) { intro = { type: "intro", goals_ko: [] }; steps.unshift(intro); }
    else if (steps[0] !== intro) { steps.splice(steps.indexOf(intro), 1); steps.unshift(intro); }
    if (!String(intro.teach_ko || "").trim()) { const g = (intro.goals_ko || []).slice(0, 3).join(", ");
      intro.teach_ko = ban ? `자, 얘들아 안녕! 오늘은 「${t0}」 단원이야.${g ? ` 오늘 배울 건 ${g}.` : ""} 하나씩 따라오면 시험에서도 자신 있게 쓸 수 있어. 그럼 시작해 보자!`
        : `자, 여러분 안녕하세요! 오늘은 「${t0}」 단원이에요.${g ? ` 오늘 배울 건 ${g}예요.` : ""} 하나씩 따라오면 시험에서도 자신 있게 쓸 수 있어요. 그럼 시작해 볼까요?`; } }
  await fillTeachAll(env, steps, ban, lvl, clean((o && (o.title || (o.lesson && o.lesson.title))) || "", 80) || unit.name);
  const out = { v: 5, tf: 1, dv: 2, rv: 2, ...(basic ? { diff: "basic", lw: lengthWarn(steps) } : {}), title: clean((o && (o.title || (o.lesson && o.lesson.title))) || "", 80) || unit.name, steps, m: used, w: why.slice(0, 300) };
  if (env.DATA) await env.DATA.put(key, JSON.stringify(out), { expirationTtl: 60 * 60 * 24 * 120 });
  const res = json(out, 200, cors); res.headers.set("x-lesson", "new"); return res;
}
async function check(b, env, cors) {
  const said = clean(b.said, 300), ans = clean(b.answer, 200), ko = clean(b.ko, 200);
  if (!said) return json({ ok: false, tip: "" }, 200, cors);
  try {
    const o = await claudeJSON(env, `A Korean middle school student was asked (in Korean): "${ko}". Model answer: "${ans}". The student said (speech-to-text, ignore punctuation/case): "${said}".
Is it an acceptable, natural answer with the same meaning? Be encouraging but accurate. Return ONLY JSON: {"ok":true/false,"tip":"한국어 한 문장 피드백 (틀렸으면 어디를 고치면 되는지)"}`, 200);
    return json({ ok: !!o.ok, tip: clean(o.tip, 200) }, 200, cors);
  } catch { return json({ ok: false, tip: "" }, 200, cors); }
}

async function translate(b, env, cors) {
  const text = stripTags(b.text).slice(0, 800);
  if (!text) return json({ ko: "" }, 200, cors);
  const ask = async model => {
    const r = await upFetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model, max_tokens: 1200,
        system: "You translate replies from an English-tutor app for Korean middle school students. Translate the whole text faithfully, including safety or wellbeing messages and helpline numbers. Never stop early, never add anything.",
        messages: [{ role: "user", content: `Translate into natural casual Korean (반말, 친구 말투). Output only the translation.\n\n${text}` }] }),
    });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, done: j.stop_reason === "end_turn", ko: (j.content || []).map(c => c.text || "").join("").trim() };
  };
  let o = await ask(env.CLAUDE_MODEL || "claude-haiku-5-5");
  // 끝까지 번역하지 못했거나(안전 관련 문장 등) 너무 짧으면 다른 모델로 한 번 더
  if (!o.ok || !o.done || o.ko.length < text.length * 0.25) { const o2 = await ask("claude-sonnet-5-5"); if (o2.ok && o2.ko.length > o.ko.length) o = o2; }
  if (!o.ok && !o.ko) return json({ error: "claude" }, 502, cors);
  return json({ ko: o.ko }, 200, cors);
}

// 교재 본문 그대로 베낀 문장·요약을 걸러 내고 경고를 만든다 (저작권): 교재 글자(공백·기호 뺀 것)에 그대로 들어 있으면 베낀 것으로 본다
const normC = t => String(t || "").toLowerCase().replace(/[^a-z0-9가-힣]+/g, "");
const verbatim = (x, docN) => { const n = normC(x); return n.length >= 14 && docN.includes(n); };
function copiedRun(text, docN, win = 24) { const n = normC(text); for (let i = 0; i + win <= n.length; i += 6) if (docN.includes(n.slice(i, i + win))) return true; return false; }
const SUM_MAX = 300;
function guardUnit(u, docN) { // 추출 결과를 정리: 패턴 + 새 예문, 요약 300자, 베낀 흔적은 빼고 경고
  const warn = []; let removed = 0;
  const ex = (u.ex || []).map(x => clean(x, 120).trim()).filter(Boolean).filter(x => { if (/~/.test(x) || !docN || !verbatim(x, docN)) return true; removed++; return false; });
  if (removed) warn.push(`목표 표현 ${removed}개가 교재 문장 그대로라 뺐어요. 패턴(예: be + p.p. + by ~)으로 직접 고쳐 넣어 주세요.`);
  let gex = clean(u.gex, 160).trim(); if (gex && docN && verbatim(gex, docN)) { gex = ""; warn.push("문법 예문이 교재 문장 그대로라 뺐어요. 새 예문을 넣어 주세요."); }
  let exs = (u.exs || []).map(x => clean(x, 160).trim()).filter(Boolean); const n0 = exs.length; exs = exs.filter(x => !docN || !verbatim(x, docN)); if (exs.length < n0) warn.push("새 예문 중 교재 문장과 같은 것은 뺐어요.");
  let text = clean(u.text, 2000).trim(); if (text.length > SUM_MAX) { text = text.slice(0, SUM_MAX); warn.push(`단원 요약이 길어서 ${SUM_MAX}자로 줄였어요. 교재 본문을 옮기지 말고 짧게 요약해 주세요.`); }
  if (docN && text && copiedRun(text, docN)) warn.push("단원 요약에 교재 본문과 같은 문장이 있는 것 같아요. 직접 다시 요약해 주세요 (저작권).");
  return { ex, gex, exs: exs.slice(0, 12), text, warn };
}
async function extractDoc(b, env, cors) {
  const doc = String(b.doc || "").replace(/\s+\n/g, "\n").slice(0, 60000);
  const lvl = [1, 2, 3].includes(+b.lvl) ? +b.lvl : 0;
  const prompt = `Below is the text of an English learning material that a Korean middle school English academy (학원) uses${lvl ? ` for grade ${lvl} (중${lvl})` : ""}: a workbook, handout, or the academy's own textbook. Split it into teaching units (one per lesson/chapter/week; if it is one short handout, return one unit; at most 10).
For each unit return:
{"name":"short unit name (keep the material's own lesson title if it has one, e.g. \"Lesson 3. My Weekend\")","func":"communicative function(s) in Korean, e.g. 계획 묻고 답하기","grammar":"main grammar point(s) in Korean with the English form, e.g. to부정사의 명사적 용법 / 수여동사","gex":"one NEW short example sentence of that grammar that you write yourself (not a sentence from the material)","ex":["4-8 key sentence PATTERNS students should learn to SAY, written as patterns with ~ for blanks (e.g. \"be + p.p. + by ~\", \"Can I ~?\", \"I'm going to ~.\"). NEVER copy a sentence from the material here."],"exs":["one NEW example sentence you write yourself for each pattern above, in the same order. It must NOT appear in the material."],"words":["up to 20 key English words or phrases"],"text":"a SHORT Korean summary (2-3 sentences, max 300 characters) of the topic and situation, in your own words. Do NOT copy or translate the reading or dialogue text."}
Return ONLY JSON: {"units":[...]}
--- MATERIAL ---
${doc}`;
  const r = await upFetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: env.DOC_MODEL || "claude-sonnet-5-5", max_tokens: 8000, messages: [{ role: "user", content: prompt }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: "claude", detail: j?.error?.message || r.status }, 502, cors);
  const t = (j.content || []).map(c => c.text || "").join("").replace(/```(?:json)?/gi, "");
  const s = t.indexOf("{"), e = t.lastIndexOf("}");
  try {
    const o = JSON.parse(t.slice(s, e + 1));
    const docN = normC(doc);
    const units = (Array.isArray(o.units) ? o.units : []).slice(0, 10).map(u => { const g = guardUnit(u, docN);
      return { name: clean(u.name, 80), func: clean(u.func, 160), grammar: clean(u.grammar, 120), gex: g.gex, ex: g.ex.slice(0, 12), exs: g.exs, words: (u.words || []).slice(0, 30).map(x => clean(x, 60)), text: g.text, warn: g.warn }; });
    return json({ units }, 200, cors);
  } catch { return json({ error: "parse" }, 502, cors); }
}
async function extract(b, env, cors) {
  if (typeof b.doc === "string" && b.doc.trim()) return extractDoc(b, env, cors);
  const img = String(b.image || "");
  const m = img.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return json({ error: "image" }, 400, cors);
  if (m[2].length > 7_000_000) return json({ error: "too_big" }, 413, cors);
  const prompt = `This is a photo of a page from a Korean middle school English textbook or academy workbook that the teacher uses in class.
Return ONLY JSON: {"name":"short unit name in Korean (e.g. 3과 My Weekend)","ex":["3-6 key sentence PATTERNS from the page, written as patterns with ~ for blanks (e.g. \"be + p.p. + by ~\", \"Can I ~?\"). NEVER copy a sentence from the page here."],"exs":["one NEW example sentence you write yourself for each pattern, in the same order (not a sentence from the page)"],"words":["up to 20 key English words or phrases"],"text":"a SHORT Korean summary (2-3 sentences, max 300 characters) of the situation and topic on the page, in your own words. Do NOT transcribe, quote or translate the page's dialogue or reading text."}
If something is not on the page, use an empty value.`;
  const r = await upFetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: env.VISION_MODEL || env.CLAUDE_MODEL || "claude-haiku-5-5", max_tokens: 2500,
      messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } }, { type: "text", text: prompt }] }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: "claude", detail: j?.error?.message || r.status }, 502, cors);
  const t = (j.content || []).map(c => c.text || "").join("").replace(/```(?:json)?/gi, "");
  const s = t.indexOf("{"), e = t.lastIndexOf("}");
  try { const o = JSON.parse(t.slice(s, e + 1)); const g = guardUnit(o, ""); return json({ name: clean(o.name, 80), ex: g.ex, exs: g.exs, words: (o.words || []).map(x => clean(x, 60)), text: g.text, warn: g.warn }, 200, cors); }
  catch { return json({ error: "parse" }, 502, cors); }
}

// ---------- 학생 코드·기록 ----------
const ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = taken => { for (;;) { let c = ""; const a = crypto.getRandomValues(new Uint8Array(6)); for (const x of a) c += ALPH[x % ALPH.length]; if (!taken.has(c)) return c; } };
const sKey = aid => aid === "main" ? "students" : "students:" + aid;
const cKey = aid => aid === "main" ? CUR_KEY : CUR_KEY + ":" + aid;
const getStudents = async (env, aid = "main") => (env.DATA && await env.DATA.get(sKey(aid), "json")) || {};
const kday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const getAcademies = async env => (env.DATA && await env.DATA.get("academies", "json")) || {};
// 이용량: 학원별 한 달 한 개 문서 {d:{날짜:{chat,check,lesson,tts}}}
// 지표: 학원별 한 달 한 문서 {d:{날짜:{chat,check,tts,lesson,stt,translate,tries,ok,done,act:{학생코드:횟수}}}}
/* 같은 키 몰아 쓰기: 한 반이 동시에 쓰면 학원 사용량(use:)·학생 기록(stats:)을 같은 키에 1초에 여러 번 써서 KV 한도(같은 키 1초 1번)에 걸리고
   동시에 읽고-고치고-쓰다가 서로 덮어씀. → 이 서버 안에서는 키마다 줄을 세워, 잠깐 모은 변경을 한 번에 적용해 한 번만 씀(같은 키는 1.1초 간격) */
const KVQ = new Map(), KV_SKIP = Symbol("skip");
// 주의: Workers는 다른 요청이 만든 Promise·타이머를 기다리면 안 됨 → 요청끼리는 평범한 데이터(할 일 목록)만 같이 쓰고, 각 요청은 자기 타이머로 확인하며 기다림
async function kvUpdate(env, key, init, fn, ttl) {
  let q = KVQ.get(key); if (!q) KVQ.set(key, q = { jobs: [], busy: 0, last: 0 });
  const job = { fn, at: Date.now(), done: false, val: undefined, err: null }; q.jobs.push(job);
  const MS = globalThis.__KVQ_MS ?? 150, GAP = globalThis.__KVQ_GAP ?? 1100, sleep = ms => new Promise(r => setTimeout(r, ms));
  for (let tries = 0; !job.done && tries < 400; tries++) {
    const now = Date.now(), first = q.jobs.length ? q.jobs[0].at : now;
    if ((!q.busy || now - q.busy > 4000) && now >= q.last + GAP && now - first >= MS && q.jobs.length) {
      q.busy = now; const jobs = q.jobs.splice(0); let doc, changed = false;
      try { doc = (await env.DATA.get(key, "json")) || init(); } catch (e) { doc = init(); }
      for (const j of jobs) { try { const v = await j.fn(doc); if (v !== KV_SKIP) { changed = true; j.val = v; } } catch (e) { j.err = e; } }
      try { if (changed) await env.DATA.put(key, JSON.stringify(doc), ttl ? { expirationTtl: ttl } : undefined); } catch (e) {}
      if (changed) q.last = Date.now(); q.busy = 0; jobs.forEach(j => j.done = true);
    } else await sleep(Math.max(10, Math.min(60, MS || 10)));
  }
  if (!job.done) { const i = q.jobs.indexOf(job); if (i >= 0) q.jobs.splice(i, 1); return undefined; } // 너무 오래 걸리면 포기(기록 한 번 빠짐)
  if (job.err) throw job.err; return job.val;
}
const statsInit = () => ({ n: 0, w: 0, fixes: [], used: {}, days: [] });
async function addUsage(env, aid, patch) {
  if (!env.DATA) return; const day = kday(), key = "use:" + aid + ":" + day.slice(0, 7);
  return kvUpdate(env, key, () => ({ d: {} }), u => { u.d = u.d || {}; const d = u.d[day] || (u.d[day] = {});
    for (const [k, v] of Object.entries(patch)) {
      if (k === "act") { if (v) { d.act = d.act || {}; d.act[v] = (d.act[v] || 0) + 1; } }
      else if (typeof v === "number" && v) d[k] = (d[k] || 0) + v;
    } }, 60 * 60 * 24 * 400);
}
// 최근 몇 주 지표 (월요일 시작 주 단위)
async function weekly(env, aid, weeks = 8) {
  const now = new Date(Date.now() + 9 * 3600e3), months = new Set();
  for (let i = 0; i < weeks * 7 + 7; i += 7) months.add(new Date(now - i * 864e5).toISOString().slice(0, 7));
  const days = {};
  for (const m of months) { const u = await env.DATA.get("use:" + aid + ":" + m, "json"); if (u) Object.assign(days, u.d); }
  const mon = t => { const x = new Date(t + "T00:00:00Z"); const wd = (x.getUTCDay() + 6) % 7; return new Date(x - wd * 864e5).toISOString().slice(0, 10); };
  const W = {};
  for (const [day, d] of Object.entries(days)) { const w = mon(day); const o = W[w] || (W[w] = { week: w, act: {}, days: 0 });
    o.days++; for (const [k, v] of Object.entries(d)) { if (k === "act") Object.entries(v).forEach(([c, n]) => o.act[c] = (o.act[c] || 0) + n); else o[k] = (o[k] || 0) + v; } }
  return Object.values(W).sort((a, b) => a.week < b.week ? 1 : -1).slice(0, weeks)
    .map(o => ({ ...o, students: Object.keys(o.act).length, visits: Object.values(o.act).reduce((a, b) => a + b, 0), act: undefined }));
}
async function usedToday(env, aid) {
  if (!env.DATA) return 0; const day = kday(); const u = await env.DATA.get("use:" + aid + ":" + day.slice(0, 7), "json");
  const d = u && u.d[day] || {}; return (d.chat || 0) + (d.check || 0);
}
/* 자유 대화 하루 시간 한도(기본 10분, env FREE_SEC로 조정): 강의·강의 끝 연습·수행평가는 빼고 셈.
   실제 말한 시간 대신 글자 수로 어림: 티아 대답(초당 14자) + 학생 말(초당 12자) + 한 번에 3초 */
const isFree = b => !b.lesson && !b.practice && !b.perf;
const freeSec = (b, out) => { const said = [...(Array.isArray(b.hist) ? b.hist : [])].reverse().find(h => h.r === "Student")?.t || "";
  return Math.round(String(stripTags(out.voice || out.reply || "")).length / 14 + String(said).length / 12 + 3); };
const freeMax = env => Math.max(60, +env.FREE_SEC || 600);
async function recordStats(env, code, b, out) {
  return kvUpdate(env, "stats:" + code, statsInit, st => {
  const said = [...(Array.isArray(b.hist) ? b.hist : [])].reverse().find(h => h.r === "Student")?.t || "";
  const td = kday(); st.today = st.today && st.today.d === td ? { ...st.today, d: td, n: st.today.n + 1 } : { d: td, n: 1 };
  if (isFree(b)) st.today.fs = (st.today.fs || 0) + freeSec(b, out);
  const wn = (String(said).match(/[A-Za-z']+/g) || []).length;
  st.n += 1; st.w += wn;
  st.dn = st.dn || {}; st.dn[td] = { n: ((st.dn[td] && st.dn[td].n) || 0) + 1, w: ((st.dn[td] && st.dn[td].w) || 0) + wn };
  if (b.cur && b.cur.name) { const un = clean(b.cur.name, 80); st.tu = st.tu || {}; st.tu[un] = { ts: [...((st.tu[un] && st.tu[un].ts) || []), Date.now()].slice(-12) };
    const ks = Object.keys(st.tu); if (ks.length > 20) ks.sort((a, c) => (st.tu[a].ts.slice(-1)[0] || 0) - (st.tu[c].ts.slice(-1)[0] || 0)).slice(0, ks.length - 20).forEach(k => delete st.tu[k]); } // 반 과제 "대화 3번" 확인용
  Object.keys(st.dn).sort().slice(0, -21).forEach(k => delete st.dn[k]); // 최근 21일만 (주간 리포트용)
  if (b.perf && b.perf.last && out.rubric && /^[A-Za-z0-9_-]{1,24}$/.test(String(b.perf.id || ""))) { // 수행평가 연습 결과: 마지막 질문 답에서 한 번만 기록(같은 연습은 최신 결과로 덮어씀)
    st.perf = st.perf || {}; const old = st.perf[b.perf.id];
    st.perf[b.perf.id] = { at: Date.now(), c: out.rubric.content, a: out.rubric.accuracy, f: out.rubric.fluency, cm: clean(out.rubric.comment_ko, 300), tip: clean(out.rubric.tip_ko, 200), n: ((old && old.n) || 0) + 1 };
    const ks = Object.keys(st.perf).sort((x, y) => st.perf[y].at - st.perf[x].at); ks.slice(PERF_KEEP).forEach(k => delete st.perf[k]); }
  if (out.flag) { st.flags = st.flags || {}; st.flags[out.flag] = (st.flags[out.flag] || 0) + 1; st.flagLog = [{ t: out.flag, at: Date.now() }, ...(st.flagLog || [])].slice(0, 20); }
  const nrm = x => String(x || "").toLowerCase().replace(/[^a-z0-9가-힣]+/g, "");
  if (out.fix && out.fix.better && nrm(out.fix.better) === nrm(said)) out.fix = null;
  if (out.fixes && out.fixes.length && b.practice && b.practice.mission) { out.fixes.forEach(f => { if (nrm(f.better) !== nrm(f.said)) st.fixes.unshift({ said: clean(f.said, 200), better: clean(f.better, 200), why: clean(f.why, 200), at: Date.now() }); }); st.fixes = st.fixes.slice(0, 30); }
  else if (out.fix && out.fix.better && out.flag !== "bad") { st.fixes.unshift({ said: clean(said, 200), better: clean(out.fix.better, 200), why: clean(out.fix.why, 200), at: Date.now() }); st.fixes = st.fixes.slice(0, 30); }
  if (b.cur && Array.isArray(b.cur.ex) && Array.isArray(out.used)) {
    const u = clean(b.cur.name, 80) || "단원"; const set = new Set(st.used[u] || []);
    out.used.forEach(i => { if (Number.isInteger(i) && b.cur.ex[i]) set.add(clean(b.cur.ex[i], 120)); });
    if (set.size) st.used[u] = [...set];
  }
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  if (st.days[0] !== day) st.days = [day, ...st.days].slice(0, 60);
  st.last = Date.now();
  });
}

// ---------- 원장님 체험 (로그인 없이, 샘플 단원 1개, 횟수 상한) ----------
// 상한 [체험 한 번당, 하루 전체]: 대화 15/200, 음성(저장돼 있지 않은 새 음성) 60/300 — 나머지는 비용 보호용 기본값. DEMO_CAPS(JSON)로 바꿀 수 있음
const DEMO_CAPS = { chat: [15, 200], check: [30, 300], tts: [60, 300], stt: [20, 150], translate: [20, 200], lesson: [4, 10], start: [0, 100] };
// 베타 체험(기본 켜짐, env BETA="0"이면 원래 체험으로): 막기 전까지 계속 쓸 수 있게 체험 아이디를 60일 유지, 상한은 "체험 아이디 하루" 기준
// [체험 아이디 하루, 전체 하루] — 전체 하루 상한은 비용 보호(넘으면 그날만 쉼). DEMO_CAPS(JSON)로 바꿀 수 있음
const BETA_CAPS = { chat: [40, 1500], check: [60, 2000], tts: [200, 2500], stt: [60, 1500], translate: [40, 1000], lesson: [6, 30], start: [0, 300] };
const isBeta = env => env.BETA !== "0";
const demoCaps = env => { let o = {}; try { o = JSON.parse(env.DEMO_CAPS || "{}"); } catch {} return { ...(isBeta(env) ? BETA_CAPS : DEMO_CAPS), ...o }; };
const DEMO_UNIT = { id: "demo1", name: "체험 단원 · 허락 구하기", lvl: 2, func: "허락 구하기",
  grammar: "May I + 동사원형 ~? (허락 구하기)", gex: "May I use your pen?",
  ex: ["May I borrow your pen?", "Sure, here you are.", "Can I open the window?", "Sorry, you can't."],
  words: ["borrow", "pen", "window", "sure", "sorry", "ask", "permission", "classroom"],
  text: "교실에서 친구나 선생님께 물건을 빌리거나 허락을 구하는 상황. 공손하게 부탁하고, 허락하거나 거절하는 말을 연습한다." };
const BETA_MSG = "오늘 체험은 여기까지예요! 내일 또 와서 티아랑 이야기해요 🐯 (베타 기간 동안 매일 쓸 수 있어요)";
const DEMO_MSG = { chat: "체험 대화는 여기까지예요! 티아와 신나게 이야기해 주셔서 고마워요 🐯", check: "체험 말하기 연습 횟수를 모두 썼어요. 즐겁게 체험해 주셔서 감사합니다!", tts: "체험 음성 횟수를 모두 썼어요. 글로 계속 볼 수 있어요.", stt: "체험 음성 인식 횟수를 모두 썼어요. 글로 입력해 주세요.", translate: "체험 번역 횟수를 모두 썼어요.", lesson: "체험 강의 횟수를 모두 썼어요." };
// 체험 횟수 기록: 같은 키를 반복해서 쓰지 않는다 (KV는 같은 키 1초 1번 제한, CLAUDE.md 규칙 8).
// 한 번 쓸 때마다 "겹치지 않는 새 키"(시각+무작위)를 하나 쓰고, 상한은 그 키들을 세어서(list) 확인한다.
//   dc:<체험토큰>:<종류>:<id>  = 이 체험의 횟수 (4시간 뒤 사라짐)   dd:<날짜>:<종류>:<id> = 오늘 전체 횟수 (3일 뒤 사라짐)
// 시각이 앞에 붙어 있어 정렬하면 도착 순서에 가깝다 → 상한 안에 든 순번만 통과시킨다 (동시에 여러 개 와도 상한이 거의 새지 않음).
// 저장소가 실패하면 앱은 멈추지 않는다(허용). 대신 같은 서버 안에서의 횟수(memDemo)로 한 번 더 막는다.
const GAMES = ["shoot", "match", "blocks", "run", "ox"];
const weekKey = () => { const d = new Date(Date.now() + 9 * 3600e3); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const PARENT_ASK_MAX = 10, EXAM_PAGES = 10, EXAM_DAY = 10, EXAM_KEEP = 50;
const memDemo = new Map();
const demoEvt = () => Date.now().toString(36).padStart(9, "0") + Math.random().toString(36).slice(2, 8);
async function demoTake(env, tok, kind, mode) { // mode: "take"(확인+기록) | "check"(확인만) | "mark"(기록만). 상한 넘으면 안내 문구, 아니면 null
  const cap = demoCaps(env)[kind]; if (!cap || !env.DATA) return null;
  const day = kday(), mk = tok + "|" + (isBeta(env) ? day + "|" : "") + kind, trialCap = tok ? cap[0] : 0, tp = `dc:${tok}:${isBeta(env) ? day + ":" : ""}${kind}:`;
  if (mode !== "mark" && trialCap && (memDemo.get(mk) || 0) >= trialCap) return isBeta(env) ? BETA_MSG : (DEMO_MSG[kind] || "체험 횟수를 모두 썼어요.");
  const over = async (prefix, limit, own) => { // 이 prefix의 기록 개수가 상한을 넘었는지 (own = 방금 쓴 내 키)
    const l = await env.DATA.list({ prefix, limit: limit + 2 }); const names = (l.keys || []).map(k => k.name);
    if (own) { const i = names.indexOf(own); return i < 0 ? names.length >= limit + 2 : i >= limit; } // 목록 끝에도 내 키가 안 보이면(상한 한참 뒤) 초과
    return names.length >= limit; };
  try {
    if (mode !== "mark") {
      if (trialCap && await over(tp, trialCap)) return isBeta(env) ? BETA_MSG : (DEMO_MSG[kind] || "체험 횟수를 모두 썼어요.");
      if (cap[1] && await over(`dd:${day}:${kind}:`, cap[1])) return "오늘 체험 이용이 많아 잠시 쉬어요. 내일 다시 열어 주세요.";
    }
    if (mode !== "check") {
      const id = demoEvt(), k1 = tp + id, k2 = `dd:${day}:${kind}:${id}`;
      if (trialCap) await env.DATA.put(k1, "1", { expirationTtl: isBeta(env) ? 8 * 86400 : 4 * 3600 });
      await env.DATA.put(k2, "1", { expirationTtl: 3 * 86400 });
      if (mode === "take") {
        if (trialCap && await over(tp, trialCap, k1)) return isBeta(env) ? BETA_MSG : (DEMO_MSG[kind] || "체험 횟수를 모두 썼어요.");
        if (cap[1] && await over(`dd:${day}:${kind}:`, cap[1], k2)) return "오늘 체험 이용이 많아 잠시 쉬어요. 내일 다시 열어 주세요.";
      }
    }
  } catch (e) { console.log("demo count skipped", kind, String(e).slice(0, 80)); }
  if (mode !== "check") { if (memDemo.size > 5000) memDemo.clear(); memDemo.set(mk, (memDemo.get(mk) || 0) + 1); }
  return null;
}

// ---------- 반(그룹)과 주간 과제 ----------
const gKey = aid => "groups:" + aid;
const getGroups = async (env, aid) => ((env.DATA && await env.DATA.get(gKey(aid), "json")) || { groups: [] }).groups || [];
const TASK_STEPS = ["lesson", "talk"], TALK_NEED = 3;
function sanitizeGroups(inp, old, valid) {
  const oldA = new Map(); (old || []).forEach(g => (g.assign || []).forEach(a => oldA.set(a.id, a)));
  return (Array.isArray(inp) ? inp : []).slice(0, 20).map((g, i) => ({
    id: clean(g.id || "g" + Date.now().toString(36) + i, 24).replace(/[^A-Za-z0-9_-]/g, "") || "g" + i, name: clean(g.name, 30).trim() || "반 " + (i + 1),
    members: [...new Set((Array.isArray(g.members) ? g.members : []).map(x => String(x)).filter(x => valid.has(x)))].slice(0, 60),
    assign: (Array.isArray(g.assign) ? g.assign : []).slice(0, 8).map((a, k) => {
      const id = clean(a.id || "a" + Date.now().toString(36) + k, 24).replace(/[^A-Za-z0-9_-]/g, "") || "a" + k, prev = oldA.get(id);
      return { id, at: (prev && prev.at) || Date.now(), due: validDay(a.due) ? a.due : "", steps: TASK_STEPS.filter(x => (Array.isArray(a.steps) ? a.steps : []).includes(x)).length ? TASK_STEPS.filter(x => (a.steps || []).includes(x)) : ["lesson"],
        unit: { k: clean(a.unit && a.unit.k, 60), name: clean(a.unit && a.unit.name, 80), lvl: [1, 2, 3].includes(+(a.unit && a.unit.lvl)) ? +a.unit.lvl : 0 } }; }).filter(a => a.unit.name),
    // 내신 말하기 수행평가 대비: 주제 + 조건 + 티아가 물을 질문(최대 5개)
    perf: (Array.isArray(g.perf) ? g.perf : []).slice(0, 6).map((p, k) => ({
      id: clean(p.id || "p" + Date.now().toString(36) + k, 24).replace(/[^A-Za-z0-9_-]/g, "") || "p" + k, title: clean(p.title, 40).trim(), conds: clean(p.conds, 400).trim(),
      qs: (Array.isArray(p.qs) ? p.qs : []).map(x => clean(x, 200).trim()).filter(Boolean).slice(0, 5), due: validDay(p.due) ? p.due : "" })).filter(p => p.title && p.qs.length),
    // 강의 난이도(반마다 선생님이 고름): "basic"=기초(짧고 쉬운 판), 그 밖=표준
    diff: g.diff === "basic" ? "basic" : "std",
    // 수업 시간표(출석·지각 판단용): 요일(0=일~6=토) + 시작 시각 + 지각 기준 분
    sched: g.sched && typeof g.sched === "object" ? { days: [...new Set((Array.isArray(g.sched.days) ? g.sched.days : []).map(Number).filter(d => d >= 0 && d <= 6))].sort(), start: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(g.sched.start || "")) ? g.sched.start : "", grace: Math.max(0, Math.min(60, Math.floor(+g.sched.grace) || 5)) } : (old || []).find(o => o.id === g.id)?.sched || null }));
}
// 한 학생의 한 과제 진행 상태 (강의 끝까지 + 대화 3번, 과제를 낸 뒤의 기록만 셈)
function taskState(st, a) {
  const un = a.unit.name, L = (st.lessons || []).find(l => l.u === un && l.at >= a.at);
  const lesson = !!(L && L.of && L.step >= L.of), started = !!(L && L.step > 0);
  const n = (((st.tu || {})[un] || {}).ts || []).filter(t => t >= a.at).length, talk = n >= TALK_NEED;
  const need = a.steps || ["lesson"], done = need.every(x => x === "lesson" ? lesson : talk);
  return { lesson, talk, talkN: Math.min(n, TALK_NEED), state: done ? "done" : (started || n > 0 || lesson || talk) ? "doing" : "none" };
}
const PERF_KEEP = 30;
function perfResult(st, pid) { const r = ((st && st.perf) || {})[pid]; return r ? { at: r.at, c: r.c, a: r.a, f: r.f, cm: r.cm || "", tip: r.tip || "", n: r.n || 1 } : null; }
function myPerf(groups, code, st) {
  const today = kday(), out = [];
  for (const g of groups) if (g.members.includes(code)) for (const p of (g.perf || [])) {
    if (p.due && addDays(p.due, 14) < today) continue;
    out.push({ id: p.id, group: g.name, title: p.title, conds: p.conds, qs: p.qs, due: p.due, result: perfResult(st, p.id) }); }
  return out;
}
async function myTasks(env, aid, code, st, groups) {
  const today = kday(), out = [];
  for (const g of groups || await getGroups(env, aid)) if (g.members.includes(code)) for (const a of g.assign) {
    if (a.due && addDays(a.due, 14) < today) continue;
    out.push({ id: a.id, group: g.name, unit: a.unit, steps: a.steps, due: a.due, ...taskState(st, a) }); }
  return out;
}

// ---------- 학부모 주간 리포트: 한 학생의 한 주 기록만 만든다 (다른 학생·코드·연락처는 절대 넣지 않음) ----------
const dayOf = ms => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(new Date(d + "T00:00:00Z").getTime() + n * 864e5).toISOString().slice(0, 10);
const mondayOf = d => { const x = new Date(d + "T00:00:00Z"); return addDays(d, -((x.getUTCDay() + 6) % 7)); };
const validDay = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""));

/* ---------- 학원 학생 관리: 출석(등원 시각·지각)·숙제·수강료 납부 기록·퇴원 ----------
   너무좋지 출퇴근처럼 날마다 한 줄: {st: ok|late|absent|excused, in: "HH:MM", hw: 1(제출)|0(미제출), hs: 숙제 점수(선생님 채점), m: 메모, by: t|s}
   출석은 학생·달마다 키 하나(att:<학원>:<학생>:<YYYY-MM>) → 선생님이 여러 학생을 빠르게 눌러도 같은 키를 겹쳐 쓰지 않음.
   수강료는 '냈다' 기록만(실제 결제는 하지 않음) */
const attKey = (aid, c, mon) => `att:${aid}:${c}:${mon}`;
const kNow = () => new Date(Date.now() + 9 * 3600e3);
const hhmm = () => kNow().toISOString().slice(11, 16);
const ATT_ST = ["ok", "late", "absent", "excused"];
const validMon = m => /^\d{4}-\d{2}$/.test(String(m || ""));
async function dayCode(env, aid, day) { const h = await sha(`daycode:${aid}:${day}:${env.ACCESS_CODE || env.TEACHER_CODE || "tiger"}`); return String(parseInt(h.slice(0, 8), 16) % 10000).padStart(4, "0"); }
function judgeLate(groups, code, day, time) { // 학생이 속한 반 중 그날 수업이 있는 반의 가장 이른 시작 시각 기준
  const wd = new Date(day + "T00:00:00Z").getUTCDay(), toM = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  const ss = groups.filter(g => g.members.includes(code) && g.sched && g.sched.start && g.sched.days.includes(wd)).map(g => g.sched);
  if (!ss.length || !time) return "ok"; const s = ss.sort((a, b) => toM(a.start) - toM(b.start))[0];
  return toM(time) > toM(s.start) + s.grace ? "late" : "ok"; }
async function putAtt(env, aid, code, day, patch) {
  const k = attKey(aid, code, day.slice(0, 7)), cur = (await env.DATA.get(k, "json")) || {}, dd = day.slice(8, 10);
  const r = { ...(cur[dd] || {}), ...patch }; Object.keys(r).forEach(x => (r[x] === null || r[x] === "") && delete r[x]);
  if (Object.keys(r).length) cur[dd] = r; else delete cur[dd];
  await env.DATA.put(k, JSON.stringify(cur), { expirationTtl: 60 * 60 * 24 * 800 }); return cur[dd] || null; }
// 학원 이름: 일반 학원은 academies 문서의 name, 기본(테스트) 학원은 acname:main 에 따로 저장
const academyName = async (env, aid, acad) => acad ? acad.name : aid === "main" ? clean(await env.DATA.get("acname:main").catch(() => ""), 40) : "";
// 보호자 동의: 학원이 켜 두면(consReq) 선생님이 동의를 확인한(cons) 학생만 들어올 수 있음. 기본 학원은 KV consreq:main
const consNeeded = async (env, aid, acad) => aid === "main" ? (await env.DATA.get("consreq:main")) === "1" : !!(acad && acad.consReq);
const CONS_MSG = "보호자 동의 확인이 아직 안 됐어요. 선생님께 말씀해 주세요";
async function buildReport(env, aid, code, week) {
  const all = await getStudents(env, aid), me = all[code]; if (!me) return null;
  const st = (await env.DATA.get("stats:" + code, "json")) || {};
  const end = addDays(week, 6), inW = d => d >= week && d <= end;
  let spoken = 0, words = 0; for (const [d, v] of Object.entries(st.dn || {})) if (inW(d)) { spoken += v.n || 0; words += v.w || 0; }
  const talks = (st.talks || []).filter(t => inW(t.d));
  const used = [...new Set(talks.flatMap(t => t.used || []))].slice(0, 12);
  const seen = new Set(), fixes = [];
  const addFx = f => { const k = String(f.better).toLowerCase(); if (f.better && !seen.has(k) && fixes.length < 3) { seen.add(k); fixes.push({ said: clean(f.said, 200), better: clean(f.better, 200), why: clean(f.why, 200) }); } };
  const writes = (st.writes || []).filter(w => inW(w.d));
  writes.forEach(w => (w.fx || []).forEach(addFx));
  talks.forEach(t => (t.fx || []).forEach(addFx));
  (st.fixes || []).filter(f => f.at && inW(dayOf(f.at))).forEach(addFx);
  const units = (st.lessons || []).filter(l => l.of && l.step >= l.of && l.at && inW(dayOf(l.at))).map(l => clean(l.u || l.t, 80));
  const ac = aid === "main" ? await academyName(env, "main", null) : ((await getAcademies(env))[aid] || {}).name || "";
  return { name: me.name, academy: clean(ac, 40), week, end, days: (st.days || []).filter(inW).length, spoken, words, talks: talks.length, units: [...new Set(units)], used, fixes, writing: { count: writes.length, sentences: writes.reduce((a, w) => a + (w.n || 0), 0), units: [...new Set(writes.map(w => w.unit).filter(Boolean))].slice(0, 6) }, comment: clean((me.cmt || {})[week], 300) };
}
// 샘플 데이터 넣기 (연습 서버 전용). 다시 누르면 예전 샘플 학생을 지우고 새로 만듦 — 진짜 학생·다른 반은 건드리지 않음
async function seedSample(env, aid, acad) {
  const all = await getStudents(env, aid), idx = aid === "main" ? null : ((await env.DATA.get("scodes", "json")) || {});
  for (const [c, v] of Object.entries(all)) if (v.sample) { delete all[c]; if (idx) delete idx[c]; await env.DATA.delete("stats:" + c); }
  const mainSt = aid === "main" ? all : await getStudents(env, "main"), ac = await getAcademies(env);
  const taken = new Set([...Object.keys(all), ...Object.keys(mainSt), ...Object.keys(idx || {}), ...Object.values(ac).flatMap(a => [a.teacher, a.access])]);
  const now = Date.now(), DAY = 864e5, today = kday(), yest = addDays(today, -1), unit = "8과 샘플 단원 (Welcome)";
  const dayAt = n => now - n * DAY;
  const fx = [{ said: "I go to park yesterday.", better: "I went to the park yesterday.", why: "어제 일이라 과거시제 went를 써요." }, { said: "She like pizza.", better: "She likes pizza.", why: "주어가 she라서 likes가 돼요." }];
  const dn = (ds, n = 6, w = 40) => Object.fromEntries(ds.map(d => [d, { n, w }]));
  const lesson = (step, of, n) => ({ t: unit + " · 목표 표현", u: unit, b: "샘플 교과서", of, step, T: 10, O: step >= of ? 9 : 5, sid: "s", st: 0, so: 0, n, at: dayAt(1) });
  const talk = d => ({ id: "t" + d, d, at: now - DAY, unit, n: 6, s: 5, tot: 3, used: ["May I ~?", "Can I ~?"], fx: [fx[0]] });
  const wr = d => ({ d, at: now - DAY, unit, n: 3, text: "I went to the park. I played soccer. It was fun.", used: ["May I ~?"], fx: [fx[1]] });
  const perf = (c, a, f, n) => ({ at: dayAt(1), c, a, f, cm: "내용은 충실했어요. 과거시제를 한 번 더 써 보세요.", tip: "because로 이유를 붙여 보세요.", n });
  const wk = Array.from({ length: 7 }, (_, i) => addDays(today, -i));
  const P = [
    { name: "김가온(샘플)", lvl: 2, st: { days: wk.slice(1, 6), dn: dn(wk.slice(1, 6)), lessons: [lesson(5, 5, 1)], tu: { [unit]: { ts: [dayAt(1), dayAt(1) + 1e3, dayAt(1) + 2e3] } }, talks: [talk(yest)], writes: [wr(yest)], perf: { sp1: perf(4, 3, 5, 2) }, last: dayAt(1) } },
    { name: "이서윤(샘플)", lvl: 2, st: { days: wk.slice(1, 4), dn: dn(wk.slice(1, 4), 4), lessons: [lesson(2, 5, 1)], talks: [talk(yest)], perf: { sp1: perf(3, 2, 3, 1) }, last: dayAt(1) } },
    { name: "박도윤(샘플)", lvl: 2, st: { days: [addDays(today, -5), addDays(today, -6)], dn: dn([addDays(today, -5), addDays(today, -6)], 3, 20), lessons: [lesson(1, 5, 1)], last: dayAt(5) } },
    { name: "최하준(샘플)", lvl: 2, st: null },
    { name: "정수아(샘플)", lvl: 3, st: { days: [today, ...wk.slice(1, 3)], dn: dn([today, ...wk.slice(1, 3)], 8, 60), lessons: [lesson(5, 5, 2)], talks: [talk(yest)], writes: [wr(yest)], tu: { [unit]: { ts: [dayAt(1), dayAt(1) + 1e3, dayAt(1) + 2e3] } }, last: now } },
    { name: "한지우(샘플)", lvl: 1, st: { days: [addDays(today, -4)], dn: dn([addDays(today, -4)], 2, 10), last: dayAt(4) } },
  ];
  const codes = [];
  const mon = today.slice(0, 7);
  for (const [i, p] of P.entries()) { const c = newCode(taken); taken.add(c); codes.push(c); all[c] = { name: p.name, lvl: p.lvl, created: dayAt(10), sample: true, reg: addDays(today, -40 - i * 20), fee: 250000, pay: i < 4 ? { [mon]: { d: addDays(today, -i), amt: 250000 } } : {} }; if (idx) idx[c] = aid; }
  // 샘플 출석: 어제·그제 기록(숙제 포함), 오늘은 두 명만 등원
  for (const [i, c] of codes.entries()) { const rec = {}; const put = (d, r) => { if (d.slice(0, 7) === mon) rec[d.slice(8, 10)] = r; };
    put(addDays(today, -2), i === 2 ? { st: "absent" } : { st: "ok", in: "17:5" + i, hw: i === 3 ? 0 : 1, hs: i === 3 ? null : String(80 + i * 4), by: "t" });
    put(yest, i === 1 ? { st: "late", in: "18:12", hw: 1, by: "s" } : i === 5 ? { st: "excused", m: "병원" } : { st: "ok", in: "17:5" + i, hw: i % 3 ? 1 : 0, by: "s" });
    if (i < 2) put(today, { st: "ok", in: "17:4" + i, by: "s" });
    if (Object.keys(rec).length) await env.DATA.put(attKey(aid, c, mon), JSON.stringify(rec), { expirationTtl: 60 * 60 * 24 * 30 }); }
  await env.DATA.put(sKey(aid), JSON.stringify(all)); if (idx) await env.DATA.put("scodes", JSON.stringify(idx));
  for (let i = 0; i < P.length; i++) if (P[i].st) { const st = { n: 30, w: 200, fixes: fx.map(f => ({ ...f, at: dayAt(1) })), used: { [unit]: ["May I ~?"] }, days: [], ...P[i].st, today: { d: yest, n: 6 } }; await env.DATA.put("stats:" + codes[i], JSON.stringify(st)); }
  const gs = (await getGroups(env, aid)).filter(g => g.id !== "gsample");
  gs.push({ id: "gsample", name: "샘플 중2 A반", members: codes, sched: { days: [1, 3, 5], start: "18:00", grace: 5 }, assign: [{ id: "asample", at: dayAt(3), due: addDays(today, 2), steps: ["lesson", "talk"], unit: { k: "t:sample", name: unit, lvl: 2 } }],
    perf: [{ id: "sp1", title: "내가 좋아하는 장소 소개", conds: "5문장 이상, 과거시제 1번 이상", qs: ["Where do you like to go?", "Why do you like it?", "What did you do there last weekend?"], due: addDays(today, 3) }] });
  await env.DATA.put(gKey(aid), JSON.stringify({ groups: gs }));
  return { ok: true, students: P.length, group: "샘플 중2 A반" };
}
async function progress(env, code, b) {
  return kvUpdate(env, "stats:" + code, statsInit, st => {
  if ("resume" in b) { // 마지막으로 보던 강의 위치 (기기끼리 이어 보기)
    const r = b.resume;
    if (r && typeof r === "object") st.resume = { lvl: clean(r.lvl, 2), book: clean(r.book, 60), unit: clean(r.unit, 40), name: clean(r.name, 120), i: Math.max(0, Math.min(99, Math.floor(+r.i || 0))), t: Date.now(), done: clean(r.done, 120), prevUnit: clean(r.prevUnit, 40), last: !!r.last };
    else delete st.resume;
  }
  if (b.talk && typeof b.talk === "object") { // 오늘의 대화 요약 (글만 저장, 녹음·대화 전문은 저장하지 않음)
    const t = b.talk, n0 = (v, m) => Math.max(0, Math.min(m, Math.floor(+v || 0)));
    const e = { id: clean(t.id, 60), d: kday(), at: Date.now(), unit: clean(t.unit, 80), n: n0(t.n, 999), s: n0(t.s, 999), tot: n0(t.tot, 99),
      used: (Array.isArray(t.used) ? t.used : []).slice(0, 12).map(x => clean(x, 120)),
      fx: (Array.isArray(t.fx) ? t.fx : []).slice(0, 3).map(f => ({ said: clean(f && f.said, 200), better: clean(f && f.better, 200), why: clean(f && f.why, 200) })).filter(f => f.better) };
    st.talks = [e, ...(Array.isArray(st.talks) ? st.talks : []).filter(x => !e.id || x.id !== e.id)].slice(0, 20);
    if (!st.days || st.days[0] !== e.d) st.days = [e.d, ...(st.days || [])].slice(0, 60);
    st.last = Date.now();
  }
  if (b.writing && typeof b.writing === "object") { // 단원 끝 영작: 글과 교정만 저장 (같은 날 같은 단원은 덮어씀)
    const w = b.writing, d0 = kday(), un = clean(w.unit, 80);
    const e = { d: d0, at: Date.now(), unit: un, n: Math.max(0, Math.min(20, Math.floor(+w.n || 0))), text: clean(w.text, 500), used: (Array.isArray(w.used) ? w.used : []).slice(0, 8).map(x => clean(x, 120)),
      fx: (Array.isArray(w.fx) ? w.fx : []).slice(0, 3).map(f => ({ said: clean(f && f.said, 200), better: clean(f && f.better, 200), why: clean(f && f.why, 200) })).filter(f => f.better) };
    st.writes = [e, ...(Array.isArray(st.writes) ? st.writes : []).filter(x => !(x.d === d0 && x.unit === un))].slice(0, 12);
    if (!st.days || st.days[0] !== d0) st.days = [d0, ...(st.days || [])].slice(0, 60);
    st.last = Date.now();
  }
  const title = clean(b.title, 120); if (!title) return ("resume" in b || b.talk || b.writing) ? undefined : KV_SKIP;
  const num = (v, max) => Math.max(0, Math.min(max, Math.floor(+v || 0)));
  const L = Array.isArray(st.lessons) ? st.lessons : [];
  let e = L.find(x => x.t === title);
  if (!e) { e = { t: title, u: clean(b.unit, 80), b: clean(b.book, 80), of: 0, step: 0, T: 0, O: 0, sid: "", st: 0, so: 0, n: 0 }; L.unshift(e); }
  const sid = clean(b.sid, 40), tries = num(b.tries, 999), ok = num(b.ok, 999);
  const dT = e.sid === sid ? Math.max(0, tries - e.st) : tries, dO = e.sid === sid ? Math.max(0, ok - e.so) : ok;
  const wasDone = e.of && e.step >= e.of;
  e.T += dT; e.O += dO; if (e.sid !== sid) e.n = (e.n || 0) + 1;
  e.sid = sid; e.st = tries; e.so = ok;
  e.of = num(b.of, 99) || e.of; e.step = Math.max(e.step, num(b.step, 99)); e.at = Date.now();
  if (b.unit) e.u = clean(b.unit, 80); if (b.book) e.b = clean(b.book, 80);
  st.lessons = [e, ...L.filter(x => x !== e)].slice(0, 30);
  const delta = { tries: dT, ok: dO, done: !wasDone && e.of && e.step >= e.of ? 1 : 0 };
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  if ((st.days || [])[0] !== day) st.days = [day, ...(st.days || [])].slice(0, 60);
  st.last = Date.now();
  return delta;
  });
}

/* KV 쓰기 한도(무료 플랜 하루 1,000번)를 넘어도 앱이 멈추지 않게: 캐시·통계 쓰기 실패는 조용히 넘김 */
function safeKV(env) {
  if (!env.DATA || env.DATA.__safe) return env;
  const D = env.DATA, put = D.put.bind(D), del = D.delete.bind(D);
  const W = Object.create(D); W.__safe = true;
  W.get = D.get.bind(D); W.list = D.list.bind(D); W.getWithMetadata = D.getWithMetadata ? D.getWithMetadata.bind(D) : undefined;
  W.put = async (k, v, o) => { try { return await put(k, v, o); } catch (e) { if (String(k).startsWith("sess:")) throw e; console.log("kv put skipped", k, String(e).slice(0, 80)); } };
  W.delete = async k => { try { return await del(k); } catch (e) { console.log("kv delete skipped", k); } };
  return { ...env, DATA: W };
}
async function handle(req, env, ctx) {
    env = safeKV(env);
    const origin = req.headers.get("Origin") || "";
    const allowed = [...new Set([...DEFAULT_ORIGINS, ...String(env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean)])];
    // 연습 서버(env.STAGING)는 화면과 서버가 같은 주소라 브라우저가 GET에 Origin을 안 붙임 → Sec-Fetch-Site가 same-origin이면 허용. 실제 서버는 그대로 막힘
    const stagingSame = !origin && !!env.STAGING && req.headers.get("Sec-Fetch-Site") === "same-origin";
    const ok = allowed.includes(origin) || stagingSame;
    const cors = {
      "Access-Control-Allow-Origin": ok ? origin : (allowed[0] || ""),
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Access-Code, X-Act-As",
      Vary: "Origin",
    };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    // 연습 서버는 화면과 서버가 같은 주소라 /report·/admin 은 정적 파일(report.html·admin.html)이 가로챔 → 별칭 경로(-data)로도 받음(예전 경로도 유지)
    let path = new URL(req.url).pathname;
    if (path === "/report-data") path = "/report"; else if (path === "/report-ask-data") path = "/report-ask"; else if (path === "/admin-data") path = "/admin";
    if (req.method === "GET" && path === "/") return json({ ok: true, name: "tiger-tutor-api" }, 200, cors);
    if (req.method === "GET" && path === "/health") { let kv = "none"; try { if (env.DATA) { await env.DATA.get("students"); kv = "ok"; } } catch (e) { kv = "err " + String(e.message || e).slice(0, 80); } let errors = null, busy = null, lastBackup = null; try { if (env.DATA) { const e = await errStats(env); errors = { hour: e.hour, day: e.day }; busy = await busyStats(env).catch(() => null); } if (env.BACKUP) lastBackup = await env.BACKUP.get("latest", "json"); } catch (e) {}
      // 공개 응답은 저장소 상태만. 오류 수·바쁨·백업 시각 등 자세한 내용은 운영자 코드(X-Access-Code)가 있을 때만 (감시 작업용)
      const admC = String(env.ADMIN_CODE || "").trim().toUpperCase(), hc = (req.headers.get("X-Access-Code") || "").trim().toUpperCase();
      if (!admC || hc !== admC) return json({ ok: kv === "ok", kv }, 200, cors);
      return json({ ok: kv === "ok", kv, errors, busy, lastBackup, bindings: Object.keys(env).filter(k => !/KEY|CODE|TOKEN/.test(k)) }, 200, cors); }
    // 연습 서버 전용 목소리 비교(voice.html): 정해진 문장·목소리만, 한 번 만들면 저장해 다시 씀
    if (env.STAGING && req.method === "GET" && path === "/voice-sample") return voiceSample(new URL(req.url).searchParams, env, cors, ctx);
    if (!ok) return json({ error: "origin" }, 403, cors);

    // ---- 원장님 체험 시작: 로그인 없이 4시간짜리 체험 토큰 ----
    // 원장님 직접 가입(2026-12-21): 학원 이름만 쓰면 바로 선생님 코드·학원 코드가 나옴. 운영자 승인 전에는 '승인 대기'(학생 10명·하루 사용량 적게·30일)
    if (path === "/signup" && req.method === "POST") {
      if (!env.DATA) return json({ error: "storage" }, 500, cors);
      if (await loginBlocked(env, req)) return json({ error: "blocked", detail: "잠시 뒤 다시 해 주세요" }, 429, cors);
      const b = await req.json().catch(() => ({}));
      const name = String(b.name || "").replace(/\s+/g, " ").trim().slice(0, 40), contact = String(b.contact || "").trim().slice(0, 60), who = String(b.who || "").trim().slice(0, 20);
      if (name.length < 2) return json({ error: "name", detail: "학원 이름을 2글자 이상 써 주세요" }, 400, cors);
      if (!b.agree) return json({ error: "agree", detail: "이용 안내에 동의해 주세요" }, 400, cors);
      const ip = req.headers.get("CF-Connecting-IP") || "x", day = kday();
      const jl = await env.DATA.list({ prefix: `jn:${day}:${ip}:` }).catch(() => ({ keys: [] }));
      if ((jl.keys || []).length >= 3) return json({ error: "limit", detail: "오늘은 더 만들 수 없어요. 내일 다시 하거나 문의해 주세요" }, 429, cors);
      const all = await getAcademies(env), norm = x => String(x || "").replace(/\s+/g, "").toLowerCase();
      if (Object.values(all).some(a => norm(a.name) === norm(name)) || norm(name) === norm(await env.DATA.get("acname:main").catch(() => ""))) return json({ error: "dup", detail: "같은 이름의 학원이 이미 있어요. 지점 이름을 붙여 주세요(예: 타이거영어 목동점)" }, 409, cors);
      const gIdx = (await env.DATA.get("scodes", "json")) || {};
      const taken = new Set([String(env.ACCESS_CODE || "").toUpperCase(), String(env.TEACHER_CODE || "").toUpperCase(), String(env.ADMIN_CODE || "").toUpperCase(), ...Object.keys(gIdx), ...Object.keys((await env.DATA.get("gonecodes", "json")) || {}), ...Object.values(all).flatMap(a => [a.teacher, a.access])]);
      let id; do { id = "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); } while (all[id]);
      const t = "T" + newCode(taken); taken.add(t); const a = newCode(taken);
      const until = new Date(Date.now() + 9 * 3600e3 + 30 * 864e5).toISOString().slice(0, 10);
      all[id] = { name, teacher: t, access: a, active: true, pending: true, until, maxStudents: 10, daily: 300, perStudent: 40, memo: [who && "원장 " + who, contact].filter(Boolean).join(" · ").slice(0, 200), created: Date.now(), via: "join", consReq: true };
      await env.DATA.put("academies", JSON.stringify(all));
      try { await env.DATA.put(`jn:${day}:${ip}:${Math.random().toString(36).slice(2, 8)}`, "1", { expirationTtl: 2 * 86400 }); } catch (e) {}
      ctx.waitUntil(addAlert(env, "main", { type: "join", name: "새 학원 가입", said: `${name} 가입(승인 대기)${contact ? " · " + contact : ""}` }).catch(() => {}));
      return json({ ok: true, academy: name, teacher: t, access: a, until, pending: true }, 200, cors);
    }
    if (path === "/trial/start" && req.method === "POST") {
      if (!env.DATA) return json({ error: "storage" }, 500, cors);
      const m0 = await demoTake(env, "", "start", "take"); if (m0) return json({ error: "limit", detail: m0 }, 429, cors);
      let tk = "D"; for (const x of crypto.getRandomValues(new Uint8Array(24))) tk += ALPH[x % ALPH.length];
      try { await env.DATA.put("demo:" + tk, JSON.stringify({ at: Date.now(), beta: isBeta(env) }), { expirationTtl: isBeta(env) ? 60 * 86400 : 4 * 3600 }); }
      catch { return json({ error: "busy", detail: "잠시 뒤 다시 열어 주세요" }, 503, cors); }
      return json({ ok: true, token: tk }, 200, cors);
    }

    // ---- 학부모 리포트 공개 조회: 추측 불가능한 긴 주소(토큰)로만, 그 학생 한 명의 한 주 리포트만 ----
    if (path === "/report" && req.method === "GET") {
      const tok = new URL(req.url).searchParams.get("t") || "";
      const h = { ...cors, "cache-control": "no-store", "x-robots-tag": "noindex" };
      if (!/^[a-f0-9]{48}$/.test(tok) || !env.DATA) return new Response(JSON.stringify({ error: "expired" }), { status: 404, headers: { ...h, "content-type": "application/json; charset=utf-8" } });
      const sh = await env.DATA.get("share:" + tok, "json");
      const r = sh && sh.exp > Date.now() ? await buildReport(env, sh.aid, sh.code, sh.week) : null;
      return new Response(JSON.stringify(r ? { ok: true, exp: sh.exp, ...r } : { error: "expired" }), { status: r ? 200 : 404, headers: { ...h, "content-type": "application/json; charset=utf-8" } });
    }

    // ---- 학부모 상담(티아): 리포트 링크 토큰으로만, 그 학생 한 명의 그 주 기록만 보고 답함. 링크 하나당 하루 10번 ----
    if (path === "/report-ask" && req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      const tok = String(b.t || ""), q = clean(String(b.q || ""), 400);
      if (!/^[a-f0-9]{48}$/.test(tok) || !env.DATA) return json({ error: "expired", detail: "링크가 만료되었어요. 선생님께 새 링크를 받아 주세요" }, 404, cors);
      const sh = await env.DATA.get("share:" + tok, "json");
      if (!sh || !(sh.exp > Date.now())) return json({ error: "expired", detail: "링크가 만료되었어요. 선생님께 새 링크를 받아 주세요" }, 404, cors);
      if (!q.trim()) return json({ error: "empty", detail: "질문을 적어 주세요" }, 400, cors);
      const day = kday(), pre = `pq:${tok}:${day}:`;
      const l = await env.DATA.list({ prefix: pre, limit: 12 }).catch(() => ({ keys: [] }));
      if ((l.keys || []).length >= PARENT_ASK_MAX) return json({ error: "limit", detail: "오늘은 질문을 많이 하셨어요. 내일 다시 물어보시거나 「선생님께 상담 요청」을 눌러 주세요" }, 429, cors);
      await env.DATA.put(pre + demoEvt(), "1", { expirationTtl: 2 * 86400 });
      const st = (await getStudents(env, sh.aid))[sh.code] || {};
      if (b.teacher) { // 선생님께 직접 상담 요청 → 그 학원 선생님 알림으로만
        await addAlert(env, sh.aid, { code: sh.code, name: (st.name || "학생") + " 학부모", type: "parent", risk: "low", said: q, signal: "학부모님이 상담을 요청했어요" }).catch(() => {});
        return json({ ok: true, sent: true, answer: "선생님께 전달했어요. 학원에서 연락드릴 거예요." }, 200, cors);
      }
      const r = await buildReport(env, sh.aid, sh.code, sh.week);
      if (!r) return json({ error: "expired", detail: "링크가 만료되었어요" }, 404, cors);
      const facts = JSON.stringify({ week: r.week + "~" + r.end, days: r.days, spoken: r.spoken, units: r.units, used: r.used, writing: r.writing, fixes: (r.fixes || []).slice(0, 6), teacherComment: r.comment || "" }).slice(0, 3500);
      try {
        const out = await claudeJSON(env, `너는 중학생 AI 영어 선생님 "티아"야. 학부모님이 아이의 이번 주 영어 학습에 대해 물어봐.
아래 기록(이 학생 한 명, 이번 주)만 근거로 한국어 존댓말로 3~5문장, 따뜻하고 구체적으로 답해. 부를 때는 "학부모님"(어머님·아버님이라고 넘겨짚지 말 것), 학생은 "귀 자녀"라고 불러(예: "귀 자녀는 이번 주 …"). 이름은 받지 않았으니 이름을 지어내지 말고, "아이"·"자녀분"이라고도 하지 마. 기록에 없는 건 지어내지 말고 "기록에는 아직 없어요"라고 해.
다른 학생 이야기, 성적 등수, 학원비·환불·시간표·반 변경·그만두기·불만·아이 마음 고민처럼 선생님이 정해야 하거나 민감한 질문은 짧게 공감하고 "선생님께 전달해 드릴게요"라고 한 뒤 handoff를 true로.
집에서 도와줄 방법을 물으면 아이가 자주 틀린 표현(fixes)과 쓴 표현(used)을 예로 들어 하루 5분 안에 할 수 있는 것 1~2개만 알려 줘.
기록: ${facts}
학부모 질문: ${q}
JSON {"answer":"...","handoff":false}`, 600);
        const ans = clean(TIA(String(out.answer || "")), 900), hand = !!out.handoff;
        if (hand) ctx.waitUntil(addAlert(env, sh.aid, { code: sh.code, name: (st.name || "학생") + " 학부모", type: "parent", risk: "low", said: q, signal: "학부모 질문 — 티아가 선생님께 넘김", reply: clean(ans, 300) }).catch(() => {}));
        return json({ ok: true, answer: ans || "지금은 답을 만들지 못했어요. 「선생님께 상담 요청」을 눌러 주세요.", handoff: hand }, 200, cors);
      } catch (e) { return json({ error: "busy", detail: "티아가 잠깐 바빠요. 잠시 뒤 다시 물어봐 주세요" }, 503, cors); }
    }

    // ---- 학생 로그인: 학원 코드 + 학생 코드 + 비밀번호 → 접속 토큰 ----
    if (path === "/login" && req.method === "POST") {
      if (!env.DATA) return json({ error: "storage" }, 500, cors);
      if (await loginBlocked(env, req)) return json({ error: "blocked", detail: "로그인을 너무 많이 틀렸어요. 1시간 뒤에 다시 해 주세요" }, 429, cors);
      const b = await req.json().catch(() => ({}));
      const ac = String(b.academy || "").replace(/\s+/g, "").toUpperCase(); let sc = String(b.student || "").trim().toUpperCase();
      const ACC = String(env.ACCESS_CODE || "").trim().toUpperCase(), TCH = String(env.TEACHER_CODE || env.ACCESS_CODE || "").trim().toUpperCase(), ADM = String(env.ADMIN_CODE || "").trim().toUpperCase();
      const all = await getAcademies(env);
      let lid = null, isT = false, byCode = true;
      if (ac && (ac === ACC || ac === TCH || ac === ADM)) { lid = "main"; isT = ac === TCH || ac === ADM; }
      else for (const [id, a] of Object.entries(all)) { if (a.access === ac || a.teacher === ac) { lid = id; isT = a.teacher === ac; break; } }
      if (!lid && ac) { // 학원 코드 대신 학원 이름으로
        const nm = x => String(x || "").replace(/\s+/g, "").toLowerCase(), want = nm(b.academy);
        let hit = Object.keys(all).filter(id => nm(all[id].name) === want);
        if (!hit.length) hit = Object.keys(all).filter(id => (all[id].old || []).some(o => nm(o) === want)); // 예전 이름으로도 로그인(다른 학원의 지금 이름과 겹치면 위에서 이미 그쪽으로 잡혀 제외됨)
        if (!hit.length && (want === nm(env.MAIN_NAME || "테스트") || (want && want === nm(await academyName(env, "main", null))))) hit.push("main"); // 기본 학원 = 테스트 학원. 선생님이 바꾼 이름(acname:main)으로도 로그인
        if (hit.length > 1) return json({ error: "academy", detail: "같은 이름의 학원이 있어요. 선생님께 받은 학원 코드로 넣어 주세요" }, 401, cors);
        if (hit.length === 1) { lid = hit[0]; byCode = false; } }
      if (!lid) { ctx.waitUntil(loginFail(env, req)); return json({ error: "academy", detail: "학원 이름이 맞지 않아요" }, 401, cors); }
      const A = lid === "main" ? null : all[lid];
      if (A && (A.active === false || (A.until && kday() > A.until))) return json({ error: "expired", detail: "학원 이용 기간이 끝났어요" }, 403, cors);
      if (!sc) { if (isT) return json({ token: ac, name: "선생님", role: "teacher" }, 200, cors); return json({ error: "student", detail: "학생 코드를 넣어 주세요" }, 400, cors); }
      const st = await getStudents(env, lid);
      if (!st[sc]) { // 학생 코드 대신 이름으로도 들어올 수 있어요
        const nm = x => String(x || "").replace(/\s+/g, "").toLowerCase(), want = nm(b.student);
        const hit = Object.keys(st).filter(k => nm(st[k].name) === want);
        if (hit.length > 1) return json({ error: "student", detail: "같은 이름이 여러 명이에요. 선생님께 받은 학생 코드로 넣어 주세요" }, 401, cors);
        if (hit.length === 1) sc = hit[0]; }
      if (!st[sc] && env.STAGING && lid === "main" && String(b.student || "").replace(/\s+/g, "") === "테스트") { // 저장소가 비어 있는 서버(연습 서버 등)에서도 테스트 계정(테스트/테스트/0000)으로 들어올 수 있게 자동 생성
        const ac2 = await getAcademies(env), taken = new Set([...Object.keys(st), ACC, TCH, ADM, ...Object.keys((await env.DATA.get("scodes", "json")) || {}), ...Object.values(ac2).flatMap(a => [a.teacher, a.access])]);
        sc = newCode(taken); st[sc] = { name: "테스트", lvl: 0, created: Date.now() }; }
      const me = st[sc];
      if (!me) { ctx.waitUntil(loginFail(env, req)); return json({ error: "student", detail: "이 학원에 없는 이름이나 학생 코드예요" }, 401, cors); }
      if (me.left) return json({ error: "left", detail: "퇴원 처리된 학생이에요. 다시 다니게 되면 선생님께 말씀해 주세요" }, 403, cors);
      if (!me.cons && await consNeeded(env, lid, A)) return json({ error: "consent", detail: CONS_MSG }, 403, cors);
      // 계정별 잠금: 비밀번호 5번 틀리면 15분 잠금. 실패 횟수는 학생 명단 문서가 아니라 학생마다 따로 키(pf:)에 적음
      // (명단 문서를 로그인마다 다시 쓰면 한 반이 한꺼번에 로그인할 때 같은 키를 1초에 여러 번 써서 KV 한도에 걸리고, 동시에 고친 내용이 덮어써질 수 있음)
      const pfk = `pf:${lid}:${sc}`, pf = (await env.DATA.get(pfk, "json").catch(() => null)) || { n: 0, until: 0 };
      if ((pf.until && Date.now() < pf.until) || (me.lockUntil && Date.now() < me.lockUntil)) return json({ error: "locked", detail: "비밀번호를 여러 번 틀렸어요. 15분 뒤에 다시 해 주세요" }, 429, cors);
      let dirty = false; // 명단 문서를 다시 써야 하는지 (비밀번호를 새로 정했거나 예전 방식에서 바꿀 때만)
      if ("fails" in me || "lockUntil" in me) { delete me.fails; delete me.lockUntil; dirty = true; } // 예전 방식 잔여값 정리
      if (env.STAGING && lid === "main" && me.name === "테스트" && !(await pinOk(sc, "0000", me.pin))) { me.pin = await pinHash(sc, "0000"); dirty = true; } // 테스트 계정: 비밀번호는 늘 0000
      if (!me.pin) {
        const np = String(b.newPin || "");
        // 처음 비밀번호를 정할 때는 학원 코드를 한 번 확인해요 (이름만 아는 다른 사람이 먼저 정하지 못하게)
        const fc = String(b.firstCode || "").replace(/\s+/g, "").toUpperCase();
        const okCode = byCode || (!!fc && (A ? [A.access, A.teacher] : [ACC, TCH]).includes(fc)); // 학원(학생 공용) 코드 또는 선생님 코드
        if (!np) return json({ need: "set", name: me.name, code: !byCode }, 200, cors);
        if (!okCode) return json({ error: "code", detail: "학원 코드가 맞지 않아요. 선생님께 받은 학원 코드를 넣어 주세요", need: "set", code: true }, 401, cors);
        if (np.length < 4 || np.length > 20) return json({ error: "pin", detail: "비밀번호는 4~20자로 정해 주세요" }, 400, cors);
        me.pin = await pinHash(sc, np); dirty = true;
      } else {
        const pw = String(b.pin || "");
        if (!(await pinOk(sc, pw, me.pin))) {
          const n = (pf.n || 0) + 1, rec = n >= 5 ? { n: 0, until: Date.now() + 15 * 60e3 } : { n, until: 0 };
          try { await env.DATA.put(pfk, JSON.stringify(rec), { expirationTtl: 60 * 60 }); } catch (e) {}
          if (dirty) await safeKV(() => env.DATA.put(sKey(lid), JSON.stringify(st)));
          ctx.waitUntil(loginFail(env, req)); return json({ error: "pin", detail: "비밀번호가 맞지 않아요" }, 401, cors);
        }
        if (!String(me.pin).startsWith("p2:")) { me.pin = await pinHash(sc, pw); dirty = true; } // 예전(약한) 저장 방식이면 맞힌 김에 강한 방식으로 바꿔 둠
        if (pf.n || pf.until) ctx.waitUntil(env.DATA.delete(pfk).catch(() => {}));
      }
      if (dirty) await env.DATA.put(sKey(lid), JSON.stringify(st));
      let tk = "S"; const rnd = crypto.getRandomValues(new Uint8Array(24)); for (const x of rnd) tk += ALPH[x % ALPH.length];
      try { await env.DATA.put("sess:" + tk, JSON.stringify({ code: sc, aid: lid }), { expirationTtl: 60 * 60 * 24 * 180 }); }
      catch { return json({ error: "busy", detail: "오늘 로그인 처리량이 많아요. 잠시 후 다시 해 주세요 (선생님께 알려 주세요)" }, 503, cors); }
      return json({ token: tk, name: me.name, lvl: me.lvl || 0, role: "student" }, 200, cors);
    }

    // ---- 코드 → 누구인지 (운영자 / 학원 선생님 / 학원 공용 / 학생) ----
    const code = (req.headers.get("X-Access-Code") || "").trim().toUpperCase();
    const ACCESS = String(env.ACCESS_CODE || "").trim().toUpperCase();
    const ADMIN = String(env.ADMIN_CODE || "").trim().toUpperCase();
    const mainTeacher = String(env.TEACHER_CODE || env.ACCESS_CODE || "").trim().toUpperCase();
    let aid = "main", role = "", student = "", sInfo = null, acad = null;
    const isAdmin = !!ADMIN && code === ADMIN;
    if (isAdmin) role = "teacher";
    else if (mainTeacher && code === mainTeacher) role = "teacher";
    else if (ACCESS && code === ACCESS) role = "guest";
    let academies = null;
    if (!role && code) {
      const isS = /^S[A-Z0-9]{24}$/.test(code) && env.DATA, ssP = isS ? env.DATA.get("sess:" + code, "json") : null; if (ssP) ssP.catch(() => {}); // 학원 목록과 접속 토큰을 같이 읽음
      academies = await getAcademies(env);
      for (const [id, a] of Object.entries(academies)) {
        if (a.teacher === code) { aid = id; role = "teacher"; acad = a; break; }
        if (a.access === code) { aid = id; role = "guest"; acad = a; break; }
      }
      // 학생은 로그인으로 받은 접속 토큰(S…)으로만 들어옴 (학생 코드만으로는 안 됨)
      if (!role && isS) {
        const ss = await ssP;
        if (ss && (ss.aid === "main" || academies[ss.aid])) { const st = await getStudents(env, ss.aid);
          if (st[ss.code] && !st[ss.code].left && (st[ss.code].cons || !(await consNeeded(env, ss.aid, academies[ss.aid])))) { aid = ss.aid; acad = ss.aid === "main" ? null : academies[ss.aid]; role = "student"; student = ss.code; sInfo = st[ss.code]; } }
      }
    }
    let demoDoc = null;
    if (!role && /^D[A-Z0-9]{24}$/.test(code) && env.DATA) { demoDoc = await env.DATA.get("demo:" + code, "json"); if (demoDoc) role = "demo"; }
    if (!role) { // 틀린 코드: 선생님·학원 코드를 마구 넣어 보는 것을 막으려고 로그인 실패와 같이 IP별로 셈 (만료된 학생 접속 토큰 S…·체험 D…는 세지 않음)
      if (code && !/^[SD][A-Z0-9]{24}$/.test(code) && env.DATA) { if (await loginBlocked(env, req)) return json({ error: "blocked", detail: "코드를 너무 많이 틀렸어요. 1시간 뒤에 다시 해 주세요" }, 429, cors); ctx.waitUntil(loginFail(env, req)); }
      return json({ error: "code" }, 401, cors); }
    // 운영자: 학원 선생님 화면을 대신 열어 보기 (X-Act-As 헤더, 운영자 코드일 때만) → 모든 열람·변경을 기록
    const actAs = isAdmin ? String(req.headers.get("X-Act-As") || "") : "";
    if (actAs && actAs !== "main") { academies = academies || await getAcademies(env); if (!academies[actAs]) return json({ error: "academy" }, 404, cors); aid = actAs; acad = academies[actAs]; }
    if (isAdmin && path !== "/admin" && path !== "/health") ctx.waitUntil(audit(env, { who: "admin", aid, path, m: req.method }));
    if (role === "demo" && !["/me", "/curriculum", "/chat", "/lesson", "/check", "/tts", "/translate", "/stt", "/progress", "/feedback"].includes(path)) return json({ error: "teacher" }, 403, cors);
    if (acad && (acad.active === false || (acad.until && kday() > acad.until))) return json({ error: "expired", detail: "학원 이용 기간이 끝났어요" }, 403, cors);
    const isTeacher = role === "teacher";

    if (role === "demo" && path === "/me") return json({ role: "demo", academy: "", name: "체험", lvl: 2, resume: null, tasks: [] }, 200, cors);
    if (role === "demo" && path === "/curriculum" && req.method === "GET") { const { lvl, ...u } = DEMO_UNIT; return json({ title: "체험", book: "", units: [{ ...u, lvl }], current: "demo1", teacher: false, academy: "" }, 200, cors); }
    if (path === "/me") { let resume = null, tasks = [], perf = [], diff = "std"; if (student && env.DATA) { const s0 = await env.DATA.get("stats:" + student, "json"); resume = (s0 && s0.resume) || null; if (env.DATA) { const gs = await getGroups(env, aid).catch(() => []); tasks = await myTasks(env, aid, student, s0 || {}, gs).catch(() => []); perf = myPerf(gs, student, s0 || {}); const mg = gs.find(g => (g.members || []).includes(student)); diff = mg && mg.diff === "basic" ? "basic" : "std"; } }
      return json({ role: isAdmin ? "admin" : role, academy: await academyName(env, aid, acad), name: sInfo ? sInfo.name : "", lvl: sInfo ? sInfo.lvl || 0 : 0, resume, tasks, perf, diff }, 200, cors); }

    // ---- 운영자: 학원 관리 ----
    if (path === "/admin") {
      if (!isAdmin) return json({ error: "admin" }, 403, cors);
      if (!env.DATA) return json({ error: "storage" }, 500, cors);
      const all = await getAcademies(env);
      if (req.method === "GET" && new URL(req.url).searchParams.get("fb")) { // 의견 모아 보기 + 베타 체험 사용 현황(익명)
        const l = await env.DATA.list({ prefix: "fb:", limit: 1000 }); const keys = (l.keys || []).map(k => k.name).filter(k => k.startsWith("fb:")).sort().reverse().slice(0, 200);
        const fb = (await Promise.all(keys.map(k => env.DATA.get(k, "json").catch(() => null)))).filter(Boolean).map(r => ({ ...r, name: r.aid ? (r.aid === "main" ? "테스트 학원 (기본)" : (all[r.aid] || {}).name || "") : "체험" }));
        const days = {}; let cursor; do { const d = await env.DATA.list({ prefix: "dc:", cursor, limit: 1000 }); cursor = d.list_complete ? null : d.cursor;
          for (const k of d.keys || []) { const p = k.name.split(":"); if (p.length < 5) continue; const [, tok, day, kind] = p; const D = days[day] = days[day] || { testers: new Set(), chat: 0, lesson: 0, check: 0 }; D.testers.add(tok); if (kind in D) D[kind]++; } } while (cursor);
        const beta = Object.entries(days).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14).map(([day, D]) => ({ day, testers: D.testers.size, chat: D.chat, lesson: D.lesson, check: D.check }));
        return json({ feedback: fb, beta, betaOn: isBeta(env) }, 200, cors); }
      if (req.method === "GET" && new URL(req.url).searchParams.get("audit")) { // 운영자 열람 기록 (최근 것부터 100개)
        const l = await env.DATA.list({ prefix: "audit:", limit: 1000 }); const keys = (l.keys || []).map(k => k.name).filter(k => k.startsWith("audit:")).sort().reverse().slice(0, 100);
        const recs = (await Promise.all(keys.map(k => env.DATA.get(k, "json").catch(() => null)))).filter(Boolean).map(r => ({ ...r, name: r.aid === "main" ? "테스트 학원 (기본)" : (all[r.aid] || {}).name || r.aid }));
        return json({ audit: recs }, 200, cors); }
      if (req.method === "GET" && new URL(req.url).searchParams.get("limits")) { // 업체 한도 확인(운영자만): ElevenLabs 요금제·사용량 + Anthropic 분당 한도(아주 짧은 호출 1번의 응답 머리글)
        const out = {};
        try { const r = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": env.ELEVENLABS_API_KEY || "" } }); const j = await r.json().catch(() => ({}));
          out.elevenlabs = { status: r.status, tier: j.tier, used: j.character_count, limit: j.character_limit, reset: j.next_character_count_reset_unix }; } catch (e) { out.elevenlabs = { error: String(e).slice(0, 100) }; }
        try { // 요금제를 못 읽어도(키 권한) 아주 짧은 음성 1번의 응답 머리글로 실제 동시 한도를 봄 (글자 2개 정도 비용)
          const vid = env.VOICE_ID || "UmVsCJauYwXB4cGF0OlH"; const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${vid}?output_format=mp3_22050_32`, { method: "POST", headers: { "xi-api-key": env.ELEVENLABS_API_KEY || "", "content-type": "application/json", accept: "audio/mpeg" }, body: JSON.stringify({ text: "Hi", model_id: env.TTS_MODEL || "eleven_v4" }) });
          await r.arrayBuffer().catch(() => null); out.elevenlabs.ttsStatus = r.status; out.elevenlabs.maxConcurrent = r.headers.get("maximum-concurrent-requests"); out.elevenlabs.curConcurrent = r.headers.get("current-concurrent-requests"); } catch (e) {}
        try { const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": env.ANTHROPIC_API_KEY || "", "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 1, messages: [{ role: "user", content: "hi" }] }) });
          const h = k => r.headers.get("anthropic-ratelimit-" + k); out.anthropic = { status: r.status, requestsPerMin: h("requests-limit"), inputTokensPerMin: h("input-tokens-limit"), outputTokensPerMin: h("output-tokens-limit") }; } catch (e) { out.anthropic = { error: String(e).slice(0, 100) }; }
        return json(out, 200, cors); }
      const exId = req.method === "GET" ? new URL(req.url).searchParams.get("export") : null;
      if (exId) { // 학원 데이터 내보내기(계약 종료·해지 때 학원에 넘겨줄 JSON). 운영자만, 기록 남김
        if (exId !== "main" && !all[exId]) return json({ error: "academy" }, 404, cors);
        ctx.waitUntil(audit(env, { who: "admin", aid: exId, path: "/admin export", m: "GET" }));
        return json({ exportedAt: new Date().toISOString(), academy: exId === "main" ? { id: "main" } : { id: exId, ...all[exId] }, data: await academyData(env, exId) }, 200, cors); }
      if (req.method === "POST") {
        const b = await req.json().catch(() => ({}));
        const taken = new Set([ACCESS, mainTeacher, ADMIN, ...Object.values(all).flatMap(a => [a.teacher, a.access])]);
        const lim = (v, d, max) => { const n = Math.floor(+v); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : d; };
        if (b.add) { let id; do { id = "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); } while (all[id]); // 같은 1천분의 1초에 두 학원을 만들어도 겹치지 않게
          const t = "T" + newCode(taken); taken.add(t); const a = newCode(taken);
          all[id] = { name: clean(b.add.name, 40) || "학원", teacher: t, access: a, active: true, until: /^\d{4}-\d{2}-\d{2}$/.test(b.add.until || "") ? b.add.until : "",
            maxStudents: lim(b.add.maxStudents, 30, 500), daily: lim(b.add.daily, 600, 100000), perStudent: lim(b.add.perStudent, 80, 5000), memo: clean(b.add.memo, 200), created: Date.now(), consReq: b.add.consReq !== false }; }
        if (b.update && all[b.update.id]) { const a = all[b.update.id], u = b.update;
          if ("name" in u) a.name = clean(u.name, 40) || a.name; if ("active" in u) a.active = !!u.active;
          if ("until" in u) a.until = /^\d{4}-\d{2}-\d{2}$/.test(u.until || "") ? u.until : "";
          if ("maxStudents" in u) a.maxStudents = lim(u.maxStudents, a.maxStudents, 500); if ("daily" in u) a.daily = lim(u.daily, a.daily, 100000);
          if ("perStudent" in u) a.perStudent = lim(u.perStudent, a.perStudent, 5000); if ("memo" in u) a.memo = clean(u.memo, 200);
          if (u.approve && a.pending) { delete a.pending; a.maxStudents = Math.max(a.maxStudents || 0, 30); a.daily = Math.max(a.daily || 0, 600); a.perStudent = Math.max(a.perStudent || 0, 80); a.until = ""; } // 승인: 일반 학원 기본 한도로
          if (u.sat) { a.sats = Array.isArray(a.sats) ? a.sats : []; a.sats.push({ d: kday(), v: Math.max(1, Math.min(5, +u.sat.v || 3)), note: clean(u.sat.note, 300) }); a.sats = a.sats.slice(-24); }
          const own = new Set([...taken]); own.delete(a.access); own.delete(a.teacher);
          for (const k of ["access", "teacher"]) if (u[k] != null) { const v = String(u[k]).replace(/\s+/g, "").toUpperCase();
            if (!/^[A-Z0-9]{3,20}$/.test(v)) return json({ error: "code", detail: "코드는 영문·숫자 3~20자로 정해 주세요" }, 400, cors);
            if (own.has(v) || (k === "access" ? (u.teacher != null ? String(u.teacher).replace(/\s+/g, "").toUpperCase() : a.teacher) : (u.access != null ? String(u.access).replace(/\s+/g, "").toUpperCase() : a.access)) === v)
              return json({ error: "code", detail: `이미 쓰고 있는 코드예요: ${v}` }, 400, cors);
            a[k] = v; }
          if (u.newCodes) { const t = "T" + newCode(taken); taken.add(t); a.teacher = t; a.access = newCode(taken); } }
        if (b.delAcademy) { // 학원 삭제: 이름을 한 번 더 써야 하고, 이용 중지(active false)된 학원만. 학생·기록·출석·반·알림·교재·시험까지 전부 지움
          const id = String(b.delAcademy.id || ""), A = all[id];
          if (!A) return json({ error: "academy" }, 404, cors);
          if (A.active !== false) return json({ error: "active", detail: "먼저 학원을 '이용 중지'로 바꾼 뒤 삭제할 수 있어요" }, 400, cors);
          if (String(b.delAcademy.confirm || "").trim() !== A.name) return json({ error: "confirm", detail: "학원 이름을 똑같이 써 주세요" }, 400, cors);
          const n = await purgeAcademy(env, id); delete all[id];
          ctx.waitUntil(audit(env, { who: "admin", aid: id, path: "/admin delete", m: "POST", name: A.name, n }));
        }
        await env.DATA.put("academies", JSON.stringify(all));
      }
      const month = kday().slice(0, 7);
      const ids = ["main", ...Object.keys(all)];
      const list = await Promise.all(ids.map(async id => {
        const u = (await env.DATA.get("use:" + id + ":" + month, "json")) || { d: {} };
        const sum = {}; Object.values(u.d).forEach(d => Object.entries(d).forEach(([k, v]) => { if (typeof v === "number") sum[k] = (sum[k] || 0) + v; }));
        const st = await getStudents(env, id);
        const base = id === "main" ? { name: "테스트 학원 (기본)", active: true, until: "", maxStudents: 0, daily: +env.MAIN_DAILY || 0, perStudent: +env.PER_STUDENT || 0 } : all[id];
        const scores = Object.entries(st).flatMap(([c, s]) => (s.scores || []).map(x => ({ code: c, name: s.name, ...x })));
        return { id, ...base, students: Object.keys(st).length, month: sum, today: { ...(u.d[kday()] || {}), act: undefined }, weeks: await weekly(env, id), scores };
      }));
      return json({ academies: list, month }, 200, cors);
    }

    // ---- 학원 선생님 ----
    if (path === "/students" && req.method === "GET") {
      if (!isTeacher) return json({ error: "teacher" }, 403, cors);
      const all = await getStudents(env, aid);
      const list = await Promise.all(Object.entries(all).map(async ([c, v]) => { const { pin, fails, lockUntil, ...rest } = v; return { code: c, ...rest, hasPin: !!pin, stats: (await env.DATA.get("stats:" + c, "json")) || null }; }));
      return json({ students: list.sort((a, b) => (a.created || 0) - (b.created || 0)), consReq: await consNeeded(env, aid, acad), academy: acad ? { name: acad.name, access: acad.access, maxStudents: acad.maxStudents, ...(acad.pending ? { pending: true, until: acad.until } : {}) } : { name: await academyName(env, "main", null), access: "", maxStudents: 0, main: true } }, 200, cors);
    }
    if (path === "/mgmt" && req.method === "GET") { // 학생 관리: 한 달 출석·숙제·수강료·등록일·퇴원
      if (!isTeacher) return json({ error: "teacher" }, 403, cors);
      const mon = validMon(new URL(req.url).searchParams.get("month")) ? new URL(req.url).searchParams.get("month") : kday().slice(0, 7);
      const all = await getStudents(env, aid), groups = await getGroups(env, aid);
      const list = await Promise.all(Object.entries(all).map(async ([c, v]) => ({ code: c, name: v.name, lvl: v.lvl || 0, reg: v.reg || (v.created ? new Date(v.created + 9 * 3600e3).toISOString().slice(0, 10) : ""), fee: v.fee || 0, memo: v.memo || "", left: v.left || 0, pay: v.pay || {}, sample: !!v.sample,
        att: (await env.DATA.get(attKey(aid, c, mon), "json")) || {}, grp: groups.filter(g => g.members.includes(c)).map(g => g.name) })));
      return json({ month: mon, today: kday(), now: hhmm(), dayCode: await dayCode(env, aid, kday()), students: list.sort((a, b) => String(a.name).localeCompare(String(b.name), "ko")), groups: groups.map(g => ({ id: g.id, name: g.name, members: g.members, sched: g.sched || null })) }, 200, cors);
    }
    if (path === "/alerts" && req.method === "GET") {
      if (!isTeacher) return json({ error: "teacher" }, 403, cors);
      return json({ alerts: ((env.DATA && await env.DATA.get("alerts:" + aid, "json")) || []).filter(x => !x.at || Date.now() - x.at < ALERT_KEEP) }, 200, cors);
    }
    // ---- 📝 시험지 분석(선생님): 목록·한 개 보기 ----
    // ---- 📝 시험 해설 강의(학생): 선생님이 보낸 시험만, 내 반(또는 학원 전체)에 보낸 것만 ----
    if (path === "/exam-lec" && req.method === "GET") {
      if (role !== "student" || !env.DATA) return json({ list: [] }, 200, cors);
      const mine = (await getGroups(env, aid)).filter(x => x.members.includes(student)).map(x => x.id);
      const L = ((await env.DATA.get("examshare:" + aid, "json")) || []).filter(x => x.to === "all" || mine.includes(x.to));
      const id = new URL(req.url).searchParams.get("id");
      if (!id) return json({ list: L.map(x => ({ id: x.id, title: x.title, at: x.at })) }, 200, cors);
      if (!L.some(x => x.id === id)) return json({ error: "none", detail: "이 시험 해설은 볼 수 없어요" }, 404, cors);
      const d = await env.DATA.get(`examd:${aid}:${id}`, "json");
      if (!d || !d.lecture) return json({ error: "none", detail: "해설이 아직 준비되지 않았어요" }, 404, cors);
      return json({ exam: { id: d.id, title: d.title, grade: d.grade, total: d.total, summary: d.summary, items: d.items, passages: d.passages || [], lecture: d.lecture } }, 200, cors);
    }
    if (path === "/exam" && req.method === "GET") {
      if (!isTeacher || !env.DATA) return json({ error: "teacher" }, 403, cors);
      const id = new URL(req.url).searchParams.get("id");
      if (id) { const d = /^[a-z0-9]{6,20}$/.test(id) ? await env.DATA.get(`examd:${aid}:${id}`, "json") : null; return d ? json({ exam: d }, 200, cors) : json({ error: "none" }, 404, cors); }
      return json({ list: (await env.DATA.get("exam:" + aid, "json")) || [] }, 200, cors);
    }
    // ---- 🎮 게임 반 순위: 이번 주 학생별 최고 점수(학생·주마다 키 하나), 같은 반(없으면 학원 전체)끼리, 이름은 가운데 글자 가림 ----
    if (path === "/game" && req.method === "GET") {
      if (role !== "student" || !env.DATA) return json({ top: [], scope: "반" }, 200, cors);
      const g = String(new URL(req.url).searchParams.get("g") || ""); if (!GAMES.includes(g)) return json({ error: "game" }, 400, cors);
      const wk = weekKey(), groups = await getGroups(env, aid), mine = groups.filter(x => x.members.includes(student));
      const st = await getStudents(env, aid); let pool = mine.length ? [...new Set(mine.flatMap(x => x.members))] : Object.keys(st);
      pool = pool.filter(c => st[c] && !st[c].left).slice(0, 80);
      const rows = (await Promise.all(pool.map(async c => { const d = await env.DATA.get(`gs:${aid}:${wk}:${c}`, "json").catch(() => null); return d && d[g] ? { c, s: d[g] } : null }))).filter(Boolean).sort((a, b) => b.s - a.s);
      const mask = n => { n = String(n || "학생"); return n.length <= 1 ? n : n.length === 2 ? n[0] + "*" : n[0] + "*".repeat(n.length - 2) + n[n.length - 1] };
      const top = rows.slice(0, 10).map(x => ({ n: x.c === student ? (st[x.c].name || "나") : mask(st[x.c].name), s: x.s, me: x.c === student }));
      const i = rows.findIndex(x => x.c === student);
      return json({ top, my: i >= 0 ? { rank: i + 1, s: rows[i].s } : null, scope: mine.length ? (mine[0].name || "반") : "학원" }, 200, cors);
    }
    if (path === "/groups" && req.method === "GET") {
      if (!isTeacher) return json({ error: "teacher" }, 403, cors);
      const groups = await getGroups(env, aid), status = {}, cache = {};
      for (const g of groups) for (const a of g.assign) for (const c of g.members) {
        const st = cache[c] || (cache[c] = (await env.DATA.get("stats:" + c, "json")) || {});
        ((status[g.id] = status[g.id] || {})[a.id] = status[g.id][a.id] || {})[c] = taskState(st, a); }
      const pstatus = {};
      for (const g of groups) for (const p of (g.perf || [])) for (const c of g.members) {
        const st = cache[c] || (cache[c] = (await env.DATA.get("stats:" + c, "json")) || {});
        const r = perfResult(st, p.id); if (r) ((pstatus[g.id] = pstatus[g.id] || {})[p.id] = pstatus[g.id][p.id] || {})[c] = r; }
      return json({ groups, status, pstatus }, 200, cors);
    }
    if (path === "/curriculum" && req.method === "GET") {
      if (!env.DATA) return json({ units: [] }, 200, cors);
      const c = await env.DATA.get(cKey(aid), "json");
      return json({ ...(c || { units: [] }), teacher: isTeacher, academy: acad ? acad.name : "" }, 200, cors);
    }
    if (req.method !== "POST") return json({ error: "method" }, 405, cors);

    // ---- 하루 사용 한도 (비용 보호) ----
    const limited = path === "/chat" || path === "/check"; let stNow = null;
    if (limited && !isTeacher && role !== "demo") {
      const daily = acad ? acad.daily : (+env.MAIN_DAILY || 0);
      const per = acad ? acad.perStudent : (+env.PER_STUDENT || 0);
      const [usedN, st] = await Promise.all([daily ? usedToday(env, aid) : 0, student && env.DATA && (per || path === "/chat") ? env.DATA.get("stats:" + student, "json") : null]); stNow = { st }; // 같이 읽어 기다림을 줄임
      if (daily && usedN >= daily) return json({ error: "limit", detail: "오늘 학원 사용량을 다 썼어요. 내일 다시 만나요!" }, 429, cors);
      if (student && per) {
        if (st && st.today && st.today.d === kday() && st.today.n >= per) return json({ error: "limit", detail: "오늘 대화를 많이 했어요. 내일 또 해요!" }, 429, cors); }
    }
    const count = kind => role === "demo" ? 0 : ctx.waitUntil(addUsage(env, aid, { [kind]: 1, act: kind === "chat" || kind === "check" || kind === "stt" ? (student || "") : "" }).catch(() => {}));

    const dgate = async (kind, mode) => { if (role !== "demo") return null; const m = await demoTake(env, code, kind, mode || "take"); return m ? json({ error: "limit", detail: m }, 429, cors) : null; };
    if (path === "/stt") { const g = await dgate("stt"); if (g) return g; count("stt"); return stt(req, env, cors); }
    const b = await req.json().catch(() => ({}));
    if (path === "/mgmt") { // 선생님: 출석부·숙제·수강료 납부 기록·등록 정보·퇴원 (한 번에 한 가지)
      if (!isTeacher) return json({ error: "teacher" }, 403, cors);
      if (!env.DATA) return json({ error: "storage" }, 500, cors);
      const all = await getStudents(env, aid), c = String((b.att || b.info || b.pay || b.leave || {}).code || "");
      if (!all[c]) return json({ error: "student", detail: "학생을 찾을 수 없어요" }, 404, cors);
      if (b.att) { const day = validDay(b.att.day) ? b.att.day : kday(), patch = {};
        if ("st" in b.att) { let st = String(b.att.st || ""); const tin = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(b.att.in || "")) ? b.att.in : "";
          if (st === "auto") { const t = tin || (day === kday() ? hhmm() : ""); patch.in = t; st = judgeLate(await getGroups(env, aid), c, day, t); }
          else if (st === "ok" || st === "late") patch.in = tin || (day === kday() ? hhmm() : "");
          else if (st === "absent" || st === "excused" || !st) patch.in = null;
          if (st && !ATT_ST.includes(st)) return json({ error: "st" }, 400, cors);
          patch.st = st || null; patch.by = st ? "t" : null; }
        if ("hw" in b.att) patch.hw = b.att.hw === 1 || b.att.hw === true ? 1 : b.att.hw === 0 || b.att.hw === false ? 0 : null;
        if ("hs" in b.att) patch.hs = clean(String(b.att.hs == null ? "" : b.att.hs), 8).trim() || null; // 종이 숙제 점수(선생님이 직접 채점: 90, A, 재제출 등)
        if ("m" in b.att) patch.m = clean(b.att.m, 100).trim() || null;
        return json({ ok: true, day, rec: await putAtt(env, aid, c, day, patch) }, 200, cors); }
      const me = all[c];
      if (b.info) { if ("reg" in b.info) me.reg = validDay(b.info.reg) ? b.info.reg : "";
        if ("fee" in b.info) me.fee = Math.max(0, Math.min(10000000, Math.floor(+b.info.fee) || 0));
        if ("memo" in b.info) me.memo = clean(b.info.memo, 200).trim(); }
      if (b.pay) { const mon = validMon(b.pay.month) ? b.pay.month : kday().slice(0, 7); me.pay = me.pay || {};
        if (b.pay.paid) me.pay[mon] = { d: validDay(b.pay.date) ? b.pay.date : kday(), amt: Math.max(0, Math.floor(+b.pay.amt) || me.fee || 0) }; else delete me.pay[mon];
        Object.keys(me.pay).sort().slice(0, -24).forEach(k => delete me.pay[k]); } // 최근 2년치만
      if (b.leave) { if (b.leave.left) { me.left = Date.now(); } else { delete me.left; } }
      await env.DATA.put(sKey(aid), JSON.stringify(all));
      return json({ ok: true, student: { code: c, reg: me.reg || "", fee: me.fee || 0, memo: me.memo || "", pay: me.pay || {}, left: me.left || 0 } }, 200, cors);
    }
    if (path === "/feedback") { // 의견 보내기: 별점 1~5 + 한 줄(말로 남기면 받아쓴 글). 이름 같은 개인정보는 저장하지 않음
      const stars = Math.max(0, Math.min(5, Math.floor(+b.stars) || 0)), text = clean(b.text, 300).replace(/\s+/g, " ").trim();
      if (!stars && !text) return json({ error: "empty" }, 400, cors);
      const mk = "fb|" + code + "|" + kday(); if ((fbMem.get(mk) || 0) >= 10) return json({ error: "limit", detail: "오늘은 의견을 많이 보내 주셨어요. 고마워요!" }, 429, cors);
      fbMem.set(mk, (fbMem.get(mk) || 0) + 1); if (fbMem.size > 5000) fbMem.clear();
      if (env.DATA) await env.DATA.put(`fb:${kday()}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, JSON.stringify({ at: Date.now(), role, aid: role === "demo" ? "" : aid, stars, text, where: clean(b.where, 40), mode: clean(b.mode, 20), unit: clean(b.unit, 60) }), { expirationTtl: 60 * 60 * 24 * 400 });
      return json({ ok: true }, 200, cors);
    }
    // ---- 📝 시험지 분석: 스캔(사진·PDF 페이지)을 Sonnet이 읽고 문항별 유형·출제 포인트·난이도·정답·해설 + 변형 문제. 원본 사진은 저장 안 함 ----
    if (path === "/exam" && req.method === "POST") {
      if (!isTeacher || !env.DATA) return json({ error: "teacher", detail: "선생님 화면에서만 쓸 수 있어요" }, 403, cors);
      const ik = "exam:" + aid;
      if (b.share) { // 학생에게 해설 강의로 보내기: 처음 한 번 강의를 만들어 저장(문항 분석만 보고 만듦 — 시험지 사진은 이미 없음)
        const id = String(b.share.id || ""), to = String(b.share.to || "all"), on = b.share.on !== false;
        const dk = `examd:${aid}:${id}`, d = /^[a-z0-9]{6,20}$/.test(id) ? await env.DATA.get(dk, "json") : null;
        if (!d) return json({ error: "none", detail: "분석 결과를 찾지 못했어요" }, 404, cors);
        if (to !== "all" && !(await getGroups(env, aid)).some(x => x.id === to)) return json({ error: "group", detail: "반을 찾지 못했어요" }, 400, cors);
        if (on && !d.lecture) {
          try { // 문항이 많으면 한 번에 쓰다 잘리므로 8문항씩 나눠 동시에 만듦
            const S = (v, n) => clean(TIA(String(v == null ? "" : v)), n);
            const its = d.items.map(i => ({ no: i.no, type: i.type, point: i.point, level: i.level, answer: i.answer, why: i.why, trap: i.trap }));
            const chunks = []; for (let k = 0; k < its.length; k += 8) chunks.push(its.slice(k, k + 8));
            const one = async ch => { const out = await claudeJSON(env, `너는 중학생 영어 선생님 "티아"야. 학생들이 학교 영어 시험을 보고 왔어. 아래는 그 중 일부 문항 분석이야(학생은 시험지를 손에 들고 있음).
문항마다 짧은 해설 강의를 만들어. 시험지 문장을 옮겨 적지 말고 "3번 문제"처럼 번호로 가리켜.
- teach_ko: 옆에 앉은 학생에게 말로 설명하듯 다정한 해요체 2~3문장. 왜 그 답인지, 핵심 개념. 교과서 말투·번역투·보고서 말투 금지. 소리 내 읽을 거라 기호·괄호·영어 약어 쓰지 말 것.
- tip_ko: 다음 시험에서 기억할 한 줄.
- ex_en/ex_ko: 그 개념을 보여 주는 짧은 새 예문 1개(시험지 문장 금지).
- q: 같은 포인트의 새 4지선다 1문제 {q_en(빈칸은 ___), q_ko, options[4], answer(0~3), why_ko 한 문장}. 독해 내용 일치·서술형·듣기처럼 새 문제가 어려우면 null.
학년: ${d.grade || "중학생"}
분석: ${JSON.stringify(ch)}
JSON만: {"steps":[{"no":"1","teach_ko":"...","tip_ko":"...","ex_en":"...","ex_ko":"...","q":{...}}]}`, 8000, "claude-sonnet-5-5", "auto"); return Array.isArray(out.steps) ? out.steps : [] };
            const parts = await Promise.all(chunks.map(ch => one(ch).catch(() => one(ch)).catch(() => [])));
            const steps = parts.flat().slice(0, 60).map(x => ({ no: S(x.no, 8), teach: S(x.teach_ko, 700), tip: S(x.tip_ko, 200), ex_en: S(x.ex_en, 200), ex_ko: S(x.ex_ko, 200),
              q: x.q && Array.isArray(x.q.options) && x.q.options.length >= 2 ? { q_en: S(x.q.q_en, 300), q_ko: S(x.q.q_ko, 200), options: x.q.options.slice(0, 5).map(o => S(o, 120)), answer: Math.max(0, Math.min(4, +x.q.answer || 0)), why: S(x.q.why_ko, 300) } : null }));
            if (!steps.length) throw new Error("빈 강의");
            d.lecture = { intro: S(d.summary || "", 600), outro: "수고했어요! 틀린 문항의 포인트만 다시 보면 다음 시험은 훨씬 잘 볼 수 있어요. 마지막으로 게임으로 한 번 더 복습해 봐요!", steps };
          } catch (e) { return json({ error: "busy", detail: "해설 강의를 만들지 못했어요. 잠시 뒤 다시 해 주세요" }, 503, cors); }
        }
        d.shared = (d.shared || []).filter(x => x !== to); if (on) d.shared.push(to);
        await env.DATA.put(dk, JSON.stringify(d));
        const sk = "examshare:" + aid; let SL = ((await env.DATA.get(sk, "json")) || []).filter(x => !(x.id === id && x.to === to));
        if (on) SL.unshift({ id, to, title: d.title, at: Date.now() }); SL = SL.slice(0, 40);
        await env.DATA.put(sk, JSON.stringify(SL));
        return json({ ok: true, exam: d }, 200, cors);
      }
      if (b.del) { const L = ((await env.DATA.get(ik, "json")) || []).filter(x => x.id !== b.del); await env.DATA.put(ik, JSON.stringify(L)); await env.DATA.delete(`examd:${aid}:${b.del}`).catch(() => {}); { const sk = "examshare:" + aid, SL = ((await env.DATA.get(sk, "json")) || []).filter(x => x.id !== b.del); await env.DATA.put(sk, JSON.stringify(SL)); } return json({ ok: true, list: L }, 200, cors); }
      const imgs = (Array.isArray(b.imgs) ? b.imgs : []).slice(0, EXAM_PAGES).map(x => String(x || "").match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/)).filter(Boolean);
      if (!imgs.length) return json({ error: "img", detail: "시험지 사진이나 PDF를 골라 주세요" }, 400, cors);
      if (imgs.some(m => m[2].length > 2_500_000)) return json({ error: "big", detail: "페이지가 너무 커요. 다시 스캔해 주세요" }, 413, cors);
      const day = kday(), pre = `eq:${aid}:${day}:`;
      const l = await env.DATA.list({ prefix: pre, limit: EXAM_DAY + 2 }).catch(() => ({ keys: [] }));
      if ((l.keys || []).length >= EXAM_DAY) return json({ error: "limit", detail: `시험지 분석은 하루 ${EXAM_DAY}번까지예요. 내일 다시 해 주세요` }, 429, cors);
      const lk = pre + demoEvt(); await env.DATA.put(lk, "1", { expirationTtl: 2 * 86400 });
      const title = clean(String(b.title || ""), 60), grade = clean(String(b.grade || ""), 20);
      const prompt = `너는 중학교 영어 내신을 오래 가르쳐 온 학원 선생님이야. 사진은 학생이 본 학교 영어 시험지(${grade || "중학교"}${title ? ", " + title : ""}) 스캔이야.
1) 모든 문항을 직접 풀어 정답을 정해(시험지에 정답·채점 표시가 보이면 참고하되, 틀려 보이면 네 풀이를 따르고 why_ko에 적어).
2) 문항마다 유형·출제 포인트·난이도(상/중/하)·오답 함정을 정리해. why_ko·trap_ko는 각각 한 문장.
3) 읽기 지문마다 「지문 이해」를 정리해: 무슨 내용인지(주제·요지), 글의 흐름을 단락 순서대로 우리말로 풀어 쓰기(네 말로 요약, 번역 아님), 꼭 알아야 할 핵심 문장 최대 3개(한 문장씩, 20단어 이내)와 해석·구문 설명, 핵심 어휘.
4) 시험 전체 경향과 학원 수업에 쓸 제안을 정리해.
5) 이 시험의 핵심 포인트로 **새로 만든** 변형 문제 5개(객관식 4지선다 3개 + 서술형 2개).
말투: 경력 많은 학원 선생님이 동료 선생님이나 학부모에게 말로 설명하듯 자연스러운 해요체로 써. "~입니다/~됨/~임" 같은 보고서 말투, 번역투, 명사만 나열하기, 괄호·슬래시·영어 약어(Q2 등) 남발은 하지 마. 문항은 "2번"처럼 불러. 한 문장은 짧게.
규칙: 지문 전체를 옮기거나 통째로 번역하지 마(저작권). 지문은 흐름 요약과 핵심 문장 최대 3개만. 변형 문제는 시험지 문장을 쓰지 말고 새 문장으로. 안 보이는 문항은 level을 "?"로. 학생 이름·학교 이름은 쓰지 마.
type은 다음 중 하나: 어휘, 문법, 대화문, 독해-주제·제목, 독해-세부 내용, 독해-빈칸·순서·삽입, 독해-지칭·어법, 서술형-영작, 서술형-문법, 서술형-요약, 듣기, 기타.
JSON만 출력:
{"total":문항 수,"summary_ko":"3~4문장 총평(난이도, 어떤 게 많이 나왔는지, 점수가 갈린 문항)","units":["다룬 단원이나 주제"],
"passages":[{"title":"지문을 한마디로(우리말)","nos":"18~20번","topic_ko":"무슨 이야기인지 한 문장","gist_ko":"글쓴이가 말하려는 것 한 문장","flow_ko":["처음에는 ~","이어서 ~","마지막으로 ~"],"key":[{"en":"핵심 문장 한 개","ko":"자연스러운 해석","note_ko":"구문·문법 포인트 한 문장"}],"vocab":[{"en":"단어","ko":"뜻"}]}],
"items":[{"no":"1","type":"문법","point":"현재완료 계속 용법","level":"중","answer":"③","why_ko":"한 문장 해설","trap_ko":"학생이 잘 틀리는 이유(없으면 빈 문자열)"}],"top_points":[{"point":"관계대명사 what","n":3}],"tips_ko":["수업 활용 제안 3~5개"],"practice":[{"kind":"객관식","q_ko":"문제 설명","q_en":"영어 문제(새 문장)","options":["...","...","...","..."],"answer":"정답","why_ko":"해설"}]}`;
      let out;
      try {
        const r = await upFetch("https://api.anthropic.com/v1/messages", { method: "POST",
          headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
          body: JSON.stringify({ model: env.EXAM_MODEL || "claude-sonnet-5-5", max_tokens: 20000,
            messages: [{ role: "user", content: [...imgs.map(m => ({ type: "image", source: { type: "base64", media_type: "image/" + m[1], data: m[2] } })), { type: "text", text: prompt + "\n\nOutput only the JSON object, no other text." }] }] }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error("claude " + r.status);
        const t = (j.content || []).map(c => c.text || "").join("").replace(/```(?:json)?/gi, "");
        out = looseJSON(t);
        if (!out) { // 고쳐 달라고 한 번 더(작은 모델, 글자만 고침)
          const fx = await claudeJSON(env, "아래는 잘리거나 문법이 깨진 JSON이야. 내용은 바꾸지 말고, 깨진 곳만 고쳐서 같은 구조의 올바른 JSON 객체로 돌려줘. 잘린 마지막 항목은 버려도 돼.\n\n" + t.slice(0, 60000), 16000).catch(() => null);
          out = fx && typeof fx === "object" && Array.isArray(fx.items) ? fx : null;
        }
        if (!out || !Array.isArray(out.items) || !out.items.length) throw new Error("결과를 읽지 못함");
      } catch (e) { await env.DATA.delete(lk).catch(() => {}); return json({ error: "busy", detail: "분석하지 못했어요. 사진이 어둡거나 그림자가 지면 다시 찍어 주세요. 잠시 뒤 다시 해 주세요 (오늘 횟수에서 빼지 않았어요)" }, 503, cors); }
      const S = (v, n) => clean(TIA(String(v == null ? "" : v)), n);
      const items = (Array.isArray(out.items) ? out.items : []).slice(0, 60).map(x => ({ no: S(x.no, 8), type: S(x.type, 20), point: S(x.point, 60), level: ["상", "중", "하"].includes(x.level) ? x.level : "?", answer: S(x.answer, 80), why: S(x.why_ko, 300), trap: S(x.trap_ko, 200) }));
      const cnt = k => items.reduce((o, x) => (o[x[k]] = (o[x[k]] || 0) + 1, o), {});
      const doc = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), title: title || "시험 분석 " + day, grade, pages: imgs.length,
        total: items.length || +out.total || 0, summary: S(out.summary_ko, 800), units: (out.units || []).slice(0, 10).map(x => S(x, 40)), items,
        byType: cnt("type"), byLevel: cnt("level"),
        top: (out.top_points || []).slice(0, 10).map(x => ({ point: S(x.point, 60), n: +x.n || 0 })),
        tips: (out.tips_ko || []).slice(0, 6).map(x => S(x, 300)),
        passages: (Array.isArray(out.passages) ? out.passages : []).slice(0, 12).map(p => ({ title: S(p.title, 60), nos: S(p.nos, 30), topic: S(p.topic_ko, 200), gist: S(p.gist_ko, 200),
          flow: (Array.isArray(p.flow_ko) ? p.flow_ko : []).slice(0, 6).map(x => S(x, 200)),
          key: (Array.isArray(p.key) ? p.key : []).slice(0, 3).map(k => ({ en: clean(String(k.en || ""), 220), ko: S(k.ko, 220), note: S(k.note_ko, 200) })),
          vocab: (Array.isArray(p.vocab) ? p.vocab : []).slice(0, 10).map(v => ({ en: clean(String(v.en || ""), 40), ko: S(v.ko, 40) })) })),
        practice: (out.practice || []).slice(0, 6).map(x => ({ kind: S(x.kind, 10), q_ko: S(x.q_ko, 200), q_en: S(x.q_en, 300), options: (x.options || []).slice(0, 5).map(o => S(o, 120)), answer: S(x.answer, 120), why: S(x.why_ko, 300) })) };
      const L = (await env.DATA.get(ik, "json")) || [];
      L.unshift({ id: doc.id, at: doc.at, title: doc.title, grade, total: doc.total }); 
      for (const x of L.splice(EXAM_KEEP)) await env.DATA.delete(`examd:${aid}:${x.id}`).catch(() => {});
      await env.DATA.put(`examd:${aid}:${doc.id}`, JSON.stringify(doc)); await env.DATA.put(ik, JSON.stringify(L));
      return json({ ok: true, exam: doc }, 200, cors);
    }
    if (path === "/game" && req.method === "POST") { // 게임 점수: 이번 주 최고 점수만 덮어씀
      if (role !== "student" || !env.DATA) return json({ ok: true, local: true }, 200, cors);
      const g = String(b.g || ""), sc = Math.max(0, Math.min(5000, Math.round(+b.s || 0)));
      if (!GAMES.includes(g)) return json({ error: "game" }, 400, cors);
      const k = `gs:${aid}:${weekKey()}:${student}`, d = (await env.DATA.get(k, "json")) || {};
      if (sc > (d[g] || 0)) { d[g] = sc; await env.DATA.put(k, JSON.stringify(d), { expirationTtl: 21 * 86400 }); }
      return json({ ok: true, best: d[g] || sc }, 200, cors);
    }
    if (path === "/checkin") { // 학생 등원 체크: 학원 화면(선생님)에 뜬 오늘의 4자리 코드로
      if (role !== "student" || !env.DATA) return json({ error: "student" }, 403, cors);
      const day = kday(), k = attKey(aid, student, day.slice(0, 7)), cur = (await env.DATA.get(k, "json")) || {}, r0 = cur[day.slice(8, 10)] || {};
      if (r0.in && (r0.st === "ok" || r0.st === "late")) return json({ ok: true, already: true, rec: r0 }, 200, cors);
      if ((r0.x || 0) >= 5) return json({ error: "tries", detail: "오늘은 코드를 너무 많이 틀렸어요. 선생님께 말씀해 주세요" }, 429, cors);
      if (String(b.pin || "").trim() !== await dayCode(env, aid, day)) { await putAtt(env, aid, student, day, { x: (r0.x || 0) + 1 }); return json({ error: "pin", detail: "등원 코드가 맞지 않아요. 선생님 화면의 4자리 숫자를 확인해 주세요" }, 400, cors); }
      const t = hhmm(), st = judgeLate(await getGroups(env, aid), student, day, t);
      return json({ ok: true, rec: await putAtt(env, aid, student, day, { st, in: t, by: "s", x: null }) }, 200, cors);
    }
    if (path === "/groups") {
      if (!isTeacher) return json({ error: "teacher" }, 403, cors);
      if (!env.DATA) return json({ error: "storage" }, 500, cors);
      const valid = new Set(Object.keys(await getStudents(env, aid)));
      const next = sanitizeGroups(b.groups, await getGroups(env, aid), valid);
      await env.DATA.put(gKey(aid), JSON.stringify({ groups: next }));
      return json({ ok: true, groups: next }, 200, cors);
    }
    // ---- 연습 서버 전용: 샘플 데이터 (가상 학생 6명·반 1개·과제·수행평가·어제 기록). 실제 서버(env.STAGING 없음)에서는 동작하지 않음 ----
    if (path === "/sample") {
      if (!env.STAGING) return json({ error: "staging_only" }, 403, cors);
      if (!isTeacher) return json({ error: "teacher" }, 403, cors);
      if (!env.DATA) return json({ error: "storage" }, 500, cors);
      return json(await seedSample(env, aid, acad), 200, cors);
    }
    if (path === "/students") {
      if (!isTeacher) return json({ error: "teacher" }, 403, cors);
      if (!env.DATA) return json({ error: "storage" }, 500, cors);
      const all = await getStudents(env, aid);
      if (typeof b.academyName === "string") { // 선생님이 학생 화면 맨 위 학원 이름을 직접 바꿈 (저장 한 번)
        const nm = clean(b.academyName, 40).trim(); if (!nm) return json({ error: "name", detail: "학원 이름을 넣어 주세요" }, 400, cors);
        if (acad) { const ac = academies || await getAcademies(env), norm = x => String(x || "").replace(/\s+/g, "").toLowerCase();
          if (Object.entries(ac).some(([id, a]) => id !== aid && norm(a.name) === norm(nm))) return json({ error: "dup_name", detail: "같은 이름의 다른 학원이 있어요. 조금 다르게 적어 주세요" }, 400, cors);
          const prev = ac[aid] || {}, old = [prev.name, ...(prev.old || [])].filter(x => x && norm(x) !== norm(nm)); ac[aid] = { ...prev, name: nm, old: [...new Map(old.map(x => [norm(x), x])).values()].slice(0, 5) }; await env.DATA.put("academies", JSON.stringify(ac)); }
        else await env.DATA.put("acname:main", nm);
        return json({ ok: true, name: nm }, 200, cors); }
      if (typeof b.consReq === "boolean") { // 보호자 동의를 확인한 학생만 들어오게 켜고 끄기
        if (acad) { const ac = academies || await getAcademies(env); ac[aid] = { ...ac[aid], consReq: b.consReq }; await env.DATA.put("academies", JSON.stringify(ac)); }
        else await env.DATA.put("consreq:main", b.consReq ? "1" : "0");
        return json({ ok: true, consReq: b.consReq }, 200, cors); }
      if (b.consent && Array.isArray(b.consent.codes)) { // 선생님이 보호자 동의서를 확인한 학생 표시(확인한 날짜만 남김)
        let n = 0; for (const c of b.consent.codes.slice(0, 500)) if (all[c]) { if (b.consent.on) all[c].cons = all[c].cons || { d: kday() }; else delete all[c].cons; n++; }
        await env.DATA.put(sKey(aid), JSON.stringify(all)); return json({ ok: true, n }, 200, cors); }
      const idx = aid === "main" ? null : ((await env.DATA.get("scodes", "json")) || {});
      if (b.add && ![1, 2, 3].includes(+b.add.lvl)) return json({ error: "lvl", detail: "학년(중1·중2·중3)을 골라 주세요. 학년을 정해야 티아가 그 학년 수준으로 말해요." }, 400, cors);
      if (b.setLvl && (!all[b.setLvl.code] || ![1, 2, 3].includes(+b.setLvl.lvl))) return json({ error: "lvl", detail: "학년(중1·중2·중3)을 골라 주세요." }, 400, cors);
      if (b.setLvl) all[b.setLvl.code].lvl = +b.setLvl.lvl; // 선생님이 학생 학년 바꾸기
      if (b.add) {
        if (acad && acad.maxStudents && Object.values(all).filter(x => !x.left).length >= acad.maxStudents) return json({ error: "too_many", detail: `학생은 ${acad.maxStudents}명까지 등록할 수 있어요` }, 400, cors);
        const ac = academies || await getAcademies(env);
        const mainSt = aid === "main" ? all : await getStudents(env, "main");
        const gIdx = idx || ((await env.DATA.get("scodes", "json")) || {});
        const taken = new Set([...Object.keys(all), ...Object.keys(mainSt), ...Object.keys(gIdx), ...Object.keys((await env.DATA.get("gonecodes", "json")) || {}), ACCESS, mainTeacher, ADMIN, ...Object.values(ac).flatMap(a => [a.teacher, a.access])]);
        const want = String(b.add.code || "").trim().toUpperCase();
        if (want && (!/^[A-Z0-9]{4,12}$/.test(want) || taken.has(want))) return json({ error: "code_taken" }, 400, cors);
        const c = want || newCode(taken); all[c] = { name: clean(b.add.name, 30) || "학생", lvl: [1, 2, 3].includes(+b.add.lvl) ? +b.add.lvl : 0, created: Date.now(), reg: kday() };
        if (idx) idx[c] = aid; }
      let bulk = null;
      if (Array.isArray(b.addMany)) { // 명단 한 번에 등록 (엑셀 복사): 저장은 한 번만, 같은 이름은 건너뜀
        const ac = academies || await getAcademies(env);
        const mainSt = aid === "main" ? all : await getStudents(env, "main");
        const gIdx = idx || ((await env.DATA.get("scodes", "json")) || {});
        const taken = new Set([...Object.keys(all), ...Object.keys(mainSt), ...Object.keys(gIdx), ...Object.keys((await env.DATA.get("gonecodes", "json")) || {}), ACCESS, mainTeacher, ADMIN, ...Object.values(ac).flatMap(a => [a.teacher, a.access])]);
        const nm = x => String(x || "").replace(/\s+/g, "").toLowerCase();
        const have = new Set(Object.values(all).map(v => nm(v.name)));
        const max = acad && acad.maxStudents ? acad.maxStudents : 500;
        bulk = { added: [], skipped: [], full: [], nolvl: [] };
        const defLvl = [1, 2, 3].includes(+b.lvl) ? +b.lvl : 0; // 명단에 학년이 안 적힌 줄에 쓸 학년
        for (const it of b.addMany.slice(0, 200)) {
          const name = clean(it && it.name, 30).trim(); if (!name) continue;
          if (have.has(nm(name))) { bulk.skipped.push(name); continue; }
          const lv = [1, 2, 3].includes(+(it && it.lvl)) ? +it.lvl : defLvl;
          if (!lv) { bulk.nolvl.push(name); continue; } // 학년 없는 학생은 등록하지 않음
          if (Object.values(all).filter(x => !x.left).length >= max) { bulk.full.push(name); continue; }
          const c = newCode(taken); taken.add(c); have.add(nm(name));
          all[c] = { name, lvl: lv, created: Date.now(), reg: kday() };
          if (idx) idx[c] = aid; bulk.added.push({ code: c, name, lvl: all[c].lvl }); } }
      let shareOut = null;
      if (b.comment && all[b.comment.code] && validDay(b.comment.week)) { const s1 = all[b.comment.code]; s1.cmt = s1.cmt || {}; const wk = mondayOf(b.comment.week);
        const tx = clean(b.comment.text, 300).trim(); if (tx) s1.cmt[wk] = tx; else delete s1.cmt[wk];
        Object.keys(s1.cmt).sort().slice(0, -8).forEach(k => delete s1.cmt[k]); }
      if (b.share && all[b.share.code]) { const s1 = all[b.share.code]; const wk = mondayOf(validDay(b.share.week) ? b.share.week : kday());
        const days = Math.max(1, Math.min(60, Math.floor(+b.share.days || 30)));
        if (s1.share && s1.share.tok) await env.DATA.delete("share:" + s1.share.tok); // 새 링크를 만들면 예전 링크는 바로 막힘
        const tok = [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, "0")).join(""), exp = Date.now() + days * 864e5;
        await env.DATA.put("share:" + tok, JSON.stringify({ aid, code: b.share.code, week: wk, exp }), { expirationTtl: days * 86400 + 3600 });
        s1.share = { tok, week: wk, exp }; shareOut = { tok, week: wk, exp }; }
      if (b.unshare && all[b.unshare]) { const s1 = all[b.unshare]; if (s1.share && s1.share.tok) await env.DATA.delete("share:" + s1.share.tok); delete s1.share; }
      if (b.remove && all[b.remove]) { if (all[b.remove].share && all[b.remove].share.tok) await env.DATA.delete("share:" + all[b.remove].share.tok); delete all[b.remove]; if (idx) delete idx[b.remove]; await env.DATA.delete("stats:" + b.remove); await purgeStudent(env, aid, b.remove); }
      if (b.score && all[b.score.code]) { const s0 = all[b.score.code]; s0.scores = Array.isArray(s0.scores) ? s0.scores : [];
        if (b.score.del != null) s0.scores.splice(+b.score.del, 1);
        else { const v = Math.max(0, Math.min(100, +b.score.v)); if (Number.isFinite(v)) s0.scores.push({ d: /^\d{4}-\d{2}-\d{2}$/.test(b.score.d || "") ? b.score.d : kday(), v, label: clean(b.score.label, 40) || "시험" }); }
        s0.scores = s0.scores.slice(-30); }
      if (b.resetPin && all[b.resetPin]) { delete all[b.resetPin].pin; delete all[b.resetPin].fails; delete all[b.resetPin].lockUntil; ctx.waitUntil(env.DATA.delete(`pf:${aid}:${b.resetPin}`).catch(() => {})); }
      if (b.rename && all[b.rename.code]) all[b.rename.code].name = clean(b.rename.name, 30) || all[b.rename.code].name;
      if (Object.keys(all).length > 500) return json({ error: "too_many" }, 400, cors);
      await env.DATA.put(sKey(aid), JSON.stringify(all));
      if (idx) await env.DATA.put("scodes", JSON.stringify(idx));
      return json({ ok: true, share: shareOut, bulk }, 200, cors);
    }
    if (path === "/alerts") {
      if (!isTeacher) return json({ error: "teacher" }, 403, cors);
      const L = (await env.DATA.get("alerts:" + aid, "json")) || [];
      L.forEach(a => { if (b.readAll || a.id === b.read) a.read = true; if (a.id === b.note) a.memo = clean(b.memo, 300); });
      const out = b.remove ? L.filter(a => a.id !== b.remove) : L;
      await env.DATA.put("alerts:" + aid, JSON.stringify(out));
      return json({ alerts: out }, 200, cors);
    }
    if (path === "/curriculum" || path === "/extract") {
      if (!isTeacher) return json({ error: "teacher" }, 403, cors);
      if (path === "/extract") return extract(b, env, cors);
      if (!env.DATA) return json({ error: "storage" }, 500, cors);
      const c = sanitizeCurriculum(b);
      await env.DATA.put(cKey(aid), JSON.stringify(c));
      return json(c, 200, cors);
    }
    if (path === "/progress") { if (role === "demo") return json({ ok: true }, 200, cors); if (student && env.DATA) { const dl = await progress(env, student, b); if (dl) ctx.waitUntil(addUsage(env, aid, { ...dl, act: student }).catch(() => {})); } return json({ ok: true }, 200, cors); }
    if (path === "/chat" && student && !isTeacher && role !== "demo" && env.DATA && isFree(b)) { // 자유 대화 하루 10분
      const st = stNow ? stNow.st : await env.DATA.get("stats:" + student, "json"); const used = st && st.today && st.today.d === kday() ? (st.today.fs || 0) : 0;
      if (used >= freeMax(env)) return json({ error: "limit", free: true, detail: b.tone === "ban" ? `오늘 자유 대화 ${Math.round(freeMax(env) / 60)}분을 다 했어! 교과서 수업은 계속할 수 있어. 내일 또 얘기하자!` : `오늘 자유 대화 ${Math.round(freeMax(env) / 60)}분을 다 했어요! 교과서 수업은 계속할 수 있어요. 내일 또 얘기해요!` }, 429, cors);
      b._freeUsed = used; }
    if (path === "/chat" && role === "student" && sInfo && [1, 2, 3].includes(+sInfo.lvl)) b.lvl = +sInfo.lvl; // 학생이 고른 학년보다 선생님이 정한 학년이 우선
    if (path === "/chat") { const g = await dgate("chat"); if (g) return g; count("chat"); 
      let ledBy; const lead = new Promise(ok => { ledBy = ok; }); // 첫 문장을 읽은 목소리 → 나머지 문장도 같은 목소리로
      const say = async (text, part) => { let r; try { if (await dgate("tts", "check")) return null; r = await tts({ text, fast: true, sim: b.sim }, env, cors, ctx, { quick: part === 0, fresh: true, lead: part ? lead : null }); } finally { if (part === 0) ledBy(r?.headers.get("x-tts") || ""); } if (!r.ok) return null;
        if (r.headers.get("x-tts") !== "cache") { count("tts"); if (role === "demo") await demoTake(env, code, "tts", "mark"); } return r.arrayBuffer(); };
      return chat(b, env, cors, ctx, student, role === "demo" ? null : { aid, name: sInfo ? sInfo.name : "" }, say); }
    if (path === "/tts") { const g = await dgate("tts", "check"); if (g) return g; const r = await tts(b, env, cors, ctx); if (r.headers.get("x-tts") !== "cache") { count("tts"); if (role === "demo") await demoTake(env, code, "tts", "mark"); } return r; }
    if (path === "/translate") { const g = await dgate("translate"); if (g) return g; count("translate"); return translate(b, env, cors); }
    if (path === "/lesson") { let bb = b; if (role === "demo") { const g = await dgate("lesson", "check"); if (g) return g; bb = { lvl: 2, tone: "jon", unit: DEMO_UNIT }; } // 체험은 샘플 단원 하나만 (한 번 만들면 저장해 모두가 재사용)
      let r = await lesson(bb, env, cors); if (r.ok && /json/.test(r.headers.get("content-type") || "")) { const h = new Headers(r.headers); const j = tiaFix(await r.json()); r = new Response(JSON.stringify(j), { status: r.status, headers: h }); }
      if (r.headers.get("x-lesson") === "new") { count("lesson"); if (role === "demo") await demoTake(env, code, "lesson", "mark"); } return r; }
    if (path === "/check") { const g = await dgate("check"); if (g) return g; count("check"); return check(b, env, cors); }
    return json({ error: "not found" }, 404, cors);
}

/* ---------- 바쁨(동시 사용 한도) 대비 ---------- */
// AI·음성 업체가 "지금 바빠요"(429·529)나 일시 오류(500·502·503·504)를 주면 잠깐 쉬고 최대 2번 다시 시도.
// 바쁨 횟수는 시간별로 세어 /health 의 busy 로 보여 줌 → 매시간 감시가 한도에 가까워지는 걸 미리 알림
const RETRY_ST = new Set([429, 500, 502, 503, 504, 529]), BUSY_ST = new Set([429, 503, 529]);
let busyMem = { h: "", n: 0, pend: 0, at: 0 };
function noteBusy() { const h = hourKey(); if (busyMem.h !== h) busyMem = { h, n: 0, pend: 0, at: 0 }; busyMem.n++; busyMem.pend++; }
async function flushBusy(env) {
  if (!env.DATA || !busyMem.pend || Date.now() - busyMem.at < 5000) return; // 같은 키를 1초에 여러 번 쓰지 않게 5초에 한 번만
  const add = busyMem.pend, h = busyMem.h; busyMem.pend = 0; busyMem.at = Date.now();
  try { const k = "busy:" + h; const cur = (await env.DATA.get(k, "json")) || { n: 0 }; cur.n += add; await env.DATA.put(k, JSON.stringify(cur), { expirationTtl: 60 * 60 * 24 * 8 }); }
  catch (e) { busyMem.pend += add; }
}
async function busyStats(env) {
  const now = Date.now(); let hour = 0, day = 0;
  for (let i = 0; i < 24; i++) { const c = await env.DATA.get("busy:" + hourKey(new Date(now - i * 3600e3)), "json"); if (!c) continue; day += c.n; if (i === 0) hour = c.n; }
  return { hour, day };
}
async function upFetch(url, init, tries = 2) {
  let r;
  for (let i = 0; ; i++) {
    try { r = await fetch(url, init); } catch (e) { if (i >= tries) throw e; noteBusy(); await new Promise(ok => setTimeout(ok, (globalThis.__UP_DELAY ?? 600) * (i + 1))); continue; }
    if (r.ok || !RETRY_ST.has(r.status) || i >= tries) return r;
    if (BUSY_ST.has(r.status)) noteBusy();
    const ra = Math.min(2000, (+r.headers.get("retry-after") || 0) * 1000);
    await new Promise(ok => setTimeout(ok, ra || (globalThis.__UP_DELAY ?? 600) * (i + 1)));
  }
}

/* ---------- 보안: 로그인 실패 제한(IP별 1시간 60번) · 운영자 열람 기록 ---------- */
const fbMem = new Map();
const LOGIN_FAIL_MAX = 60; // 학원 와이파이는 학생들이 IP 하나를 같이 써서 넉넉하게
const failKey = req => "lf:" + (req.headers.get("CF-Connecting-IP") || "x") + ":" + hourKey();
async function loginBlocked(env, req) { if (!env.DATA) return false; const n = +(await env.DATA.get(failKey(req))) || 0; return n >= LOGIN_FAIL_MAX; }
async function loginFail(env, req) { try { const k = failKey(req), n = (+(await env.DATA.get(k)) || 0) + 1; await env.DATA.put(k, String(n), { expirationTtl: 60 * 60 * 2 }); } catch (e) {} }
// 운영자가 학원 화면을 대신 열어 본 기록: 요청마다 새 키(같은 키 반복 쓰기 금지), 400일 보관, 운영자 화면에서 봄
async function audit(env, rec) { try { await env.DATA.put(`audit:${kday()}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, JSON.stringify({ at: Date.now(), ...rec }), { expirationTtl: 60 * 60 * 24 * 400 }); } catch (e) {} }

/* ---------- 오류 기록 (감시용) ---------- */
// 서버 오류(500대)와 예외를 시간별로 세어 둔다 → /health 에서 보고, 매시간 감시(GitHub Actions)가 많으면 실패 메일
let errMem = { h: "", n: 0 };
function hourKey(d = new Date()) { return new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 13).replace(/[-T]/g, ""); }
function noteErr(env, ctx, where, msg) {
  if (!env.DATA) return; const h = hourKey();
  if (errMem.h !== h) errMem = { h, n: 0 };
  if (++errMem.n > 30) return; // 한 시간에 같은 서버에서 30번 넘게는 기록 안 함 (저장 폭주 방지)
  ctx.waitUntil((async () => { try {
    const k = "err:" + h; const cur = (await env.DATA.get(k, "json")) || { n: 0, last: [] };
    cur.n += 1; cur.last = [{ at: Date.now(), where, msg: String(msg || "").slice(0, 160) }, ...cur.last].slice(0, 10);
    await env.DATA.put(k, JSON.stringify(cur), { expirationTtl: 60 * 60 * 24 * 8 });
  } catch (e) {} })());
}
async function errStats(env) {
  const now = Date.now(); let hour = 0, day = 0, last = [];
  for (let i = 0; i < 24; i++) { const c = await env.DATA.get("err:" + hourKey(new Date(now - i * 3600e3)), "json"); if (!c) continue; day += c.n; if (i === 0) hour = c.n; if (last.length < 5) last = last.concat(c.last).slice(0, 5); }
  return { hour, day, last };
}

/* ---------- 매일 백업 (새벽 3시) ---------- */
// 학생·학원·진도·알림 같은 '다시 만들 수 없는' 기록만 BACKUP 저장소에 날짜별로 14일 보관 (음성·강의 캐시는 제외)
async function backup(env) {
  if (!env.DATA || !env.BACKUP) return { ok: false, why: "no binding" };
  const skip = /^(tts:|lesson:|sess:|err:|demo:|dc:|dd:|lf:|busy:|pq:|eq:|gs:|pf:|jn:)/; const out = {}; let cursor, n = 0;
  do { const l = await env.DATA.list({ cursor, limit: 1000 }); cursor = l.list_complete ? null : l.cursor;
    for (const k of l.keys) { if (skip.test(k.name)) continue; const v = await env.DATA.get(k.name); if (v != null) { out[k.name] = v; n++; } }
  } while (cursor);
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  await env.BACKUP.put("backup:" + day, JSON.stringify({ at: Date.now(), n, data: out }), { expirationTtl: 60 * 60 * 24 * 14 });
  await env.BACKUP.put("latest", JSON.stringify({ day, n, at: Date.now() }));
  return { ok: true, day, n };
}

// 그만둔(퇴원 처리한) 학생은 90일 뒤 모든 기록을 지움 — 매일 새벽 백업 뒤에. 재등록하면 left가 없어져 지우지 않음
const LEFT_KEEP = 90 * 864e5;
async function purgeLeft(env, now = Date.now()) {
  if (!env.DATA) return 0; let total = 0; const due = x => x && typeof x.left === "number" && x.left > 0 && now - x.left >= LEFT_KEEP;
  for (const aid of ["main", ...Object.keys(await getAcademies(env))]) {
    const gone = Object.entries(await getStudents(env, aid)).filter(([, x]) => due(x)).slice(0, 20); if (!gone.length) continue; // 하루에 학원마다 20명까지(나머지는 다음 날)
    for (const [c, x] of gone) { if (x.share && x.share.tok) await env.DATA.delete("share:" + x.share.tok); await env.DATA.delete("stats:" + c); await purgeStudent(env, aid, c); }
    const st = await getStudents(env, aid); const done = gone.map(([c]) => c).filter(c => due(st[c])); done.forEach(c => delete st[c]); // 명단은 맨 마지막에 → 중간에 실패하면 다음 날 다시 지움
    await env.DATA.put(sKey(aid), JSON.stringify(st));
    if (aid !== "main") { const idx = (await env.DATA.get("scodes", "json")) || {}; done.forEach(c => delete idx[c]); await env.DATA.put("scodes", JSON.stringify(idx)); }
    await audit(env, { who: "auto", aid, path: "퇴원 90일 지난 학생 기록 삭제", m: done.length + "명" }); total += done.length;
  }
  return total;
}

export default {
  async fetch(req, env, ctx) {
    let res;
    try { res = await handle(req, env, ctx); }
    catch (e) { noteErr(env, ctx, new URL(req.url).pathname, e && e.message); return json({ error: "server", detail: "잠시 후 다시 해 주세요" }, 500, { "Access-Control-Allow-Origin": req.headers.get("Origin") || "*" }); }
    if (res.status >= 500) noteErr(env, ctx, new URL(req.url).pathname, "status " + res.status);
    if (busyMem.pend) ctx.waitUntil(flushBusy(env));
    return res;
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(backup(env).then(r => { if (!r.ok) noteErr(env, ctx, "backup", r.why); }).catch(e => noteErr(env, ctx, "backup", e && e.message))
      .then(() => purgeLeft(env)).catch(e => noteErr(env, ctx, "purgeLeft", e && e.message)));
  },
};
