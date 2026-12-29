import Link from "next/link";
import { notFound } from "next/navigation";
import { Treasury } from "@/components/Treasury";
import { SHOP_OPEN } from "@/lib/flags";

export default function TreasuryPage() {
  if (!SHOP_OPEN) notFound();
  return (
    <div>
      <div className="mx-auto max-w-2xl px-4 pt-4">
        <Link href="/" className="font-mono text-[13px] text-brass">
          ← Back to the Realm
        </Link>
      </div>
      <Treasury />
    </div>
  );
}
