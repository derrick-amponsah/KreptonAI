import { redirect } from "next/navigation";

/** "Site is live" moved into Domain & publishing. Old links keep working. */
export default async function LivePage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  redirect(`/sites/${projectId}/domain`);
}
