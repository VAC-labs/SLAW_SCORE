import Login, { Kakao } from '../components/Login';
import Portal from '../components/Portal';
import { loadMenu, type MenuCourse } from '../lib/data';
import { currentStudent } from '../lib/session';

export const dynamic = 'force-dynamic';

export default async function Page() {
  let menu: MenuCourse[] | null = null;
  try {
    const student = await currentStudent();
    if (student) menu = await loadMenu(student);
  } catch (e) {
    console.error(e);
    return <main className="oops"><h1>성적을 불러오지 못했습니다</h1><p>잠시 후 새로고침해 주세요. 계속되면 카카오톡으로 알려주세요.</p><Kakao /></main>;
  }
  return menu ? <Portal courses={menu} /> : <Login />;
}
