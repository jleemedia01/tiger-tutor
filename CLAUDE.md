# 타이거튜터 — 작업 안내서 (Claude가 이 저장소에서 일할 때 먼저 읽기)

중학생 AI 영어 튜터. 호랑이 캐릭터 **티아(Tia, 2026-12-15에 "엘리"에서 이름 바꿈 — 메가스터디 "엘리하이"와 겹침 피함)**가 강의·대화·말하기 채점을 한다. 코드 안 내부 이름(hist `r:"Ellie"`, 강의 대화 `who:"Ellie"`, localStorage `ellie*`, `window.ELLIE_*`)은 그대로 두고 화면·음성·지시문만 Tia/티아. 예전에 저장된 강의 문구는 서버 `tiaFix()`가 보여 줄 때 바꾼다. 사용자는 이종은 대표(한국어로만 답할 것, 휴대폰으로 주로 확인).

## 구조
| 부분 | 위치 | 배포 |
|---|---|---|
| 학생 화면 | `index.html` (+ `textbooks.js`, `curriculum.js`, `config.js`, `img/`) | GitHub Pages, main에 push하면 1분 안에 반영 → https://tiger.jleemedia.co.kr |
| 선생님 화면 | `teacher.html` | 〃 `/teacher.html` |
| 운영자 화면 | `admin.html` | 〃 `/admin.html` |
| 소개서 | `intro.html`, `intro/` | 〃 |
| 서버 | `worker/worker.js` (Cloudflare Worker `tiger-tutor-api`) | `worker/**` push → `.github/workflows/deploy-worker.yml` → https://tiger-api.jleemedia.co.kr |
| 저장소 | Cloudflare KV `DATA` (유료 Workers 플랜, 2026-12-13부터) | |

외부 서비스: Anthropic(대화 Haiku `claude-haiku-5-5`, 강의·문서 Sonnet `claude-sonnet-5-5`), ElevenLabs(영어·한국어 음성 TTS, Scribe 받아쓰기).

