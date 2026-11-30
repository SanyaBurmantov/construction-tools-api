-- Removes the written products from queued AI tasks (PENDING items only)
-- and recounts the touched tasks, so a refilled DeepSeek balance does not
-- overwrite Claude's texts (aiLockedFields does not stop a queued task).
-- psql -v ids='{id1,id2}' -v task='Карточки 6 разделов%'   (task = LIKE pattern of AiTask.name)
BEGIN;
CREATE TEMP TABLE touched AS
  SELECT DISTINCT i."taskId" FROM "AiTaskItem" i JOIN "AiTask" t ON t.id = i."taskId"
   WHERE t.name LIKE :'task' AND i.status = 'PENDING' AND i."entityId" = ANY(:'ids'::text[]);
DELETE FROM "AiTaskItem" i USING "AiTask" t
 WHERE t.id = i."taskId" AND t.name LIKE :'task' AND i.status = 'PENDING' AND i."entityId" = ANY(:'ids'::text[]);
UPDATE "AiTask" t SET
  total = c.total, processed = c.total - c.pending, applied = c.applied, failed = c.failed
FROM (SELECT tt."taskId",
        count(i.id) total,
        count(i.id) FILTER (WHERE i.status = 'PENDING') pending,
        count(i.id) FILTER (WHERE i.status = 'APPLIED') applied,
        count(i.id) FILTER (WHERE i.status = 'FAILED') failed
      FROM touched tt LEFT JOIN "AiTaskItem" i ON i."taskId" = tt."taskId" GROUP BY tt."taskId") c
WHERE t.id = c."taskId";
SELECT count(*) AS tasks_touched FROM touched;
COMMIT;
