import { NeuralCommandCenter } from "@/components/NeuralCommandCenter";
import { requireCoreServerSession } from "@/lib/oidc";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  await requireCoreServerSession();
  return <NeuralCommandCenter />;
}
