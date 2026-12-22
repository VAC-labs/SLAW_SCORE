import { cookies } from 'next/headers';
import type { Student } from './core.ts';
import { mac, same } from './crypto.ts';
import { loadRoster } from './google.ts';

const NAME = 'slaw_session', HOURS = 12;
const print = (pw: string) => mac('pw', pw);
export const findByPassword = async (pw: string) => (await loadRoster()).students.find((s) => same(print(s.pw), print(pw)));

export async function startSession(s: Student) {
  const body = `${print(s.pw)}.${Date.now() + HOURS * 3600_000}`;
  (await cookies()).set(NAME, `${body}.${mac('session', body)}`, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: HOURS * 3600 });
}
export const endSession = async () => { (await cookies()).delete(NAME); };

/** 요청마다 명단을 다시 확인한다. 비밀번호를 바꾸거나 행을 지우면 기존 로그인도 풀린다. */
export async function currentStudent(): Promise<Student | null> {
  const [p, exp, sig] = ((await cookies()).get(NAME)?.value ?? '').split('.');
  if (!p || !exp || !sig || !same(sig, mac('session', `${p}.${exp}`)) || Number(exp) < Date.now()) return null;
  return (await loadRoster()).students.find((s) => same(print(s.pw), p)) ?? null;
}
