import { TeamsDirectoryView } from "@/components/TeamsDirectoryView";
import { listTeamsDirectory } from "@/db/queries";

export const dynamic = "force-dynamic";

export default async function SquadrePage() {
  const data = await listTeamsDirectory({ limit: 60 });
  return (
    <TeamsDirectoryView
      initialTeams={data.teams}
      initialTotal={data.total}
    />
  );
}
