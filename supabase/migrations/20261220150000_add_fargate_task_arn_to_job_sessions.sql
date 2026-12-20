-- M4: the Lambda distributor is stateless, so the "already spawned" marker lives in the DB.
-- It only spawns sessions WHERE fargate_task_arn IS NULL and writes the ARN right after RunTask.
ALTER TABLE public.job_sessions ADD COLUMN IF NOT EXISTS fargate_task_arn TEXT;
CREATE INDEX IF NOT EXISTS idx_job_sessions_unspawned
  ON public.job_sessions (id) WHERE fargate_task_arn IS NULL;
