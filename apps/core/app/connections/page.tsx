import { ConnectionsView } from "@/components/ConnectionsView";
import { requireCoreServerSession } from "@/lib/oidc";

export const dynamic = "force-dynamic";

export default async function ConnectionsPage() {
  await requireCoreServerSession();
  return <ConnectionsView />;
}
