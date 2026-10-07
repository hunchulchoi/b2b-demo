# 메인 히어로 3D 이미지

## 변경

사용자 요청: “메인 히어로에 이미지 하나 쌈빡하게 넣어줘”.

기존 코발트·아이보리 브랜드에 맞춘 3D 스튜디오 이미지를 built-in `image_gen`으로 생성했다. 코발트 박스, 브러시드 스테인리스 볼트·너트, 케이블, 추상 견적 패널로 산업자재 주문·견적 업무를 표현한다. 이미지에는 텍스트·가격·실제 거래 수치가 없다.

- 배포 자산: `public/images/hero-procurement.webp` (1536×1024, 89,922 bytes, WebP quality 84).
- 원본: `/Users/choi/.codex/generated_images/01a11530-b258-7490-abe6-a11a80277a9c/exec-8c21a695-e370-4a2a-ba6e-eb9628306ece.png`. 원본은 유지하고 WebP를 저장소에 복사했다.
- 히어로 오른쪽 이미지와 하단의 짧은 거래 흐름 요약을 한 영역으로 구성한다. 960px 이하에서는 본문 아래 한 열로 배치한다. 거래 흐름 요약은 767px 이하에서 세로 목록으로 전환한다.
- 이미지에 `width`·`height`·`aspect-ratio`를 지정해 로딩 시 높이를 예약한다. 첫 화면 이미지이므로 `fetchPriority="high"`를 사용한다.
- 장식 이미지의 `alt`는 빈 문자열이다. 서비스와 업무 단계는 실제 HTML 텍스트로 제공하고 기존 CTA·PG 지원 범위 안내·하단 프로세스는 유지한다.
- 외부 이미지/CDN 요청은 없다.

## 최종 생성 프롬프트

```text
Use case: stylized-concept. Asset type: premium Korean B2B industrial purchasing website hero illustration, landscape 3:2 composition. Create a sophisticated, art-directed 3D still life illustrating industrial goods connected to digital quotation and ordering: one sculptural cobalt-blue shipping carton with open folded flaps, polished stainless steel hex bolts and nut, a graceful dark cable coil, and a thin upright frosted-glass quotation panel with just abstract cobalt line rows and a checkmark, no legible text or numbers. Arrange as a single beautifully balanced physical installation, no separate cards or diagram nodes. Warm ivory seamless studio backdrop #F6F5F0, cobalt #2457E6 accents, brushed aluminum and pale stone materials, soft directional daylight from upper left, realistic delicate contact shadows. Refined editorial product photography meets tactile 3D sculpture, crisp geometry, premium materials, visually bold but calm and purposeful. All objects fully in frame with generous outer margin, main composition centered, low three-quarter camera perspective, wide landscape crop. No people, no logos, no words, no currency, no watermarks, no neon, no purple gradients, no generic floating dashboard collage. Output a high-quality image usable directly in a hero panel.
```

## TDD 및 검증

- 이미지 배치/우선 로드와 실제 WebP/크기/300KB 이하 테스트 2건 실패 확인 후 구현.
- 모바일 가독성 테스트 실패 확인 후 세로 요약 적용. 히어로·기존 디자인·홈 업무 흐름·범위 안내 관련 17건 통과.
- `tests/hero-image.test.tsx`에 자산 검증과 마크업 검증을 둔다.
- Codex 개발 파트너가 `scripts/check-hero-image.mjs` 반응형 검증 스크립트를 분담한다.
- 전체 48개 파일 / 320개 테스트 통과, `npx tsc --noEmit` 및 프로덕션 빌드 통과.
- 전용 Chrome에서 320/360/768/1440px 이미지 로딩·치수·우선순위·CTA·거래 요약·반응형 배치·페이지 넘침 없음 확인. 모바일은 요약 1열 추가 검증. 360px·1440px 화면 직접 검수.
- `codex exec`, `agent -p`, `agy -p` 3개 CLI 검수 후 모바일 가독성과 속성 순서에 의존하던 테스트 개선. 최종 코드 재검수에서 신규 실제 버그 없음. 리뷰는 제공 코드 범위이며 공고 전체 기능의 신규 구현/검증을 뜻하지 않는다.
- 기존 B2B 거래 기능, CTA, PG/CSV 범위 안내 유지 확인.
- Plane #39: 메인 히어로 3D 이미지 적용.

운영 배포는 이 변경에 포함하지 않는다. 로컬 미리보기에서 먼저 확인한다.
