# Danyeo의 Firebase 연결

앱 파일은 기존 GitHub Pages 주소에서 계속 사용해요. Firebase 웹 앱을 설정한 뒤 Google 계정으로 로그인하면 같은 계정에서 일정을 동기화할 수 있어요.

1. Firebase Console에서 프로젝트를 열고 웹 앱을 등록해요.
2. Authentication에서 Google 로그인을 사용 설정해요. **Settings → Authorized domains**에 GitHub Pages 호스트 `henieday.github.io`를 추가해요.
3. Firestore Database를 만들고 **Rules**에 이 폴더의 `firestore.rules`를 반영해요. 여러 앱에서 공유하는 프로젝트라면 기존 앱의 규칙과 병합해요.
4. Firebase의 웹 앱 설정 객체를 `assets/firebase-config.js`의 `null` 자리에 붙여 넣고, GitHub에 커밋해요. 웹 앱 구성만 사용해요.
5. Danyeo의 **설정 → 클라우드 동기화 → Google로 로그인**을 눌러요. 기존 브라우저 여행은 **이 브라우저의 여행 가져오기**를 눌러 계정으로 옮겨요.
6. **일정 → 공유·내보내기**에서 보기 전용 링크를 만들어요. 주소를 가진 사람은 로그인 없이 공유한 일정만 볼 수 있어요. **공유 끄기**로 링크를 닫을 수 있어요.

Firebase를 이미 연결한 뒤 앱을 업데이트할 때는 기존 `assets/firebase-config.js`를 계속 사용해요. 연결 전에는 각 브라우저에서 저장하고, PDF와 PNG를 사용할 수 있어요. 프로젝트 설정을 바꾸지 않은 기존 사용자의 여행과 백업 형식은 이어져요.

오프라인 변경은 이 기기에서 먼저 저장해요. 인터넷에 다시 연결되면 동기화를 시도해요. 서로 다른 여행이나 항목에서 수정한 내용은 자동으로 합쳐져요. 같은 항목의 변경이 겹치면 **설정 → 클라우드 동기화 → 겹치는 항목 확인**에서 남길 내용을 고를 수 있어요.

[Firebase 웹 앱 설정](https://firebase.google.com/docs/web/setup) · [Google 로그인](https://firebase.google.com/docs/auth/web/google-signin) · [Firestore 규칙](https://firebase.google.com/docs/firestore/security/rules-conditions)
