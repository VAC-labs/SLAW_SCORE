import { COURSES, KINDS, buildSheet, buildTrend, type FileItem, type Point, type Setting, type Sheet, type Student } from './core.ts';
import { loadRoster, loadScores } from './google.ts';
import { listFiles, type DriveFile } from './onedrive.ts';

export type MenuCourse = { key: string; name: string; enrolled: boolean; weeks: { week: number; scored: boolean }[] };
export type WeekView = { sheet: Sheet | null; files: FileItem[] };
export type Trend = { key: string; name: string; points: Point[] };

const inWeek = (f: DriveFile, s: Setting) => f.course === s.course && f.week === s.week;
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

export async function loadMenu(student: Student): Promise<MenuCourse[]> {
  const [{ settings }, scores] = await Promise.all([loadRoster(), loadScores()]);
  return COURSES.map((c) => {
    const enrolled = student.courses.includes(c.key);
    return { key: c.key, name: c.name, enrolled, weeks: enrolled ? settings.filter((s) => s.course === c.key).map((s) => ({ week: s.week, scored: !!scores.get(`${c.key}-${s.week}`)?.length })) : [] };
  });
}

export async function loadWeek(student: Student, course: string, week: number): Promise<WeekView | null> {
  if (!student.courses.includes(course)) return null;
  const [{ settings }, scores, files] = await Promise.all([loadRoster(), loadScores(), listFiles().catch((e) => { console.error(e); return null; })]);
  const s = settings.find((x) => x.course === course && x.week === week);
  if (!s) return null;
  const rows = scores.get(`${course}-${week}`);
  return {
    sheet: s.score && rows?.length ? buildSheet(rows, s.points) : null,
    files: KINDS.flatMap((kind): FileItem[] => {
      const none = (note: string) => (kind === '보충자료' ? [] : [{ id: null, kind, label: kind, note }]);
      if (!s.open.includes(kind)) return none('공개 전');
      if (!files) return none('불러오지 못함');
      const got = files.filter((f) => inWeek(f, s) && f.kind === kind);
      return got.length ? got.map((f) => ({ id: f.id, kind, label: f.label })) : none('준비 중');
    }),
  };
}

/** 수강 과정 가운데 해당 아이디의 답안이 있는 과정만 돌려준다. */
export async function loadTrends(student: Student, query: string): Promise<Trend[]> {
  const [{ settings }, scores] = await Promise.all([loadRoster(), loadScores()]);
  return COURSES.filter((c) => student.courses.includes(c.key)).flatMap((c) => {
    const weeks = settings.filter((s) => s.course === c.key && s.score).flatMap((s) => {
      const rows = scores.get(`${c.key}-${s.week}`);
      return rows?.length ? [{ week: s.week, full: sum(s.points), rows }] : [];
    });
    const points = buildTrend(weeks, query);
    return points.length ? [{ key: c.key, name: c.name, points }] : [];
  });
}

/** 수강 과정이고 공개로 표시된 자료일 때만 파일을 돌려준다. */
export async function findFile(student: Student, id: string) {
  const [{ settings }, files] = await Promise.all([loadRoster(), listFiles()]);
  const f = files.find((x) => x.id === id);
  if (!f || !student.courses.includes(f.course)) return null;
  return settings.some((s) => inWeek(f, s) && s.open.includes(f.kind)) ? f : null;
}
