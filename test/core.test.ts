import assert from 'node:assert/strict';
import test from 'node:test';
import { answersOpen, answersUntil, buildBest, buildSheet, buildTrend, code6, failTalk, failed, matchAnswers, parseRoster, parseBestAnswer, pickBest, parseQuestions, parseScores, type Row } from '../lib/core.ts';
import { SCHEDULE } from '../lib/schedule.ts';

const row = (id: string, code: string, total: number, how = '온라인'): Row => ({ id, code, how, total, q: [total] });

test('고유번호의 앞자리 0을 복원하고 순번은 무시한다', () => {
  assert.equal(code6(12345), '012345'); assert.equal(code6('012345'), '012345'); assert.equal(code6(91), ''); assert.equal(code6('91'), '');
});
test('공개 일정: 주차가 겹치지 않고 배점 합이 과정과 맞는다', () => {
  const full: Record<string, number> = { gs1: 70, mc: 50 };
  assert.equal(new Set(SCHEDULE.map((s) => `${s.course}-${s.week}`)).size, SCHEDULE.length);
  for (const s of SCHEDULE) if (full[s.course]) assert.equal(s.points.reduce((a, b) => a + b, 0), s.course === 'mc' && s.week === 10 ? 70 : full[s.course], `${s.course}-${s.week}`);
});
test('성적 시트: 열 순서가 달라도 읽고 0점은 제외한다', () => {
  const r = parseScores([[], ['', 'GS 0-12 첨삭현황'], ['', '아이디', '고유번호', '제출방법', '첨삭자', '문제 1번', '문제 2번', '총점'], ['', 'a@ka', 3, '온라인', '갑', 10, 5.5, 15.5], ['', 12345, '', '실강', '갑', 1, 2, 3], ['', 'b', '', '온라인', '갑', 0, 0, 0]]);
  assert.deepEqual(r, [{ id: 'a@ka', code: '', how: '온라인', total: 15.5, q: [10, 5.5] }, { id: '', code: '012345', how: '실강', total: 3, q: [1, 2] }]);
});
test('성적표: 석차, 과락률, 1등 강조', () => {
  const s = buildSheet([row('a', '', 10), row('b', '', 30), row('c', '000001', 20, '실강'), row('d', '', 30)], [50]);
  assert.deepEqual(s.lines.map((l) => [l.id, l.rank, l.first]), [['b', 1, true], ['d', 1, true], ['c', 3, true], ['a', 4, false]]);
  assert.equal(s.total.fail, 0.25); assert.equal(s.hist.bins.reduce((a, b) => a + b), 4);
  assert.deepEqual([s.hist.lo, s.hist.step, s.hist.bins.length], [10, 2, 11]);
});
test('추이: 고유번호만 적힌 주차를 잇고, 이메일 표시와 중복은 제외한다', () => {
  const w = [{ week: 1, points: [50], rows: [row('', '111111', 20), row('이메일 1', '', 30)] }, { week: 2, points: [50], rows: [row('Kim', '111111', 25), row('b', '', 26)] }, { week: 3, points: [50], rows: [row('kim', '', 1), row('kim', '', 2)] }];
  assert.deepEqual(buildTrend(w, ' KIM ').map((p) => p.me), [20, 25, null]);
  assert.deepEqual(buildTrend(w, '111111').map((p) => p.me), [20, 25, null]);
  assert.deepEqual(buildTrend(w, '이메일 1'), []); assert.deepEqual(buildTrend(w, 'nobody'), []);
});
test('추이: 다른 과정이나 명단에만 있는 짝으로도 잇는다', () => {
  const w = [{ week: 1, points: [], rows: [row('', '111111', 5)] }, { week: 2, points: [], rows: [row('kim', '', 6)] }], me = (q: string, k?: { id: string; code: string }[]) => buildTrend(w, q, k).map((p) => p.me);
  const list = parseRoster([['아이디', '고유번호', '구분'], ['Kim', '111111', '실강'], ['lee', '', '실강']]);
  assert.deepEqual(list, [{ id: 'Kim', code: '111111' }]);
  assert.deepEqual([me('kim'), me('111111')], [[null, 6], [5, null]]);
  assert.deepEqual([me('kim', list), me('111111', list)], [[5, 6], [5, 6]]);
  // 한 번호에 아이디가 둘이면 누구 것인지 알 수 없어 잇지 않는다.
  assert.deepEqual(me('kim', [...list, { id: 'park', code: '111111' }]), [null, 6]);
  // 이메일 표시는 사람을 가리키지 않는다.
  assert.deepEqual(buildTrend([{ week: 1, points: [], rows: [row('이메일 1', '222222', 3), row('이메일 1', '', 4)] }], '222222').map((p) => p.me), [3]);
});
test('추이: 두 번 낸 주차는 찾은 값이 적힌 답안을 쓴다', () => {
  const w = [{ week: 1, points: [], rows: [row('kim', '', 9), row('', '111111', 4)] }], k = [{ id: 'kim', code: '111111' }];
  assert.deepEqual([buildTrend(w, 'kim', k)[0].me, buildTrend(w, '111111', k)[0].me], [9, 4]);
});
test('추이: 과락 문제를 세고 0점은 뺀다', () => {
  const [p] = buildTrend([{ week: 1, points: [20, 10, 20], rows: [{ id: 'a', code: '', how: '', total: 15, q: [7.9, 4, 0] }] }], 'a');
  assert.deepEqual([p.full, p.top, p.items.filter(failed).map((x) => x.no)], [50, 15, [1]]);
});
test('추이: 한 아이디에 고유번호가 둘이면 고유번호로 잇지 않는다', () => {
  const w = [{ week: 1, points: [], rows: [row('kim', '111111', 5)] }, { week: 2, points: [], rows: [row('kim', '222222', 6)] }, { week: 3, points: [], rows: [row('', '111111', 7)] }];
  assert.deepEqual(buildTrend(w, 'kim').map((p) => p.me), [5, 6, null]);
});
test('최고답안: onTime 주차는 시간 외 제출을 빼고 온라인·실강에서 뽑는다', () => {
  const g = parseScores([['아이디', '고유번호', '제출방법', '문제1번', '총점', '비고'], ['late', '', '온라인', 9, 9, '시간 외 제출'], ['lch', '', '온라인', 7, 7, ''], ['', '188019', '실강', 8, 8, '']]);
  assert.deepEqual(g.map((r) => !!r.late), [true, false, false]);
  assert.deepEqual(buildBest([{ week: 1, rows: g.map((r) => (r.id === 'lch' ? { ...r, total: 8.5 } : r)), onTime: true }], 1, []).rows.map((r) => [r.kind, r.who]), [['전체', 'lch'], ['실강', '188019']]);
  const who = (onTime: boolean) => buildBest([{ week: 1, rows: g, onTime }], 1, []).rows.map((r) => [r.kind, r.who]);
  assert.deepEqual([who(true), who(false)], [[['온라인', 'lch'], ['실강', '188019']], [['전체', 'late'], ['실강', '188019']]]);
});
test('첨삭답안: 게시일부터 2주가 지나면 닫는다', () => {
  const at = (s: string) => answersOpen('2026-12-26', Date.parse(s));
  assert.deepEqual([at('2026-12-26T09:00+09:00'), at('2027-01-09T23:59+09:00'), at('2027-01-10T00:00+09:00'), answersOpen(undefined)], [true, true, false, false]);
  assert.equal(answersUntil('2026-12-26'), '1월 9일');
  for (const s of SCHEDULE) if (s.answers) assert.ok(s.score && /^\d{4}-\d\d-\d\d$/.test(s.answers) && !Number.isNaN(Date.parse(s.answers)), `${s.course}-${s.week}`);
});
test('첨삭답안: 파일명의 고유번호·아이디로 줄과 잇는다', () => {
  const rows = [row('kim', '188019', 1, '실강'), row('', '059338', 2, '실강'), row('1234@na', '', 3), row('', '207582', 4, '실강'), row('이메일 1', '', 5)];
  const f = (name: string, time = '1') => ({ id: name, name, time });
  const got = (names: ReturnType<typeof f>[]) => { const m = matchAnswers(names, rows); return rows.map((r) => m.get(r)?.name ?? null); };
  assert.deepEqual(got([f('GS 1기 10주차_188019.pdf'), f('059338 2.pdf'), f('문제풀이 총론 3주차_1234@na_첨삭완료.pdf'), f('[GS 1기] 9주차(최고답안_실강_207582).pdf'), f('이메일 1.pdf')]), ['GS 1기 10주차_188019.pdf', '059338 2.pdf', '문제풀이 총론 3주차_1234@na_첨삭완료.pdf', null, null]);
  assert.deepEqual(got([f('188019.pdf', '9'), f('188019_첨삭완료.pdf', '1'), f('059338.pdf', '1'), f('059338 2.pdf', '2')]).slice(0, 2), ['188019_첨삭완료.pdf', '059338 2.pdf']);
  assert.deepEqual(got([f('8019.pdf'), f('007582.pdf'), f('201582 2.pdf')]), ['8019.pdf', null, null, '007582.pdf', null]);
});
test('최고답안: 고유번호를 지우고 다른 파일은 받지 않는다', () => {
  assert.deepEqual(parseBestAnswer('[GS 1기] 9주차(최고답안_실강_123456).pdf'), { course: 'gs1', week: 9, code: '123456', label: '최고답안 (실강)', saveAs: '[GS 1기] 9주차(최고답안_실강).pdf' });
  assert.equal(parseBestAnswer('[문제풀이_총론] 1주차(최고답안).pdf')?.label, '최고답안');
  assert.equal(parseBestAnswer('[GS 1기] 9주차(성적).pdf'), null); assert.equal(parseBestAnswer('문제풀이 총론 5주차_123456_첨삭완료.pdf'), null);
});
test('최고답안은 전체, 실강 순으로 최대 2개', () => {
  assert.deepEqual(pickBest(['최고답안 (실강)', '최고답안 (전체2)', '최고답안 (전체1)'].map((label) => ({ label }))).map((x) => x.label), ['최고답안 (전체1)', '최고답안 (전체2)']);
  assert.deepEqual(pickBest([{ label: 'a', time: '1' }, { label: 'a', time: '2' }, { label: 'b 실강', time: '1' }]), [{ label: 'a', time: '2' }, { label: 'b 실강', time: '1' }]);
  assert.deepEqual(pickBest(['최고답안 (실강)', '최고답안 (전체)'].map((label) => ({ label }))).map((x) => x.label), ['최고답안 (전체)', '최고답안 (실강)']);
});
test('최고답안 말풍선: 그 주차까지의 1등 횟수, 공동 1등', () => {
  const w = [{ week: 1, rows: [row('a', '', 30), row('', '111111', 20, '실강')] }, { week: 2, rows: [row('A', '', 30), row('b', '111111', 29, '실강')] }, { week: 3, rows: [row('a', '', 9), row('c', '', 9)] }];
  assert.deepEqual(buildBest(w, 2, [{ id: 'F', label: '최고답안 (실강)', code: '111111' }]), { rows: [{ kind: '전체', who: 'A', file: null }, { kind: '실강', who: '111111', file: 'F' }], talk: '전체 A 님은 2번째 선정이에요. 실강 111111 님은 2번째 선정이에요. 축하해요!' });
  assert.deepEqual(buildBest(w, 3, []).rows, [{ kind: '전체', who: '공동 1등 2명', file: null }]);
});
test('과락률 비교', () => {
  const w = [{ week: 1, points: [50], rows: [row('a', '', 10), row('b', '', 30)] }, { week: 2, points: [50], rows: [row('a', '', 30), row('b', '', 30)] }];
  assert.equal(failTalk('GS 1기', w, 1), 'GS 1기 2개 주차의 평균 과락률은 25%예요. 이번엔 50%로 25%p 높았어요.');
});
test('문제DB: 출제된 줄만 읽는다', () => {
  const g = [['', '문제', '출제점수', '대분류', '소분류', '문제유형', '출제회차', '출제번호', '소물음번호'], ['', '질문', 10, '물건별평가', '부동산外', '설명형(기본)', '문제풀이 총론 9주차', 1, 2], ['', '미출제', '', '가', '', '나', '', '', '']];
  assert.deepEqual(parseQuestions(g), [{ course: 'mc', week: 9, no: 1, sub: 2, points: 10, text: '질문', unit: '물건별평가', part: '부동산외', type: '설명형(기본)' }]);
});
