# 감정평가이론 수강생 페이지

38회 대비 감정평가이론(오성범 평가사) 성적조회와 수업자료 다운로드 사이트. Next.js 15, Vercel 서울 리전.

**이 저장소에는 학생 정보, 시트 주소, 비밀번호를 올리지 않는다.** 모두 구글시트와 Vercel 환경변수에만 둔다.

## 화면
- 로그인: 모두가 함께 쓰는 비밀번호 6자리 하나
- 성적조회: 과정, 주차별 전체 성적표(성적표 양식과 같은 점수집계, 명단, 석차)와 수업자료
- 인사이트: 아이디 또는 고유번호로 찾는 강의별 성적 추이

## 데이터
| 내용 | 위치 |
|---|---|
| 점수 | 첨삭현황 구글시트의 `GS 1-N`, `문총N`, `GS 2-N`, `GS 3-N` 시트. 총점이 0보다 큰 행만 사용 |
| 공개 여부, 배점 | `lib/schedule.ts` |
| 수업자료 | OneDrive `{ONEDRIVE_ROOT}/{과정}` 폴더의 `[과정] N주차(종류).pdf` |

- 매주 공개: `lib/schedule.ts`에서 해당 주차 줄만 고쳐 main에 푸시하면 자동 배포된다.
- 시트는 1분, 자료 목록은 5분 동안 캐시한다.

## 환경변수
| 이름 | 값 |
|---|---|
| `SITE_PASSWORD` | 로그인 번호. 숫자 6자리. 바꾸면 재배포가 필요하고 기존 로그인은 풀린다 |
| `SESSION_SECRET` | 32자 이상 무작위 문자열 |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | 구글 서비스 계정 키 JSON 전체. 첨삭현황 시트를 이 계정에 뷰어로 공유 |
| `SCORE_SHEET_ID` | 첨삭현황 구글시트 주소의 `/d/`와 `/edit` 사이 문자열 |
| `MS_CLIENT_ID`, `MS_CLIENT_SECRET` | Microsoft Entra 앱 등록 값. 리디렉션 URI는 `https://{사이트}/api/onedrive/callback` |
| `ONEDRIVE_DRIVE_ID`, `ONEDRIVE_ROOT` | 드라이브 ID, 과정 폴더들의 상위 경로 |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Vercel Storage에서 Upstash Redis를 연결하면 자동 등록. OneDrive 연결 정보 보관용 |

배포 뒤 `/api/onedrive/connect`를 한 번 열어 OneDrive 주인 계정으로 로그인한다. 다른 계정으로는 연결되지 않는다.

## 보안
- 로그인 시도 횟수 제한은 두지 않는다(2026-12-22 결정)
- 세션은 서명된 쿠키로 12시간. 로그인하면 모든 과정을 볼 수 있다
- 자료는 서버가 공개 여부를 확인한 뒤 전달하고, 파일명의 학생 고유번호는 지운다

## 개발
`npm install`, `npm run dev`, `npm test`
