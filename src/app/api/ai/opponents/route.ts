import { NextResponse } from 'next/server';
import { getBotConfig, resetBotConfigCache } from '../../../../../server/bots/bot-config.js';
import { listBotIdentities } from '../../../../../server/bots/bot-identities.js';

export async function GET() {
  resetBotConfigCache();
  const cfg = getBotConfig();
  const identities = listBotIdentities();
  return NextResponse.json({
    identities,
    countries: cfg.countries,
    difficulties: Object.values(cfg.difficulties),
    personalities: Object.values(cfg.personalities),
    enabledModes: cfg.enabledModes,
    countrySelectionWeights: cfg.countrySelection,
  });
}
