import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { faqs, inquiries, members, notices } from "@/db/schema";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { NET_TERMS_SCOPE_NOTICE } from "@/lib/commerce-scope";
import { answerInquiry, createInquiry } from "@/lib/services/support";

// 고객센터 데모 데이터 — scripts/seed.ts에서 멱등 시드

// 이 두 기본 본문만 교체한다. 운영자가 편집한 내용은 유지한다.
const LEGACY_NET_TERMS_NOTICE = {
  title: "후불 결제(여신) 거래 조건 변경 안내",
  body: "11/1부터 후불 결제 거래처의 여신 한도 및 결제 기한이 거래 등급별로 재조정됩니다. 변경 내용은 마이페이지 > 거래 정보에서 확인하실 수 있습니다.",
};
const LEGACY_NET_TERMS_FAQ = {
  question: "후불 결제(외상) 조건은 어떻게 되나요?",
  answer: "거래 등급별 여신 한도와 결제 기한(예: 월마감 익월 30일)이 적용됩니다. 신규 거래처는 첫 3회 선결제 후 심사를 거쳐 후불 전환됩니다.",
};

export const SUPPORT_NOTICES: { title: string; body: string; isPinned?: boolean }[] = [
  {
    title: "추석 연휴 배송 일정 안내",
    body: "추석 연휴 기간(10/5~10/9)에는 택배 발송이 중단됩니다. 10/2(목) 15:00 이전 결제 완료 건까지 연휴 전 출고되며, 이후 주문은 10/10(금)부터 순차 발송됩니다.",
    isPinned: true,
  },
  {
    title: "10월 세금계산서 발행 마감 안내",
    body: "10월분 세금계산서는 11/10(월)까지 일괄 발행됩니다. 발행 정보(사업자등록증, 담당자 이메일) 변경이 필요한 거래처는 10/31(금)까지 1:1 문의로 접수해 주세요.",
    isPinned: true,
  },
  {
    title: LEGACY_NET_TERMS_NOTICE.title,
    body: NET_TERMS_SCOPE_NOTICE,
  },
  {
    title: "신규 카테고리 '안전용품' 오픈",
    body: "안전화, 보호구, 소화 설비 등 산업 안전용품 카테고리가 추가되었습니다. 오픈 기념으로 11월 한 달간 해당 카테고리 견적 요청 시 단가 3% 추가 할인이 적용됩니다.",
  },
];

export const SUPPORT_FAQS: { category: string; question: string; answer: string }[] = [
  {
    category: "회원",
    question: "회원가입 후 거래처 승인까지 얼마나 걸리나요?",
    answer: "사업자등록증 등 서류 검토 후 영업일 기준 1~2일 내 승인됩니다. 승인 전에는 폐쇄몰 정책에 따라 단가가 비공개됩니다.",
  },
  {
    category: "결제",
    question: "세금계산서는 언제 발행되나요?",
    answer: "배송 완료 기준 익월 10일까지 일괄 발행됩니다. 발행 내역은 주문내역 > 주문 상세에서 확인할 수 있습니다.",
  },
  {
    category: "결제",
    question: LEGACY_NET_TERMS_FAQ.question,
    answer: NET_TERMS_SCOPE_NOTICE,
  },
  {
    category: "주문",
    question: "MOQ(최소 주문 수량)와 주문 배수는 무엇인가요?",
    answer: "MOQ는 상품별 최소 발주 수량, 주문 배수는 MOQ 이후 증가 가능한 수량 단위입니다. 장바구니에서 자동으로 검증되며 조건 미달 시 주문이 차단됩니다.",
  },
  {
    category: "견적",
    question: "견적서 유효기간과 주문 전환 방법이 궁금합니다.",
    answer: "발행된 견적서는 14일간 유효하며, 견적 상세에서 '주문 전환' 버튼으로 그대로 발주할 수 있습니다. 전환 시 견적 단가가 그대로 적용됩니다.",
  },
  {
    category: "배송",
    question: "배송비와 무료배송 기준을 알려주세요.",
    answer: "기본 배송비 3,000원이며 주문 금액 10만원 이상 시 무료배송입니다. 파렛트 단위 화물 배송은 지역·수량에 따라 별도 협의됩니다.",
  },
  {
    category: "반품",
    question: "불량품 반품과 환불 절차는 어떻게 되나요?",
    answer: "배송완료 후 7일 이내 주문 상세에서 반품을 요청할 수 있습니다. 불량 확인 후 수거 진행되며, 환불은 수거 완료 후 영업일 3일 내 처리됩니다.",
  },
];

