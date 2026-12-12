import { videoId } from '../lib/store.js';

// YouTube oEmbed로 영상 상태 확인 (API 키 불필요)
//  200 → ok       : 재생 가능
//  404/400 → missing : 삭제됐거나 비공개, 존재하지 않는 ID
//  401 → blocked  : 퍼가기(embed) 금지라 Pi의 플레이어에서는 재생 안 됨
//  그 밖/네트워크 오류 → unknown : 판단 보류 (없다고 단정하지 않음)
async function check(id) {
  const url = 'https://www.youtube.com/oembed?format=json&url=' +
    encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'pi-playlist-checker/1.0' } });
    if (r.status === 200) {
      const data = await r.json().catch(() => ({}));
      return { id, status: 'ok', title: data.title || '', author: data.author_name || '' };
    }
    if (r.status === 404 || r.status === 400) return { id, status: 'missing' };
    if (r.status === 401 || r.status === 403) return { id, status: 'blocked' };
    return { id, status: 'unknown' };
  } catch {
    return { id, status: 'unknown' };
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const ids = [...new Set(String(req.query.ids || '').split(',').map(videoId).filter(Boolean))].slice(0, 60);
  if (!ids.length) return res.status(400).json({ error: 'ids가 필요해요.' });
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=300');
  const results = await Promise.all(ids.map(check));
  return res.status(200).json({ checkedAt: new Date().toISOString(), results });
}
