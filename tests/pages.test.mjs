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
if (bad) process.exitCode = 1;
