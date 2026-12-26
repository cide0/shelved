ALTER TABLE "users" ADD COLUMN "sections" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "owned_shelves" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "shelf_type" text DEFAULT 'oak' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "shelf_color" text DEFAULT '#4FA3FF' NOT NULL;