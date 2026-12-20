"""
M4 Lambda distributor — replaces the EC2's distributor.py.

Runs every minute (EventBridge rate(1 minute)). For each job still 'pending':
  1. make sure it has a job_sessions row AND that jobs.current_session_id points at it
  2. skip it if that session already has a fargate_task_arn (spawned on an earlier tick)
  3. ecs:RunTask one Fargate worker task, passing JOB_ID + credentials as env
  4. write the task ARN to job_sessions.fargate_task_arn (the idempotency marker)

Stateless: all "already spawned" state lives in the DB. Imports only boto3 +
supabase (the deps layer); OpenAI is only forwarded to the worker, never called.

Env: SUPABASE_URL, SUPABASE_SECRET_KEY, OPENAI_API_KEY, ECS_CLUSTER,
     TASK_DEFINITION, SUBNETS (comma-separated), SECURITY_GROUPS (optional, comma-separated)
"""
import os

import boto3
from supabase import create_client

db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SECRET_KEY"])
ecs = boto3.client("ecs")

FORWARDED_ENV = ("SUPABASE_URL", "SUPABASE_SECRET_KEY", "OPENAI_API_KEY")


def _ensure_session(job: dict) -> str:
    """Return the job's current session id, creating + LINKING one if missing.

    POST /api/jobs already creates both rows and sets current_session_id, so this
    mainly protects direct-INSERT test jobs. The jobs.update() link is the part
    that's easy to forget — without it worker.py dies on a null session id.
    """
    if job.get("current_session_id"):
        return job["current_session_id"]
    row = db.table("job_sessions").insert({"job_id": job["id"], "session_number": 1}).execute().data[0]
    db.table("jobs").update({"current_session_id": row["id"]}).eq("id", job["id"]).execute()
    return row["id"]


def _run_task(job_id: str) -> str:
    network = {"subnets": [s for s in os.environ["SUBNETS"].split(",") if s],
               "assignPublicIp": "ENABLED"}
    sgs = [s for s in os.environ.get("SECURITY_GROUPS", "").split(",") if s]
    if sgs:
        network["securityGroups"] = sgs
    env = [{"name": "JOB_ID", "value": job_id}] + [
        {"name": k, "value": os.environ[k]} for k in FORWARDED_ENV]
    resp = ecs.run_task(
        cluster=os.environ["ECS_CLUSTER"],
        taskDefinition=os.environ["TASK_DEFINITION"],
        launchType="FARGATE",
        count=1,
        networkConfiguration={"awsvpcConfiguration": network},
        overrides={"containerOverrides": [{"name": "worker", "environment": env}]},
    )
    if resp.get("failures"):
        raise RuntimeError(f"RunTask failed for {job_id}: {resp['failures']}")
    return resp["tasks"][0]["taskArn"]


def handler(event, context):
    jobs = (db.table("jobs").select("id, current_session_id")
            .eq("status", "pending").order("created_at").limit(20).execute().data)
    spawned, skipped, errors = [], [], []
    for job in jobs:
        try:
            session_id = _ensure_session(job)
            session = (db.table("job_sessions").select("fargate_task_arn")
                       .eq("id", session_id).single().execute().data)
            if session.get("fargate_task_arn"):
                skipped.append(job["id"])
                continue
            arn = _run_task(job["id"])
            db.table("job_sessions").update({"fargate_task_arn": arn}).eq("id", session_id).execute()
            spawned.append(job["id"])
            print(f"spawned {job['id']} -> {arn}", flush=True)
        except Exception as e:  # one bad job must not block the rest
            errors.append(job["id"])
            print(f"error spawning {job['id']}: {e}", flush=True)
    summary = {"pending": len(jobs), "spawned": spawned, "skipped": skipped, "errors": errors}
    print(summary, flush=True)
    return summary
