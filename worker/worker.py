"""
M1/M2 worker: processes one job, downloads the video, runs Whisper,
writes TXT back to job_sessions.subtitle_txt_content, then asks the OpenAI
chat API for a short summary and writes it to job_sessions.summary.

M2 credits: 1 credit per started minute of video. Before Whisper the worker
compares the video length to profiles.credits_balance; if it is short, the
job ends as 'insufficient_credits' with no Whisper call. Credits are only
deducted when the job reaches 'done'.

Started by distributor.py (M1, one Popen per pending job) or as a Fargate task
launched by the Lambda distributor (M4). Reads JOB_ID from env.
Credentials (OPENAI_API_KEY / SUPABASE_URL / SUPABASE_SECRET_KEY): on Fargate
they arrive as env vars from the RunTask override; on the EC2 they come from
AWS Secrets Manager via the instance profile. Never from a file on disk.
"""
import math
import os
import subprocess
import tempfile
from datetime import datetime, timezone
from pathlib import Path

import boto3
from openai import OpenAI
from supabase import create_client


def _get_secret(client, name: str) -> str:
    """Fetch one Secrets Manager secret by name (returns the SecretString)."""
    return client.get_secret_value(SecretId=name)["SecretString"]


_SECRET_KEYS = ("OPENAI_API_KEY", "SUPABASE_URL", "SUPABASE_SECRET_KEY")


def _load_secrets() -> dict[str, str]:
    """Env first, Secrets Manager second.

    M4 / Fargate: the Lambda distributor passes all three as env vars in the
    RunTask override, and the task role has no Secrets Manager access.
    M1 / EC2: env is empty, so fall back to Secrets Manager via the instance
    profile. The same image/code runs in both places.
    """
    if all(os.environ.get(k) for k in _SECRET_KEYS):
        return {k: os.environ[k] for k in _SECRET_KEYS}
    sm = boto3.client("secretsmanager")
    return {
        "OPENAI_API_KEY": _get_secret(sm, "openai-api-key"),
        "SUPABASE_URL": _get_secret(sm, "supabase-url"),
        "SUPABASE_SECRET_KEY": _get_secret(sm, "supabase-secret-key"),
    }


_secrets = _load_secrets()
db = create_client(_secrets["SUPABASE_URL"], _secrets["SUPABASE_SECRET_KEY"])
openai_client = OpenAI(api_key=_secrets["OPENAI_API_KEY"])

# OpenAI Whisper has a 25 MB file-size limit. 10 minutes of 64 kbps mono mp3 ~= 4.8 MB,
# safely under the limit. Long videos get split into 600-second chunks.
CHUNK_SECONDS = 600


def get_job(job_id: str) -> dict:
    return db.table("jobs").select("*").eq("id", job_id).single().execute().data


def update_job(job_id: str, **fields) -> None:
    now = datetime.now(timezone.utc).isoformat()
    db.table("jobs").update({**fields, "updated_at": now}).eq("id", job_id).execute()


def update_session(session_id: str, **fields) -> None:
    db.table("job_sessions").update(fields).eq("id", session_id).execute()


def download_video(url: str, dest_dir: Path) -> Path:
    """yt-dlp for URLs; pass through for local file paths."""
    if url.startswith(("http://", "https://")):
        out_template = str(dest_dir / "video.%(ext)s")
        subprocess.run(["yt-dlp", "-o", out_template, url], check=True)
        return next(dest_dir.glob("video.*"))
    return Path(url).expanduser().resolve()


def to_mp3(video_path: Path, dest_dir: Path) -> Path:
    """Convert any video/audio container to 64 kbps mono 16 kHz mp3 (Whisper-friendly)."""
    mp3 = dest_dir / "audio.mp3"
    subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(video_path),
            "-vn", "-ac", "1",
            "-ar", "16000", "-ab", "64k",
            "-acodec", "libmp3lame",
            str(mp3),
        ],
        check=True,
        capture_output=True,
    )
    return mp3


def get_duration_seconds(audio_path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1", str(audio_path)],
        check=True,
        capture_output=True,
        text=True,
    )
    return float(out.stdout.strip())


def split_chunks(mp3_path: Path, dest_dir: Path) -> list[Path]:
    """Split into CHUNK_SECONDS-second chunks (re-encode to keep sizes predictable)."""
    duration = get_duration_seconds(mp3_path)
    n_chunks = max(1, math.ceil(duration / CHUNK_SECONDS))
    chunks = []
    for i in range(n_chunks):
        chunk = dest_dir / f"chunk_{i:03d}.mp3"
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", str(mp3_path),
                "-ss", str(i * CHUNK_SECONDS),
                "-t", str(CHUNK_SECONDS),
                "-acodec", "libmp3lame",
                "-ab", "64k",
                str(chunk),
            ],
            check=True,
            capture_output=True,
        )
        chunks.append(chunk)
    return chunks


def transcribe_chunk(chunk_path: Path, language: str) -> str:
    with open(chunk_path, "rb") as f:
        return openai_client.audio.transcriptions.create(
            model="whisper-1",
            file=f,
            response_format="text",
            language=language,
        )


SUMMARY_MODEL = os.environ.get("SUMMARY_MODEL", "gpt-5.4-mini")
# Keep the prompt well inside the model's context window; long videos get
# summarised from their first ~120k characters.
SUMMARY_MAX_INPUT_CHARS = 120_000

