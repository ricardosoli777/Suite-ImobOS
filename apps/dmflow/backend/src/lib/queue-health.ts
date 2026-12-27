import { instagramEventsQueue } from "./queue";

export async function checkEventQueue() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const [counts, workers] = await Promise.race([
      Promise.all([
        instagramEventsQueue.getJobCounts("waiting", "active", "failed", "completed"),
        instagramEventsQueue.getWorkers(),
      ]),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), 5_000); }),
    ]);
    return { connected: true, workerCount: workers.length, counts };
  } catch {
    return { connected: false, workerCount: 0, counts: {}, error: "Não foi possível consultar a fila de eventos" };
  } finally {
    clearTimeout(timer);
  }
}
