import CreateEvent from "@/components/CreateEvent";

const STEPS = [
  ["Create your event", "Give it a name. You get a link for attendees and a private one for you."],
  ["Put the QR code up", "Attendees scan it and answer a few quick questions. No app, no account."],
  ["Watch the room connect", "Everyone appears on a live graph, linked by what they have in common, with suggestions of who to meet. After 7 days it all disappears."],
];

export default function Home() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-6xl gap-12 px-5 py-10 md:grid-cols-[1.2fr_1fr] md:items-center md:gap-16 md:px-10 md:py-16">
      <section className="space-y-8">
        <p className="text-lg font-semibold tracking-tight">
          Meet<span className="text-dp-purple">Graph</span>
        </p>
        <div className="space-y-4">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight md:text-6xl">
            A live networking graph for your event
          </h1>
          <p className="max-w-xl text-lg text-dp-fg/80">
            Attendees scan, answer a few quick questions, and see who in the room shares their work, interests and projects. The
            shared topic is the conversation starter.
          </p>
        </div>
        <ol className="space-y-4">
          {STEPS.map(([title, body], i) => (
            <li key={title} className="flex gap-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-dp-selection font-semibold text-dp-purple">{i + 1}</span>
              <div>
                <p className="font-medium">{title}</p>
                <p className="text-sm text-dp-comment">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Start an event</h2>
        <CreateEvent />
      </section>
    </main>
  );
}
