export interface DemoAccountPreset {
  id: "admin" | "buyer" | "pending";
  roleTitle: string;
  badgeText: string;
  badgeClass: string;
  email: string;
  password: string;
  description: string;
  companyName: string;
  businessNumber?: string;
  representative?: string;
  role: "SUPER_ADMIN" | "BUYER";
  status: "APPROVED" | "PENDING";
  gradeCode: "VIP" | "BASIC";
  creditLimit?: number;
  creditTermDays?: number;
}

export const DEMO_ACCOUNTS: DemoAccountPreset[] = [
  {
    id: "admin",
    roleTitle: "최고관리자",
    badgeText: "관리자 콘솔",
    badgeClass: "badge st-INFO",
    email: "admin@b2b.demo",
    password: "admin1234!",
    description: "전체 회원·주문·견적 관리 및 시스템 설정 접근",
    companyName: "시스템 본사",
    representative: "관리자",
    role: "SUPER_ADMIN",
    status: "APPROVED",
    gradeCode: "VIP",
  },
  {
    id: "buyer",
    roleTitle: "승인 거래처",
    badgeText: "VIP 거래처",
    badgeClass: "badge st-APPROVED",
    email: "buyer@b2b.demo",
    password: "buyer1234!",
    description: "(주)데모상사 · 단가 열람, 견적 요청, 발주 및 후불 결제",
    companyName: "(주)데모상사",
    businessNumber: "123-45-67890",
    representative: "홍길동",
    role: "BUYER",
    status: "APPROVED",
    gradeCode: "VIP",
    creditLimit: 50_000_000,
    creditTermDays: 30,
  },
  {
    id: "pending",
    roleTitle: "승인 대기",
    badgeText: "승인 대기",
    badgeClass: "badge st-PENDING",
    email: "pending@b2b.demo",
    password: "buyer1234!",
    description: "(주)신규테크 · 폐쇄몰 단가 마스킹 및 미승인 상태 체험",
    companyName: "(주)신규테크",
    businessNumber: "987-65-43210",
    representative: "이대표",
    role: "BUYER",
    status: "PENDING",
    gradeCode: "BASIC",
    creditLimit: 0,
    creditTermDays: 0,
  },
];
