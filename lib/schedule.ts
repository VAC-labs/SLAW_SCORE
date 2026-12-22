import { KINDS, type Kind, type Setting } from './core.ts';

// 주차별 공개 일정. 매주 이 파일만 고쳐 푸시하면 약 1분 뒤 사이트에 반영된다.
// - 새 주차: 과정의 마지막 줄 아래에 한 줄 추가
// - score: true 면 성적 공개, false 면 "채점 중"
// - open: 공개할 자료. ALL 은 전부. 일부만 열 때는 ['문제', '배포자료'] 처럼 적는다
//   (문제, 배포자료, 문제해설 및 배점표, 예시답안, 채점평, 최고답안, 보충자료)
const ALL = KINDS;
const w = (course: Setting['course'], week: number, points: number[], score: boolean, open: readonly Kind[]): Setting => ({ course, week, points, score, open });

export const SCHEDULE: Setting[] = [
  // GS 1기 (70점)
  w('gs1', 1, [15, 10, 10, 20, 15], true, ALL),
  w('gs1', 2, [20, 20, 10, 20], true, ALL),
  w('gs1', 3, [30, 30, 10], true, ALL),
  w('gs1', 4, [10, 10, 20, 30], true, ALL),
  w('gs1', 5, [20, 20, 20, 10], true, ALL),
  w('gs1', 6, [20, 15, 15, 20], true, ALL),
  w('gs1', 7, [20, 15, 20, 15], true, ALL),
  w('gs1', 8, [20, 20, 10, 20], true, ALL),
  w('gs1', 9, [20, 25, 15, 10], true, ALL),
  w('gs1', 10, [20, 20, 20, 10], false, ['문제']),

  // 문제풀이 총론 (50점)
  w('mc', 1, [30, 20], true, ALL),
  w('mc', 2, [20, 10, 20], true, ALL),
  w('mc', 3, [10, 10, 20, 10], true, ALL),
  w('mc', 4, [15, 35], true, ALL),
  w('mc', 5, [30, 20], true, ALL),
  w('mc', 6, [20, 10, 20], true, ALL),
  w('mc', 7, [30, 20], true, ALL),
  w('mc', 8, [10, 10, 30], true, ALL),
  w('mc', 9, [40, 10], false, ['문제']),
];
