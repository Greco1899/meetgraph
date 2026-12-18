import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-8 text-center">
      <div className="space-y-3">
        <h1 className="text-3xl font-semibold">Nothing here</h1>
        <p className="text-dp-comment">This event doesn’t exist, or it has ended. Events are deleted 7 days after they start.</p>
        <Link href="/" className="inline-block text-dp-cyan underline underline-offset-2">
          Go to MeetGraph
        </Link>
      </div>
    </main>
  );
}
