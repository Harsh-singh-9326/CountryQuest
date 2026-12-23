import { LeaderboardView } from '../../components/leaderboard/LeaderboardView';

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const periodParam = (await searchParams).period;
  const initialPeriod =
    periodParam === 'friends' ||
    periodParam === 'countries' ||
    periodParam === 'weekly' ||
    periodParam === 'monthly'
      ? periodParam
      : 'global';

  return <LeaderboardView initialPeriod={initialPeriod} />;
}
