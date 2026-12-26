ALTER TABLE "loans" ADD COLUMN "pose" jsonb;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "times_read" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "rating" integer;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "comment" text DEFAULT '' NOT NULL;