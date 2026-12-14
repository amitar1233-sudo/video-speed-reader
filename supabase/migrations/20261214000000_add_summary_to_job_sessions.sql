-- Short AI summary of the transcript, written by the worker after Whisper.
alter table public.job_sessions add column if not exists summary text;
