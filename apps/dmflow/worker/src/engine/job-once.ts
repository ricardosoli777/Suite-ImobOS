import type { Job } from "bullmq";
// Sem confirmação do provedor, um timeout não prova que o envio falhou.
// Persistir o estado antes do efeito impede repetir um envio de resultado incerto.
export async function runJobOnce(job: Job, work: () => Promise<void>): Promise<void> {
  if (job.data.executionState === "completed") return;
  if (["processing", "uncertain"].includes(job.data.executionState)) throw new Error("Operação com resultado incerto; revisão necessária antes de repetir");
  await job.updateData({ ...job.data, executionState: "processing" });
  try {
    await work();
    await job.updateData({ ...job.data, executionState: "completed" });
  } catch (error) {
    await job.updateData({ ...job.data, executionState: "uncertain" });
    throw error;
  }
}
