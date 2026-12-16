import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import EventAdmin from "@/components/EventAdmin";
import { getEvent } from "@/lib/events";

export const metadata: Metadata = {
  title: "Organiser · MeetGraph",
  robots: { index: false, follow: false },
};

export default function AdminPage({ params }: PageProps<"/e/[slug]/admin">) {
  return (
    <Suspense fallback={<main className="p-10 text-dp-comment">Loading…</main>}>
      <Admin params={params} />
    </Suspense>
  );
}

async function Admin({ params }: Pick<PageProps<"/e/[slug]/admin">, "params">) {
  const event = await getEvent((await params).slug);
  if (!event) notFound();
  return <EventAdmin event={event} />;
}
