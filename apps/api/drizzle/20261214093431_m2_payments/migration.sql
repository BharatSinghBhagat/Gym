CREATE TYPE "payment_method" AS ENUM('Cash', 'UPI', 'Card', 'Other');--> statement-breakpoint
CREATE TYPE "payment_source" AS ENUM('member', 'owner');--> statement-breakpoint
CREATE TYPE "payment_status" AS ENUM('Pending', 'Approved', 'Rejected');--> statement-breakpoint
CREATE TABLE "payment_proofs" (
	"payment_id" uuid PRIMARY KEY,
	"gym_id" uuid NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"data" bytea NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"gym_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"plan_id" uuid,
	"membership_id" uuid,
	"amount" integer NOT NULL,
	"method" "payment_method" NOT NULL,
	"reference" text,
	"paid_at" date NOT NULL,
	"note" text,
	"source" "payment_source" NOT NULL,
	"status" "payment_status" DEFAULT 'Pending'::"payment_status" NOT NULL,
	"submitted_by_user_id" uuid,
	"reviewed_by_user_id" uuid,
	"reviewed_at" timestamp with time zone,
	"rejection_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_amount_positive" CHECK ("amount" > 0),
	CONSTRAINT "payments_rejection_has_reason" CHECK ("status" <> 'Rejected' or "rejection_reason" is not null)
);
--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_gym_id_uq" UNIQUE("gym_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_gym_reference_uq" ON "payments" ("gym_id",upper("reference")) WHERE "reference" is not null and "status" <> 'Rejected';--> statement-breakpoint
CREATE INDEX "payments_gym_status_idx" ON "payments" ("gym_id","status","created_at");--> statement-breakpoint
CREATE INDEX "payments_member_idx" ON "payments" ("gym_id","member_id","paid_at");--> statement-breakpoint
CREATE INDEX "payments_gym_paid_idx" ON "payments" ("gym_id","paid_at");--> statement-breakpoint
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_payment_id_payments_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_gym_id_gyms_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_gym_id_gyms_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_submitted_by_user_id_users_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_reviewed_by_user_id_users_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_member_fk" FOREIGN KEY ("gym_id","member_id") REFERENCES "members"("gym_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_plan_fk" FOREIGN KEY ("gym_id","plan_id") REFERENCES "membership_plans"("gym_id","id");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_membership_fk" FOREIGN KEY ("gym_id","membership_id") REFERENCES "memberships"("gym_id","id");