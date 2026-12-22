// Upstash Redis(REST). 로그인 시도 횟수와 OneDrive 연결 정보를 보관한다.
import { mac } from './crypto.ts';
import { ext } from './http.ts';

async function run(cmds: (string | number)[][]): Promise<unknown[]> {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('Redis 환경변수가 없습니다.');
  const r = await fetch(ext(`${url}/pipeline`), { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmds), cache: 'no-store' });
  if (!r.ok) throw new Error(`Redis 오류 ${r.status}`);
  const out = (await r.json()) as { result?: unknown; error?: string }[];
  const bad = out.find((x) => x.error);
  if (bad) throw new Error(`Redis 오류 ${bad.error}`);
  return out.map((x) => x.result);
}
export const getKey = async (k: string) => ((await run([['GET', k]]))[0] as string | null) ?? null;
export const setKey = async (k: string, v: string) => { await run([['SET', k, v]]); };

const LIMITS = { short: [10, 900], day: [40, 86400], all: [200, 3600] } as const;
const bump = async (keys: [string, readonly [number, number]][]) => {
  const res = await run(keys.flatMap(([k, [, ttl]]) => [['INCR', k], ['EXPIRE', k, ttl, 'NX']]));
  return keys.every(([, [max]], i) => Number(res[i * 2]) <= max);
};

/** 확인 전에 횟수를 먼저 올린다. 통과하면 되돌리는 함수를, 막히면 null 을 돌려준다. */
export async function takeAttempt(ip: string): Promise<null | (() => Promise<void>)> {
  const who = mac('ip', ip).slice(0, 22);
  const mine: [string, readonly [number, number]][] = [[`try:s:${who}`, LIMITS.short], [`try:d:${who}`, LIMITS.day]];
  if (!(await bump(mine))) return null;
  const all: [string, readonly [number, number]][] = [['try:all', LIMITS.all]];
  if (!(await bump(all))) return null;
  return async () => { await run([...mine, ...all].map(([k]) => ['DECR', k])); };
}
