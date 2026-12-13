# 타이거튜터 — 작업 안내서 (Claude가 이 저장소에서 일할 때 먼저 읽기)

중학생 AI 영어 튜터. 호랑이 캐릭터 **엘리**가 강의·대화·말하기 채점을 한다. 사용자는 이종은 대표(한국어로만 답할 것, 휴대폰으로 주로 확인).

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
`/login`(학원 이름·코드 + 이름 + 비밀번호 → 세션 토큰 `S…`) · `/me`(이어 보기 위치 포함) · `/chat` · `/lesson` · `/check`(말하기 채점) · `/tts` · `/stt` · `/translate` · `/progress`(진도·이어 보기) · `/students` `/curriculum` `/alerts`(선생님) · `/admin`(운영자) · `/health`
