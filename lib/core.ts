// 시트 값 해석과 성적 계산. 외부 접속이 없는 순수 함수만 둔다.
export type Cell = string | number | boolean | null | undefined;
export type Grid = Cell[][];

export const COURSES = [
  { key: 'gs1', name: 'GS 1기', tab: (w: number) => `GS 1-${w}` },
  { key: 'mc', name: '문제풀이 총론', tab: (w: number) => `문총${w}` },
  { key: 'gs2', name: 'GS 2기', tab: (w: number) => `GS 2-${w}` },
  { key: 'gs3', name: 'GS 3기', tab: (w: number) => `GS 3-${w}` },
] as const;
export type Course = (typeof COURSES)[number];

const text = (v: Cell) => (v == null ? '' : String(v)).normalize('NFC').trim();
const key = (v: Cell) => text(v).replace(/[\s_]/g, '');
const normId = (v: Cell) => text(v).toLowerCase();

/** 6자리 번호. 숫자로 저장돼 앞자리 0 하나가 사라진 값도 복원한다. 네 자리 이하는 무엇이 빠졌는지 알 수 없어 그대로 둔다. */
export function code6(v: Cell): string {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 10000 && v <= 999999 ? String(v).padStart(6, '0') : '';
  return /^\d{6}$/.test(text(v)) ? text(v) : '';
}

function table(grid: Grid, need: string[]) {
  const at = grid.findIndex((r) => need.every((n) => r.some((c) => key(c) === key(n))));
  if (at < 0) return null;
  const head = grid[at].map(key);
  return { head, col: (n: string) => head.indexOf(key(n)), rows: grid.slice(at + 1) };
}

export type Setting = { course: Course['key']; week: number; points: number[]; score: boolean; answers?: string; onTime?: boolean };
export type Row = { id: string; code: string; how: string; total: number; q: number[]; late?: boolean };

/** 주차 시트. 총점이 0보다 큰 행만 채점된 답안으로 본다. 열 순서는 시트마다 달라 머리글로 찾는다. */
export function parseScores(grid: Grid): Row[] {
  const t = table(grid, ['아이디', '고유번호', '총점']);
  if (!t) throw new Error('성적 시트의 머리글을 찾지 못했습니다.');
  const qs = t.head.flatMap((h, i) => { const m = /^문제(\d+)번?$/.exec(h); return m ? [[+m[1], i]] : []; }).sort((a, b) => a[0] - b[0]);
  const num = (v: Cell) => (typeof v === 'number' ? v : Number(text(v)) || 0);
  return t.rows.flatMap((r) => {
    const total = Math.round(num(r[t.col('총점')]) * 10) / 10;
    const rawId = r[t.col('아이디')];
    // 실강생의 고유번호가 아이디 칸에 적힌 시트가 있다.
    const id = code6(rawId) ? '' : text(rawId);
    // 자릿수가 틀린 고유번호는, 아이디도 없을 때만 적힌 그대로 보여준다(온라인 답안의 순번은 버린다).
    const code = code6(r[t.col('고유번호')]) || code6(rawId) || (id ? '' : text(r[t.col('고유번호')]));
    return total > 0 && (id || code) ? [{ id, code, how: t.col('제출방법') < 0 ? '' : text(r[t.col('제출방법')]), total, q: qs.map(([, i]) => num(r[i])), ...(t.col('비고') >= 0 && /시간외|이메일/.test(key(r[t.col('비고')])) && { late: true }) }] : [];
  });
}

export type Pair = { id: string; code: string };
/** 실강생 명단. 아이디와 고유번호가 함께 적힌 줄만 쓴다. */
export function parseRoster(grid: Grid): Pair[] {
  const t = table(grid, ['아이디', '고유번호']);
  return t ? t.rows.map((r) => ({ id: text(r[t.col('아이디')]), code: code6(r[t.col('고유번호')]) })).filter((p) => p.id && p.code) : [];
}

export type Stat = { no: number; max: number; top: number; avg: number; fail: number | null };
export type Line = Row & { rank: number; first: boolean; file?: string };
export type Sheet = { n: number; online: number; offline: number; stats: Stat[]; total: Stat; lines: Line[]; hist: { lo: number; step: number; bins: number[] } };

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
export const PASS = 0.4;

/** 과락 문제. 0점은 풀지 않은 문제로 보고 뺀다. */
export const failed = (q: { me: number; max: number }) => q.me > 0 && q.me < q.max * PASS;

