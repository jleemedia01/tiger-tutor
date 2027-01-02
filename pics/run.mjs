// 그림 부탁(pics/job.json)을 제미나이에 보내 out/에 저장. 열쇠는 GitHub Secrets의 GEMINI_API_KEY.
import fs from "node:fs";
const key=process.env.GEMINI_API_KEY; if(!key){console.error("열쇠 없음");process.exit(1)}
const J=JSON.parse(fs.readFileSync("pics/job.json","utf8")); fs.mkdirSync("out",{recursive:true});
const B="https://generativelanguage.googleapis.com/v1beta/";
const call=async(p,body)=>{const r=await fetch(B+p,{method:body?"POST":"GET",headers:{"x-goog-api-key":key,"content-type":"application/json"},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(240000)});
  const j=await r.json().catch(()=>({})); if(!r.ok) throw new Error(`HTTP ${r.status} ${String(j.error?.message||"").slice(0,300)}`); return j;};
const log=[]; const say=s=>{log.push(s)};
try{
 if(J.mode==="models"){ const j=await call("models?pageSize=1000"); fs.writeFileSync("out/models.txt",j.models.map(m=>m.name+" | "+m.displayName+" | "+(m.supportedGenerationMethods||[]).join(",")).join("\n")); }
 if(J.mode==="text"||J.mode==="plan"){ const j=await call(`models/${J.text_model}:generateContent`,{contents:[{parts:[{text:J.brief}]}],generationConfig:{responseMimeType:"application/json"}});
   const t=(j.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||"").join(""); fs.writeFileSync("out/plan.json",t); say("plan "+JSON.stringify(j.usageMetadata||{}));
   if(J.mode==="plan") J.items=JSON.parse(t).items.slice(0,J.max||4); }
 if(J.items){ await Promise.all(J.items.map(async it=>{ try{ const t0=Date.now();
   const j=await call(`models/${J.image_model}:generateContent`,{contents:[{parts:[{text:it.prompt}]}],generationConfig:{responseModalities:["IMAGE"],imageConfig:{aspectRatio:it.ar||"16:9",imageSize:"2K"}}});
   const d=(j.candidates?.[0]?.content?.parts||[]).filter(p=>p.inlineData&&!p.thought).pop()?.inlineData;
   if(!d){say(`${it.id} 그림 없음 ${j.candidates?.[0]?.finishReason||""}`);return}
   fs.writeFileSync(`out/${it.id}.${d.mimeType.includes("png")?"png":"jpg"}`,Buffer.from(d.data,"base64")); say(`${it.id} OK ${Date.now()-t0}ms ${JSON.stringify(j.usageMetadata||{})}`);
  }catch(e){say(`${it.id} ${e.message}`)} })); }
}catch(e){say("실패 "+e.message)}
fs.writeFileSync("out/log.txt",log.join("\n"));
