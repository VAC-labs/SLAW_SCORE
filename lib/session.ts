import { cookies } from 'next/headers';
import { mac, same } from './crypto.ts';
import { env } from './http.ts';

const NAME = 'slaw_session', HOURS = 12;
const print = (pw: string) => mac('pw', pw);
function sitePassword() {
  const pw = env('SITE_PASSWORD').trim();
  if (!/^\d{6}$/.test(pw)) throw new Error('SITE_PASSWORD 는 숫자 6자리여야 합니다.');
  return pw;
}
export const isPassword = (pw: string) => same(print(sitePassword()), print(pw));

export async function startSession() {
  const body = `${print(sitePassword())}.${Date.now() + HOURS * 3600_000}`;
  (await cookies()).set(NAME, `${body}.${mac('session', body)}`, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: HOURS * 3600 });
}
export const endSession = async () => { (await cookies()).delete(NAME); };

/** 로그인 번호를 바꾸면 기존 로그인도 풀린다. */
export async function signedIn(): Promise<boolean> {
  const [p, exp, sig] = ((await cookies()).get(NAME)?.value ?? '').split('.');
  return !!p && !!exp && !!sig && same(sig, mac('session', `${p}.${exp}`)) && Number(exp) > Date.now() && same(p, print(sitePassword()));
}
