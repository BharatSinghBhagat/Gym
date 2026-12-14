ALTER TABLE "members" ADD COLUMN "invite_code_hash" text;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "invite_expires_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "members_invite_code_uq" ON "members" ("invite_code_hash") WHERE "invite_code_hash" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "members_gym_user_uq" ON "members" ("gym_id","user_id") WHERE "user_id" is not null;