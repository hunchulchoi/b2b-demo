import {
  pgTable,
  pgEnum,
  uuid,
  text,
  varchar,
  integer,
  bigint,
  boolean,
  timestamp,
  date,
  uniqueIndex,
  index,
  jsonb,
} from "drizzle-orm/pg-core";

// ── Enums ────────────────────────────────────────────────────────────────────

export const memberRole = pgEnum("member_role", [
  "BUYER", // 거래처 구매 담당자
  "SUPER_ADMIN", // 최고관리자
  "OPERATOR", // 일반운영자
  "ACCOUNTANT", // 정산담당자
]);

export const memberStatus = pgEnum("member_status", [
  "PENDING", // 가입 신청 — 관리자 승인 대기
  "APPROVED", // 승인 — 단가 열람·주문 가능
  "REJECTED", // 반려
  "SUSPENDED", // 이용 정지
]);

export const accountStatus = pgEnum("account_status", [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "SUSPENDED",
]);

export const taxType = pgEnum("tax_type", ["TAXABLE", "EXEMPT"]);

export const productStatus = pgEnum("product_status", [
  "ACTIVE",
  "INACTIVE",
  "DISCONTINUED",
]);

export const priceScope = pgEnum("price_scope", ["BASE", "GRADE", "SPECIAL"]);

export const quoteStatus = pgEnum("quote_status", [
  "REQUESTED", // 거래처 견적 요청 접수
  "ISSUED", // 관리자 견적서 발행(확정 견적)
  "CONVERTED", // 주문으로 전환 완료
  "EXPIRED", // 유효기간 경과
  "REJECTED", // 관리자 반려
  "CANCELLED", // 거래처 요청 취소
]);

export const orderStatus = pgEnum("order_status", [
  "CREATED", // 주문 생성(결제수단 선택 전)
  "PAYMENT_PENDING", // 무통장/가상계좌 입금 대기
  "PAID", // 결제 완료
  "PREPARING", // 상품 준비
  "SHIPPED", // 발송 완료(송장 등록)
  "DELIVERED", // 배송 완료
  "CANCELLED", // 취소
  "RETURNED", // 반품 완료
  "REFUNDED", // 환불 완료
]);

export const paymentMethod = pgEnum("payment_method", [
  "BANK_TRANSFER", // 무통장 입금
  "CARD", // 신용카드(PG)
  "VIRTUAL_ACCOUNT", // 가상계좌(PG)
  "NET_TERMS", // 후불/월마감(2차 고도화)
]);

export const paymentStatus = pgEnum("payment_status", [
  "PENDING",
  "PAID",
  "PARTIAL_CANCELLED",
  "CANCELLED",
  "FAILED",
  "REFUNDED",
]);

export const shipmentStatus = pgEnum("shipment_status", [
  "READY",
  "SHIPPED",
  "IN_TRANSIT",
  "DELIVERED",
]);

export const approvalAction = pgEnum("approval_action", [
  "APPROVED",
  "REJECTED",
]);

// ── 거래처(기업) · 회원 ──────────────────────────────────────────────────────

export const memberGrades = pgTable("member_grades", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: varchar("code", { length: 32 }).notNull().unique(), // VIP / GOLD / SILVER …
  name: varchar("name", { length: 64 }).notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 128 }).notNull(), // 기업명
    businessNumber: varchar("business_number", { length: 16 }).notNull().unique(), // 사업자등록번호
    representative: varchar("representative", { length: 64 }).notNull(), // 대표자명
    businessLicenseUrl: text("business_license_url"), // 사업자등록증 첨부
    address: text("address"),
    phone: varchar("phone", { length: 32 }),
    gradeId: uuid("grade_id").references(() => memberGrades.id),
    status: accountStatus("status").notNull().default("PENDING"),
    // RULE-S3: 거래처별 배송비 정책 override (NULL = 기본값 사용)
    shippingFee: integer("shipping_fee"),
    freeShippingThreshold: integer("free_shipping_threshold"),
    // RULE-M5·M3-6: 여신 한도 인터페이스 (후불용, NULL = 미사용)
    creditLimit: bigint("credit_limit", { mode: "number" }),
    creditTermDays: integer("credit_term_days"), // 월마감 결제일 등
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("accounts_status_idx").on(t.status), index("accounts_grade_idx").on(t.gradeId)],
);

export const members = pgTable(
  "members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id").references(() => accounts.id), // NULL = 관리자
    email: varchar("email", { length: 255 }).notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    name: varchar("name", { length: 64 }).notNull(),
    phone: varchar("phone", { length: 32 }),
    role: memberRole("role").notNull().default("BUYER"),
    status: memberStatus("status").notNull().default("PENDING"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("members_account_idx").on(t.accountId), index("members_status_idx").on(t.status)],
);

