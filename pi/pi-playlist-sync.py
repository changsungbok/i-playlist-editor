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
