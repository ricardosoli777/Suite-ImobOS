export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startWhatsappBriefingScheduler } = await import("@/lib/briefing-scheduler");
    startWhatsappBriefingScheduler();
  }
}
