import { findFile } from '../../../lib/data.ts';
import { download } from '../../../lib/onedrive.ts';
import { currentStudent } from '../../../lib/session.ts';

export const maxDuration = 60;

export async function GET(req: Request) {
  try {
    const student = await currentStudent();
    if (!student) return new Response('로그인이 필요합니다.', { status: 401 });
    const f = await findFile(student, new URL(req.url).searchParams.get('id') ?? '');
    if (!f) return new Response('받을 수 없는 자료입니다.', { status: 404 });
    const r = await download(f.item);
    if (!r.ok || !r.body) throw new Error(`OneDrive 다운로드 오류 ${r.status}`);
    const h = new Headers({ 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store', 'Content-Disposition': `attachment; filename="download.pdf"; filename*=UTF-8''${encodeURIComponent(f.saveAs)}` });
    const len = r.headers.get('content-length');
    if (len && !r.headers.get('content-encoding')) h.set('Content-Length', len);
    return new Response(r.body, { headers: h });
  } catch (e) {
    console.error(e);
    return new Response('자료를 불러오지 못했습니다. 잠시 후 다시 시도하세요.', { status: 502 });
  }
}
