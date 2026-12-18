import CreateEvent from "@/components/CreateEvent";
import LandingDemo from "@/components/LandingDemo";
import { DP } from "@/components/colors";
import { svgPath, type Shape } from "@/components/shapes";

const STEPS: { title: string; body: string; color: string; shape: Shape }[] = [
  { title: "Create your event", body: "Give it a name. You get a link for attendees and a private one for you.", color: DP.cyan, shape: "hexagon" },
  { title: "Put the QR code up", body: "Attendees scan it and answer a few quick questions. No app, no account.", color: DP.green, shape: "triangle" },
  {
    title: "Watch the room connect",
    body: "Everyone appears on a live graph, linked by what they have in common, with suggestions of who to meet. After 7 days it all disappears.",
    color: DP.pink,
    shape: "diamond",
  },
];

export default function Home() {
  return (
    <main>
      <LandingDemo />

      <section className="mx-auto max-w-6xl px-5 py-20 md:px-10 md:py-28">
        <h2 className="max-w-2xl text-3xl font-semibold tracking-tight text-balance md:text-4xl">
          Three steps, and the room <span className="text-dp-pink">connects itself</span>.
        </h2>
        <ol className="mt-10 grid gap-4 md:grid-cols-3 md:gap-5">
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              className="rounded-2xl border p-6"
              style={{ borderColor: `${s.color}40`, background: `linear-gradient(160deg, ${s.color}1A, ${s.color}05 60%)` }}
            >
              <div className="flex items-center justify-between">
                <svg viewBox="0 0 40 40" width={36} height={36} aria-hidden>
                  <path d={svgPath(s.shape, 20, 20, 13)} fill={s.color} />
                </svg>
                <span className="text-sm font-semibold tabular-nums" style={{ color: s.color }}>
                  Step {i + 1}
                </span>
              </div>
              <h3 className="mt-6 text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 text-dp-fg/75">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="create" className="scroll-mt-6 border-t border-dp-selection/70 bg-[radial-gradient(60%_80%_at_85%_0%,rgb(149_128_255/0.14),transparent_70%)]">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 md:grid-cols-[1fr_1.1fr] md:gap-16 md:px-10 md:py-28">
          <div className="space-y-4">
            <h2 className="text-3xl font-semibold tracking-tight text-balance md:text-5xl">
              Start <span className="text-dp-purple">your event</span>.
            </h2>
            <p className="max-w-md text-lg text-dp-fg/80">
              Name it and you’re done. Attendees answer the starter questions, or edit them on your organiser page.
            </p>
            <ul className="space-y-2 pt-2 text-dp-fg/80">
              {[
                [DP.green, "Free, no sign-up"],
                [DP.cyan, "One QR code, no app for attendees"],
                [DP.orange, "Deleted automatically after 7 days"],
              ].map(([c, t]) => (
                <li key={t} className="flex items-center gap-3">
                  <span className="size-2 rounded-full" style={{ background: c }} />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <CreateEvent />
        </div>
      </section>
    </main>
  );
}
