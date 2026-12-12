#!/bin/bash
# 라즈베리파이: Vercel 영상 목록 동기화 설치 (이전 수정 사항 포함, 여러 번 실행해도 안전)
# 사용법: bash pi-playlist-setup.sh https://내-프로젝트.vercel.app
set -eu
URL="${1:-}"
case "$URL" in
  https://*) ;;
  *) echo "Vercel 주소를 https://... 형식으로 넣어 주세요. 예: bash $0 https://pi-playlist.vercel.app"; exit 1;;
esac
URL="${URL%/}"
if ! curl -fsS --max-time 10 "$URL/api/playlist" >/dev/null; then
  echo "경고: $URL/api/playlist 에 접속하지 못했어요. 주소와 Vercel 배포 상태를 확인해 주세요. (설치는 계속합니다)"
fi
KIOSK="$HOME/.local/share/pi-youtube-kiosk"
BACKUP="$HOME/pi-kiosk-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP" "$HOME/.local/bin" "$HOME/.config/systemd/user"
cp -a "$KIOSK/index.html" "$KIOSK/run.sh" "$KIOSK/videos.txt" "$BACKUP/"
echo "백업: $BACKUP"
cat > "$KIOSK/index.html" <<'__INDEX_HTML__'
<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>자동 영상 재생</title>
<style>
html,body{margin:0;width:100%;height:100%;background:black;overflow:hidden}
#player,iframe{width:100%;height:100%;border:0}
</style>
<div id="player"></div>
<script>
let ids=['AYGEiSm29LM','6uddGul0oAc','rKCOOGHH5zs',
'1C5UOkWiQ7I','yx7QlKMU324','fEvM-OUbaKs'];
let p,current='',bag=[],ready=false,changing=false;
let progress=performance.now(),last=-1;
const failed=new Map();

function videoId(value){
  value=value.trim();
  if(!value||value.startsWith('#')) return null;
  if(/^[A-Za-z0-9_-]{11}$/.test(value)) return value;
  const match=value.match(/(?:youtu\.be\/|[?&]v=|youtube\.com\/(?:embed|shorts|live)\/)([A-Za-z0-9_-]{11})/);
  return match ? match[1] : null;
}
async function refreshVideoList(){
  try{
    const response=await fetch('/videos.txt?ts='+Date.now(),{cache:'no-store'});
    const values=(await response.text()).split(/\r?\n/).map(videoId).filter(Boolean);
    if(values.length){
      const changed=values.join(',')!==ids.join(',');
      ids=values;
      if(changed){
        bag=[];
        /* 지금 재생 중인 영상이 목록에서 지워졌으면 바로 다음 영상으로 */
        if(ready&&current&&!changing&&!ids.includes(current))next();
      }
    }
  }catch(error){
    console.warn('영상 목록을 읽지 못했습니다.',error);
  }
}
refreshVideoList();
setInterval(refreshVideoList,5000);

function shuffle(a){
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}
function next(bad=false){
  if(changing)return;
  changing=true;
  if(bad)failed.set(current,performance.now()+300000);
  if(!bag.length)bag=shuffle(ids.filter(
    x=>x!==current&&(failed.get(x)||0)<=performance.now()));
  if(!bag.length){
    try{p.stopVideo()}catch(e){}
    setTimeout(()=>{changing=false;next()},30000);
    return;
  }
  current=bag.pop();last=-1;progress=performance.now();
  try{p.loadVideoById(current)}catch(e){}
  setTimeout(()=>changing=false,1500);
}
function onYouTubeIframeAPIReady(){
  current=shuffle([...ids]).pop();
  p=new YT.Player('player',{
    videoId:current,width:'100%',height:'100%',
    playerVars:{autoplay:1,playsinline:1,controls:1,
      rel:0,origin:location.origin},
    events:{
      onReady:e=>{
        ready=true;progress=performance.now();
        document.body.focus();
        e.target.getIframe().allow=
          'autoplay; fullscreen; encrypted-media';
        e.target.unMute();e.target.playVideo();
      },
      onStateChange:e=>{
        if(e.data===1)progress=performance.now();
        if(e.data===0)next();
      },
      onError:()=>setTimeout(()=>next(true),1600)
    }
  });
}
setInterval(()=>{
  if(!ready){
    if(performance.now()-progress>90000)location.reload();
    return;
  }
  if(changing)return;
  try{
    const t=p.getCurrentTime(),s=p.getPlayerState();
    if(s===1&&Math.abs(t-last)>0.05){
      progress=performance.now();last=t;
    }
    if(s===2){progress=performance.now();}
    if(s!==2 && performance.now()-progress>180000)next(true);
  }catch(e){
    if(performance.now()-progress>180000)location.reload();
  }
},5000);