## 작업 규칙 (지난 실수에서 나온 것)
1. **작업 흐름:** 고치고 → `node tests/pages.test.mjs && node tests/worker.test.mjs` →
   - 큰 변경(로그인·저장 구조·강의 형식·결제 등): 먼저 `staging` 브랜치에 push → 연습 서버(https://tiger-tutor-staging.jleemedia01.workers.dev, 저장소 분리)에서 확인 → main에 반영.
   - 작은 수정(문구·디자인): main에 바로 push. (사용자와 합의된 방식)
2. **화면 파일을 고치면 `const APPV="…"` 숫자를 새 시각(YYYYMMDDHHMMSS)으로 바꿀 것.** 휴대폰이 예전 화면을 10분+ 붙잡는 문제를 이 번호로 자동 새로고침한다. git 훅으로 자동화하는 건 막혀 있으니 직접 바꾼다.
3. **배포 순서(deploy-worker.yml):** 테스트 → 비밀값(secret bulk) → `wrangler deploy` → `/health`에서 `"kv":"ok"` 확인. 비밀값을 배포 뒤에 넣으면 KV 연결이 빠진 버전이 올라간 적이 있다. 순서 바꾸지 말 것.
4. **Sonnet은 도구 강제 호출(`tool_choice: tool`)을 못 쓴다.** `claudeJSON(env, prompt, max, "claude-sonnet-5-5", "auto")`처럼 `"auto"`로 부를 것.
5. **강의 캐시 키(`lesson:` + [lvl, unit, 버전, 말투])의 버전을 함부로 올리지 말 것.** 올리면 모든 강의를 다시 만들어 학생이 1~2분 기다리고 비용이 든다. 형식을 바꿀 땐 화면에서 예전 형식도 보여 주게(호환) 하는 게 원칙.
6. 강의는 모든 단계에 `teach_ko`(엘리 선생님 설명)가 있어야 한다. 빠지면 `fillTeachAll`이 채운다. 도입(intro)은 맨 앞.
7. 한국어 음성은 `speakableKo()`를 거친다(A/B → 에이/비, ~ / & + 처리, ㅋㅋ 제거). 영어가 섞인 한국어 설명은 `lang:"ko"`로 한국어 목소리 고정.
8. KV 쓰기는 `safeKV`로 감싸 실패해도 앱이 멈추지 않는다(세션 `sess:`만 예외). 같은 키를 1초에 여러 번 쓰지 않게 주의(KV 제한).
9. 학생 화면은 다크 테마 — 흰 배경 버튼 금지(글씨가 안 보임). 한국어 줄바꿈 `word-break:keep-all`.
10. 말투: 학생이 `존댓말/반말` 선택(`$("tone")`, 화면 문구는 `K(존댓말, 반말)`), 서버엔 `tone:"ban"|"jon"`.
11. 강의 끝 **대화 연습**: `finish()`가 질문 2~3개 + 오늘의 미션을 `prac`에 담고, 입력창 위 띠(`#prac`)에 진행을 보여 준다. 서버엔 `practice:{q,next,mission}`을 보내 엘리가 다음 질문을 그대로 묻게 한다(`pracCtx`).
12. 새 말풍선은 `seeEnd(el)`로 입력창 위까지 올린다(`scrollIntoView` 대신). 폰·태블릿은 스크롤하면 위에 작은 엘리 띠(`#ebar`)가 붙는다 — 엘리 얼굴+말풍선이 보이는 작은 무대(약 126px). 되돌리기: 커밋 98a04ac를 revert하면 얇은 띠(69b7f94 방식), 69b7f94까지 revert하면 고정 없음.
13. `scripts/prewarm.mjs`(강의 미리 만들기)는 단원 내용을 `setUnit()`과 똑같이 만들어야 저장된 강의가 쓰인다. 말투(jon/ban)마다 따로 만들어져 비용이 든다 — 사용자 동의 없이 돌리지 말 것.
14. 강의 모델 대화는 `DIALOGUE_RULES`(한 상황·앞말에 대답·문법 억지로 넣지 않기), 읽기 본문은 `READING_RULES`(실제 역사·과학은 실제 인물·사실 그대로, 교재 문장 베끼지 않기), 전체는 `FACT_RULE`을 따른다. 예전 강의(`dv`/`rv` 없음)는 처음 열 때 `fixDialogue`·`fixReading`이 그 단계만 다시 쓰고 `dv:2`/`rv:2`로 저장(강의 1개당 한 번, 작은 비용).

## 최근 추가한 기능 (연습 서버 확인 후 main 반영 대기 중일 수 있음 — `git log`로 확인)
- **학생 대화 요약(A1):** `index.html`의 `tk`·`showRecap()`이 `/progress {talk}`로 보냄 → `st.talks`(최대 20, 글만). 선생님 화면 학생 상세 "💬 오늘의 대화 요약".
- **학부모 리포트(B1):** `report.html`(밝은 인쇄용). 선생님이 `/students {share:{code,week}}`로 링크 생성 → 토큰 `share:<48hex>`(KV, 30일, 학생당 1개, 새로 만들면 옛 링크 삭제, 학생 삭제 시 같이 삭제). 공개 `GET /report?t=` 는 그 학생 1명의 한 주치만 반환(다른 학생 정보 절대 없음). 선생님 코멘트 `cmt[주]`. 문자·카톡 자동 발송은 만들지 않음(복사만).
- **반·과제(B2):** KV `groups:<aid>` = `{groups:[{id,name,members,assign:[…],perf:[…]}]}`. `/groups` GET·POST(선생님만). 학생은 `/me`의 `tasks`·`perf`로 봄. 과제 완료는 `taskState`(강의 끝까지 + 대화 3번, 과제 낸 뒤 기록만).
- **내신 말하기 수행평가:** 반마다 `perf`(주제·조건·질문≤5·마감). 학생이 시작하면 기존 `/chat`으로 질문(`practice`+`perf`), 마지막 답에서 같은 호출이 `rubric`(내용·정확성·유창성 1~5)을 돌려줌 → `st.perf[id]`(최신 1개 덮어씀). 추가 AI 호출 없음. 글자(STT) 기준이라 발음 점수 아님.
- **원장님 체험(A3):** `trial.html` → `index.html?trial=1` → `/trial/start`가 `D…` 토큰(4시간, 학원 정보·코드·연락처 없음). 샘플 단원 1개(`DEMO_UNIT`)만, 허용 경로 제한, 상한 `DEMO_CAPS`(체험당/하루: 대화 15/200, 음성 60/300 …, env `DEMO_CAPS`로 조정). 횟수는 **요청마다 새 키** `dc:<토큰>:<종류>:…`(4h)·`dd:<날짜>:…`(3d)로 쓰고 `list`로 세어 상한 확인(같은 키 반복 쓰기 금지 규칙 때문). 백업에서 제외.
- **선생님 화면 탭:** ☀️오늘(어제 안 한 학생·과제 미완료·알림 + 학부모 문구 복사, 계산은 화면에서) · 🚀시작하기(학원 이름·교과서·명단 붙여넣기→`/students {addMany}`·안내문+QR(`qr.js`, MIT)) · 교과 과정 · 학생 관리 · 반·과제 · 알림. 학생이 0명이면 시작하기, 있으면 오늘이 첫 화면.
- **학원 이름:** 선생님이 `/students {academyName}`으로 변경(일반 학원은 `academies` 문서, 기본(테스트) 학원은 KV `acname:main`). 같은 이름의 다른 학원은 거절. 학생 화면 맨 위(`#acName`)·탭 제목에 표시.
- **교재 추출 다듬기(A4):** `guardUnit()`이 교재 문장 그대로인 예문·긴 요약을 걸러 냄, 단원에 `exs`(새 예문)·`review`(선생님 확인 전). 교재 본문을 넣지 말 것.
- **영작·단어시험지·받아쓰기(B3·B4):** 마지막 미션은 문장별 교정(`fixes`) → `st.writes`(최대 12). 강의 끝 단어 시험지·받아쓰기는 화면에서만 만들고 서버에 저장하지 않음.
- **연습 서버 전용(env `STAGING`):** ① Origin 없는 `Sec-Fetch-Site: same-origin` 요청 허용(화면·서버가 같은 주소라서; 실제 서버는 그대로 403) ② `POST /sample` + 선생님 화면 "샘플 데이터 넣기" 버튼(가상 학생 6명·반·과제·수행평가·어제 기록; 실제 서버는 서버가 403, 버튼도 안 보임) ③ 학원 `테스트`/이름 `테스트`/`0000` 로그인은 학생이 없으면 자동 생성(`lid==="main"`).
- **학원 학생 관리(2026-12-15):** 선생님 화면 탭 = 오늘·출석부·학생 관리·반·과제·알림·더 보기(교과 과정, 처음 시작하기). 사무용 디자인(흰 바탕·남색). `/mgmt` GET(한 달 출석·수강료·등록일·퇴원)·POST(`att`/`info`/`pay`/`leave` 중 하나). 출석 키 `att:<학원>:<학생>:<YYYY-MM>`(학생·달마다 따로 → 같은 키 연속 쓰기 방지), 반 `sched`(요일·시작·지각 기준 분)로 자동 지각 판단. 학생 등원 체크 `/checkin`(선생님 화면의 오늘 4자리 코드, 하루 5번 틀리면 막힘). 수강료는 '납부 기록'만(결제 안 함). 퇴원(`left`) 학생은 로그인·세션 막힘, 학생 수 한도에서 빠짐, 기록은 남김.
- **운영자 통합·보안(2026-12-15):** 운영자 화면 학원 카드에 「선생님 화면 열기」(teacher.html?as=학원id, 운영자 코드로 X-Act-As 헤더 — 운영자 코드만 통함, 기기에 저장 안 함)·「학생 화면(체험)」. 운영자의 학원 열람·변경은 `audit:<날짜>:<랜덤>`(400일)에 남고 운영자 화면 「운영자 열람 기록」에서 봄. 로그인 실패 IP별 1시간 60번 넘으면 429(`lf:` 키). API 응답에 nosniff·no-referrer·no-store, 화면들에 referrer 막기(공유 링크 토큰 새지 않게). 학생 개인정보는 실제 학생 계정으로 미리 보지 않고 체험으로만.
- **베타 체험·의견(2026-12-15):** env `BETA`(기본 켜짐, "0"이면 예전 4시간 체험). 베타면 체험 아이디 60일 유지(학생 기기 localStorage `trial:` 앞붙임), 상한은 `BETA_CAPS`[체험 아이디 하루, 전체 하루](대화 40/1500 등, 전체 하루는 비용 보호). 횟수 키 `dc:<토큰>:<날짜>:<종류>:<id>`. 의견 `/feedback`(별점·한 줄·말로 남기기, 이름 저장 안 함) → `fb:<날짜>:<랜덤>` 400일, 운영자 화면 「베타 의견·체험 사용 현황」(`/admin?fb=1`). 선생님 「처음 설정 도우미」: 학원 이름→교재(우리 교재 올리기)→반(요일·시각)→명단(반에 자동 배정)→카톡 안내문. 학원 교재·교과 과정은 원래부터 학원별 키(`curriculum:<학원>`)라 다른 학원은 못 봄.
- **학부모 상담(2026-12-15):** `report.html` 아래 「티아 선생님께 물어보세요」(빠른 질문 3개+직접 입력+「선생님께 상담 요청」). `POST /report-ask {t,q,teacher?}` — 리포트 토큰으로만, 그 학생 그 주 `buildReport`만 Haiku에 넘김(학생 코드 안 넘김). 민감 질문(학원비·환불·그만두기 등)은 `handoff` → 그 학원 알림(`type:"parent"`), 상담 요청도 알림으로. 링크당 하루 10번(`pq:<tok>:<날짜>:<id>`, 2일, 백업 제외).
- **종이 숙제(2026-12-15):** 사진 채점은 만들었다가 사용자 결정으로 되돌림(revert). 대신 출석부 「종이 숙제」= 제출/미제출 + 선생님이 직접 채점한 점수 칸(`att` 그날 기록의 `hs`, 8자까지: 90·A·재제출). 이번 달 요약에 제출 %·평균 점수.
- **학생 화면 정리(2026-12-15):** 맨 위 버튼은 학년 선택 아래 한 줄(`.pills`), 폰에서는 「이번 주 과제」를 교과서/자유 회화 탭 위로 옮김, 학생에겐 소개서 링크 숨김, 리포트 이름 「📊 오늘 내 기록」. 자유 회화는 주제를 고르거나 말하면 주제 목록이 접히고 「🔄 주제 바꾸기」 버튼만 남음(`foldTopics`).
- **복습 슈팅 게임(2026-12-15):** 강의 끝(`finish()`)에 「🚀 복습 게임: 정답을 쏴라!」 — `gameQs(L.steps)`가 확인 문제(check)·단어(words→영어 고르기)로 최대 8문제, `shootGame()`이 캔버스 전체 화면에서 학생이 고른 캐릭터(`me`)가 아래에서 좌우로 움직이며 자동 발사. 정답 맞히면 +100(연속 보너스), 오답 −30(보기는 빨갛게 남음), 정답을 놓치면 하트 −1(3개)+「정답은 …」 표시. 자동 발사 없음: 끌어서 이동, 🔥 버튼·화면 톡·스페이스로 발사, 문제마다 1.4초 준비 시간. 서버 저장·비용 없음. 갤러그 이름·그림은 쓰지 않음.
- **🎮 복습 게임 모음(2026-12-15):** 강의 끝 카드 `gameHub(L.steps)` — 🚀 슈팅 · 🃏 단어 짝 맞추기(`gMatch`, 시간·실수로 점수) · 🧱 문장 블록(`gBlocks`, 뜻 보고 단어 순서) · 🏃 말하기 달리기(`gRun`, 장애물 앞에서 `recordSpeech`+`sim`≥0.7이면 점프, 건너뛰면 하트 −1) · ⭕ 스피드 O/X(`gOX`, 6초, 빠를수록 점수) · 🏆 이번 주 반 순위. 문장은 `gamePool()`이 강의 단계의 {en,ko}에서 모음. 점수 `POST /game {g,s}`(학생만, 주마다 최고 점수, 키 `gs:<학원>:<주 월요일>:<학생>` 21일) → `GET /game?g=` 같은 반(없으면 학원) 상위 10명, 다른 학생 이름은 가운데 글자 가림. 체험·선생님은 저장 안 함.
- **강의 중 화면 고정(2026-12-15):** 강의 카드가 열려 있으면(교과서 수업) 입력창으로 말한 내 말·티아 답은 `lessonSlot()`이 카드 안 「다음」 버튼 바로 위(`.lchat`)에 넣고 그 버튼이 보이게만 스크롤. 이때는 `stageView()`(맨 위로 튀기) 안 함. 단계 바뀔 때는 `toTop()` 한 번만(위 티아 띠 높이만큼 띄움).
- **🎮 게임 메뉴(2026-12-15):** 교과서 수업·자유 회화 옆 「🎮 게임」 버튼(`.gtab`) → `openGames()`가 게임 고르기 화면. 문제는 마지막으로 연 강의 단계(`saveGameSteps`→localStorage `ttGame`), 없으면 샘플(`GAME_DEMO`). `?games=1` 링크도 그대로.
- **게임 그림(2026-12-15):** `img/game/`(배경 bg-space·bg-run·bg-ox·bg-blocks·bg-match, card-back, obstacle·star-burst 투명). 제미나이 나노 바나나 Pro로 생성: 프롬프트 `art/prompts.json`, 스크립트 `scripts/gen-art.mjs`, `art-gen` 브랜치에 push하면 `.github/workflows/gen-art.yml`이 GitHub Secrets `GEMINI_API_KEY`로 만들어 `art-gen` 브랜치 `art/raw/`에 저장 → 확인·크기 조정(투명은 자홍 배경을 빼서) 후 `img/game/`에 넣음. 원본 png는 main에 넣지 않음. 프로젝트 tiger tutor(유료 등급)라 한 장 수십~이백 원.
- **말 끊기(2026-12-15):** 자유 회화에서 손 안 대고 말하기 중이거나 방금 마이크로 말했으면, 티아가 말하는 동안 `barge()`가 마이크 소리를 듣다가 학생 목소리가 티아 소리보다 확실히 크고 0.35초 넘게 이어지면 `stopVoice()` 후 바로 `listen()`. 스피커 소리 되울림은 출력 분석기(`an`)와 비교해 막음. 마이크 버튼을 누르면 원래부터 바로 멈춤.
- **📝 시험지 분석(2026-12-15):** 선생님 탭 「📝 시험 분석」 — 시험지 사진/PDF(10쪽까지, PDF는 화면에서 페이지 사진으로) → `POST /exam {imgs,title,grade}` → Sonnet 비전(텍스트 JSON, 도구 강제 안 씀)이 문제를 풀고 문항별 유형·출제 포인트·난이도·정답·해설·오답 함정 + 총평·수업 제안·새 변형 문제. **사진 저장 안 함**, 결과만 `examd:<학원>:<id>`, 목록 `exam:<학원>`(50개). 학원당 하루 10번(`eq:`). `GET /exam`(목록)·`?id=`(보기)·`POST {del}`. 인쇄 가능. 말투는 자연스러운 해요체(보고서·번역투 금지). 지문마다 `passages`(제목·문항 번호·주제·요지·글의 흐름(요약, 전문 번역 아님)·핵심 문장 최대 3개+해석·구문·핵심 어휘) — 선생님 화면 「📖 지문 해석·분석」, 학생 해설 강의에서는 그 지문 첫 문항 앞에 「지문 이해」 페이지. 전문 번역은 저작권 때문에 하지 않음.
- **📝 시험 해설 강의(2026-12-19):** 시험 분석 결과에서 선생님이 「📤 학생에게 해설 강의로 보내기」(학원 전체 또는 반) → `POST /exam {share:{id,to,on}}`. 처음 보낼 때 Sonnet이 문항 분석만 보고 8문항씩 나눠 동시에 `lecture`(intro=총평·문항별 teach·tip·새 예문·같은 포인트 새 4지선다·outro) 생성해 `examd:` 문서에 저장, 목록 `examshare:<학원>`. 학생은 맨 위 「📝 시험 해설」(`exLecCheck`·`exLecOpen`) → `GET /exam-lec`(내 반·전체에 보낸 것만) — 문항마다 티아가 해설·오답 함정·기억할 한 줄을 한국어로 이어서 읽어 주고(`exSpeech`) 새 문제 풀기, 끝에 「이 시험 문제로 게임하기」. 시험지 문장은 옮기지 않고 번호로만 가리킴.
- **새 KV 키 정리:** `groups:<aid>` · `share:<tok>` · `demo:<tok>` · `dc:…` · `dd:…` · `acname:main`. 학생 문서 새 필드 `cmt`·`share`·`sample`, 통계 새 필드 `dn`·`talks`·`writes`·`tu`·`perf`. 백업 제외 접두어: `tts: lesson: sess: err: demo: dc: dd:`.
- **배포 메모:** 새 화면 파일은 `.github/workflows/staging.yml`의 복사 목록에도 넣을 것(`report.html`·`trial.html`·`qr.js` 포함됨). `report.html`·`trial.html`은 APPV 검사 예외.

## 감시·백업
- 매시간 `.github/workflows/monitor.yml`이 화면·서버·KV·오류 수·백업 시각을 확인, 문제면 실패 → GitHub가 저장소 주인에게 메일.
- 서버 오류(500대·예외)는 `err:YYYYMMDDHH` 키로 시간별 집계, `/health`에 `errors:{hour,day}`.
- 매일 03:00(한국) Worker cron이 학생·학원·진도·알림 기록을 BACKUP KV(`TIGER_BACKUP`)에 `backup:날짜`로 14일 보관(음성·강의 캐시·세션 제외). 저장소가 공개라서 백업을 GitHub에 올리면 안 된다.

## 보안·개인정보
- API 키·비밀번호는 절대 다루지 않는다. 사용자가 GitHub Secrets에 직접 넣는다(`ANTHROPIC_API_KEY`, `ELEVENLABS_API_KEY`, `ACCESS_CODE`, `TEACHER_CODE`, `ADMIN_CODE`, `TYPECAST_API_KEY`, Cloudflare 토큰).
- 사용자 브라우저에 저장된 코드·토큰을 허락 없이 쓰지 말 것.
- 학생 녹음은 저장하지 않는다(기기 메모리에만). 위험 발언은 해당 문장만 선생님 알림으로 남긴다.
- 교과서 본문은 저작권 때문에 넣지 않는다. `textbooks.js`의 `STORY`에는 공개 자료를 보고 **우리말로 요약한 소재**만 넣는다.

## 테스트·확인용
- 학생 테스트 계정: 학원 이름 `테스트` / 이름 `테스트` / 비밀번호 `0000` (서버가 0000으로 고정)
- 테스트 학원 선생님 코드: 사용자가 알려 준 값(첫 로그인 때 학원 코드 칸에도 쓸 수 있음)
- 이 작업 환경(샌드박스)에서는 tiger-api에 직접 접속이 안 된다 → 실서버 확인은 Claude in Chrome 새 탭에서 `fetch`로 하고 탭을 닫는다.
- 화면 확인: `python3 -m http.server 8765` + Playwright, `/lesson`·`/me` 등은 가짜 응답(route)으로.

## 주요 서버 경로
`/login`(학원 이름·코드 + 이름 + 비밀번호 → 세션 토큰 `S…`) · `/me`(이어 보기 위치 포함) · `/chat` · `/lesson` · `/check`(말하기 채점) · `/tts` · `/stt` · `/translate` · `/progress`(진도·이어 보기) · `/students` `/curriculum` `/alerts`(선생님) · `/admin`(운영자) · `/health` · `/report`(공개, 토큰) · `/trial/start` · `/groups` · `/sample`(연습 서버 전용)
