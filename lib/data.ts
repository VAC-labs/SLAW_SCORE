import { COURSES, answersOpen, answersUntil, buildBest, buildSheet, buildTrend, failTalk, matchAnswers, pickBest, type BestRow, type Point, type Question, type Row, type Setting, type Sheet } from './core.ts';
import { listAnswers, listBest, loadQuestions, loadScores } from './google.ts';
import { SCHEDULE } from './schedule.ts';

export type MenuCourse = { key: string; name: string; weeks: { week: number; scored: boolean }[] };
export type WeekView = { sheet: Sheet | null; best: { rows: BestRow[]; talk: string; onTime: boolean } | null; failTalk: string; answers: { until: string; open: boolean; ready: boolean } | null };
export type Trend = { key: string; name: string; points: Point[]; questions: Question[] | null };

const best = async (s: Setting) => pickBest((await listBest()).filter((f) => f.course === s.course && f.week === s.week));
/** 첨삭답안은 실강 답안만 내려받게 한다. */
const offline = (rows: Row[]) => rows.filter((r) => r.how === '실강');
const quiet = <T,>(p: Promise<T>) => p.catch((e) => { console.error(e); return null; });

/** 성적을 공개한 주차 가운데 채점된 답안이 있는 것만. */
async function scored(course: string) {
  const { weeks: scores } = await loadScores();
  return SCHEDULE.filter((s) => s.course === course && s.score).flatMap((s) => {
    const rows = scores.get(`${course}-${s.week}`);
    return rows?.length ? [{ week: s.week, points: s.points, rows, answers: s.answers, onTime: s.onTime }] : [];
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
  if (!now) return { sheet: null, best: null, failTalk: '', answers: null };
  // 드라이브를 읽지 못해도 누가 최고답안인지는 보여준다.
  const [files, answers] = await Promise.all([quiet(best(s)), answersOpen(s.answers) ? quiet(listAnswers()) : null]);
  const mine = matchAnswers(answers?.get(`${course}-${week}`) ?? [], offline(now.rows)), rows = now.rows.map((r) => ({ ...r, file: mine.get(r)?.id }));
  return { sheet: buildSheet(rows, now.points), best: { ...buildBest(weeks, week, files ?? []), onTime: !!s.onTime }, answers: s.answers ? { until: answersUntil(s.answers), open: answersOpen(s.answers), ready: !!answers } : null, failTalk: failTalk(COURSES.find((c) => c.key === course)!.name, weeks, week) };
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

/** 성적을 공개한 주차의 최고답안(최대 2개)이거나 게시 기간 안의 실강 첨삭답안일 때만 파일을 돌려준다. */
export async function findFile(id: string): Promise<{ item: string; saveAs: string } | null> {
  for (const [k, files] of (await quiet(listAnswers())) ?? []) {
    if (!files.some((x) => x.id === id)) continue;
    const [course, week] = k.split('-'), now = (await scored(course)).find((w) => w.week === +week);
    const hit = now && answersOpen(now.answers) && [...matchAnswers(files, offline(now.rows))].find(([, x]) => x.id === id);
    return hit ? { item: hit[1].item, saveAs: `[${COURSES.find((c) => c.key === course)!.name}] ${week}주차(첨삭답안_${hit[0].code || hit[0].id}).pdf` } : null;
  }
  const f = (await listBest()).find((x) => x.id === id);
  const s = f && SCHEDULE.find((x) => x.score && x.course === f.course && x.week === f.week);
  return s && (await best(s)).some((x) => x.id === id) ? f : null;
}

/** 점검용. 게시 중인 주차별로 성적표의 실강 답안 가운데 첨삭답안이 연결된 수와, 짝을 찾지 못한 파일 수. */
export async function countAnswers(): Promise<string> {
  const all = await listAnswers(), out: string[] = [];
  for (const c of COURSES) for (const w of (await scored(c.key)).filter((x) => answersOpen(x.answers))) {
    const files = (all.get(`${c.key}-${w.week}`) ?? []).filter((f) => !f.name.normalize('NFC').includes('최고답안')), m = matchAnswers(files, offline(w.rows));
    const off = w.rows.filter((r) => r.how === '실강');
    out.push(`${c.name} ${w.week}주차 (${w.answers} 게시) 실강 ${m.size}/${off.length}, 남은 파일 ${files.length - m.size}`);
  }
  return out.join(' | ');
}
