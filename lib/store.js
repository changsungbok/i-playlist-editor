import { Redis } from '@upstash/redis';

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
