import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSheet, buildTrend, code6, parseBestAnswer, pickBest, parseScores, type Row } from '../lib/core.ts';
import { SCHEDULE } from '../lib/schedule.ts';

const row = (id: string, code: string, total: number, how = '온라인'): Row => ({ id, code, how, total, q: [total] });

test('고유번호의 앞자리 0을 복원하고 순번은 무시한다', () => {
  assert.equal(code6(12345), '012345'); assert.equal(code6('012345'), '012345'); assert.equal(code6(91), ''); assert.equal(code6('91'), '');
});
test('공개 일정: 주차가 겹치지 않고 배점 합이 과정과 맞는다', () => {
  const full: Record<string, number> = { gs1: 70, mc: 50 };
  assert.equal(new Set(SCHEDULE.map((s) => `${s.course}-${s.week}`)).size, SCHEDULE.length);
  for (const s of SCHEDULE) if (full[s.course]) assert.equal(s.points.reduce((a, b) => a + b, 0), full[s.course], `${s.course}-${s.week}`);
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
test('추이: 과락 문제를 센다', () => {
  const [p] = buildTrend([{ week: 1, points: [20, 10, 20], rows: [{ id: 'a', code: '', how: '', total: 15, q: [7.9, 4, 0] }] }], 'a');
  assert.deepEqual([p.full, p.asked, p.fails], [50, 3, 2]);
});
test('추이: 한 아이디에 고유번호가 둘이면 고유번호로 잇지 않는다', () => {
  const w = [{ week: 1, points: [], rows: [row('kim', '111111', 5)] }, { week: 2, points: [], rows: [row('kim', '222222', 6)] }, { week: 3, points: [], rows: [row('', '111111', 7)] }];
  assert.deepEqual(buildTrend(w, 'kim').map((p) => p.me), [5, 6, null]);
});
test('최고답안: 고유번호를 지우고 다른 파일은 받지 않는다', () => {
  assert.deepEqual(parseBestAnswer('[GS 1기] 9주차(최고답안_실강_123456).pdf'), { course: 'gs1', week: 9, label: '최고답안 (실강)', saveAs: '[GS 1기] 9주차(최고답안_실강).pdf' });
  assert.equal(parseBestAnswer('[문제풀이_총론] 1주차(최고답안).pdf')?.label, '최고답안');
  assert.equal(parseBestAnswer('[GS 1기] 9주차(성적).pdf'), null); assert.equal(parseBestAnswer('문제풀이 총론 5주차_123456_첨삭완료.pdf'), null);
});
test('최고답안은 전체, 실강 순으로 최대 2개', () => {
  assert.deepEqual(pickBest(['최고답안 (실강)', '최고답안 (전체2)', '최고답안 (전체1)'].map((label) => ({ label }))).map((x) => x.label), ['최고답안 (전체1)', '최고답안 (전체2)']);
  assert.deepEqual(pickBest(['최고답안 (실강)', '최고답안 (전체)'].map((label) => ({ label }))).map((x) => x.label), ['최고답안 (전체)', '최고답안 (실강)']);
});
