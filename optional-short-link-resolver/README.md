# 단축 링크 해석 서버 (선택, 배포하지 않음)
GitHub Pages 브라우저에서는 Google 단축 URL의 교차 출처 리디렉션 주소를 읽는 것이 보장되지 않습니다. 이 파일은 별도 Cloudflare Workers에 배포할 수 있는 최소 리디렉션 해석기입니다. Google HTML을 크롤링하지 않고 Google 단축 URL의 HTTP Location만 읽습니다. 지도 API 키는 받지 않습니다.

배포는 사용자 승인 후에만 수행합니다. Worker에 `worker.mjs`를 배포하고 공개 HTTPS 엔드포인트를 다녀 설정 → Google Places → 단축 링크 자동 해석에 입력하면 됩니다. 별도 Cloudflare 계정/서비스가 필요할 수 있으며 무료 사용량 및 운영 조건을 확인해야 합니다. 공개 엔드포인트이므로 요청 제한/WAF를 설정하는 것을 권장합니다. Origin 제한은 브라우저 제한이지 인증이 아닙니다. 외부 호스트로 리디렉션을 따라가지 않으며 Google 지도 URL만 반환합니다. Google이 HTML/앱 전용 링크 또는 식별할 수 없는 URL을 반환하면 지도에서 직접 열기 또는 지점 검색으로 대체합니다. 운영 서버 배포와 Google 실제 리디렉션은 미검증입니다. GitHub Pages에 이 폴더를 올리는 것만으로 서버가 작동하지 않습니다.