/** 성적표 양식(점수집계 + 전체 명단)에 필요한 값. */
export function buildSheet(rows: Row[], points: number[]): Sheet {
  const full = points.reduce((a, b) => a + b, 0);
  const used = (rows[0]?.q ?? []).map((_, i) => i).filter((i) => (full ? points[i] > 0 : rows.some((r) => r.q[i] > 0)));
  const stat = (no: number, max: number, v: number[]): Stat => ({ no, max, top: Math.max(...v), avg: mean(v), fail: max ? v.filter((x) => x < max * PASS).length / v.length : null });
  const all = rows.map((r) => r.total), rank = (x: number) => all.filter((y) => y > x).length + 1;
  const off = Math.max(0, ...rows.filter((r) => r.how === '실강').map((r) => r.total));
  const lines = [...rows].sort((a, b) => b.total - a.total).map((r) => {
    const k = rank(r.total);
    return { ...r, q: used.map((i) => r.q[i]), rank: k, first: k === 1 || (r.how === '실강' && r.total === off) };
  });
  // 계급 간격은 20칸을 넘지 않는 가장 작은 값(1, 2, 5, 10점)으로 잡고 간격의 배수에서 시작한다.
  const min = Math.min(...all), max = Math.max(...all);
  const step = [1, 2, 5].find((w) => Math.floor(max / w) - Math.floor(min / w) < 20) ?? 10;
  const lo = Math.floor(min / step) * step;
  const bins = Array<number>(Math.floor(max / step) - Math.floor(min / step) + 1).fill(0);
  all.forEach((x) => bins[Math.floor((x - lo) / step)]++);
  return { n: rows.length, online: rows.filter((r) => r.how === '온라인').length, offline: rows.filter((r) => r.how === '실강').length,
    stats: used.map((i) => stat(i + 1, points[i] || 0, rows.map((r) => r.q[i]))), total: stat(0, full, all), lines, hist: { lo, step, bins } };
}

export type Point = { week: number; full: number; avg: number; n: number; top: number; low: number; me: number | null; rank: number | null; items: { no: number; me: number; max: number }[] };

/**
 * 아이디(또는 고유번호)로 여러 주차의 답안을 잇는다.
 * 아이디와 고유번호가 서로 하나씩만 짝지어져 있으면, 둘 중 하나만 적힌 주차도 같은 사람으로 본다.
 * known 에는 다른 과정의 답안과 실강생 명단을 넣어, 이 과정에 함께 적힌 줄이 없어도 짝을 찾는다.
 */
export function buildTrend(weeks: { week: number; points: number[]; rows: Row[] }[], query: string, known: Pair[] = []): Point[] {
  const q = normId(query), all = weeks.flatMap((w) => w.rows);
  // "이메일 3", "이메일(아이디 없음)"은 주차마다 다른 사람에게 붙는 표시라 찾지 않는다.
  if (!q || q.startsWith('이메일')) return [];
  const who = (r: Pair) => { const i = normId(r.id); return i.startsWith('이메일') ? '' : i; };
  const only = (a: string[]) => { const s = new Set(a.filter(Boolean)); return s.size === 1 ? [...s][0] : ''; };
  const pairs = [...all, ...known], codeOf = (i: string) => only(pairs.filter((r) => who(r) === i).map((r) => r.code)), idOf = (c: string) => only(pairs.filter((r) => r.code === c).map(who));
  const byCode = /^\d{6}$/.test(q) && pairs.some((r) => r.code === q);
  const code = byCode ? q : idOf(codeOf(q)) === q ? codeOf(q) : '';
  const id = !byCode ? q : codeOf(idOf(q)) === q ? idOf(q) : '';
  const mine = (r: Row) => {
    const i = who(r);
    return (!!id && i === id && (!r.code || !code || r.code === code)) || (!!code && r.code === code && (!i || !id || i === id));
  };
  if (!all.some(mine)) return [];
  return weeks.map(({ week, points, rows }) => {
    const found = rows.filter(mine);
    // 온라인(아이디)과 실강(고유번호)으로 두 번 낸 주차는 찾은 값이 적힌 답안을 쓴다. 그래도 두 건이면 판단하지 않는다.
    const hit = found.length > 1 ? found.filter((r) => (byCode ? r.code : who(r)) === q) : found, one = hit.length === 1 ? hit[0] : null;
    const all = rows.map((r) => r.total);
    return { week, full: points.reduce((a, b) => a + b, 0), avg: mean(all), top: Math.max(...all), low: Math.min(...all), n: rows.length,
      me: one?.total ?? null, rank: one && all.filter((x) => x > one.total).length + 1,
      items: one ? points.flatMap((max, i) => (max > 0 ? [{ no: i + 1, me: one.q[i] ?? 0, max }] : [])) : [] };
  });
}

