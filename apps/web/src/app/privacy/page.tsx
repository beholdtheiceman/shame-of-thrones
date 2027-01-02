import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Privacy · Shame of Thrones",
  description: "What Shame of Thrones keeps about you, who can see it, and how to have it deleted.",
};

const CONTACT = "sportlarry@gmail.com";
const UPDATED = "January 2, 2027";

/* Keep this page true to the code. If you store something new, send data to a
 * new service, or show players something new about each other, change it here
 * in the same pull request. */

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="font-display text-[12px] leading-relaxed text-brass">{title}</h2>
      <div className="mt-2.5 space-y-3">{children}</div>
    </section>
  );
}

function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

function Mail() {
  return (
    <a href={`mailto:${CONTACT}`} className="text-brass underline">
      {CONTACT}
    </a>
  );
}

export default function PrivacyPage() {
  return (
    <div className="stone-wall min-h-dvh px-4 py-6">
      <main
        className="pixel-panel mx-auto max-w-2xl px-5 py-6 text-[16px] leading-relaxed text-ink"
        style={{ fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" }}
      >
        <Link href="/" className="font-mono text-[16px] text-brass">
          ← Back to the Realm
        </Link>
        <h1 className="mt-4 font-display text-[17px] leading-relaxed text-ink">Privacy</h1>
        <p className="mt-2 text-[14px] text-ink-soft">Last updated {UPDATED}</p>

        <p className="mt-5">
          Shame of Thrones is a game about rating public restrooms, made by Larry in Raleigh, North
          Carolina. This page says what the app keeps about you, who can see it, and how to have it
          deleted. We don&rsquo;t run ads, and we don&rsquo;t sell your information.
        </p>

        <Section title="What everyone can see">
          <p>
            Your ratings are public, even to people who aren&rsquo;t signed in. Each one shows your
            player name, your House, the restroom, your score, your tags, your review, and when you
            rated it. It also shows whether you were there at the time.
          </p>
          <p>
            <strong>That means your ratings can show where you&rsquo;ve been and when.</strong>{" "}Pick a
            player name that isn&rsquo;t your real name, and skip any place you&rsquo;d rather keep to
            yourself, like one next to your home.
          </p>
          <p>
            The rankings and the Realm&rsquo;s news feed show your player name too, for example when you
            add or confirm a restroom. Photos you add are public once a moderator approves them, without
            your name on them.
          </p>
        </Section>

        <Section title="What we keep">
          <List
            items={[
              <>
                <strong>Your Google account number.</strong>{" "}When you sign in, Google shares an ID
                number, your name, your email address and your profile picture. We save only the ID
                number in our database. Your name, email and picture link stay in an encrypted sign-in
                cookie in your own browser.
              </>,
              <>
                <strong>Your player profile.</strong>{" "}Your player name, House, the date you joined,
                your notification choices, your invite code, and any banners you own.
              </>,
              <>
                <strong>What you do in the game.</strong>{" "}Ratings, reviews, photos, restrooms you add
                or confirm, reports you send, and the points you earn.
              </>,
              <>
                <strong>That you&rsquo;re old enough.</strong>{" "}We ask for your birth date once, check
                it, and throw it away. We keep only whether you passed and when.
              </>,
              <>
                <strong>Feedback you send.</strong>{" "}Your note, your player name, and what phone and
                browser you use. Only the people running the game can read it.
              </>,
              <>
                <strong>How the app is working.</strong>{" "}How long a rating takes, and whether the
                restroom finder found you one.
              </>,
              <>
                <strong>Safety notes.</strong>{" "}If something you post gets flagged, we keep a note of
                why and what a moderator decided.
              </>,
            ]}
          />
        </Section>

        <Section title="Your location">
          <p>
            Your exact location stays on your device. If you allow it, your browser uses it to show you
            on the map, find a restroom near you, and check whether you&rsquo;re close to the one
            you&rsquo;re rating. All we receive is a yes or no: were you close?
          </p>
          <p>
            On your first visit we guess your city from your internet connection, so the map opens near
            you. To show places nearby, the app asks our server about the part of the map you&rsquo;re
            looking at, in squares about a mile wide. We don&rsquo;t save the guess, and we don&rsquo;t
            keep a record of where you look in your account.
          </p>
          <p>
            We remove the hidden location and camera details from photos before saving them. If you add a
            new restroom, we do save the spot you mark for it.
          </p>
        </Section>

        <Section title="Who helps us run it">
          <p>These companies handle some information so the app can work:</p>
          <List
            items={[
              <><strong>Google</strong>{" "}signs you in.</>,
              <>
                <strong>Vercel</strong>{" "}runs the website and <strong>Neon</strong>{" "}stores the database.
                Like most web hosts, Vercel also sees your internet address.
              </>,
              <>
                <strong>Anthropic</strong>{" "}makes the AI that checks photos and reviews for unsafe
                content. It can turn down a photo or review on its own, and a person approves every photo
                before it goes public. If something is flagged, Anthropic also gets your player name and
                a short summary of your activity.
              </>,
              <>
                <strong>OpenFreeMap</strong>{" "}and <strong>OpenStreetMap</strong>{" "}send the map to your
                browser, so they can see your internet address and which part of the map you&rsquo;re
                looking at.
              </>,
            ]}
          />
          <p>We may also share information if the law requires it.</p>
        </Section>

        <Section title="On your device">
          <p>
            We use cookies only to keep you signed in. The app also saves your display choices, a copy of
            the map, and ratings waiting to send, so it works with a weak signal. Clearing this
            site&rsquo;s data in your browser removes all of it.
          </p>
        </Section>

        <Section title="How long we keep it, and how to delete it">
          <p>
            We keep your information while you have an account. To see it, fix it or delete it, email{" "}
            <Mail />{" "}from the address you sign in with, and include your player name. We&rsquo;ll take
            care of it within 30 days.
          </p>
          <p>
            When we delete your account, we delete your profile, ratings, reviews, photos and feedback. Restrooms
            you added stay on the map without your name. Photos the AI finds explicit are erased right
            away. Other rejected photos stay hidden until you ask us to delete them or your account.
          </p>
        </Section>

        <Section title="Age">
          <p>
            You have to be 13 or older to play. If you think a younger child has an account, email{" "}
            <Mail />{" "}and we&rsquo;ll remove it.
          </p>
        </Section>

        <Section title="Changes and questions">
          <p>
            If we change how we use your information, we&rsquo;ll update this page and tell you in the
            app before the change starts. Questions? Email <Mail />.
          </p>
        </Section>
      </main>
    </div>
  );
}
