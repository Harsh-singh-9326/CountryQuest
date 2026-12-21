import { MatchArena } from '../../../components/game/MatchArena';

export default async function MatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <MatchArena matchId={id} />;
}
