import { GroupsDirectory } from "@/components/GroupsDirectory";
import { listGroups } from "@/db/queries";

export const dynamic = "force-dynamic";

export default async function GironiPage() {
  const groups = await listGroups();
  return <GroupsDirectory initialGroups={groups} />;
}
