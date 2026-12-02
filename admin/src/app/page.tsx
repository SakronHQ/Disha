import { getAdminApp, requireAdminSession } from "@/lib/firebase-admin";
import AdminLogin from "@/components/AdminLogin";
import IncidentActions from "@/components/IncidentActions";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const adminUser = await requireAdminSession();
  if (!adminUser) {
    return <AdminLogin />;
  }

  const app = getAdminApp();
  const db = app.firestore();
  const rtdb = app.database();

  const [usersSnap, devicesSnap, eventsSnap, rtdbStatusSnap] = await Promise.all([
    db.collection("users").count().get(),
    db.collection("devices").get(),
    db.collection("emergency_events").orderBy("triggeredAtMs", "desc").limit(20).get(),
    rtdb.ref("device_status").get().catch(() => null),
  ]);

  const statusMap = (rtdbStatusSnap?.val() ?? {}) as Record<string, Record<string, unknown>>;
  const onlineCount = Object.values(statusMap).filter((s) => s.online === true).length;
  const offlineCount = Math.max(0, devicesSnap.size - onlineCount);
  interface AdminEventRow {
    id: string;
    deviceId?: string;
    status?: string;
    relayCount?: number;
  }
  const events: AdminEventRow[] = eventsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<AdminEventRow, "id">),
  }));
  const activeSosCount = events.filter((e) => e.status === "active").length;

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <div>
          <h1 className="text-xl font-semibold">Disha Operations Console</h1>
          <p className="text-sm text-zinc-500">Signed in as {adminUser.email}</p>
        </div>
        <span className="rounded bg-red-600/10 px-2.5 py-1 text-xs font-medium text-red-600">
          Admin Authorized
        </span>
      </header>

      <section className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <KpiCard label="Total Users" value={usersSnap.data().count} />
        <KpiCard label="Devices" value={devicesSnap.size} />
        <KpiCard label="Active SOS" value={activeSosCount} danger={activeSosCount > 0} />
        <KpiCard label="Online" value={onlineCount} />
        <KpiCard label="Offline" value={offlineCount} />
      </section>

      <section className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="mb-3 text-base font-semibold">Recent Emergency Incidents</h2>
        {events.length === 0 ? (
          <p className="text-sm text-zinc-500">No emergency incidents recorded.</p>
        ) : (
          <div className="space-y-3">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded border border-zinc-200 p-3 dark:border-zinc-800"
              >
                <div>
                  <div className="font-mono text-sm font-medium">{ev.id}</div>
                  <div className="text-xs text-zinc-500">
                    Device: {String(ev.deviceId)} • Status: {String(ev.status)} • Relays:{" "}
                    {String(ev.relayCount ?? 0)}
                  </div>
                </div>
                <IncidentActions eventId={ev.id} status={String(ev.status)} />
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function KpiCard({ label, value, danger }: { label: string; value: number; danger?: boolean }) {
  return (
    <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${danger ? "text-red-600" : ""}`}>{value}</div>
    </div>
  );
}
