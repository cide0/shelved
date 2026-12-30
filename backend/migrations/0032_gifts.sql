ALTER TABLE "wishes" ADD COLUMN "gifter_id" integer;--> statement-breakpoint
ALTER TABLE "wishes" ADD CONSTRAINT "wishes_gifter_id_users_id_fk" FOREIGN KEY ("gifter_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wishes_gifter_id_index" ON "wishes" USING btree ("gifter_id");