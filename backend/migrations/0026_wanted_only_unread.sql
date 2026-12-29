-- Nobody can want to read a book any longer that they have already read.
UPDATE "books" SET "reading" = NULL WHERE "reading" = 'wanted' AND "times_read" > 0;--> statement-breakpoint
UPDATE "loans" SET "reading" = NULL WHERE "reading" = 'wanted' AND "times_read" > 0;