document.body.tabIndex=-1;

/* 위/아래 방향키: 목록 순서대로 이전/다음 영상 (미니 키보드 이전/다음 버튼은 labwc가 ↑/↓로 바꿔 보냄) */
function step(delta){
  if(!p||!current||changing||!ids.length)return;
  const index=ids.indexOf(current);
  current=ids[((index<0?0:index)+delta+ids.length)%ids.length];
  progress=performance.now();last=-1;changing=true;
  try{p.loadVideoById(current)}catch(error){console.warn(error)}
  setTimeout(()=>{changing=false},1500);
}
window.addEventListener('keydown',event=>{
  let delta=0;
  if(['ArrowUp','Up','MediaTrackPrevious'].includes(event.key))delta=-1;
  if(['ArrowDown','Down','MediaTrackNext'].includes(event.key))delta=1;
  if(!delta)return;
  event.preventDefault();event.stopPropagation();
  step(delta);
});
if('mediaSession' in navigator){
  try{
    navigator.mediaSession.setActionHandler('previoustrack',()=>step(-1));
    navigator.mediaSession.setActionHandler('nexttrack',()=>step(1));
  }catch(e){}
}

/* 재생/일시정지: 플레이어의 실제 상태를 보고 토글 */
function togglePlayPause(){
  try{
    if(!p||typeof p.getPlayerState!=='function')return false;
    const state=p.getPlayerState();
    if(state===1||state===3){p.pauseVideo();return true;}
    p.playVideo();progress=performance.now();return true;
  }catch(e){}
  return false;
}
window.kioskTogglePlayPause=togglePlayPause;

/* 미니 키보드 재생 버튼: labwc → mini-media-play.sh → command.txt 한 경로만 사용 */
let lastMediaCommand=null;
setInterval(async()=>{
  try{
    const response=await fetch('/command.txt?t='+Date.now(),{cache:'no-store'});
    const command=(await response.text()).trim();
    if(lastMediaCommand===null){lastMediaCommand=command;return;}
    if(!command||command===lastMediaCommand)return;
    lastMediaCommand=command;
    if(command.startsWith('playpause:'))togglePlayPause();
  }catch(e){}
},500);

const api=document.createElement('script');
api.src='https://www.youtube.com/iframe_api';
document.head.appendChild(api);
</script></html>
__INDEX_HTML__
cat > "$KIOSK/run.sh" <<'__RUN_SH__'
#!/bin/bash
set -eu
cd "$HOME/.local/share/pi-youtube-kiosk"
if command -v chromium >/dev/null; then
  browser=chromium
elif command -v chromium-browser >/dev/null; then
  browser=chromium-browser
else
  echo "Chromium이 설치되어 있지 않습니다."
  exit 1
fi
 : > "$HOME/.local/share/pi-youtube-kiosk/command.txt"
python3 -m http.server 8767 --bind 127.0.0.1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
python3 "$HOME/.local/share/pi-youtube-kiosk/wait-ready.py"
kill -0 "$server"
"$browser" \
  --user-data-dir="$HOME/.config/pi-youtube-browser" \
  --kiosk \
  --no-first-run \
  --no-default-browser-check \
  --disable-features=HardwareMediaKeyHandling \
  --autoplay-policy=no-user-gesture-required \
  --disable-session-crashed-bubble \
  http://127.0.0.1:8767/index.html
