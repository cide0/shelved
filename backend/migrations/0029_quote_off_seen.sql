ALTER TABLE "quote_offs" ADD COLUMN "challenger_seen" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "quote_offs" ADD COLUMN "opponent_seen" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "quote_offs" SET "challenger_seen" = true, "opponent_seen" = true WHERE "state" = 'finished';