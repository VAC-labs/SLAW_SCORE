import { COURSES, buildSheet, buildTrend, pickBest, type FileItem, type Point, type Setting, type Sheet } from './core.ts';
import { listBest, loadScores } from './google.ts';
import { SCHEDULE } from './schedule.ts';

export type MenuCourse = { key: string; name: string; weeks: { week: number; scored: boolean }[] };
export type WeekView = { sheet: Sheet | null; files: FileItem[] | null };
export type Trend = { key: string; name: string; points: Point[] };

const best = async (s: Setting) => pickBest((await listBest()).filter((f) => f.course === s.course && f.week === s.week));
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

export async function loadMenu(): Promise<MenuCourse[]> {
  const scores = await loadScores();
  return COURSES.map((c) => ({
    key: c.key, name: c.name,
    weeks: SCHEDULE.filter((s) => s.course === c.key).map((s) => ({ week: s.week, scored: !!scores.get(`${c.key}-${s.week}`)?.length })),
  }));
}

/** files 가 null 이면 구글드라이브를 읽지 못한 것이다. */
export async function loadWeek(course: string, week: number): Promise<WeekView | null> {
  const s = SCHEDULE.find((x) => x.course === course && x.week === week);
  if (!s) return null;
  if (!s.score) return { sheet: null, files: [] };
  const [scores, files] = await Promise.all([loadScores(), best(s).catch((e) => { console.error(e); return null; })]);
  const rows = scores.get(`${course}-${week}`);
  return { sheet: rows?.length ? buildSheet(rows, s.points) : null, files: files && files.map(({ id, label }) => ({ id, label })) };
}

/** 해당 아이디의 답안이 있는 과정만 돌려준다. */
export async function loadTrends(query: string): Promise<Trend[]> {
  const scores = await loadScores();
  return COURSES.flatMap((c) => {
    const weeks = SCHEDULE.filter((s) => s.course === c.key && s.score).flatMap((s) => {
      const rows = scores.get(`${c.key}-${s.week}`);
      return rows?.length ? [{ week: s.week, full: sum(s.points), rows }] : [];
    });
    const points = buildTrend(weeks, query);
    return points.length ? [{ key: c.key, name: c.name, points }] : [];
  });
}

/** 성적을 공개한 주차의 최고답안(최대 2개)일 때만 파일을 돌려준다. */
export async function findFile(id: string) {
  const f = (await listBest()).find((x) => x.id === id);
  const s = f && SCHEDULE.find((x) => x.score && x.course === f.course && x.week === f.week);
  return s && (await best(s)).some((x) => x.id === id) ? f : null;
}
