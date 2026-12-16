# Dateflow — Experimental Calendar Design Generator

날짜와 요일이라는 정형 데이터를 소재로 실험적인 타이포그래피 달력 그래픽을 생성하고,
Illustrator · InDesign · Photoshop에서 후가공할 수 있는 **벡터 소스**로 추출하는 웹 도구입니다.
서버·백엔드 없이 브라우저 안에서만 동작합니다. 폰트와 작업 데이터는 외부로 전송되지 않습니다.

## GitHub Pages 배포

1. 이 폴더의 내용 전체(`index.html`, `css/`, `js/`, `fonts/`, `vendor/`)를 저장소에 올립니다.
   기존 사이트처럼 `things/` 아래에 두려면 `things/dateflow/` 폴더째로 올리면 됩니다
   (예: `https://<아이디>.github.io/things/dateflow/`).
2. 저장소 Settings → Pages에서 브랜치를 지정합니다. 빌드 과정은 필요 없습니다.
3. 모든 스크립트가 일반 `<script>`이므로 로컬에서 `index.html`을 더블클릭해도 실행됩니다.

## 구조 (모듈)

| 파일 | 역할 |
|---|---|
| `js/calendar.js` | 날짜 데이터 생성 — 월간 / 연간 / 기간 / 커스텀, 윤년, ISO·월내·연간 주차, 공휴일 |
| `js/notation.js` | 문자 표기 · 치환 — 요일 26종, 날짜 13종, 월 17종, 연도 · 주차 프리셋, 접두 · 접미 · 서식 |
| `js/layouts.js` | 레이아웃 알고리즘 30종 (레지스트리 — `DF.Layouts.register()`로 추가) |
| `js/effects.js` | 효과 스택 — 속성 효과 · 필드 왜곡 · 글리프 윤곽선 변형 (`DF.Effects.register()`) |
| `js/font-parser.js` | 자체 폰트 파서 — TTF · OTF(CFF/CID) · WOFF · TTC, 가변 폰트 gvar, GPOS 커닝 |
| `js/fonts.js` | 폰트 등록 · 업로드 · IndexedDB 보관 · 텍스트 셰이핑 |
| `js/render.js` | 씬 계산과 글리프 벡터 변형, SVG 렌더링 |
| `js/aux.js` | 보조 그래픽 (자유 도형 + 날짜 위치에 연동되는 그래픽) |
| `js/editor.js` | 캔버스 · 개별 오브젝트 편집 |
| `js/explore.js` · `js/explore-ui.js` | Explore 시안 생성 · Variations (Graphic Breeding) |
| `js/presets.js` | 기본 프리셋 19종 + 사용자 프리셋 |
| `js/export.js` | SVG(윤곽선/텍스트) · PNG · JPG · 벡터 PDF · JSON · ZIP |
| `js/state.js` | 문서 모델, 실행 취소/다시 실행, 자동 저장 |

실제 날짜 데이터(`calendar.js`), 출력 문자(`notation.js`), 위치(`layouts.js` + `effects.js` + 개별 수정값)는
서로 분리되어 있으며, 개별 수정값은 오브젝트 ID(예: `d:2027-03-01`)에 저장되므로 레이아웃을 바꿔도 유지됩니다.

## 내장 폰트

Inter, Inter Black, Inter Display Thin, Archivo Black, Anton, Roboto Variable(wght·wdth),
Latin Modern Roman, Crimson Text Italic, Anonymous Pro, Noto Sans KR(한글 2,350자 + CJK 일부 서브셋).
모두 SIL OFL 또는 GUST Font License로 재배포 가능한 폰트이며, 달력에 필요한 문자만 남긴 서브셋입니다.
서브셋에 없는 글자는 Noto Sans KR로 자동 대체되며, 그 외 문자가 필요하면 원하는 폰트를 업로드하세요.

## 기술적 제약

- **WOFF2**: 브라우저 텍스트로만 표시됩니다. 윤곽선 추출 · 글리프 왜곡 · PDF 출력이 되지 않으므로 TTF/OTF/WOFF를 권장합니다.
- **CFF2 가변 폰트(OTF 가변)**: 윤곽선 변환 미지원. TrueType 가변 폰트(gvar)는 축 값이 실제 윤곽선에 반영됩니다.
- **복합 문자 셰이핑**: 합자 · 아랍어 · 인도계 문자 등 GSUB 기반 셰이핑은 하지 않습니다(쌍 커닝은 적용). 한글 완성형 · 라틴 · 키릴 · 한자는 문제없습니다.
- **PDF**: RGB 벡터입니다. CMYK 변환과 혼합 모드(Multiply 등)는 Illustrator/InDesign에서 처리하세요. 업로드한 SVG 그래픽은 PDF에서 단색 패스로 단순화됩니다.
- **편집 가능한 텍스트 SVG**: 글리프 왜곡이나 윤곽선 필드 왜곡이 적용된 문자는 자동으로 윤곽선으로 저장됩니다.
- **메쉬 왜곡**: 시드 기반의 절차적 메쉬입니다(노드를 손으로 끄는 편집은 아직 없음).
- 자동 저장(localStorage)과 사용자 폰트(IndexedDB)는 같은 브라우저 · 같은 주소에서만 복원됩니다. 다른 기기로 옮기려면 「파일 → 프로젝트 저장 — 사용자 폰트 포함」을 쓰세요.
