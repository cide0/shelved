-- Two bookmarks have been replaced by new ones: the cathedral is now the raven, and the cat is the wiener dog.
UPDATE "users" SET
	"bookmark" = CASE "bookmark" WHEN 'cathedral' THEN 'raven' WHEN 'cat' THEN 'dachshund' ELSE "bookmark" END,
	"won_bookmarks" = array_replace(array_replace("won_bookmarks", 'cathedral', 'raven'), 'cat', 'dachshund')
WHERE "bookmark" IN ('cathedral', 'cat') OR "won_bookmarks" && ARRAY['cathedral', 'cat'];--> statement-breakpoint
UPDATE "books" SET "bookmark" = CASE "bookmark" WHEN 'cathedral' THEN 'raven' ELSE 'dachshund' END WHERE "bookmark" IN ('cathedral', 'cat');--> statement-breakpoint
UPDATE "loans" SET "bookmark" = CASE "bookmark" WHEN 'cathedral' THEN 'raven' ELSE 'dachshund' END WHERE "bookmark" IN ('cathedral', 'cat');
