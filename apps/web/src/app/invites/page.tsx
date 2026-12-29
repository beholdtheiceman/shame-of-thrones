import Link from "next/link";
import { notFound } from "next/navigation";
import { InviteFriends } from "@/components/InviteFriends";
import { sessionInfo } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export default async function InvitesPage() {
  const info = await sessionInfo();
  if (info.kind !== "user" || info.user.role !== "moderator") notFound();

  return (
    <div className="stone-wall min-h-dvh px-4 py-6">
      <div className="mx-auto max-w-md">
        <Link href="/" className="inline-flex min-h-11 items-center font-mono text-[17px] text-brass underline">
          Back to the map
        </Link>
        <h1 className="mt-2 font-display text-[15px] leading-relaxed text-ink">Invite friends</h1>
        <InviteFriends />
      </div>
    </div>
  );
}
