ALTER TABLE "users" ADD COLUMN "picture" "bytea";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "picture_version" text GENERATED ALWAYS AS (md5("users"."picture")) STORED;