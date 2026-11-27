# Danyeo 공용 여행 데이터 설정

공식 사이트는 Firestore의 공용 여행 데이터를 읽어요. 방문자는 로그인 없이 최신 여행을 볼 수 있고, 관리자는 다녀 화면에서 비밀번호만 입력해 수정할 수 있어요. Firebase는 설정에 저장한 관리자 이메일과 입력한 비밀번호로 계정을 확인해요. 사이트 주소를 방문하는 누구나 여행 정보를 볼 수 있으므로 공개해도 되는 데이터만 올려요.

## Firebase 설정

Firebase 프로젝트와 이미 만든 Firestore 데이터베이스는 그대로 사용해요.

1. Firebase Console에서 **Authentication → 로그인 방법**으로 이동해요.
2. **이메일/비밀번호** 제공업체를 사용 설정해요. 이 앱에는 회원가입 기능이 없어요.
3. **Authentication → 사용자**에서 관리자 이메일과 강한 비밀번호로 사용자 한 명을 추가해요. 비밀번호는 웹사이트 코드나 GitHub에 넣지 않아요.
4. `assets/firebase-config.js`의 `adminEmail`과 `firebase/firestore.rules`의 관리자 이메일을 같은 계정으로 맞춰요.
5. Firebase Console의 **Firestore Database → 규칙**에 이 폴더의 `firestore.rules`를 게시해요. 이 규칙은 공용 여행 읽기는 허용하고, 데이터 변경은 해당 관리자 계정으로만 허용해요.
6. `.nojekyll`, `index.html`, `service-worker.js`, `assets/`, `firebase/`를 GitHub Pages 저장소 루트에 올려 배포해요.
7. 배포된 공식 사이트에서 **설정 → 공용 여행 데이터 → 관리자 로그인**을 눌러 비밀번호만 입력해요. 로그인 후 설정의 **백업에서 복원**에서 일본 여행 JSON을 불러오면 Firestore의 공용 원본에 저장돼요.
8. 이메일·비밀번호 로그인을 확인한 다음, 사용하지 않을 Google 로그인 제공업체는 Firebase Authentication에서 사용 중지해요.

로그인된 관리자 계정은 여러 기기에서 같은 원본을 수정할 수 있어요. 일반 방문자는 로그인 없이 공식 사이트를 열어 최신 데이터를 볼 수 있어요. 저장된 변경은 실시간으로 화면에 반영돼요.

## 보안 및 데이터

- Firebase 웹 앱 설정은 브라우저에서 사용하는 공개 설정이에요. 서비스 계정 키, 관리자 비밀번호, 백업 JSON은 GitHub에 올리지 않아요.
- 관리자 계정은 Firebase Console에서 한 번 만들어요. 다녀 화면에서는 이메일을 다시 입력하지 않고 비밀번호만 입력해요.
- Firestore 규칙에 관리자 이메일을 명시해야 해요. 이메일이 다르면 관리자 로그인과 저장이 거부돼요.
- `danyeoPublished/current` 데이터는 비로그인 방문자에게 공개돼요. 공개되면 안 되는 예약번호, 개인 연락처, 비공개 메모 등은 업로드 전에 제거해요.
- 기존 로컬 여행 데이터와 백업 형식은 유지돼요. 관리자 로그인 후 백업을 복원해 공용 데이터로 옮겨요.
- 오프라인에서는 관리자의 기기에 먼저 저장하고, 다시 연결되면 동기화해요. 방문자 화면은 최신 공개 데이터 연결이 필요해요.

[Firebase 이메일·비밀번호 인증](https://firebase.google.com/docs/auth/web/password-auth) · [Firestore 보안 규칙](https://firebase.google.com/docs/firestore/security/rules-conditions)