// 가입 승인/반려 이력 — 누가 언제 어떤 사유로 처리했는지
export const approvalHistories = pgTable("approval_histories", {
  id: uuid("id").primaryKey().defaultRandom(),
  memberId: uuid("member_id").notNull().references(() => members.id),
  action: approvalAction("action").notNull(),
  actorId: uuid("actor_id").references(() => members.id),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ── 상품 · 단가 ──────────────────────────────────────────────────────────────

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  parentId: uuid("parent_id"),
  name: varchar("name", { length: 128 }).notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sku: varchar("sku", { length: 64 }).notNull().unique(),
    name: varchar("name", { length: 255 }).notNull(),
    categoryId: uuid("category_id").references(() => categories.id),
    description: text("description"),
    unit: varchar("unit", { length: 16 }).notNull().default("EA"), // EA/BOX/SET…
    basePrice: integer("base_price").notNull(), // RULE-P7: 정수 KRW, 부가세 별도
    taxType: taxType("tax_type").notNull().default("TAXABLE"), // RULE-V1
    moq: integer("moq").notNull().default(1), // RULE-M1
    orderMultiple: integer("order_multiple").notNull().default(1), // RULE-M2
    stockQty: integer("stock_qty").notNull().default(0),
    status: productStatus("status").notNull().default("ACTIVE"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("products_category_idx").on(t.categoryId),
    index("products_status_idx").on(t.status),
    index("products_name_idx").on(t.name),
  ],
);

// 등급단가 매트릭스: 등급 × 상품
export const gradePrices = pgTable(
  "grade_prices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gradeId: uuid("grade_id").notNull().references(() => memberGrades.id),
    productId: uuid("product_id").notNull().references(() => products.id),
    price: integer("price").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("grade_prices_grade_product_uq").on(t.gradeId, t.productId)],
);

// 특단가: 거래처 × 상품, 유효기간 내 최신 1건 적용 (RULE-P2/P3)
export const specialPrices = pgTable(
  "special_prices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id").notNull().references(() => accounts.id),
    productId: uuid("product_id").notNull().references(() => products.id),
    price: integer("price").notNull(),
    validFrom: timestamp("valid_from", { withTimezone: true }).notNull(),
    validUntil: timestamp("valid_until", { withTimezone: true }).notNull(),
    reason: text("reason"),
    createdBy: uuid("created_by").references(() => members.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("special_prices_lookup_idx").on(t.accountId, t.productId, t.validFrom, t.validUntil),
  ],
);

// RULE-P8: 모든 단가 변경 이력 (before/after·변경자·사유)
export const priceChangeLogs = pgTable(
  "price_change_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scope: priceScope("scope").notNull(),
    productId: uuid("product_id").notNull().references(() => products.id),
    gradeId: uuid("grade_id").references(() => memberGrades.id), // scope=GRADE
    accountId: uuid("account_id").references(() => accounts.id), // scope=SPECIAL
    beforePrice: integer("before_price"),
    afterPrice: integer("after_price").notNull(),
    changedBy: uuid("changed_by").references(() => members.id),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("price_change_logs_product_idx").on(t.productId, t.createdAt)],
);

// ── 장바구니 ─────────────────────────────────────────────────────────────────

export const carts = pgTable(
  "carts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id").notNull().unique().references(() => members.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
);

export const cartItems = pgTable(
  "cart_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cartId: uuid("cart_id").notNull().references(() => carts.id),
    productId: uuid("product_id").notNull().references(() => products.id),
    qty: integer("qty").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("cart_items_cart_product_uq").on(t.cartId, t.productId)],
);

// ── 견적 (RFQ) ───────────────────────────────────────────────────────────────

export const quotes = pgTable(
  "quotes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quoteNo: varchar("quote_no", { length: 32 }).notNull().unique(), // RULE-Q2
    accountId: uuid("account_id").notNull().references(() => accounts.id),
    memberId: uuid("member_id").notNull().references(() => members.id),
    status: quoteStatus("status").notNull().default("REQUESTED"),
    requestNote: text("request_note"), // 거래처 요청 메모
    adminNote: text("admin_note"), // 관리자 메모/반려 사유
    validUntil: date("valid_until"), // RULE-Q1
    shippingFee: integer("shipping_fee"), // RULE-S4: 관리자 수동 입력
    shippingVat: integer("shipping_vat").notNull().default(0), // RULE-V4: 배송비 별도 과세
    shippingFeeReason: text("shipping_fee_reason"),
    supplyTotal: integer("supply_total").notNull().default(0),
    vatTotal: integer("vat_total").notNull().default(0),
    grandTotal: integer("grand_total").notNull().default(0),
    issuedBy: uuid("issued_by").references(() => members.id),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("quotes_account_idx").on(t.accountId, t.status),
    index("quotes_status_idx").on(t.status),
  ],
);

