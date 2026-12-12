import { redis } from '../lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  res.setHeader('Cache-Control', 'no-store');
  try {
    return res.status(200).json({ removed: (await redis.get('pi:removed')) || [] });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: '기록을 불러오지 못했어요.' });
  }
}