_SUMMARY_LANG = {
    "zh": "Traditional Chinese (繁體中文)",
    "en": "English",
    "ja": "Japanese",
}


def probe_minutes_cheap(url: str) -> int | None:
    """Video length in minutes (rounded up) WITHOUT downloading, via yt-dlp.

    Returns None when the source exposes no duration (yt-dlp prints 'NA', e.g.
    for direct CloudFront/S3 mp4 URLs) — then we measure after download.
    """
    if not url.startswith(("http://", "https://")):
        return None
    try:
        out = subprocess.run(
            ["yt-dlp", "--print", "duration", "--no-warnings", url],
            check=True, capture_output=True, text=True, timeout=30,
        ).stdout.strip()
        seconds = float(out)
    except (subprocess.SubprocessError, ValueError):
        return None
    return max(1, math.ceil(seconds / 60))  # a started minute costs a full credit


def get_balance(user_id: str) -> float:
    row = db.table("profiles").select("credits_balance").eq("id", user_id).single().execute().data
    return float(row["credits_balance"])


def block_insufficient(job: dict, minutes: int, balance: float) -> None:
    """Terminal state: not enough credits. No Whisper call, nothing deducted."""
    update_job(job["id"], status="insufficient_credits")
    db.table("credit_transactions").insert({
        "user_id": job["user_id"],
        "amount": 0,
        "type": "deduction",
        "description": f"Insufficient credits: video is {minutes} min, you have {int(balance)}",
        "job_id": job["id"],
    }).execute()
    print(f"[{job['id']}] insufficient credits — {minutes} min vs balance {balance}", flush=True)


def deduct_credits(job: dict, minutes: int) -> None:
    """Ledger row first (source of truth), then the derived balance."""
    db.table("credit_transactions").insert({
        "user_id": job["user_id"],
        "amount": -minutes,
        "type": "deduction",
        "description": f"Transcribed {minutes} min video",
        "job_id": job["id"],
    }).execute()
    new_balance = max(0.0, get_balance(job["user_id"]) - minutes)
    db.table("profiles").update({"credits_balance": new_balance}).eq("id", job["user_id"]).execute()
    print(f"[{job['id']}] deducted {minutes} credit(s), balance now {new_balance}", flush=True)


def summarize(transcript: str, language: str, topic: str | None) -> str:
    """Ask the OpenAI chat API for a short summary of the transcript."""
    out_lang = _SUMMARY_LANG.get(language, "the same language as the transcript")
    topic_line = f"The video's topic, as given by the user: {topic}\n" if topic else ""
    resp = openai_client.chat.completions.create(
        model=SUMMARY_MODEL,
        messages=[
            {
                "role": "system",
                "content": (
                    "You summarise video transcripts so a reader can grasp the video "
                    "in under a minute. Write in " + out_lang + ". Start with one "
                    "sentence saying what the video is about, then 3-5 short bullet "
                    "points with the key points. Plain text only, no markdown headings. "
                    "Only use what is in the transcript."
                ),
            },
            {
                "role": "user",
                "content": topic_line + "Transcript:\n" + transcript[:SUMMARY_MAX_INPUT_CHARS],
            },
        ],
    )
    return (resp.choices[0].message.content or "").strip()


def main() -> None:
    job_id = os.environ["JOB_ID"]
    job = get_job(job_id)
    session_id = job["current_session_id"]

    # Claim the job first so a crash below can't make the distributor respawn it.
    update_job(job_id, status="downloading")
    url = job["video_source_url"].strip()

    # M2 credit check, cheap path: duration from the manifest, no download.
    balance = get_balance(job["user_id"])
    minutes = probe_minutes_cheap(url)
    print(f"[{job_id}] duration probe: {minutes} min, balance {balance}", flush=True)
    if minutes is not None and minutes > balance:
        block_insufficient(job, minutes, balance)
        return

    print(f"[{job_id}] downloading {url}", flush=True)

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        video = download_video(url, tmp_path)
        mp3 = to_mp3(video, tmp_path)

        # No duration in the manifest: measure the downloaded audio instead.
        if minutes is None:
            minutes = max(1, math.ceil(get_duration_seconds(mp3) / 60))
            print(f"[{job_id}] ffprobe duration: {minutes} min", flush=True)
            if minutes > balance:
                block_insufficient(job, minutes, balance)
                return

        update_job(job_id, status="transcribe")
        chunks = split_chunks(mp3, tmp_path)
        print(f"[{job_id}] transcribing {len(chunks)} chunk(s)", flush=True)

        full_text = "\n\n".join(
            transcribe_chunk(c, job["language"]) for c in chunks
        )

        update_session(session_id, subtitle_txt_content=full_text)

        # Summary is a bonus: if it fails, the job still finishes with its transcript.
        try:
            summary = summarize(full_text, job["language"], job.get("topic"))
            update_session(session_id, summary=summary)
            print(f"[{job_id}] summary — {len(summary)} chars", flush=True)
        except Exception as e:  # noqa: BLE001
            print(f"[{job_id}] summary failed: {e!r}", flush=True)

        deduct_credits(job, minutes)
        update_job(job_id, status="done")

    print(f"[{job_id}] done — {len(full_text)} chars", flush=True)


if __name__ == "__main__":
    main()
