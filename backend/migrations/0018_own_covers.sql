ALTER TABLE "covers" ALTER COLUMN "pattern" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "covers" ADD COLUMN "design" jsonb;--> statement-breakpoint
ALTER TABLE "covers" ADD CONSTRAINT "covers_one_kind" CHECK (num_nonnulls("covers"."pattern", "covers"."design") = 1);