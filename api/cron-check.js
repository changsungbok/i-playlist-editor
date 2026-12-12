import { redis, KEY, readPlaylist } from '../lib/store.js';
import { checkVideo } from '../lib/youtube.js';

// 하루 한 번 Vercel Cron이 호출합니다 (vercel.json).
// 안전장치:
//  - 연속 2번(= 이틀) 재생 불가로 확인된 영상만 지웁니다. 일시적인 오류(unknown)는 세지 않아요.
//  - YouTube 쪽 장애로 전부 실패한 것처럼 보이면 아무것도 지우지 않아요.
//  - 목록이 비게 되는 삭제는 하지 않아요.
//  - 지운 영상은 기록(pi:removed)에 남겨서 편집 화면에서 다시 추가할 수 있어요.
//  - 20시간 안에 다시 호출되면 건너뜁니다 (주소를 누가 반복 호출해도 점검 횟수가 늘지 않음).
const STRIKES = 'pi:strikes', LAST = 'pi:lastcheck', REMOVED = 'pi:removed';
const LIMIT = 2, MIN_GAP_MS = 20 * 3600 * 1000;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const last = await redis.get(LAST);
    if (last && Date.now() - Date.parse(last) < MIN_GAP_MS) return res.status(200).json({ skipped: '최근에 이미 점검했어요.', last });

    const playlist = await readPlaylist();
    const results = await Promise.all(playlist.videos.map(checkVideo));
    await redis.set(LAST, new Date().toISOString());

    const unknownCount = results.filter((x) => x.status === 'unknown').length;
    const badCount = results.filter((x) => x.status === 'missing' || x.status === 'blocked').length;
    // 대부분 응답이 없거나 전부 실패라면 YouTube/네트워크 문제로 보고 기록하지 않음
    if (unknownCount > results.length / 2 || (results.length > 1 && badCount === results.length)) {
      return res.status(200).json({ skipped: '점검 결과가 비정상이라(전부 실패 등) 아무것도 바꾸지 않았어요.', unknownCount, badCount });
    }

    const strikes = (await redis.get(STRIKES)) || {};
    const next = {};
    const toRemove = [];
    for (const x of results) {
      if (x.status === 'ok') continue; // 정상이면 기록 초기화
      if (x.status === 'unknown') { if (strikes[x.id]) next[x.id] = strikes[x.id]; continue; }
      const n = (strikes[x.id] || 0) + 1;
      if (n >= LIMIT) toRemove.push({ id: x.id, reason: x.status }); else next[x.id] = n;
    }

    let removed = [];
    if (toRemove.length) {
      // 저장하기 직전에 목록을 다시 읽어 그 사이 편집한 내용을 덮어쓰지 않도록 함
      const fresh = await readPlaylist();
      const drop = new Set(toRemove.map((x) => x.id));
      const videos = fresh.videos.filter((v) => !drop.has(v));
      if (videos.length) {
        removed = toRemove.filter((x) => fresh.videos.includes(x.id));
        await redis.set(KEY, { videos, updatedAt: new Date().toISOString() });
        const log = ((await redis.get(REMOVED)) || []);
        const at = new Date().toISOString();
        await redis.set(REMOVED, [...removed.map((x) => ({ ...x, at })), ...log].slice(0, 30));
      } else {
        for (const x of toRemove) next[x.id] = LIMIT - 1; // 비게 되는 삭제는 보류
      }
    }
    await redis.set(STRIKES, next);
    return res.status(200).json({ checked: results.length, removed, pending: next });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: String(error.message || error) });
  }
}
