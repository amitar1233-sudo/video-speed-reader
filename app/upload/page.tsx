import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/Logo";
import { SignOutButton } from "@/components/SignOutButton";
import UploadForm from "@/views/UploadForm";

export const metadata: Metadata = {
  title: "Upload — Video Speed Reader",
  description: "Submit a video URL and get a transcript.",
  robots: { index: false },
};

// Always render fresh so new jobs and status changes show up on refresh.
export const dynamic = "force-dynamic";

type Job = {
  id: string;
  created_at: string;
  video_source_url: string;
  status: "pending" | "downloading" | "transcribe" | "done";
  current_session: { summary: string | null } | null;
};

const badge: Record<Job["status"], string> = {
  pending: "bg-muted text-muted-foreground",
  downloading: "bg-muted text-muted-foreground",
  transcribe: "bg-secondary text-secondary-foreground",
  done: "bg-[oklch(0.9_0.07_150)] text-[oklch(0.35_0.08_150)]",
};

function relativeTime(iso: string) {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (Math.abs(seconds) < 60) return rtf.format(-seconds, "second");
  const minutes = Math.round(seconds / 60);
  if (Math.abs(minutes) < 60) return rtf.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(-hours, "hour");
  return rtf.format(-Math.round(hours / 24), "day");
}

function truncate(s: string, n = 50) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

export default async function Page() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");

  // RLS ("users read own jobs" / "users read own sessions") already limits this
  // to the signed-in user. The summary lives on the job's current session.
  const { data: jobs } = await supabase
    .from("jobs")
    .select(
      "id, created_at, video_source_url, status, current_session:job_sessions!fk_current_session(summary)",
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);
  // current_session is a many-to-one embed (jobs.current_session_id), so PostgREST
  // returns a single object; the untyped client infers an array, hence the cast.
  const rows = (jobs ?? []) as unknown as Job[];

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-glow" aria-hidden />
      <header className="relative z-10 border-b border-border bg-card/40 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Logo />
          <nav className="flex items-center gap-3">
            <Link href="/app" className="text-sm font-medium hover:text-primary">
              Dashboard
            </Link>
            <SignOutButton />
          </nav>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-4xl space-y-10 px-6 py-14">
        <section className="rounded-2xl border border-border bg-card/90 p-6 shadow-soft backdrop-blur">
          <h1 className="text-2xl font-bold">Your transcriptions / 我的逐字稿</h1>
          {rows.length === 0 ? (
            <p className="mt-6 text-muted-foreground">
              No transcriptions yet. Submit your first video below.
            </p>
          ) : (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className="py-2 pr-4 font-medium">Created</th>
                    <th className="py-2 pr-4 font-medium">URL</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 pr-4 font-medium">Transcript</th>
                    <th className="py-2 font-medium">Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((job) => (
                    <tr key={job.id} className="border-b border-border/60 last:border-0">
                      <td className="whitespace-nowrap py-3 pr-4">{relativeTime(job.created_at)}</td>
                      <td className="py-3 pr-4 font-mono text-xs" title={job.video_source_url}>
                        {truncate(job.video_source_url)}
                      </td>
                      <td className="py-3 pr-4">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge[job.status]}`}>
                          {job.status}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        {job.status === "done" ? (
                          <a
                            href={`/api/jobs/${job.id}/transcript`}
                            download={`transcript-${job.id.slice(0, 8)}.txt`}
                            className="inline-flex items-center gap-1 font-medium text-primary-glow hover:underline"
                          >
                            <span aria-hidden>⬇</span>.txt
                          </a>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="min-w-[16rem] py-3 align-top">
                        {job.current_session?.summary ? (
                          <details className="group">
                            <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                              <span className="text-muted-foreground group-open:hidden">
                                {truncate(job.current_session.summary.replace(/\s+/g, " "), 60)}
                                <span className="ml-1 font-medium text-primary-glow">more</span>
                              </span>
                              <span className="hidden font-medium text-primary-glow group-open:inline">
                                less
                              </span>
                            </summary>
                            <p className="mt-1 whitespace-pre-line leading-relaxed">
                              {job.current_session.summary}
                            </p>
                          </details>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-card/90 p-6 shadow-soft backdrop-blur">
          <h2 className="text-xl font-bold">New transcription / 新增逐字稿</h2>
          <UploadForm />
        </section>
      </main>
    </div>
  );
}
