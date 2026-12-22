// 시트 값 해석과 성적 계산. 외부 접속이 없는 순수 함수만 둔다.
export type Cell = string | number | boolean | null | undefined;
export type Grid = Cell[][];

export const COURSES = [
  { key: 'gs1', name: 'GS 1기', tab: (w: number) => `GS 1-${w}`, folder: 'GS 1기' },
  { key: 'mc', name: '문제풀이 총론', tab: (w: number) => `문총${w}`, folder: '문제풀이 총론' },
  { key: 'gs2', name: 'GS 2기', tab: (w: number) => `GS 2-${w}`, folder: 'GS 2기' },
  { key: 'gs3', name: 'GS 3기', tab: (w: number) => `GS 3-${w}`, folder: 'GS 3기' },
] as const;
export type Course = (typeof COURSES)[number];

export const KINDS = ['문제', '배포자료', '문제해설 및 배점표', '예시답안', '채점평', '최고답안', '보충자료'] as const;
export type Kind = (typeof KINDS)[number];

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

export type Student = { pw: string; courses: string[] };

/** '비밀번호' 탭. 같은 비밀번호가 여러 줄이면 과정을 합친다. */
export function parseRoster(grid: Grid): Student[] {
  const t = table(grid, ['비밀번호', '과정']);
  if (!t) throw new Error('비밀번호 탭의 머리글을 찾지 못했습니다.');
  const p = t.col('비밀번호'), s = t.col('과정');
  const map = new Map<string, Set<string>>();
  for (const r of t.rows) {
    const pw = typeof r[p] === 'number' ? String(r[p]).padStart(6, '0') : text(r[p]);
    if (!/^\d{6}$/.test(pw)) continue;
    const names = text(r[s]).split(/[,\n]/).map(key);
    const set = map.get(pw) ?? new Set<string>();
    COURSES.forEach((x) => { if (names.includes(key(x.name))) set.add(x.key); });
    map.set(pw, set);
  }
  return [...map].map(([pw, c]) => ({ pw, courses: [...c] }));
}

export type Setting = { course: string; week: number; points: number[]; score: boolean; open: Kind[] };
const yes = (v: Cell) => v === true || ['o', '○', 'ㅇ', 'y', 'yes', 'true', '공개'].includes(text(v).toLowerCase());

/** '공개설정' 탭. 표시(O)가 있는 항목만 공개한다. */
export function parseSettings(grid: Grid): Setting[] {
  const t = table(grid, ['과정', '주차', '성적']);
  if (!t) throw new Error('공개설정 탭의 머리글을 찾지 못했습니다.');
  const pts = t.head.flatMap((h, i) => (/^배점\d+$/.test(h) ? [i] : []));
  const out: Setting[] = [];
  for (const r of t.rows) {
    const course = COURSES.find((x) => key(x.name) === key(r[t.col('과정')]));
    const week = parseInt(text(r[t.col('주차')]), 10);
    if (!course || !(week > 0) || out.some((o) => o.course === course.key && o.week === week)) continue;
    out.push({ course: course.key, week, points: pts.map((i) => Number(r[i]) || 0), score: yes(r[t.col('성적')]),
      open: KINDS.filter((k) => t.col(k) >= 0 && yes(r[t.col(k)])) });
  }
  return out.sort((a, b) => a.week - b.week);
}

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

export type FileItem = { id: string; kind: Kind; label: string } | { id: null; kind: Kind; label: string; note: string };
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
  const lo = Math.floor(Math.min(...all)), step = Math.max(1, Math.ceil((Math.max(...all) + 0.1 - lo) / 7));
  const bins = Array<number>(7).fill(0);
  all.forEach((x) => bins[Math.min(6, Math.floor((x - lo) / step))]++);
  return { n: rows.length, online: rows.filter((r) => r.how === '온라인').length, offline: rows.filter((r) => r.how === '실강').length,
    stats: used.map((i) => stat(i + 1, points[i] || 0, rows.map((r) => r.q[i]))), total: stat(0, full, all), lines, hist: { lo, step, bins } };
}

export type Point = { week: number; full: number; avg: number; n: number; me: number | null; rank: number | null };

/**
 * 아이디(또는 고유번호)로 여러 주차의 답안을 잇는다.
 * 한 아이디에 고유번호가 하나만 붙어 있으면 고유번호만 적힌 주차도 같은 사람으로 본다.
 */
export function buildTrend(weeks: { week: number; full: number; rows: Row[] }[], query: string): Point[] {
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
  return weeks.map(({ week, full, rows }) => {
    const hit = rows.filter(mine), me = hit.length === 1 ? hit[0].total : null; // 한 주차에 두 건이면 판단하지 않는다.
    return { week, full, avg: mean(rows.map((r) => r.total)), n: rows.length, me, rank: me == null ? null : rows.filter((r) => r.total > me).length + 1 };
  });
}

/** 파일명 "[GS 1기] 9주차(최고답안_실강_123456).pdf" 해석. 학생 고유번호는 표시 이름에서 지운다. */
export function parseFileName(name: string): { course: string; week: number; kind: Kind; label: string; saveAs: string } | null {
  const m = /^\[(.+?)\]\s*(\d+)주차\s*\((.+)\)\.pdf$/i.exec(name.normalize('NFC'));
  if (!m) return null;
  const course = COURSES.find((c) => key(c.name) === key(m[1]));
  const [head, ...rest] = m[3].split('_');
  const kind = KINDS.find((k) => key(k) === key(head));
  if (!course || !kind) return null;
  const sub = rest.map((x) => x.replace(/(?<!\d)\d{6}(?!\d)/g, '').trim()).filter(Boolean).join(' ');
  return { course: course.key, week: +m[2], kind, label: sub ? `${kind} (${sub})` : kind, saveAs: `[${course.name}] ${m[2]}주차(${sub ? `${kind}_${sub}` : kind}).pdf` };
}
