# 일본 여행 일정 공유 사이트

요구사항 원문: `japan-trip-prompt.md`

## 확정 사항 (2026-12-17)
- 2인, 1인 예산 60만 원은 항공+숙박만 (식비·교통·입장료는 별도), 3박4일, 취향: 활동적인 "도파민" 여행
- 가격은 지어내지 않는다. 모르면 빈칸(`미정`). 검색해서 넣으면 출처 URL과 확인일을 함께 저장.
- 커밋·푸시는 요청할 때만.

## 구조
- 빌드 없음. `index.html` `style.css` `app.js`(화면) `calc.js`(계산) `store.js`(localStorage/Firestore) `draft.js`(일정 초안) `config.js`(Firebase 설정) `firestore.rules`
- 데이터: `settings`, `city-<id>`, `item-<id>` 문서. Firestore 경로 `/trips/{tripId}/docs/{docId}`
- 일정의 날짜는 `day`(0~3)로 저장, 출발일에서 날짜·요일 계산. 시간대는 시작 시각에서 계산.
- 일정 가격은 일행 전체 금액. 환율은 100엔당 원.
- 디자인: 공항 전광판(어두운 바탕): 플랩 타일 머리글 + 도시 비교 표 + 세로 노선 시간표, 강조 호박색·빨강, Black Han Sans / IBM Plex Sans KR.

## 확인
- `node calc.test.js`
- `python -m http.server 8000` 후 http://localhost:8000
