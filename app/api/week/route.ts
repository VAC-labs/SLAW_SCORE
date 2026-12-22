import { loadWeek } from '../../../lib/data.ts';
import { currentStudent } from '../../../lib/session.ts';

const headers = { 'Cache-Control': 'private, no-store' };
export async function GET(req: Request) {
  try {
    const student = await currentStudent();
    if (!student) return Response.json({ error: '다시 로그인하세요.' }, { status: 401 });
    const p = new URL(req.url).searchParams;
    const v = await loadWeek(student, p.get('c') ?? '', Number(p.get('w')));
    return v ? Response.json(v, { headers }) : Response.json({ error: '볼 수 없는 주차입니다.' }, { status: 404 });
  } catch (e) {
    console.error(e);
    return Response.json({ error: '성적을 불러오지 못했습니다. 잠시 후 다시 시도하세요.' }, { status: 502 });
  }
}
