import { isPassword, startSession } from '../../../lib/session.ts';

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(req: Request) {
  try {
    const { password } = (await req.json().catch(() => ({}))) as { password?: unknown };
    if (typeof password !== 'string' || !/^\d{6}$/.test(password)) return fail(400, '비밀번호 6자리를 입력하세요.');
    if (!isPassword(password)) return fail(401, '비밀번호가 맞지 않습니다. 다시 입력하세요.');
    await startSession();
    return Response.json({ ok: true });
  } catch (e) {
    console.error(e);
    return fail(503, '지금은 로그인할 수 없습니다. 카카오톡으로 문의하세요.');
  }
}
