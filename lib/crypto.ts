import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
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
const aes = () => createHash('sha256').update(`enc:${secret()}`).digest();
export function seal(v: string) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', aes(), iv);
  const body = Buffer.concat([c.update(v, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}
export function open(v: string) {
  const b = Buffer.from(v, 'base64url'), d = createDecipheriv('aes-256-gcm', aes(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
