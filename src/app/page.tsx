import Link from 'next/link';
import { LivePlayersBadge } from '@/components/ui/LivePlayersBadge';
import { PixelIcon } from '@/components/ui/PixelIcon';

const actions = [
  ['play', 'swords', 'Play Online'],
  ['play-ai', 'bot', 'Play vs AI'],
  ['daily', 'daily', 'Daily Challenge'],
] as const;

export default function MainMenu() {
  return (
    <div className="title-screen">
      <h1>
        <img src="/title.svg" alt="Country Clash" fetchPriority="high" width="630" height="290" />
      </h1>
      <LivePlayersBadge />
      <nav aria-label="Play" className="game-actions">
        {actions.map(([href, icon, label]) => (
          <Link key={href} className={'arcade ' + icon} href={'/' + href}>
            <PixelIcon name={icon} />
            {label}
            <i />
          </Link>
        ))}
      </nav>
    </div>
  );
}
