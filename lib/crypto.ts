import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from './http.ts';

function secret() {
  const s = env('SESSION_SECRET');
  if (s.length < 32) throw new Error('SESSION_SECRET 은 32자 이상이어야 합니다.');
  return s;
}
export const mac = (purpose: string, v: string) => createHmac('sha256', secret()).update(`${purpose}:${v}`).digest('base64url');
export function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
