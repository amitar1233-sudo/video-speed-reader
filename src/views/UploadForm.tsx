"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const inputClass =
  "mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 outline-none focus:ring-2 focus:ring-ring";

export default function UploadForm() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [topic, setTopic] = useState("");
  const [language, setLanguage] = useState("zh");
  const [error, setError] = useState<string | null>(null);
  const [noCredits, setNoCredits] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNoCredits(false);
    setLoading(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ video_source_url: url, topic: topic || null, language }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setNoCredits(true);
        return;
      }
      if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
      setUrl("");
      setTopic("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4">
      <label className="block">
        <span className="text-sm font-medium">Video URL</span>
        <input
          type="url"
          required
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Direct mp4 / mp3 URL (e.g. CloudFront, Vimeo, Internet Archive)"
          className={inputClass}
        />
        <span className="mt-1 block text-xs text-muted-foreground">
          YouTube links are not supported yet (YouTube blocks downloads from cloud servers).
        </span>
      </label>
      <label className="block">
        <span className="text-sm font-medium">Topic (optional)</span>
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g. Tech podcast — useful context for the model"
          className={inputClass}
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium">Language</span>
        <select value={language} onChange={(e) => setLanguage(e.target.value)} className={inputClass}>
          <option value="zh">zh — 中文</option>
          <option value="en">en — English</option>
          <option value="ja">ja — 日本語</option>
        </select>
      </label>
      {noCredits && (
        <p className="text-sm text-destructive">
          You don&apos;t have enough credits / 點數不足 —{" "}
          <Link href="/credits" className="font-semibold underline">
            Buy credits / 購買點數
          </Link>
        </p>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="rounded-lg bg-gradient-primary px-6 py-2.5 font-semibold text-primary-foreground shadow-glow transition-opacity disabled:opacity-60"
      >
        {loading ? "Submitting…" : "Transcribe"}
      </button>
    </form>
  );
}