__RUN_SH__
cat > "$HOME/.local/bin/pi-playlist-sync.py" <<'__SYNC_PY__'
#!/usr/bin/python3
"""Vercel에 저장된 영상 목록을 주기적으로 받아 videos.txt에 반영합니다.
인터넷이 끊기면 마지막으로 받은 목록을 그대로 유지합니다."""
import json
import os
import pathlib
import re
import time
import urllib.request

CONF = pathlib.Path.home() / ".config/pi-playlist-sync.conf"
TARGET = pathlib.Path.home() / ".local/share/pi-youtube-kiosk/videos.txt"
INTERVAL = 10
ID = re.compile(r"^[A-Za-z0-9_-]{11}$")


def base_url():
    for line in CONF.read_text().splitlines():
        line = line.strip()
        if line.startswith("URL="):
            return line[4:].strip().rstrip("/")
    raise RuntimeError("설정 파일에 URL= 줄이 없습니다: %s" % CONF)


def fetch(url):
    req = urllib.request.Request(
        url + "/api/playlist",
        headers={"User-Agent": "pi-playlist-sync/1.0", "Cache-Control": "no-cache"},
    )
    with urllib.request.urlopen(req, timeout=10) as response:
        data = json.load(response)
    videos = [v for v in data.get("videos", []) if isinstance(v, str) and ID.match(v)]
    if not videos:
        raise RuntimeError("받은 목록이 비어 있습니다")
    return "".join("https://youtu.be/%s\n" % v for v in videos)


def write_if_changed(text):
    try:
        if TARGET.read_text() == text:
            return False
    except FileNotFoundError:
        pass
    tmp = TARGET.with_suffix(".tmp")
    tmp.write_text(text)
    os.replace(tmp, TARGET)
    return True


last_error = None
while True:
    try:
        if write_if_changed(fetch(base_url())):
            print("새 영상 목록을 반영했습니다.", flush=True)
        last_error = None
    except Exception as error:
        message = str(error)
        if message != last_error:
            print("목록 동기화 실패, 기존 목록 유지: %s" % message, flush=True)
            last_error = message
    time.sleep(INTERVAL)
__SYNC_PY__
cat > "$HOME/.config/systemd/user/pi-playlist-sync.service" <<'__SYNC_SERVICE__'
[Unit]
Description=Sync YouTube playlist from Vercel
Wants=network-online.target
After=network-online.target

[Service]
ExecStart=/usr/bin/python3 %h/.local/bin/pi-playlist-sync.py
Restart=always
RestartSec=15

[Install]
WantedBy=default.target
__SYNC_SERVICE__
chmod 775 "$KIOSK/run.sh" "$HOME/.local/bin/pi-playlist-sync.py"
echo "URL=$URL" > "$HOME/.config/pi-playlist-sync.conf"
# 이전 수정 사항 (이미 적용했다면 아무 변화 없음)
sudo systemctl disable --now pi-mini-playpause.service 2>/dev/null || true
sudo systemctl disable --now pi-https-time.timer 2>/dev/null || true
sudo systemctl enable --now pi-https-time.service || true
systemctl --user disable --now pi-youtube-videos-watch.path 2>/dev/null || true
# 동기화 서비스 켜기
systemctl --user daemon-reload
systemctl --user enable --now pi-playlist-sync.service
systemctl --user restart pi-playlist-sync.service
systemctl --user restart pi-youtube-kiosk.service
sleep 3
journalctl --user -u pi-playlist-sync.service -n 3 --no-pager || true
echo
echo "완료. 이제 $URL 에서 목록을 저장하면 10초 안팎으로 Pi에 반영돼요."
echo "되돌리기: systemctl --user disable --now pi-playlist-sync.service; cp -a \"$BACKUP\"/* \"$KIOSK\"/"
