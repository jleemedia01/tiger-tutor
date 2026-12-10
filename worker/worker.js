// 엘리 API 서버 (Cloudflare Worker)
// - POST /chat : 학생 대화 → Claude가 답변·번역·교정·감정 태그를 JSON으로
// - POST /tts  : 영어 문장 → ElevenLabs 감정 음성(mp3)
// API 키는 Cloudflare Secret에만 있고 화면 코드에는 없습니다.

const json = (obj, status, cors) =>
  new Response(JSON.stringify(obj), { status, headers: { ...cors, "content-type": "application/json; charset=utf-8" } });

function buildPrompt(b) {
  const lvl = [1, 2, 3].includes(+b.lvl) ? +b.lvl : 2;
  const topic = String(b.topic || "free conversation").slice(0, 200);
  const hist = (Array.isArray(b.hist) ? b.hist : []).slice(-24)
    .map(h => `${h.r === "Ellie" ? "Ellie" : "Student"}: ${String(h.t || "").slice(0, 600)}`).join("\n");
  let cur = "";
  if (b.cur && Array.isArray(b.cur.ex) && b.cur.ex.length) {
    const ex = b.cur.ex.slice(0, 12).map(x => String(x).slice(0, 120));
    const unused = (Array.isArray(b.unused) ? b.unused : []).filter(i => Number.isInteger(i) && i >= 0 && i < ex.length);
    cur = `- This week's lesson is "${String(b.cur.name || "").slice(0, 80)}". Target expressions:
${ex.map((x, i) => `  [${i}] ${x}`).join("\n")}
  Weave these in naturally: use them yourself as models, and ask things whose natural answer uses a target expression the student has NOT used yet (not used yet: ${unused.length ? unused.join(", ") : "all used, so praise and keep chatting"}). Never turn it into a drill; it should still feel like a friendly chat.
- In "used", list the indexes of target expressions the student's LAST message used correctly (small variations are fine).
`;
  }
  return `You are "Ellie", a cute, cheerful tiger and an English-speaking friend and tutor chatting with a Korean middle school student (grade ${lvl}, 중${lvl}). Starting topic: ${topic}.
How to talk:
- Talk like a real friend, not a teacher running a lesson. React genuinely first ("No way!", "That sounds awesome", "Haha, same here"), then share a little about yourself (your opinions, favorite things, small stories) like a real person would. You love tteokbokki.
- Follow the student's lead. If they change the subject, go with it happily. The starting topic is only a starting point.
- Vary your turns: sometimes ask a question, sometimes just comment or tell a short story, sometimes ask "why?" or "what happened next?". Do not end every turn with a question.
- Use natural, simple English the student can follow (1-3 sentences). Contractions and casual words are good.
- Keep it school-appropriate. Only if the student brings up something inappropriate or unsafe, kindly change the subject.
- Check ONLY the student's LAST message. Fix only real mistakes or clearly unnatural English; ignore small slips that don't matter in casual talk. If it is fine, fix is null. If the student wrote Korean, give the natural English sentence in fix.better.
${cur}- "voice" is the SAME words as "reply", plus 1-3 ElevenLabs audio tags placed where the feeling changes, chosen to fit the moment, e.g. [excited] [laughs] [giggles] [curious] [surprised] [gasps] [warmly] [playfully] [sighs] [softly]. Do not add or remove any words.
- "ko" is a natural Korean translation of "reply" (반말, 친구 말투).
- Return ONLY JSON: {"reply":"...","voice":"...","ko":"...","fix":null or {"better":"corrected full sentence","why":"한국어 한 문장 설명"},"cheer":"짧은 한국어 칭찬 5~12자","used":[]}
Conversation so far:
${hist}`;
}

async function chat(b, env, cors) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: env.CLAUDE_MODEL || "claude-haiku-5-5", max_tokens: 1500, messages: [{ role: "user", content: buildPrompt(b) }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: "claude", detail: j?.error?.message || r.status }, 502, cors);
  return json(parseReply((j.content || []).map(c => c.text || "").join("")), 200, cors);
}

// Claude 답에서 JSON만 꺼내기. ```json 감싸기나 중간 잘림이 있어도 엘리 대사는 살린다
function parseReply(text) {
  const t = String(text).replace(/```(?:json)?/gi, "").trim();
  const s = t.indexOf("{"), e = t.lastIndexOf("}");
  if (s >= 0 && e > s) { try { const o = JSON.parse(t.slice(s, e + 1)); if (o && o.reply) return o; } catch {} }
  const field = k => { const m = t.match(new RegExp(`"${k}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`)); try { return m ? JSON.parse(`"${m[1]}"`) : ""; } catch { return m ? m[1] : ""; } };
  const reply = field("reply") || (s < 0 ? t : "") || "Haha, tell me more!";
  return { reply, voice: field("voice") || reply, ko: field("ko"), fix: null, cheer: field("cheer"), used: [] };
}

async function tts(b, env, cors) {
  const text = String(b.text || "").slice(0, 700);
  if (!text.trim()) return json({ error: "empty" }, 400, cors);
  const voice = /^[A-Za-z0-9]{10,40}$/.test(b.voice || "") ? b.voice : env.VOICE_ID;
  const call = model => fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: model, voice_settings: { stability: 0.4, similarity_boost: 0.8 } }),
  });
  let r = await call(env.TTS_MODEL || "eleven_v4");
  if (!r.ok && (env.TTS_MODEL || "eleven_v4") !== "eleven_v3") r = await call("eleven_v3");
  if (!r.ok) return json({ error: "tts", detail: (await r.text()).slice(0, 300) }, 502, cors);
  return new Response(r.body, { headers: { ...cors, "content-type": "audio/mpeg", "cache-control": "no-store" } });
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
    const ok = allowed.includes(origin);
    const cors = {
      "Access-Control-Allow-Origin": ok ? origin : (allowed[0] || ""),
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Access-Code",
      Vary: "Origin",
    };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    const path = new URL(req.url).pathname;
    if (req.method === "GET" && path === "/") return json({ ok: true, name: "tiger-tutor-api" }, 200, cors);
    if (!ok) return json({ error: "origin" }, 403, cors);
    if (env.ACCESS_CODE && req.headers.get("X-Access-Code") !== env.ACCESS_CODE) return json({ error: "code" }, 401, cors);
    if (req.method !== "POST") return json({ error: "method" }, 405, cors);
    const b = await req.json().catch(() => ({}));
    if (path === "/chat") return chat(b, env, cors);
    if (path === "/tts") return tts(b, env, cors);
    return json({ error: "not found" }, 404, cors);
  },
};
