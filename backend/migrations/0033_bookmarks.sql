CREATE TABLE "read_pages" (
	"user_id" integer NOT NULL,
	"day" date NOT NULL,
	"book_id" integer NOT NULL,
	"pages" integer NOT NULL,
	"rest" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "read_pages_user_id_day_book_id_pk" PRIMARY KEY("user_id","day","book_id")
);
--> statement-breakpoint
ALTER TABLE "books" ADD COLUMN "page" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "books" ADD COLUMN "bookmark" text;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "page" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "bookmark" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "bookmark" text DEFAULT 'classic' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "won_bookmarks" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "read_pages" ADD CONSTRAINT "read_pages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;