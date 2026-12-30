CREATE TABLE "quote_offs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "quote_offs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"challenger_id" integer,
	"opponent_id" integer,
	"state" text NOT NULL,
	"quotes" jsonb NOT NULL,
	"books" jsonb NOT NULL,
	"challenger_answers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"opponent_answers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"asked_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"zone" text NOT NULL,
	"challenger_score" integer,
	"opponent_score" integer,
	"challenger_coins" integer,
	"opponent_coins" integer,
	"paid_on" date
);
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "quote_off_id" integer;--> statement-breakpoint
ALTER TABLE "quote_offs" ADD CONSTRAINT "quote_offs_challenger_id_users_id_fk" FOREIGN KEY ("challenger_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_offs" ADD CONSTRAINT "quote_offs_opponent_id_users_id_fk" FOREIGN KEY ("opponent_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "quote_offs_one_open" ON "quote_offs" USING btree (least("challenger_id", "opponent_id"),greatest("challenger_id", "opponent_id")) WHERE "quote_offs"."state" in ('challenging', 'invited', 'accepted');--> statement-breakpoint
CREATE INDEX "quote_offs_challenger_id_index" ON "quote_offs" USING btree ("challenger_id");--> statement-breakpoint
CREATE INDEX "quote_offs_opponent_id_index" ON "quote_offs" USING btree ("opponent_id");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_quote_off_id_quote_offs_id_fk" FOREIGN KEY ("quote_off_id") REFERENCES "public"."quote_offs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notifications_quote_off_id_index" ON "notifications" USING btree ("quote_off_id");