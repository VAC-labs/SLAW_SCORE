import type { Setting } from './core.ts';

// 주차별 공개 일정. 매주 이 파일만 고쳐 푸시하면 약 1분 뒤 사이트에 반영된다.
// - 새 주차: 과정의 마지막 줄 아래에 한 줄 추가
// - score: true 면 성적 공개, false 면 "채점 중"
// - 마지막 날짜: 첨삭답안(실강) 게시일. 그날부터 2주 동안만 내려받을 수 있고, 날짜가 없으면 열리지 않는다
// - onTime: 그 주차만 비고가 "시간 외 제출"·"이메일 제출"인 답안을 빼고 온라인·실강 최고답안을 뽑는다
// 최고답안은 성적을 공개한 주차에만 보인다. 구글드라이브에 올려 두면 자동으로 찾는다.
const w = (course: Setting['course'], week: number, points: number[], score: boolean, answers?: string, more?: Pick<Setting, 'onTime'>): Setting => ({ course, week, points, score, answers, ...more });

export const SCHEDULE: Setting[] = [
  // GS 1기 (70점)
  w('gs1', 1, [15, 10, 10, 20, 15], true),
  w('gs1', 2, [20, 20, 10, 20], true),
  w('gs1', 3, [30, 30, 10], true),
  w('gs1', 4, [10, 10, 20, 30], true),
  w('gs1', 5, [20, 20, 20, 10], true),
  w('gs1', 6, [20, 15, 15, 20], true),
  w('gs1', 7, [20, 15, 20, 15], true),
  w('gs1', 8, [20, 20, 10, 20], true),
  w('gs1', 9, [20, 25, 15, 10], true, '2026-12-26'),
  w('gs1', 10, [20, 20, 20, 10], true, '2026-12-26', { onTime: true }),

  // 문제풀이 총론 (50점, 10주차만 70점)
  w('mc', 1, [30, 20], true),
  w('mc', 2, [20, 10, 20], true),
  w('mc', 3, [10, 10, 20, 10], true),
  w('mc', 4, [15, 35], true),
  w('mc', 5, [30, 20], true),
  w('mc', 6, [20, 10, 20], true),
  w('mc', 7, [30, 20], true),
  w('mc', 8, [10, 10, 30], true, '2026-12-26'),
  w('mc', 9, [40, 10], true, '2026-12-26'),
  w('mc', 10, [30, 20, 20], true, '2026-12-30', { onTime: true }),
];