// 견적 라인 — ISSUED 시점 단가 스냅샷 (RULE-P6)
export const quoteItems = pgTable(
  "quote_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quoteId: uuid("quote_id").notNull().references(() => quotes.id),
    productId: uuid("product_id").notNull().references(() => products.id),
    sku: varchar("sku", { length: 64 }).notNull(), // 스냅샷
    productName: varchar("product_name", { length: 255 }).notNull(), // 스냅샷
    unit: varchar("unit", { length: 16 }).notNull(),
    qty: integer("qty").notNull(),
    unitPrice: integer("unit_price").notNull(), // 확정 단가 스냅샷
    taxType: taxType("tax_type").notNull(),
    supplyAmount: integer("supply_amount").notNull(),
    vatAmount: integer("vat_amount").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("quote_items_quote_idx").on(t.quoteId)],
);

// ── 주문 · 불변 스냅샷 ───────────────────────────────────────────────────────

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderNo: varchar("order_no", { length: 32 }).notNull().unique(), // RULE-Q2
    accountId: uuid("account_id").notNull().references(() => accounts.id),
    memberId: uuid("member_id").notNull().references(() => members.id),
    quoteId: uuid("quote_id").references(() => quotes.id), // 견적 전환 주문
    status: orderStatus("status").notNull().default("CREATED"),
    paymentMethod: paymentMethod("payment_method"),
    // RULE-Q4: 멱등키 — 동일 키 재요청 시 신규 생성 없이 기존 주문 반환
    idempotencyKey: varchar("idempotency_key", { length: 128 }),
    supplyTotal: integer("supply_total").notNull().default(0),
    vatTotal: integer("vat_total").notNull().default(0),
    shippingFee: integer("shipping_fee").notNull().default(0),
    shippingVat: integer("shipping_vat").notNull().default(0), // RULE-V4: 배송비 별도 과세
    grandTotal: integer("grand_total").notNull().default(0),
    // RULE-Q3: 무통장 입금 기한 — 생성 후 48시간
    paymentDueAt: timestamp("payment_due_at", { withTimezone: true }),
    // 수령인/배송지 스냅샷
    recipientName: varchar("recipient_name", { length: 64 }),
    recipientPhone: varchar("recipient_phone", { length: 32 }),
    shippingAddress: text("shipping_address"),
    deliveryMemo: text("delivery_memo"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("orders_idempotency_uq").on(t.idempotencyKey),
    index("orders_account_idx").on(t.accountId, t.status),
    index("orders_status_idx").on(t.status),
    index("orders_created_idx").on(t.createdAt),
  ],
);

// 불변 주문 스냅샷 — RULE-P6: 확정 시점 상품정보·단가 복제, 이후 변경 영향 없음
export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id").notNull().references(() => orders.id),
    productId: uuid("product_id").notNull().references(() => products.id),
    sku: varchar("sku", { length: 64 }).notNull(), // 스냅샷
    productName: varchar("product_name", { length: 255 }).notNull(), // 스냅샷
    unit: varchar("unit", { length: 16 }).notNull(), // 스냅샷
    qty: integer("qty").notNull(),
    unitPrice: integer("unit_price").notNull(), // 확정 단가 스냅샷
    taxType: taxType("tax_type").notNull(), // 스냅샷
    supplyAmount: integer("supply_amount").notNull(),
    vatAmount: integer("vat_amount").notNull(),
    moq: integer("moq").notNull(), // 검증 근거 보존용 스냅샷
    orderMultiple: integer("order_multiple").notNull(),
    stockCheckFlag: boolean("stock_check_flag").notNull().default(false), // RULE-M5
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId), index("order_items_product_idx").on(t.productId)],
);

// 주문 상태 전이 이력 — M0-3 상태머신의 감사 로그
export const orderStatusHistories = pgTable(
  "order_status_histories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id").notNull().references(() => orders.id),
    fromStatus: orderStatus("from_status"),
    toStatus: orderStatus("to_status").notNull(),
    actorId: uuid("actor_id").references(() => members.id),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("order_status_histories_order_idx").on(t.orderId, t.createdAt)],
);

export const quoteStatusHistories = pgTable(
  "quote_status_histories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quoteId: uuid("quote_id").notNull().references(() => quotes.id),
    fromStatus: quoteStatus("from_status"),
    toStatus: quoteStatus("to_status").notNull(),
    actorId: uuid("actor_id").references(() => members.id),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("quote_status_histories_quote_idx").on(t.quoteId, t.createdAt)],
);

