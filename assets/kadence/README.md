# Kadence Blocks 공개 화면 파일

이 폴더의 CSS·JS는 [Kadence Blocks](https://wordpress.org/plugins/kadence-blocks/) 3.7.10(GPL-2.0+, Kadence WP)의 공개 화면용 파일을 그대로 가져온 것입니다.
워플 패턴을 Kadence Blocks 없이 그릴 때 원래와 똑같은 모양·동작이 나오도록 씁니다.

- `css/*.css` — `dist/style-blocks-*.css` (블록 종류별), `base.css`는 Kadence가 페이지에 넣는 공통 변수·고급 제목 기본 스타일(색 팔레트 제외)
- `js/*.js` — `includes/assets/js/` 의 아코디언·더보기·목차·타이핑 글자·툴팁 스크립트

`includes/class-wpl-toc.php`도 Kadence Blocks의 목차 그리기 코드를 옮겨 온 것입니다.

원본에서 바꾼 곳(패턴이 어느 테마에서든 Kadence 테마에서와 같게 나오도록, `assets/css/theme-base.css` 참고):
- `css/tableofcontents.css` — Kadence 테마가 아닐 때만 걸리는 `.entry-content:not(.single-content) .kb-table-of-content-nav{margin-bottom:30px}`를 뺐다.
- `css/image.css`의 `.single-content .wp-block-kadence-image .alignleft/.alignright` 여백은 `theme-base.css`에서 패턴 안 규칙으로 다시 준다.
