CREATE TABLE "reads" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "reads_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" integer NOT NULL,
	"book_id" integer NOT NULL,
	"title" text NOT NULL,
	"author" text NOT NULL,
	"isbn" text,
	"started_on" date,
	"finished_on" date,
	"times_before" integer,
	CONSTRAINT "reads_has_a_day" CHECK (num_nonnulls("reads"."started_on", "reads"."finished_on") > 0)
);
--> statement-breakpoint
ALTER TABLE "reads" ADD CONSTRAINT "reads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reads_user_id_index" ON "reads" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reads_one_open" ON "reads" USING btree ("user_id","book_id") WHERE "reads"."finished_on" is null;