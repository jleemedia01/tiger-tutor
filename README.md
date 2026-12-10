# 타이거튜터 — 중학생 AI 영어 말하기 튜터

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
**Settings → Pages → Branch: main / (root)** → 저장. 주소: `https://jleemedia01.github.io/tiger-tutor/`

## 목소리 바꾸기
ElevenLabs 보이스 라이브러리에서 마음에 드는 목소리의 Voice ID를 복사해 `worker/wrangler.toml`의 `VOICE_ID`를 바꾸면 자동으로 다시 배포됩니다.

## 비용
대화 한 번마다 Claude 요금과 ElevenLabs 글자 수 요금이 나갑니다. 학원 코드를 아는 사람만 쓸 수 있고, 화면 주소(jleemedia01.github.io)에서 온 요청만 받습니다.
