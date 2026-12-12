import { redis, KEY, readPlaylist, videoId, checkAuth } from '../lib/store.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const data = await readPlaylist();
      // Pi가 자주 확인해도 데이터베이스 호출은 5초에 한 번 정도만 일어나도록 CDN 캐시 사용
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=5, stale-while-revalidate=5');
      if (req.query.format === 'txt') {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        return res.status(200).send(data.videos.map((id) => `https://youtu.be/${id}`).join('\n') + '\n');
      }
      return res.status(200).json(data);
    }

    if (req.method === 'PUT') {
      res.setHeader('Cache-Control', 'no-store');
      const auth = await checkAuth(req);
      if (!auth.ok) return res.status(auth.status).json({ error: auth.error });

      const list = Array.isArray(req.body?.videos) ? req.body.videos : null;
      if (!list) return res.status(400).json({ error: '목록 형식이 올바르지 않아요.' });
      if (list.length > 500) return res.status(400).json({ error: '영상은 500개까지 저장할 수 있어요.' });

      const videos = [];
      const invalid = [];
      for (const item of list) {
        const id = videoId(item);
        if (!id) { if (String(item ?? '').trim()) invalid.push(String(item).slice(0, 200)); continue; }
        if (!videos.includes(id)) videos.push(id);
      }
      if (invalid.length) return res.status(400).json({ error: 'YouTube 링크가 아닌 항목이 있어요.', invalid });
      if (!videos.length) return res.status(400).json({ error: '영상이 최소 1개는 있어야 해요.' });

      const data = { videos, updatedAt: new Date().toISOString() };
      await redis.set(KEY, data);
      return res.status(200).json(data);
    }

    res.setHeader('Allow', 'GET, PUT');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: '서버 오류가 났어요. Upstash Redis 연결과 환경변수를 확인해 주세요.' });
  }
}
