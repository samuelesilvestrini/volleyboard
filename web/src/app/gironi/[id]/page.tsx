import { notFound } from "next/navigation";
import { GroupDetailView } from "@/components/GroupDetailView";
import { getGroupDetail } from "@/db/queries";

export const dynamic = "force-dynamic";

export default async function GroupDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const groupId = Number.parseInt(id, 10);
  if (!Number.isFinite(groupId) || groupId <= 0) {
    notFound();
  }

  const detail = await getGroupDetail(groupId);
  if (!detail) {
    notFound();
  }

  return <GroupDetailView detail={detail} />;
}
