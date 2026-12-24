import { COURSES, buildBest, buildSheet, buildTrend, failTalk, pickBest, type BestRow, type Point, type Question, type Setting, type Sheet } from './core.ts';
import { listBest, loadQuestions, loadScores } from './google.ts';
import { SCHEDULE } from './schedule.ts';

export type MenuCourse = { key: string; name: string; weeks: { week: number; scored: boolean }[] };
export type WeekView = { sheet: Sheet | null; best: { rows: BestRow[]; talk: string } | null; failTalk: string };
export type Trend = { key: string; name: string; points: Point[]; questions: Question[] | null };

const best = async (s: Setting) => pickBest((await listBest()).filter((f) => f.course === s.course && f.week === s.week));
const quiet = <T,>(p: Promise<T>) => p.catch((e) => { console.error(e); return null; });

/** 성적을 공개한 주차 가운데 채점된 답안이 있는 것만. */
async function scored(course: string) {
  const { weeks: scores } = await loadScores();
  return SCHEDULE.filter((s) => s.course === course && s.score).flatMap((s) => {
    const rows = scores.get(`${course}-${s.week}`);
    return rows?.length ? [{ week: s.week, points: s.points, rows }] : [];
  });
}

export async function loadMenu(): Promise<MenuCourse[]> {
  return Promise.all(COURSES.map(async (c) => {
    const done = new Set((await scored(c.key)).map((w) => w.week));
    return { key: c.key, name: c.name, weeks: SCHEDULE.filter((s) => s.course === c.key).map((s) => ({ week: s.week, scored: done.has(s.week) })) };
  }));
}

export async function loadWeek(course: string, week: number): Promise<WeekView | null> {
  const s = SCHEDULE.find((x) => x.course === course && x.week === week);
  if (!s) return null;
  const weeks = await scored(course), now = weeks.find((w) => w.week === week);
  if (!now) return { sheet: null, best: null, failTalk: '' };
  // 드라이브를 읽지 못해도 누가 최고답안인지는 보여준다.
  const files = (await quiet(best(s))) ?? [];
  return { sheet: buildSheet(now.rows, now.points), best: buildBest(weeks, week, files), failTalk: failTalk(COURSES.find((c) => c.key === course)!.name, weeks, week) };
}

/** 해당 아이디의 답안이 있는 과정만 돌려준다. questions 가 null 이면 문제DB를 읽지 못한 것이다. */
export async function loadTrends(query: string): Promise<Trend[]> {
  const [all, db] = await Promise.all([Promise.all(COURSES.map(async (c) => ({ c, weeks: await scored(c.key) }))), quiet(loadQuestions())]);
  const known = [...all.flatMap(({ weeks }) => weeks.flatMap((w) => w.rows)), ...(await loadScores()).roster];
  return all.flatMap(({ c, weeks }) => {
    const points = buildTrend(weeks, query, known), open = new Set(weeks.map((w) => w.week));
    return points.length ? [{ key: c.key, name: c.name, points, questions: db && db.filter((q) => q.course === c.key && open.has(q.week)) }] : [];
  });
}

/** 성적을 공개한 주차의 최고답안(최대 2개)일 때만 파일을 돌려준다. */
export async function findFile(id: string) {
  const f = (await listBest()).find((x) => x.id === id);
  const s = f && SCHEDULE.find((x) => x.score && x.course === f.course && x.week === f.week);
  return s && (await best(s)).some((x) => x.id === id) ? f : null;
}
