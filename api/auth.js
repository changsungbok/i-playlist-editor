import { checkAuth } from '../lib/store.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!process.env.ADMIN_PASSWORD) return res.status(500).json({ error: 'Vercel에 ADMIN_PASSWORD 환경변수가 없어요.' });
  try {
    const auth = await checkAuth(req);
    if (!auth.ok) return res.status(auth.status).json({ error: auth.error });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: '서버 오류가 났어요. Upstash Redis 연결을 확인해 주세요.' });
  }
}
