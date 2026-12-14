CREATE TYPE "duration_unit" AS ENUM('days', 'months');--> statement-breakpoint
CREATE TYPE "gym_role" AS ENUM('owner', 'member');--> statement-breakpoint
CREATE TYPE "gym_status" AS ENUM('Active', 'Suspended');--> statement-breakpoint
CREATE TYPE "gym_user_status" AS ENUM('Active', 'Deactivated');--> statement-breakpoint
CREATE TYPE "member_status" AS ENUM('Invited', 'Active', 'Deactivated');--> statement-breakpoint
CREATE TYPE "user_status" AS ENUM('Active', 'Disabled');--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"gym_id" uuid NOT NULL,
	"actor_user_id" uuid,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" uuid,
	"before" jsonb,
	"after" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gym_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"gym_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "gym_role" NOT NULL,
	"status" "gym_user_status" DEFAULT 'Active'::"gym_user_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gym_users_gym_user_uq" UNIQUE("gym_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "gyms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL,
	"timezone" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"contact_phone" text,
	"address" text,
	"status" "gym_status" DEFAULT 'Active'::"gym_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"gym_id" uuid NOT NULL,
	"user_id" uuid,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"email" text,
	"notes" text,
	"joined_at" date NOT NULL,
	"status" "member_status" DEFAULT 'Invited'::"member_status" NOT NULL,
	"whatsapp_opt_in" boolean DEFAULT false NOT NULL,
	"consent_at" timestamp with time zone,
	"consent_source" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "members_gym_phone_uq" UNIQUE("gym_id","phone"),
	CONSTRAINT "members_gym_id_uq" UNIQUE("gym_id","id")
);
--> statement-breakpoint
CREATE TABLE "membership_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"gym_id" uuid NOT NULL,
	"name" text NOT NULL,
	"duration_value" integer NOT NULL,
	"duration_unit" "duration_unit" NOT NULL,
	"fee_amount" integer NOT NULL,
	"description" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plans_gym_name_uq" UNIQUE("gym_id","name"),
	CONSTRAINT "plans_gym_id_uq" UNIQUE("gym_id","id"),
	CONSTRAINT "plans_fee_positive" CHECK ("fee_amount" > 0),
	CONSTRAINT "plans_duration_positive" CHECK ("duration_value" > 0)
);
--> statement-breakpoint
CREATE TABLE "memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"gym_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"plan_name_snapshot" text NOT NULL,
	"fee_snapshot" integer NOT NULL,
	"duration_value_snapshot" integer NOT NULL,
	"duration_unit_snapshot" "duration_unit" NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"renewed_from_id" uuid,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "memberships_dates_valid" CHECK ("end_date" >= "start_date"),
	CONSTRAINT "memberships_fee_positive" CHECK ("fee_snapshot" > 0)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"auth_provider_id" text NOT NULL UNIQUE,
	"phone" text UNIQUE,
	"email" text,
	"email_verified" boolean DEFAULT false NOT NULL,
	"name" text,
	"account_status" "user_status" DEFAULT 'Active'::"user_status" NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "audit_gym_created_idx" ON "audit_logs" ("gym_id","created_at");--> statement-breakpoint
CREATE INDEX "gym_users_user_idx" ON "gym_users" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gym_users_one_owned_gym_uq" ON "gym_users" ("user_id") WHERE role = 'owner';--> statement-breakpoint
CREATE INDEX "members_gym_name_idx" ON "members" ("gym_id","name");--> statement-breakpoint
CREATE INDEX "members_phone_idx" ON "members" ("phone");--> statement-breakpoint
CREATE INDEX "memberships_member_idx" ON "memberships" ("gym_id","member_id","start_date");--> statement-breakpoint
CREATE INDEX "memberships_end_idx" ON "memberships" ("gym_id","end_date");--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_gym_id_gyms_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_users_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "gym_users" ADD CONSTRAINT "gym_users_gym_id_gyms_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "gym_users" ADD CONSTRAINT "gym_users_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_gym_id_gyms_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "membership_plans" ADD CONSTRAINT "membership_plans_gym_id_gyms_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_gym_id_gyms_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_created_by_user_id_users_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_member_fk" FOREIGN KEY ("gym_id","member_id") REFERENCES "members"("gym_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_plan_fk" FOREIGN KEY ("gym_id","plan_id") REFERENCES "membership_plans"("gym_id","id");