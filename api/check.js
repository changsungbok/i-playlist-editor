import { videoId } from '../lib/store.js';
import { checkVideo } from '../lib/youtube.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const ids = [...new Set(String(req.query.ids || '').split(',').map(videoId).filter(Boolean))].slice(0, 60);
  if (!ids.length) return res.status(400).json({ error: 'ids가 필요해요.' });
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=300');
  const results = await Promise.all(ids.map(checkVideo));
  return res.status(200).json({ checkedAt: new Date().toISOString(), results });
}
