// 게임 그림 만들기: art/prompts.json → art/raw/<id>.png (제미나이 나노 바나나). 키는 GitHub Secrets의 GEMINI_API_KEY.
import fs from "node:fs";
const key = process.env.GEMINI_API_KEY; if (!key) { console.error("GEMINI_API_KEY 없음"); process.exit(1); }
const P = JSON.parse(fs.readFileSync("art/prompts.json", "utf8"));
const only = (process.env.ONLY || "").split(",").filter(Boolean);
const MODELS = (process.env.MODELS || "gemini-3-pro-image,gemini-nano-banana-2.1,gemini-3.1-flash-image").split(",");
fs.mkdirSync("art/raw", { recursive: true });
const log = [];
for (const it of P.items) {
  if (only.length && !only.includes(it.id)) continue;
  let ok = false;
  for (const m of MODELS) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST",
        headers: { "x-goog-api-key": key, "content-type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: P.style + "\n\n" + it.prompt }] }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: it.ar } } }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { log.push(`${it.id} ${m} HTTP ${r.status} ${String(j.error && j.error.message || "").slice(0, 160)}`); continue; }
      const part = (j.candidates?.[0]?.content?.parts || []).find(p => p.inlineData || p.inline_data);
      const d = part && (part.inlineData || part.inline_data);
      if (!d) { log.push(`${it.id} ${m} 그림 없음`); continue; }
      fs.writeFileSync(`art/raw/${it.id}.png`, Buffer.from(d.data, "base64")); log.push(`${it.id} ${m} OK`); ok = true; break;
    } catch (e) { log.push(`${it.id} ${m} ${e.message}`); }
  }
  if (!ok) log.push(`${it.id} 실패`);
}
fs.writeFileSync("art/raw/log.txt", log.join("\n")); console.log(log.join("\n"));
