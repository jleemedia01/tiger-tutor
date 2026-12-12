# 타이거튜터 — 중학생 AI 영어 말하기 튜터

> **작업 규칙·구조·배포·테스트는 [`CLAUDE.md`](CLAUDE.md)가 기준입니다.** 아래는 처음 설치할 때의 기록이에요.

귀여운 호랑이 엘리가 ElevenLabs 감정 음성으로 영어 대화를 해 주는 웹앱입니다.

- 화면: GitHub Pages (`index.html`, `config.js`)
- 서버: Cloudflare Worker (`worker/`) — Claude 대화 + ElevenLabs 음성. API 키는 서버에만 보관
- 감정: Claude가 답할 때 `[excited]`, `[laughs]` 같은 감정 태그를 붙이고, ElevenLabs v4(안 되면 v3)가 그 감정대로 읽습니다
- 입 모양: 실제 소리 크기에 맞춰 움직입니다

## 처음 한 번 설정

### 1. GitHub Secrets 등록
저장소 **Settings → Secrets and variables → Actions → New repository secret**

| 이름 | 값 |
|---|---|
| `ANTHROPIC_API_KEY` | Claude API 키 |
| `ELEVENLABS_API_KEY` | ElevenLabs API 키 |
| `ACCESS_CODE` | 학원 코드 (학생들이 앱에 입력할 비밀번호, 아무 단어) |
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens → "Edit Cloudflare Workers" 템플릿으로 생성 |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 대시보드 → Workers & Pages 오른쪽의 Account ID |

### 2. 서버 배포
**Actions → Deploy Tiger Tutor API → Run workflow**. 끝나면 로그에 `https://tiger-tutor-api.○○○.workers.dev` 주소가 나옵니다.

### 3. 화면에 서버 주소 넣기
`config.js`의 `window.ELLIE_API = "";` 따옴표 안에 위 주소를 넣고 저장.

### 4. GitHub Pages 켜기
**Settings → Pages → Branch: main / (root)** → 저장. 주소: `https://tiger.jleemedia.co.kr`

## 목소리 바꾸기
ElevenLabs 보이스 라이브러리에서 마음에 드는 목소리의 Voice ID를 복사해 `worker/wrangler.toml`의 `VOICE_ID`를 바꾸면 자동으로 다시 배포됩니다.

## 비용
대화 한 번마다 Claude 요금과 ElevenLabs 글자 수 요금이 나갑니다. 학원 코드를 아는 사람만 쓸 수 있고, 화면 주소(jleemedia01.github.io)에서 온 요청만 받습니다.

## 선생님 페이지 (교과 과정·교재 넣기)
`https://tiger.jleemedia.co.kr/teacher`
- 선생님 코드로 열기: GitHub Secret `TEACHER_CODE` (없으면 `ACCESS_CODE`와 같음 — 학생과 다른 코드를 쓰려면 꼭 등록)
- 단원마다 목표 표현·핵심 단어·교재 본문을 넣고 **이번 주 진도**를 지정 → 저장하면 모든 학생 화면에 바로 반영
- 📷 교재 사진으로 채우기: 교재 페이지를 찍으면 표현·단어·본문을 자동으로 뽑아 줌 (저장 전 확인)
- 저장소: Cloudflare KV (배포할 때 자동으로 만들어짐)

## 학생 코드 (학생별 로그인)
- 선생님 페이지 → **학생 관리** 탭에서 이름을 넣고 **코드 만들기** → 6자리 코드를 학생에게 전달
- 학생은 첫 화면 **내 코드** 칸에 입력 → 이름으로 인사, 학년 자동 선택
- 학생별 기록: 말한 문장·영어 단어 수, 최근 교정, 사용한 목표 표현, 접속일 (선생님 화면에서 확인)
- 개인정보는 이름만 저장. 학생 삭제 시 기록도 함께 삭제
- 학원 공용 코드(ACCESS_CODE)도 계속 사용 가능 (기록은 남지 않음)
