# 고객센터 UI 및 아코디언 컴포넌트 고도화 (B2B SaaS 표준화)

## 1. 개요 및 목적
기존의 브라우저 기본 `<details>` 태그 및 테이블 셀 내부 배치로 인해 시각적 완성도와 사용성이 떨어졌던 고객센터([`/support`](file:///Users/choi/projects/workspace/myside/wishket/b2b-demo/app/support/page.tsx)) 화면을 B2B 엔터프라이즈 SaaS 표준에 부합하는 **전용 인터랙티브 아코디언 컴포넌트**로 전면 리디자인하였습니다.

## 2. 주요 개선 사항

### 2.1 고객센터 운영 안내 배너 (`.support-banner`)
- 상단에 운영 시간(평일 09:00 ~ 18:00) 및 응대 가이드 배치.
- SLA 24시간 이내 응답 및 전담 매니저 배정 뱃지를 통해 거래처 신뢰도 강화.

### 2.2 고품질 인터랙티브 아코디언 (`.support-accordion`, `.support-accordion-item`)
1. **브라우저 기본 삼각형 마커 제거 및 전용 쉐브론 탑재 (`.accordion-chevron`)**:
   - `summary::-webkit-details-marker`, `summary::marker` 숨김 처리.
   - 열림 상태(`details[open]`) 시 부드럽게 180° 회전 애니메이션(`transform: rotate(180deg)`).
2. **공지사항 (Notice)**:
   - 고정 공지는 코발트 블루 악센트 좌측 보더(`border-left: 3px solid var(--accent)`) 및 전용 뱃지(`[고정 공지]`) 부각.
   - 공지 제목, 등록일자(KST), 본문 영역의 타이포그래피 정돈.
3. **자주 묻는 질문 (FAQ)**:
   - 카테고리 칩(`[주문/결제]`, `[회원승인]`, `[단가/견적]` 등) 및 질문 식별자(`Q.`) 강조.
   - 답변 영역에 산뜻한 `A.` 녹색 엠블럼 및 배경 박스(`.faq-answer-box`) 적용.
4. **1:1 거래처 지원 (1:1 Inquiry)**:
   - 상태 뱃지(`접수`, `답변완료`, `종료`) 및 등록일자 병기.
   - 아코디언 내부를 '문의 내용'과 '운영팀 공식 답변' 카드로 명확히 구획.
   - 미답변 건의 경우 처리 진행 중 안내 뱃지 표기.

## 3. 검증 결과
- `tests/support-accordion.test.tsx` (3건 신규 작성 및 통과)
- `tests/support-tabs.test.tsx` (16건 기존 회귀 테스트 통과)
- 전체 32개 파일 226개 테스트 케이스 100% Pass
- Next.js 15 Turbopack 프로덕션 빌드 성공
