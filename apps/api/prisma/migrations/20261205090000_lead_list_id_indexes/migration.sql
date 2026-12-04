-- The leads list and the review queue order by id (UUIDv7), but their indexes
-- ended in createdAt, so every page was filtered and then sorted in memory.
-- Indexes ending in id let Postgres read each page in order from the index.
--
-- Plain CREATE INDEX locks writes to "Lead" while it builds. That is fine at
-- today's size; on a large production table, run these by hand first with
-- CREATE INDEX CONCURRENTLY (outside a transaction), then mark this migration
-- applied with `prisma migrate resolve --applied`.

-- Unfiltered list: newest or oldest first.
CREATE INDEX "Lead_workspaceId_id_idx" ON "Lead"("workspaceId", "id");

-- Filter by status (the review queue: NEEDS_REVIEW). Replaces the createdAt one,
-- which no query ordered by.
CREATE INDEX "Lead_workspaceId_status_id_idx" ON "Lead"("workspaceId", "status", "id");
DROP INDEX "Lead_workspaceId_status_createdAt_idx";

-- Filter by priority. The createdAt one stays for the Overview's newest Contact now leads.
CREATE INDEX "Lead_workspaceId_tier_id_idx" ON "Lead"("workspaceId", "tier", "id");
