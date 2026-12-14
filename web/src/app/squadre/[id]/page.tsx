import { notFound } from "next/navigation";
import { TeamDetailView } from "@/components/TeamDetailView";
import { getTeamDetail } from "@/db/queries";

export const dynamic = "force-dynamic";

export default async function TeamDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const teamId = Number.parseInt(id, 10);
  if (!Number.isFinite(teamId) || teamId <= 0) {
    notFound();
  }

  const detail = await getTeamDetail(teamId);
  if (!detail) {
    notFound();
  }

  return <TeamDetailView detail={detail} />;
}
