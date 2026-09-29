ALTER TABLE "orders" ADD COLUMN "shipping_vat" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "shipping_vat" integer DEFAULT 0 NOT NULL;