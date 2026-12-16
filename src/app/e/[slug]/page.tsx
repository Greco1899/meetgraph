import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import MeetGraph from "@/components/MeetGraph";
import { getEvent } from "@/lib/events";

export async function generateMetadata({ params }: PageProps<"/e/[slug]">): Promise<Metadata> {
  const event = await getEvent((await params).slug);
  if (!event) return { title: "Event not found · MeetGraph" };
  return {
    title: `${event.name} · MeetGraph`,
    description: `Join the live graph for ${event.name}: see who's here and what you have in common.`,
  };
}

export default function EventPage({ params }: PageProps<"/e/[slug]">) {
  return (
    <Suspense fallback={<main className="grid h-dvh place-items-center text-dp-comment">Loading the graph…</main>}>
      <EventGraph params={params} />
    </Suspense>
  );
}

async function EventGraph({ params }: Pick<PageProps<"/e/[slug]">, "params">) {
  const event = await getEvent((await params).slug);
  if (!event) notFound();
  return <MeetGraph event={event} />;
}
