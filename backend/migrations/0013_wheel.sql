ALTER TABLE "users" ADD COLUMN "last_spin" date;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "respins" integer DEFAULT 0 NOT NULL;