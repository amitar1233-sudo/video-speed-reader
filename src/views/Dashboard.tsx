import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SignOutButton } from "@/components/SignOutButton";

export default function Dashboard({ email }: { email: string }) {
  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-glow" aria-hidden />
      <header className="relative z-10 border-b border-border bg-card/40 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Logo />
          <nav className="flex items-center gap-3">
            <Link href="/upload" className="text-sm font-medium hover:text-primary">
              Upload / 上傳
            </Link>
            <SignOutButton />
          </nav>
        </div>
      </header>
      <main className="relative z-10 mx-auto max-w-3xl px-6 py-24 text-center">
        <h1 className="break-words text-4xl font-bold sm:text-5xl">
          Hi <span className="text-gradient">{email}</span>
        </h1>
        <div className="mt-10 rounded-2xl border border-dashed border-primary/40 bg-card/80 p-10 shadow-soft">
          <p className="text-lg text-muted-foreground">
            Turn a video into a transcript in a few minutes.
          </p>
          <Link
            href="/upload"
            className="mt-6 inline-flex rounded-full bg-gradient-primary px-8 py-3 font-semibold text-primary-foreground shadow-glow transition-transform hover:scale-105"
          >
            Upload a video / 上傳影片
          </Link>
        </div>
      </main>
    </div>
  );
}
