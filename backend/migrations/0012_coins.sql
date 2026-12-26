CREATE TABLE "earnings" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "earnings_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" integer NOT NULL,
	"action" text NOT NULL,
	"book_id" integer NOT NULL,
	"title" text NOT NULL,
	"author" text NOT NULL,
	"isbn" text,
	"friend_id" integer
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "coins" integer DEFAULT 1000 NOT NULL;--> statement-breakpoint
ALTER TABLE "earnings" ADD CONSTRAINT "earnings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "earnings" ADD CONSTRAINT "earnings_friend_id_users_id_fk" FOREIGN KEY ("friend_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "earnings_user_id_index" ON "earnings" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "earnings_friend_id_index" ON "earnings" USING btree ("friend_id");--> statement-breakpoint
-- What was done before there were coins can't be done again to earn some.
INSERT INTO "earnings" ("user_id", "action", "book_id", "title", "author", "isbn")
	SELECT "owner_id", 'added', "id", "title", "author", "isbn" FROM "books"
	UNION ALL SELECT "owner_id", 'read', "id", "title", "author", "isbn" FROM "books" WHERE "times_read" > 0
	UNION ALL SELECT "owner_id", 'rated', "id", "title", "author", "isbn" FROM "books" WHERE "rating" IS NOT NULL
	UNION ALL SELECT "borrower_id", 'read', "id", "title", "author", "isbn" FROM "loans" JOIN "books" ON "id" = "book_id" WHERE "loans"."times_read" > 0
	UNION ALL SELECT "borrower_id", 'rated', "id", "title", "author", "isbn" FROM "loans" JOIN "books" ON "id" = "book_id" WHERE "loans"."rating" IS NOT NULL;
