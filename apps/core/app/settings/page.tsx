import { SettingsView } from "@/components/SettingsView";
import { requireCoreServerSession } from "@/lib/oidc";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireCoreServerSession();
  return <SettingsView />;
}
