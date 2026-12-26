CREATE TABLE "decorations" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "decorations_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"owner_id" integer NOT NULL,
	"kind" text NOT NULL,
	"place" jsonb
);
--> statement-breakpoint
ALTER TABLE "decorations" ADD CONSTRAINT "decorations_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "decorations_owner_id_index" ON "decorations" USING btree ("owner_id");