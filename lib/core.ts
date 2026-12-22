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

/** 6자리 번호. 숫자로 저장돼 앞자리 0이 사라진 값도 복원한다. */
export function code6(v: Cell): string {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 1000 && v <= 999999 ? String(v).padStart(6, '0') : '';
  return /^\d{6}$/.test(text(v)) ? text(v) : '';
}

function table(grid: Grid, need: string[]) {
  const at = grid.findIndex((r) => need.every((n) => r.some((c) => key(c) === key(n))));
  if (at < 0) return null;
  const head = grid[at].map(key);
  return { head, col: (n: string) => head.indexOf(key(n)), rows: grid.slice(at + 1) };
}

export type Setting = { course: Course['key']; week: number; points: number[]; score: boolean };
export type Row = { id: string; code: string; how: string; total: number; q: number[] };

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
    return total > 0 && (id || code) ? [{ id, code, how: t.col('제출방법') < 0 ? '' : text(r[t.col('제출방법')]), total, q: qs.map(([, i]) => num(r[i])) }] : [];
  });
}

export type FileItem = { id: string; label: string };
export type Stat = { no: number; max: number; top: number; avg: number; fail: number | null };
export type Line = Row & { rank: number; first: boolean };
export type Sheet = { n: number; online: number; offline: number; stats: Stat[]; total: Stat; lines: Line[]; hist: { lo: number; step: number; bins: number[] } };

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
export const PASS = 0.4;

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

export type Point = { week: number; full: number; avg: number; n: number; me: number | null; rank: number | null; fails: number; asked: number };

/**
 * 아이디(또는 고유번호)로 여러 주차의 답안을 잇는다.
 * 한 아이디에 고유번호가 하나만 붙어 있으면 고유번호만 적힌 주차도 같은 사람으로 본다.
 */
export function buildTrend(weeks: { week: number; points: number[]; rows: Row[] }[], query: string): Point[] {
  const q = normId(query), all = weeks.flatMap((w) => w.rows);
  // "이메일 3", "이메일(아이디 없음)"은 주차마다 다른 사람에게 붙는 표시라 찾지 않는다.
  if (!q || q.startsWith('이메일')) return [];
  const only = (a: string[]) => { const s = new Set(a.filter(Boolean)); return s.size === 1 ? [...s][0] : ''; };
  const byCode = /^\d{6}$/.test(q) && all.some((r) => r.code === q);
  const code = byCode ? q : only(all.filter((r) => normId(r.id) === q).map((r) => r.code));
  const id = byCode ? only(all.filter((r) => r.code === q).map((r) => normId(r.id))) : q;
  const mine = (r: Row) => {
    const i = normId(r.id);
    return (!!id && i === id && (!r.code || !code || r.code === code)) || (!!code && r.code === code && (!i || !id || i === id));
  };
  if (!all.some(mine)) return [];
  return weeks.map(({ week, points, rows }) => {
    const hit = rows.filter(mine), one = hit.length === 1 ? hit[0] : null; // 한 주차에 두 건이면 판단하지 않는다.
    const asked = points.flatMap((p, i) => (p > 0 ? [i] : []));
    return { week, full: points.reduce((a, b) => a + b, 0), avg: mean(rows.map((r) => r.total)), n: rows.length,
      me: one?.total ?? null, rank: one && rows.filter((r) => r.total > one.total).length + 1,
      asked: one ? asked.length : 0, fails: one ? asked.filter((i) => (one.q[i] ?? 0) < points[i] * PASS).length : 0 };
  });
}

/** "[GS 1기] 9주차(최고답안_실강_123456).pdf" 형식만 받는다. 학생 고유번호는 표시 이름에서 지운다. */
export function parseBestAnswer(name: string): { course: string; week: number; label: string; saveAs: string } | null {
  const m = /^\[(.+?)\]\s*(\d+)주차\s*\(최고답안(?:_(.+))?\)\.pdf$/i.exec(name.normalize('NFC'));
  const course = m && COURSES.find((c) => key(c.name) === key(m[1]));
  if (!m || !course) return null;
  const sub = (m[3] ?? '').split('_').map((x) => x.replace(/(?<!\d)\d{6}(?!\d)/g, '').trim()).filter(Boolean).join(' ');
  return { course: course.key, week: +m[2], label: sub ? `최고답안 (${sub})` : '최고답안', saveAs: `[${course.name}] ${m[2]}주차(최고답안${sub ? `_${sub}` : ''}).pdf` };
}

/** 전체, 실강 순으로 최대 2개. */
export function pickBest<T extends { label: string }>(files: T[]): T[] {
  const order = (l: string) => (l.includes('실강') ? 1 : 0);
  return [...files].sort((a, b) => order(a.label) - order(b.label) || a.label.localeCompare(b.label, 'ko')).slice(0, 2);
}
