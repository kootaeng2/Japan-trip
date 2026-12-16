# 겨울 일본 3박4일 수첩

## 로컬 확인
`python -m http.server 8000` → http://localhost:8000 (파일을 더블클릭해서 열면 동작하지 않습니다)

## 실시간 공유 켜기
1. Firebase 콘솔에서 프로젝트를 만들고 Firestore Database를 생성합니다(프로덕션 모드).
2. Firestore → 규칙에 `firestore.rules` 내용을 붙여 넣고 게시합니다.
3. 프로젝트 설정에서 웹 앱을 추가하고 설정 객체를 `config.js`의 `firebaseConfig`에 넣습니다.

켜기 전에 이 기기에 입력한 값은 자동으로 옮겨지지 않으므로, 켠 뒤에 입력을 시작하세요.

## 배포
GitHub `kootaeng2/japan-trip`에 올리고 Settings → Pages → `main` 브랜치 루트를 선택합니다.
휴대폰에서는 `#` 뒤까지 포함한 전체 주소를 공유합니다.
