import { loadTrends } from '../../../lib/data.ts';
import { currentStudent } from '../../../lib/session.ts';

const headers = { 'Cache-Control': 'private, no-store' };
export async function GET(req: Request) {
  try {
    const student = await currentStudent();
    if (!student) return Response.json({ error: '다시 로그인하세요.' }, { status: 401 });
    const p = new URL(req.url).searchParams;
    return Response.json(await loadTrends(student, (p.get('id') ?? '').slice(0, 60)), { headers });
  } catch (e) {
    console.error(e);
    return Response.json({ error: '성적을 불러오지 못했습니다. 잠시 후 다시 시도하세요.' }, { status: 502 });
  }
}
