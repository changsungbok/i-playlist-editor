import { Redis } from '@upstash/redis';
import { timingSafeEqual, createHash } from 'node:crypto';

// Vercel Marketplace의 Upstash Redis 연동이 넣어 주는 환경변수(KV_REST_API_* 또는 UPSTASH_REDIS_REST_*)를 자동으로 읽습니다.
export const redis = Redis.fromEnv({ enableAutoPipelining: false });
export const KEY = 'pi:playlist';

// 저장된 목록이 없을 때 쓰는 처음 목록 (Pi의 기존 videos.txt)
export const SEED = [
  'AYGEiSm29LM', '6uddGul0oAc', 'rKCOOGHH5zs', '1C5UOkWiQ7I', 'yx7QlKMU324',
  'fEvM-OUbaKs', 'pLZX5lWdrIw', '_WrcdPDZ1PM', '9m1ZJHhUVSs',
];

export function videoId(value) {
  value = String(value ?? '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;
  const m = value.match(/(?:youtu\.be\/|[?&]v=|youtube\.com\/(?:embed|shorts|live)\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

export async function readPlaylist() {
  const data = await redis.get(KEY);
  if (data && Array.isArray(data.videos)) return data;
  return { videos: SEED, updatedAt: null };
}

const hash = (s) => createHash('sha256').update(String(s)).digest();

export function passwordOk(given) {
  const real = process.env.ADMIN_PASSWORD;
  if (!real || !given) return false;
  return timingSafeEqual(hash(given), hash(real));
}

// 비밀번호 무차별 대입 방지: IP당 10분에 10번까지 실패 허용
export async function checkAuth(req) {
  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const failKey = `pi:authfail:${ip}`;
  const fails = Number(await redis.get(failKey)) || 0;
  if (fails >= 10) return { ok: false, status: 429, error: '시도가 너무 많아요. 10분 뒤에 다시 해 주세요.' };
  if (passwordOk(req.headers['x-admin-password'])) return { ok: true };
  await redis.incr(failKey);
  await redis.expire(failKey, 600);
  return { ok: false, status: 401, error: '비밀번호가 맞지 않아요.' };
}
