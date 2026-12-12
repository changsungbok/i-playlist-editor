# 라즈베리파이 영상 목록 편집기 (Vercel)

편집 주소: https://i-playlist-editor.vercel.app

브라우저에서 Pi의 YouTube 재생 목록을 수정·삭제·순서 변경하고 **저장하기**를 누르면, Pi가 10초 안팎으로 새 목록을 받아 반영합니다.

## 구성
- `public/index.html`: 편집 화면 (비밀번호 로그인, 썸네일, 수정·삭제·위아래 이동·여러 줄 추가)
- `api/playlist.js`: `GET` 목록 조회(Pi가 사용, 공개), `PUT` 저장(비밀번호 필요). 같은 영상 중복 제거, YouTube 링크 검사
- `api/auth.js`: 비밀번호 확인 (IP당 10분에 10번까지 실패 허용)
- 저장소: Upstash Redis (Vercel Marketplace)

## 배포 순서
1. 이 폴더를 GitHub 저장소로 올립니다.
2. vercel.com → Add New → Project → 그 저장소를 Import → Deploy.
3. 프로젝트 → **Storage** 탭 → Upstash for Redis(Marketplace)를 만들어 이 프로젝트에 연결합니다. 환경변수(`KV_REST_API_URL`, `KV_REST_API_TOKEN` 또는 `UPSTASH_REDIS_REST_*`)가 자동으로 들어갑니다.
4. 프로젝트 → Settings → **Environment Variables**에 `ADMIN_PASSWORD`(편집 비밀번호)를 추가합니다.
5. Deployments → 최신 배포 → **Redeploy** (환경변수 반영).
6. `https://<프로젝트>.vercel.app`에 접속해 비밀번호로 로그인합니다. 처음에는 Pi의 기존 9개 영상이 기본 목록으로 보입니다.

## Pi 쪽
`paste-into-pi.txt`의 첫 줄 주소를 바꿔 Pi 터미널에 붙여 넣으면 동기화 서비스(`pi-playlist-sync`)가 설치됩니다.
인터넷이 끊기면 Pi는 마지막으로 받은 목록으로 계속 재생합니다.

## 참고
- 목록 조회(`GET /api/playlist`)는 비밀번호 없이 열려 있습니다(영상 ID만 들어 있음). 수정은 비밀번호가 있어야 합니다.
- 응답은 CDN에 5초 캐시돼서 Pi가 자주 확인해도 Redis 사용량이 적습니다(무료 한도 안).

`pi/` 폴더에 붙여넣기 블록의 원본 스크립트(`pi-playlist-setup.sh`)와 동기화 서비스 파일이 있습니다.