/** "[GS 1기] 9주차(최고답안_실강_123456).pdf" 형식만 받는다. 학생 고유번호는 표시 이름에서 지운다. */
export function parseBestAnswer(name: string): { course: string; week: number; label: string; code: string; saveAs: string } | null {
  const m = /^\[(.+?)\]\s*(\d+)주차\s*\(최고답안(?:_(.+))?\)\.pdf$/i.exec(name.normalize('NFC'));
  const course = m && COURSES.find((c) => key(c.name) === key(m[1]));
  if (!m || !course) return null;
  const sub = (m[3] ?? '').split('_').map((x) => x.replace(/(?<!\d)\d{6}(?!\d)/g, '').trim()).filter(Boolean).join(' ');
  const code = /(?<!\d)\d{6}(?!\d)/.exec(m[3] ?? '')?.[0] ?? '';
  return { course: course.key, week: +m[2], code, label: sub ? `최고답안 (${sub})` : '최고답안', saveAs: `[${course.name}] ${m[2]}주차(최고답안${sub ? `_${sub}` : ''}).pdf` };
}

/** 전체, 실강 순으로 최대 2개. 이름이 같은 파일이 여럿이면 가장 최근에 올린 것만 쓴다. */
export function pickBest<T extends { label: string; time?: string }>(files: T[]): T[] {
  const order = (l: string) => (l.includes('실강') ? 1 : 0);
  const last = files.filter((f) => !files.some((x) => x !== f && x.label === f.label && (x.time ?? '') > (f.time ?? '')));
  return last.sort((a, b) => order(a.label) - order(b.label) || a.label.localeCompare(b.label, 'ko')).slice(0, 2);
}

/** 첨삭답안은 게시일(한국 날짜)부터 2주 동안만 내려받을 수 있다. 14일째 되는 날까지 열어 둔다. */
export const answersOpen = (posted: string | undefined, now = Date.now()) => !!posted && now < Date.parse(`${posted}T00:00:00+09:00`) + 15 * 86_400_000;

