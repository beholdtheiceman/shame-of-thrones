import Link from "next/link";
import { FeedbackForm } from "@/components/FeedbackForm";
import { listFeedback, type FeedbackKind } from "@/lib/server/feedback";
import { sessionInfo } from "@/lib/server/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Feedback · Shame of Thrones" };

const KIND_LABEL: Record<FeedbackKind, string> = {
  broken: "Something broke", confusing: "Confusing", idea: "Idea", love: "Liked it",
};

export default async function FeedbackPage() {
  const info = await sessionInfo();
  const moderator = info.kind === "user" && info.user.role === "moderator";
  const items = moderator ? await listFeedback() : [];

  return (
    <div className="stone-wall min-h-dvh px-4 py-6">
      <main className="mx-auto max-w-md">
        <Link href="/" className="inline-flex min-h-11 items-center font-mono text-[17px] text-brass underline">
          Back to the map
        </Link>
        <h1 className="mt-2 font-display text-[15px] leading-relaxed text-ink">Send feedback</h1>
        {info.kind === "user" ? (
          <FeedbackForm />
        ) : (
          <p className="pixel-panel mt-4 p-4 text-[17px] leading-snug text-ink">
            Sign in on the map first, so Larry knows who it&rsquo;s from. If you can&rsquo;t sign in, use the
            contact on the <Link href="/privacy" className="text-brass underline">privacy page</Link>.
          </p>
        )}

        {moderator && (
          <section className="mt-8">
            <h2 className="font-mono text-[19px] text-ink">What players said ({items.length})</h2>
            {items.length === 0 && <p className="mt-2 font-mono text-[17px] text-ink-soft">Nothing yet.</p>}
            <ul className="mt-3 space-y-3">
              {items.map((item) => (
                <li key={item.id} className="border-2 border-vellum-line bg-vellum-raised p-3">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3 font-mono text-[17px] leading-tight text-brass-strong">
                    <span>{KIND_LABEL[item.kind]}</span>
                    <span className="text-[15px] text-ink-soft">
                      {item.from}, {new Date(item.createdAt).toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" })}
                    </span>
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-[17px] leading-snug text-ink [overflow-wrap:anywhere]">{item.text}</p>
                  {item.device && <p className="mt-2 font-mono text-[14px] leading-tight text-ink-soft">{item.device}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
