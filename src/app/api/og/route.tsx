import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';
import {
  OG_GLOBI_DRAW_URI,
  OG_GLOBI_HOME_URI,
  OG_GLOBI_LOSS_URI,
  OG_GLOBI_WIN_URI,
  OG_WORLD_BG_URI,
} from './og-assets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function pickStr(sp: URLSearchParams, key: string, fallback = ''): string {
  const v = sp.get(key)?.trim();
  return v ? v.slice(0, 40) : fallback;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const type = pickStr(sp, 'type', 'home');
  const status = pickStr(sp, 'status', 'WIN').toUpperCase();
  const mode = pickStr(sp, 'mode', 'Flag Roulette');
  const me = pickStr(sp, 'me', 'Player');
  const myScore = pickStr(sp, 'myScore', '0');
  const oppScore = pickStr(sp, 'oppScore', '0');
  // Links shared before correct counts were added only carry point totals.
  const myCorrect = pickStr(sp, 'myCorrect');
  const oppCorrect = pickStr(sp, 'oppCorrect');
  const hasCounts = myCorrect !== '' && oppCorrect !== '';
  const decision = pickStr(sp, 'decision');
  const opp = pickStr(sp, 'opp', 'Challenger');
  const oppCountry = pickStr(sp, 'oppCountry', '');
  const acc = pickStr(sp, 'acc', '100');
  const rank = pickStr(sp, 'rank', '');
  const elo = pickStr(sp, 'elo', '');
  const delta = pickStr(sp, 'delta', '');
  const tier = pickStr(sp, 'tier', '');
  const record = pickStr(sp, 'record', '');
  const date = pickStr(sp, 'date', '');
  const secs = pickStr(sp, 'secs', '');
  const isAi = sp.get('ai') === '1';

  const isWin = status === 'WIN' || status === 'SOLVED';
  const isDraw = status === 'DRAW';
  const badgeBg = isWin ? '#10B981' : isDraw ? '#F59E0B' : '#F43F5E';
  const resultHeadline = isWin ? 'VICTORY' : isDraw ? 'MATCH DRAW' : 'DEFEAT';
  const cardBgGradient = isWin
    ? 'linear-gradient(135deg, #06281E 0%, #103A2E 45%, #0B111E 100%)'
    : isDraw
      ? 'linear-gradient(135deg, #2B1F09 0%, #3A2A10 45%, #0B111E 100%)'
      : 'linear-gradient(135deg, #2D0B18 0%, #3B1222 45%, #0B111E 100%)';

  const deltaNum = Number(delta);
  const deltaLabel =
    delta !== '' && !Number.isNaN(deltaNum)
      ? `${deltaNum >= 0 ? `+${deltaNum}` : deltaNum} Elo`
      : '';
  const mascotUri =
    type === 'match' || type === 'daily'
      ? isWin
        ? OG_GLOBI_WIN_URI
        : isDraw
          ? OG_GLOBI_DRAW_URI
          : OG_GLOBI_LOSS_URI
      : OG_GLOBI_HOME_URI;

  const img = new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '48px 56px',
          position: 'relative',
          background: type === 'match' || type === 'daily'
            ? cardBgGradient
            : 'linear-gradient(135deg, #0B111E 0%, #172347 55%, #0F172A 100%)',
          color: '#F8FAFC',
          fontFamily: 'sans-serif',
        }}
      >
        <img
          src={OG_WORLD_BG_URI}
          width={1200}
          height={630}
          alt=""
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '1200px',
            height: '630px',
            opacity: 0.45,
          }}
        />
        {/* Top Bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <img
              src={mascotUri}
              width={64}
              height={64}
              alt=""
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '14px',
              }}
            />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '30px', fontWeight: 900, letterSpacing: '-0.02em' }}>
                COUNTRY CLASH
              </span>
              <span style={{ fontSize: '18px', color: '#94A3B8', fontWeight: 700 }}>
                1v1 Geography Arena
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              background: '#1E293B',
              border: '2px solid #334155',
              borderRadius: '14px',
              padding: '10px 22px',
              fontSize: '22px',
              fontWeight: 800,
              color: '#FBBF24',
            }}
          >
            {mode}
          </div>
        </div>

        {/* Main Center Card */}
        {type === 'match' ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '24px',
              background: 'rgba(15, 23, 42, 0.85)',
              border: '2px solid #334155',
              borderRadius: '28px',
              padding: '36px 44px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '10px 26px',
                  borderRadius: '999px',
                  background: badgeBg,
                  color: '#0F172A',
                  fontSize: '28px',
                  fontWeight: 900,
                }}
              >
                {resultHeadline}
              </div>
              {rank ? (
                <div style={{ display: 'flex', fontSize: '26px', fontWeight: 800, color: '#38BDF8' }}>
                  Global Rank #{rank}
                </div>
              ) : isAi ? (
                <div style={{ display: 'flex', fontSize: '22px', fontWeight: 700, color: '#CBD5E1' }}>
                  AI Practice Duel
                </div>
              ) : null}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '330px' }}>
                <span style={{ fontSize: '20px', color: '#94A3B8', fontWeight: 700 }}>PLAYER</span>
                <span style={{ fontSize: '38px', fontWeight: 900, color: '#FFFFFF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{me}</span>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexDirection: 'column',
                  fontSize: '64px',
                  fontWeight: 900,
                  color: '#FACC15',
                }}
              >
                <span style={{ fontSize: '20px', color: '#94A3B8' }}>
                  {hasCounts ? 'CORRECT ANSWERS' : 'POINTS'}
                </span>
                <span>{hasCounts ? `${myCorrect} – ${oppCorrect}` : `${myScore} – ${oppScore}`}</span>
                {hasCounts && (
                  <span style={{ fontSize: '24px', color: '#CBD5E1' }}>
                    {`${myScore} pts – ${oppScore} pts`}
                  </span>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-end',
                  width: '330px',
                  gap: '6px',
                }}
              >
                <span style={{ fontSize: '20px', color: '#94A3B8', fontWeight: 700 }}>
                  OPPONENT{oppCountry ? ` · ${oppCountry.toUpperCase()}` : ''}
                </span>
                <span style={{ fontSize: '38px', fontWeight: 900, color: '#E2E8F0', maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{opp}</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '20px' }}>
              {decision && (
                <span style={{ display: 'flex', alignItems: 'center', fontSize: '24px', color: '#FACC15' }}>
                  {decision}
                </span>
              )}
              <div
                style={{
                  display: 'flex',
                  background: '#1E293B',
                  borderRadius: '14px',
                  padding: '12px 20px',
                  fontSize: '22px',
                  fontWeight: 800,
                  color: '#E2E8F0',
                }}
              >
                Accuracy: {acc}%
              </div>
              {elo ? (
                <div
                  style={{
                    display: 'flex',
                    background: '#1E293B',
                    borderRadius: '14px',
                    padding: '12px 20px',
                    fontSize: '22px',
                    fontWeight: 800,
                    color: '#34D399',
                  }}
                >
                  {elo} Elo {deltaLabel ? `(${deltaLabel})` : ''}
                </div>
              ) : null}
            </div>
          </div>
        ) : type === 'rank' ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '22px',
              background: 'rgba(15, 23, 42, 0.85)',
              border: '2px solid #334155',
              borderRadius: '28px',
              padding: '40px 44px',
            }}
          >
            <span style={{ fontSize: '22px', color: '#38BDF8', fontWeight: 800 }}>
              COMPETITIVE STANDING
            </span>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '24px' }}>
              <span style={{ fontSize: '54px', fontWeight: 900 }}>{me}</span>
              {rank ? (
                <span style={{ fontSize: '42px', fontWeight: 900, color: '#FACC15' }}>
                  Rank #{rank}
                </span>
              ) : null}
            </div>
            <div style={{ display: 'flex', gap: '20px' }}>
              <div
                style={{
                  display: 'flex',
                  background: '#1E293B',
                  borderRadius: '14px',
                  padding: '14px 24px',
                  fontSize: '26px',
                  fontWeight: 800,
                  color: '#34D399',
                }}
              >
                {elo || '1000'} Elo {tier ? `· ${tier}` : ''}
              </div>
              {record ? (
                <div
                  style={{
                    display: 'flex',
                    background: '#1E293B',
                    borderRadius: '14px',
                    padding: '14px 24px',
                    fontSize: '26px',
                    fontWeight: 800,
                    color: '#E2E8F0',
                  }}
                >
                  {record} ({acc}% WR)
                </div>
              ) : null}
            </div>
          </div>
        ) : type === 'daily' ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '20px',
              background: 'rgba(15, 23, 42, 0.85)',
              border: '2px solid #334155',
              borderRadius: '28px',
              padding: '40px 44px',
            }}
          >
            <span style={{ fontSize: '22px', color: '#FBBF24', fontWeight: 800 }}>
              DAILY CHALLENGE · {date}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <div
                style={{
                  display: 'flex',
                  padding: '8px 20px',
                  borderRadius: '999px',
                  background: badgeBg,
                  color: '#0F172A',
                  fontSize: '24px',
                  fontWeight: 900,
                }}
              >
                {status}
              </div>
              <span style={{ fontSize: '54px', fontWeight: 900, color: '#F8FAFC' }}>
                {myScore} pts in {secs || '0.0'}s
              </span>
            </div>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
              background: 'rgba(15, 23, 42, 0.85)',
              border: '2px solid #334155',
              borderRadius: '28px',
              padding: '44px',
            }}
          >
            <span style={{ fontSize: '52px', fontWeight: 900, lineHeight: 1.1 }}>
              Real-Time 1v1 World Geography Duels
            </span>
            <span style={{ fontSize: '26px', color: '#CBD5E1', fontWeight: 600 }}>
              Flag Roulette · Country Hangman · Border Battle — Play Free Instantly!
            </span>
          </div>
        )}

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '22px',
            color: '#94A3B8',
            fontWeight: 700,
          }}
        >
          <span>No Signup Required · Play 1v1 Live</span>
          <span style={{ color: '#38BDF8' }}>#CountryClash</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    },
  );

  // Buffer PNG so X/Twitterbot always receives an explicit Content-Length header
  const pngBuffer = await img.arrayBuffer();
  return new Response(pngBuffer, {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Content-Length': String(pngBuffer.byteLength),
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
