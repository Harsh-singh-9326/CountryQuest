import { LeaderboardView } from '../../components/leaderboard/LeaderboardView';

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  return (
    <LeaderboardView
      initialPeriod={(await searchParams).period === 'friends' ? 'friends' : 'global'}
    />
  );
}