export const SUPPORT_INQUIRIES: {
  title: string;
  body: string;
  status: "OPEN" | "ANSWERED";
  answer?: string;
}[] = [
  {
    title: "골판지 박스 월 5,000장 정기 발주 시 추가 할인 가능한가요?",
    body: "PKG-BOX-M 기준 월 5,000장 정기 발주를 검토 중입니다. 기존 VIP 단가에서 추가 할인 또는 물류비 지원이 가능한지 확인 부탁드립니다.",
    status: "ANSWERED",
    answer:
      "월 3,000장 이상 정기 발주 시 전용 특가(기준가 -7%)가 적용됩니다. 견적 요청서에 '정기발주' 표기해 주시면 특가 견적서를 발행해 드리겠습니다.",
  },
  {
    title: "차단기 20A 2P 재고 입고 일정 문의",
    body: "ELC-BRK-20A 상품이 품절로 표시되는데, 다음 주 수요일까지 200개 납품이 필요합니다. 입고 예정일 확인 부탁드립니다.",
    status: "OPEN",
  },
  {
    title: "지난달 세금계산서 담당자 이메일 변경 요청",
    body: "9월분 세금계산서가 이전 담당자 메일로 발행되었습니다. 신규 담당자 계정으로 재발송 가능한지 문의드립니다.",
    status: "ANSWERED",
    answer:
      "담당자 정보를 신규 계정으로 변경 처리했습니다. 변경분 세금계산서는 오늘 중 재발송되며, 이후 발행분부터 신규 메일로 자동 발송됩니다.",
  },
];

/** 고객센터 데모 데이터 멱등 시드 — 기존 항목은 스킵하되 후불 레거시 본문만 조건부 갱신 */
export async function seedSupportDemo(db: Db) {
  const admin = await db.query.members.findFirst({
    where: eq(members.email, DEMO_ACCOUNTS.find((a) => a.id === "admin")!.email),
  });

  for (const n of SUPPORT_NOTICES) {
    const dup = await db.query.notices.findFirst({ where: eq(notices.title, n.title) });
    if (dup) {
      if (n.title === LEGACY_NET_TERMS_NOTICE.title) {
        const legacyRows = await db.query.notices.findMany({
          where: and(eq(notices.title, n.title), eq(notices.body, LEGACY_NET_TERMS_NOTICE.body)),
        });
        for (const legacy of legacyRows) {
          await db
            .update(notices)
            .set({ body: n.body })
            .where(and(eq(notices.id, legacy.id), eq(notices.body, LEGACY_NET_TERMS_NOTICE.body)));
        }
      }
      continue;
    }
    await db.insert(notices).values({ ...n, createdBy: admin?.id ?? null });
  }

  for (const [i, f] of SUPPORT_FAQS.entries()) {
    const dup = await db.query.faqs.findFirst({ where: eq(faqs.question, f.question) });
    if (dup) {
      if (f.question === LEGACY_NET_TERMS_FAQ.question) {
        const legacyRows = await db.query.faqs.findMany({
          where: and(eq(faqs.question, f.question), eq(faqs.answer, LEGACY_NET_TERMS_FAQ.answer)),
        });
        for (const legacy of legacyRows) {
          await db
            .update(faqs)
            .set({ answer: f.answer })
            .where(and(eq(faqs.id, legacy.id), eq(faqs.answer, LEGACY_NET_TERMS_FAQ.answer)));
        }
      }
      continue;
    }
    await db.insert(faqs).values({ ...f, sortOrder: i });
  }

  const buyer = DEMO_ACCOUNTS.find((a) => a.id === "buyer")!;
  const buyerMember = await db.query.members.findFirst({
    where: eq(members.email, buyer.email),
  });
  if (!buyerMember?.accountId) return; // 바이어 계정 미시드 시 문의만 생략

  for (const q of SUPPORT_INQUIRIES) {
    const dup = await db.query.inquiries.findFirst({
      where: and(eq(inquiries.memberId, buyerMember.id), eq(inquiries.title, q.title)),
    });
    if (dup) {
      // 답변 저장 전 중단된 시드 복구 — OPEN 상태로 남은 ANSWERED 데모를 다시 답변 처리
      if (q.status === "ANSWERED" && q.answer && dup.status === "OPEN") {
        await db
          .update(inquiries)
          .set({
            status: "ANSWERED",
            answer: q.answer,
            answeredBy: admin?.id ?? null,
            answeredAt: new Date(),
          })
          .where(eq(inquiries.id, dup.id));
      }
      continue;
    }
    const created = await createInquiry(db, buyerMember.id, buyerMember.accountId, {
      title: q.title,
      body: q.body,
    });
    if (q.status === "ANSWERED" && q.answer) {
      if (admin) await answerInquiry(db, created.id, admin.id, q.answer);
      else
        await db
          .update(inquiries)
          .set({ status: "ANSWERED", answer: q.answer, answeredAt: new Date() })
          .where(eq(inquiries.id, created.id));
    }
  }
}
