CREATE TABLE "read_books" (
	"user_id" integer NOT NULL,
	"year" integer NOT NULL,
	"book_id" integer NOT NULL,
	"title" text NOT NULL,
	"author" text NOT NULL,
	"isbn" text,
	"times_before" integer NOT NULL,
	CONSTRAINT "read_books_user_id_year_book_id_pk" PRIMARY KEY("user_id","year","book_id")
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"user_id" integer NOT NULL,
	"kind" text NOT NULL,
	"goal" integer,
	"paid_on" date,
	CONSTRAINT "tasks_user_id_kind_pk" PRIMARY KEY("user_id","kind")
);
--> statement-breakpoint
ALTER TABLE "read_books" ADD CONSTRAINT "read_books_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;