// ── 결제 · 배송 ──────────────────────────────────────────────────────────────

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id").notNull().references(() => orders.id),
    method: paymentMethod("method").notNull(),
    status: paymentStatus("status").notNull().default("PENDING"),
    amount: integer("amount").notNull(), // 승인/입금 예정 금액
    paidAmount: integer("paid_amount").notNull().default(0), // 부분취소 대비 실결제액
    pgTid: varchar("pg_tid", { length: 128 }), // PG 거래키
    pgPayload: jsonb("pg_payload"), // PG 응답 원본
    depositorName: varchar("depositor_name", { length: 64 }), // 무통장 입금자명
    confirmedBy: uuid("confirmed_by").references(() => members.id), // 수동 입금확인자
    paidAt: timestamp("paid_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("payments_order_idx").on(t.orderId), index("payments_pg_tid_idx").on(t.pgTid)],
);

export const paymentCancels = pgTable("payment_cancels", {
  id: uuid("id").primaryKey().defaultRandom(),
  paymentId: uuid("payment_id").notNull().references(() => payments.id),
  amount: integer("amount").notNull(), // 취소 금액(부분취소 지원)
  reason: text("reason"),
  pgCancelTid: varchar("pg_cancel_tid", { length: 128 }),
  cancelledBy: uuid("cancelled_by").references(() => members.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const shipments = pgTable(
  "shipments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id").notNull().references(() => orders.id),
    courier: varchar("courier", { length: 64 }), // 택배사 코드/명
    trackingNo: varchar("tracking_no", { length: 64 }),
    status: shipmentStatus("status").notNull().default("READY"),
    trackingUrl: text("tracking_url"), // 택배사 조회 링크 스냅샷
    shippedAt: timestamp("shipped_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("shipments_order_idx").on(t.orderId), index("shipments_tracking_idx").on(t.trackingNo)],
);

// ── 검색 동기화 Outbox (M1-5) ────────────────────────────────────────────────

export const outboxEvents = pgTable(
  "outbox_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    aggregateType: varchar("aggregate_type", { length: 32 }).notNull(), // PRODUCT 등
    aggregateId: uuid("aggregate_id").notNull(),
    eventType: varchar("event_type", { length: 32 }).notNull(), // UPSERT/DELETE
    payload: jsonb("payload").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }), // NULL = 미발행
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("outbox_unpublished_idx").on(t.publishedAt, t.id)],
);

// ── 알림(이메일) · 고객지원 (M3) ─────────────────────────────────────────────

export const emailOutbox = pgTable(
  "email_outbox",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    toEmail: varchar("to_email", { length: 255 }).notNull(),
    subject: varchar("subject", { length: 255 }).notNull(),
    body: text("body").notNull(),
    eventType: varchar("event_type", { length: 64 }).notNull(), // ORDER_CREATED 등
    refId: uuid("ref_id"), // order_id/quote_id 등
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("email_outbox_unsent_idx").on(t.sentAt, t.id)],
);

export const notices = pgTable("notices", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: varchar("title", { length: 255 }).notNull(),
  body: text("body").notNull(),
  isPinned: boolean("is_pinned").notNull().default(false),
  createdBy: uuid("created_by").references(() => members.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const faqs = pgTable("faqs", {
  id: uuid("id").primaryKey().defaultRandom(),
  category: varchar("category", { length: 64 }),
  question: varchar("question", { length: 255 }).notNull(),
  answer: text("answer").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const inquiryStatus = pgEnum("inquiry_status", ["OPEN", "ANSWERED", "CLOSED"]);

export const inquiries = pgTable(
  "inquiries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id").notNull().references(() => accounts.id),
    memberId: uuid("member_id").notNull().references(() => members.id),
    orderId: uuid("order_id").references(() => orders.id), // 주문 관련 문의
    title: varchar("title", { length: 255 }).notNull(),
    body: text("body").notNull(),
    status: inquiryStatus("status").notNull().default("OPEN"),
    answer: text("answer"),
    answeredBy: uuid("answered_by").references(() => members.id),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("inquiries_account_idx").on(t.accountId, t.status)],
);

// ── 문서 번호 채번 (일자별 시퀀스) ────────────────────────────────────────────
// RULE-Q2: Q-/PO-YYYYMMDD-#### — 키 `${kind}:${yyyymmdd}` 원자 증가로 동시성 보장
export const docSequences = pgTable("doc_sequences", {
  key: varchar("key", { length: 64 }).primaryKey(),
  value: integer("value").notNull().default(0),
});

// ── 설정 ─────────────────────────────────────────────────────────────────────

export const settings = pgTable("settings", {
  key: varchar("key", { length: 64 }).primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