/** 내려받을 수 있는 마지막 날. "1월 9일" */
export const answersUntil = (posted: string) => { const d = new Date(Date.parse(`${posted}T00:00:00Z`) + 14 * 86_400_000); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`; };

export type AnswerFile = { id: string; name: string; time: string };
/**
 * 주차 폴더의 첨삭답안 파일을 성적표의 줄과 잇는다. 파일명은 첨삭자마다 달라("GS 1기 9주차_123456", "123456 2", "123456_첨삭완료")
 * 그 안의 고유번호나 아이디만 본다. 뒤 네 자리만 적힌 파일은 그 주차에 맞는 학생이 한 명일 때만 잇는다.
 */
export function matchAnswers<T extends AnswerFile>(files: T[], rows: Row[]): Map<Row, T> {
  const out = new Map<Row, T>(), done = (f: T) => (f.name.normalize('NFC').includes('첨삭완료') ? 1 : 0);
  // 같은 학생의 파일이 여럿이면 "첨삭완료"가 적힌 것, 그다음 최근에 고친 것을 쓴다.
  for (const f of [...files].sort((a, b) => done(b) - done(a) || b.time.localeCompare(a.time))) {
    const name = normId(f.name).replace(/\.pdf$/, '');
    if (name.includes('최고답안')) continue;
    const words = name.split(/[\s_()[\]]+/), code = /(?<!\d)\d{6}(?!\d)/.exec(words.filter((w) => !w.includes('@')).join(' '))?.[0] ?? '';
    const tail = code ? (code.startsWith('00') ? code.slice(2) : '') : (words.find((w) => /^\d{4}$/.test(w)) ?? '');
    let hit = rows.filter((r) => (code && r.code === code) || (r.id && !normId(r.id).startsWith('이메일') && words.includes(normId(r.id))));
    if (!hit.length && tail) hit = rows.filter((r) => r.code.length === 6 && r.code.endsWith(tail));
    if (hit.length === 1 && !out.has(hit[0])) out.set(hit[0], f);
  }
  return out;
}

export type BestRow = { kind: '전체' | '온라인' | '실강'; who: string; file: string | null };
type WeekRows = { week: number; rows: Row[]; onTime?: boolean };
const same = (a: Row, b: Row) => (!!a.id && normId(a.id) === normId(b.id)) || (!!a.code && a.code === b.code);
// onTime 인 주차는 시간 외 제출을 빼고 온라인과 실강에서 따로 뽑는다.
const tops = ({ rows, onTime }: WeekRows, off: boolean) => { const r = rows.filter((x) => (off ? x.how === '실강' : !onTime || x.how !== '실강') && !(onTime && x.late)), m = Math.max(...r.map((x) => x.total)); return r.filter((x) => x.total === m); };
const nth = (n: number) => (n === 1 ? '처음' : `${n}번째`);

/** 최고답안 줄(최대 2개)과 말풍선 문구. 선정 횟수는 그 주차까지 1등을 한 주차 수다. */
export function buildBest(weeks: WeekRows[], week: number, files: { id: string; label: string; code: string }[]): { rows: BestRow[]; talk: string } {
  const now = weeks.find((w) => w.week === week)!, out: BestRow[] = [], say: string[] = [];
  // onTime 인 주차에 실강이 온라인보다 높으면 첫 칸은 "전체"가 아니라 "온라인" 최고답안이다.
  const [on, off0] = [tops(now, false), tops(now, true)], all = !now.onTime || !off0.length || (on[0]?.total ?? 0) >= off0[0].total;
  for (const kind of [all ? '전체' : '온라인', '실강'] as const) {
    const off = kind === '실강', mine = files.filter((f) => f.label.includes('실강') === off);
    let best = tops(now, off);
    if (!best.length) continue;
    const named = off && best.find((r) => r.code && r.code === mine[0]?.code); // 파일명에 적힌 고유번호가 있으면 그 사람이다.
    if (named) best = [named];
    const name = (r: Row) => (off ? r.code || r.id : r.id || r.code), one = best.length === 1 ? best[0] : null;
    const who = (i: number) => (mine.length > 1 && mine.length === best.length ? name(best[i]) : one ? name(one) : `공동 1등 ${best.length}명`);
    (mine.length ? mine : [null]).forEach((f, i) => out.push({ kind, who: who(i), file: f?.id ?? null }));
    if (!one) say.push(`${kind}는 ${best.length}명이 공동 1등이에요.`);
    else if (!normId(one.id).startsWith('이메일')) {
      const n = weeks.filter((w) => w.week <= week && tops(w, off).some((r) => same(r, one))).length;
      say.push(`${kind} ${name(one)} 님은 ${nth(n)} 선정이에요.`);
    }
  }
  return { rows: out.slice(0, 2), talk: say.length ? `${say.join(' ')} 축하해요!` : '' };
}

/** 이번 주차 과락률을 그 과정의 주차 평균과 비교한다. */
export function failTalk(name: string, weeks: { week: number; points: number[]; rows: Row[] }[], week: number): string {
  const rate = (w: (typeof weeks)[number]) => { const full = w.points.reduce((a, b) => a + b, 0); return (w.rows.filter((r) => r.total < full * PASS).length / w.rows.length) * 100; };
  const me = Math.round(rate(weeks.find((w) => w.week === week)!));
  if (weeks.length < 2) return `이번 과락률은 ${me}%예요. 주차가 쌓이면 비교해 드릴게요.`;
  const avg = Math.round(mean(weeks.map(rate))), d = me - avg;
  return `${name} ${weeks.length}개 주차의 평균 과락률은 ${avg}%예요. 이번엔 ${me}%로 ${d ? `${Math.abs(d)}%p ${d > 0 ? '높았어요' : '낮았어요'}` : '평균과 같았어요'}.`;
}

export type Question = { course: string; week: number; no: number; sub: number; points: number; text: string; unit: string; part: string; type: string };

/** 문제DB. 출제회차가 "GS 1기 3주차"처럼 적힌 줄만 쓴다. */
export function parseQuestions(grid: Grid): Question[] {
  const t = table(grid, ['문제', '대분류', '문제유형', '출제회차', '출제번호']);
  if (!t) throw new Error('문제DB의 머리글을 찾지 못했습니다.');
  const at = (r: Cell[], n: string) => (t.col(n) < 0 ? '' : text(r[t.col(n)]).replace(/外/g, '외'));
  return t.rows.flatMap((r) => {
    const m = /^(.+?)\s*(\d+)주차$/.exec(at(r, '출제회차')), course = m && COURSES.find((c) => key(c.name) === key(m[1])), no = Number(at(r, '출제번호'));
    return m && course && no ? [{ course: course.key, week: +m[2], no, sub: Number(at(r, '소물음번호')) || 0, points: Number(at(r, '출제점수')) || 0, text: at(r, '문제'), unit: at(r, '대분류'), part: at(r, '소분류'), type: at(r, '문제유형') }] : [];
  }).sort((a, b) => a.week - b.week || a.no - b.no || a.sub - b.sub);
}
