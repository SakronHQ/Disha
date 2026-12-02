"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function IncidentActions({
  eventId,
  status,
}: {
  eventId: string;
  status: string;
}) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function act(action: "acknowledge" | "resolve") {
    setBusy(true);
    try {
      await fetch(`/api/incidents/${encodeURIComponent(eventId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex gap-2">
      {status === "active" && (
        <button
          onClick={() => act("acknowledge")}
          disabled={busy}
          className="rounded border border-amber-600 px-3 py-1 text-xs font-medium text-amber-600 hover:bg-amber-600/10"
        >
          Acknowledge
        </button>
      )}
      {status !== "resolved" && (
        <button
          onClick={() => act("resolve")}
          disabled={busy}
          className="rounded bg-zinc-900 px-3 py-1 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          Resolve
        </button>
      )}
    </div>
  );
}
