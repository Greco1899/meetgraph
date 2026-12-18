import Link from "next/link";
import Logo from "@/components/Logo";

export default function NotFound() {
  return (
    <main className="relative isolate grid min-h-dvh place-items-center p-8 text-center">
      <div className="hero-glow pointer-events-none absolute inset-0 -z-10" aria-hidden />
      <div className="space-y-4">
        <Logo size={56} withName={false} className="mx-auto" />
        <h1 className="text-3xl font-semibold">
          Nothing <span className="text-dp-pink">here</span>
        </h1>
        <p className="max-w-md text-dp-comment">This event doesn’t exist, or it has ended. Events are deleted 7 days after they start.</p>
        <Link href="/" className="inline-block font-medium text-dp-cyan underline underline-offset-4 hover:text-dp-pink">
          Go to MeetGraph
        </Link>
      </div>
    </main>
  );
}
