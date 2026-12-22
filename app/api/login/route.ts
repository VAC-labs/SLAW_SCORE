import { headers } from 'next/headers';
import { findByPassword, startSession } from '../../../lib/session.ts';
import { takeAttempt } from '../../../lib/store.ts';

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(req: Request) {
  try {
    const { password } = (await req.json().catch(() => ({}))) as { password?: unknown };
    if (typeof password !== 'string' || !/^\d{6}$/.test(password)) return fail(400, '비밀번호 6자리를 입력하세요.');
    const h = await headers();
    const refund = await takeAttempt(h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown');
    if (!refund) return fail(429, '입력 횟수를 넘었습니다. 잠시 후 다시 시도하세요.');
    const student = await findByPassword(password);
    if (!student) return fail(401, '비밀번호가 맞지 않습니다. 다시 입력하세요.');
    await refund();
    await startSession(student);
    return Response.json({ ok: true });
  } catch (e) {
    console.error(e);
    return fail(503, '지금은 로그인할 수 없습니다. 카카오톡으로 문의하세요.');
  }
}
