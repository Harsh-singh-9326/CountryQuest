/**
 * Canonical Globi Mascot Vector Rig & All 16 Original Emote Expressions.
 * Proportions: 120x120 transparent canvas, centered explorer globe (r=31 at 60,66),
 * consistent continents, pith explorer helmet, expressive eyes & flexible mouth.
 * Zero baked-in text, zero watermarks, zero national stereotypes.
 */

export function buildGlobiBodySvg(options?: {
  hatTilt?: number;
  sootHat?: boolean;
  hideNormalEyes?: boolean;
  hideNormalArms?: boolean;
}): string {
  const hatTilt = options?.hatTilt ?? -6;
  const hatColor = options?.sootHat ? '#9CA3AF' : '#EAB308';
  const hatBand = options?.sootHat ? '#4B5563' : '#B45309';

  return `
  <defs>
    <radialGradient id="globiOcean" cx="38%" cy="32%" r="68%">
      <stop offset="0%" stop-color="#60A5FA"/>
      <stop offset="55%" stop-color="#2563EB"/>
      <stop offset="100%" stop-color="#1E3A8A"/>
    </radialGradient>
    <clipPath id="globiClip">
      <circle cx="60" cy="66" r="30"/>
    </clipPath>
  </defs>

  <!-- Little Explorer Boots -->
  <ellipse cx="47" cy="98" rx="7.5" ry="4.5" fill="#78350F" stroke="#0F172A" stroke-width="2.5"/>
  <ellipse cx="73" cy="98" rx="7.5" ry="4.5" fill="#78350F" stroke="#0F172A" stroke-width="2.5"/>

  <!-- Globe Body -->
  <circle cx="60" cy="66" r="30" fill="url(#globiOcean)" stroke="#0F172A" stroke-width="3"/>

  <!-- Stylized Rounded Continents -->
  <g clip-path="url(#globiClip)" fill="#22C55E" stroke="#15803D" stroke-width="1">
    <path d="M35 50 C42 46, 51 49, 49 57 C47 64, 54 68, 50 75 C46 80, 38 77, 36 69 C33 61, 30 54, 35 50 Z"/>
    <path d="M68 44 C76 42, 86 48, 84 56 C82 62, 76 61, 73 66 C70 72, 78 78, 73 84 C68 88, 62 82, 64 73 C66 64, 62 47, 68 44 Z"/>
    <path d="M51 86 C56 83, 64 85, 65 92 C60 95, 52 94, 51 86 Z"/>
  </g>

  <!-- Glossy Highlight -->
  <path d="M39 51 A24 24 0 0 1 58 40" fill="none" stroke="#DBEAFE" stroke-width="3" stroke-linecap="round" opacity="0.55"/>

  <!-- Signature Explorer Pith Hat -->
  <g transform="rotate(${hatTilt} 60 36)">
    <path d="M39 38 C40 24, 80 24, 81 38 Z" fill="${hatColor}" stroke="#0F172A" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M39 36 Q60 39 81 36" fill="none" stroke="${hatBand}" stroke-width="3.2"/>
    <ellipse cx="60" cy="39" rx="27" ry="5.5" fill="${hatColor}" stroke="#0F172A" stroke-width="2.6"/>
  </g>

  ${
    options?.hideNormalArms
      ? ''
      : `
  <!-- Left & Right Small Arms -->
  <path d="M31 68 C22 69, 20 75, 24 78" fill="none" stroke="#0F172A" stroke-width="3.2" stroke-linecap="round"/>
  <circle cx="24" cy="78" r="4.2" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.2"/>
  <path d="M89 68 C98 69, 100 75, 96 78" fill="none" stroke="#0F172A" stroke-width="3.2" stroke-linecap="round"/>
  <circle cx="96" cy="78" r="4.2" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.2"/>
  `
  }

  ${
    options?.hideNormalEyes
      ? ''
      : `
  <!-- Large Expressive Eyes -->
  <ellipse cx="50" cy="61" rx="6.2" ry="7.2" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.2"/>
  <ellipse cx="70" cy="61" rx="6.2" ry="7.2" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.2"/>
  `
  }
  `;
}

export function getGlobiEmoteInnerSvg(emoteId: string): string {
  switch (emoteId) {
    case 'geography_exe_stopped':
      return (
        buildGlobiBodySvg({ hatTilt: -10, hideNormalEyes: true, hideNormalArms: true }) +
        `
        <!-- Squinted >< eyes -->
        <path d="M44 57 L52 61 L44 65" fill="none" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M76 57 L68 61 L76 65" fill="none" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Wavy dismayed mouth -->
        <path d="M51 77 Q55 73 60 77 Q65 81 69 77" fill="none" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round"/>
        <!-- Facepalm hand over left face -->
        <path d="M31 68 C25 58, 36 52, 46 58" fill="none" stroke="#0F172A" stroke-width="3.2" stroke-linecap="round"/>
        <ellipse cx="48" cy="60" rx="6.5" ry="7.5" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.3"/>
        <path d="M89 68 C97 71, 98 77, 94 80" fill="none" stroke="#0F172A" stroke-width="3.2" stroke-linecap="round"/>
        <circle cx="94" cy="80" r="4.2" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.2"/>
        <!-- Comic error sparks (no text!) -->
        <g class="globi-prop">
          <path d="M26 26 L34 34 M34 26 L26 34" stroke="#F43F5E" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M90 22 L90 31" stroke="#F43F5E" stroke-width="3.4" stroke-linecap="round"/>
          <circle cx="90" cy="36" r="2" fill="#F43F5E"/>
        </g>
        `
      );

    case 'map_upside_down':
      return (
        buildGlobiBodySvg({ hatTilt: 5, hideNormalArms: true }) +
        `
        <!-- Surprised wide pupils looking down at upside-down map -->
        <circle cx="50" cy="63" r="3" fill="#0F172A"/>
        <circle cx="70" cy="63" r="3" fill="#0F172A"/>
        <circle cx="51" cy="62" r="1.1" fill="#FFFFFF"/>
        <circle cx="71" cy="62" r="1.1" fill="#FFFFFF"/>
        <!-- Small O mouth -->
        <ellipse cx="60" cy="76" rx="4" ry="5" fill="#0F172A"/>
        <!-- Upside-down folded paper map held in front -->
        <g class="globi-prop" transform="rotate(174 60 88)">
          <polygon points="34,76 50,72 70,77 86,73 86,98 70,102 50,97 34,101" fill="#FEF3C7" stroke="#0F172A" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M50 72 L50 97 M70 77 L70 102" stroke="#D97706" stroke-width="1.5"/>
          <path d="M40 85 Q52 80 62 88 T80 86" fill="none" stroke="#EF4444" stroke-width="2" stroke-dasharray="3 2"/>
        </g>
        <circle cx="32" cy="78" r="4.2" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.2"/>
        <circle cx="88" cy="78" r="4.2" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.2"/>
        `
      );

    case 'where_am_i':
      return (
        buildGlobiBodySvg({ hatTilt: 14, hideNormalEyes: true }) +
        `
        <!-- Spiral dizzy eyes -->
        <circle cx="50" cy="61" r="6.5" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.2"/>
        <path d="M50 61 m0 -3 a3 3 0 1 1 -2.8 4 a4.5 4.5 0 1 1 5.6 -1" fill="none" stroke="#0F172A" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="70" cy="61" r="6.5" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.2"/>
        <path d="M70 61 m0 -3 a3 3 0 1 1 -2.8 4 a4.5 4.5 0 1 1 5.6 -1" fill="none" stroke="#0F172A" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M52 77 Q60 72 68 77" fill="none" stroke="#0F172A" stroke-width="2.5" stroke-linecap="round"/>
        <!-- Orbiting golden stars -->
        <g class="globi-orbit-stars">
          <polygon points="24,26 26,31 31,31 27,34 28,39 24,36 20,39 21,34 17,31 22,31" fill="#FACC15" stroke="#0F172A" stroke-width="1.4"/>
          <polygon points="94,24 96,29 101,29 97,32 98,37 94,34 90,37 91,32 87,29 92,29" fill="#FACC15" stroke="#0F172A" stroke-width="1.4"/>
          <circle cx="60" cy="14" r="3" fill="#FDE047" stroke="#0F172A" stroke-width="1.3"/>
        </g>
        `
      );

    case 'wrong_country_again':
      return (
        buildGlobiBodySvg({ hatTilt: -8, hideNormalArms: true }) +
        `
        <!-- Sheepish sideways eyes -->
        <circle cx="52" cy="61" r="3" fill="#0F172A"/>
        <circle cx="72" cy="61" r="3" fill="#0F172A"/>
        <circle cx="53" cy="60" r="1" fill="#FFFFFF"/>
        <circle cx="73" cy="60" r="1" fill="#FFFFFF"/>
        <!-- Embarrassed blush cheeks + crooked grin -->
        <ellipse cx="42" cy="69" rx="4.5" ry="2.6" fill="#FB7185" opacity="0.7"/>
        <ellipse cx="78" cy="69" rx="4.5" ry="2.6" fill="#FB7185" opacity="0.7"/>
        <path d="M51 75 Q57 79 68 74" fill="none" stroke="#0F172A" stroke-width="2.5" stroke-linecap="round"/>
        <!-- Comic sweat drop -->
        <path class="globi-prop" d="M88 45 C92 51, 92 56, 88 56 C84 56, 84 51, 88 45 Z" fill="#38BDF8" stroke="#0F172A" stroke-width="1.6"/>
        <!-- One hand pointing right awkwardly, one scratching head -->
        <path d="M31 66 C22 58, 25 46, 36 42" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <circle cx="37" cy="42" r="4" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.1"/>
        <path d="M89 67 L104 62" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <circle cx="105" cy="61" r="4.2" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.1"/>
        `
      );

    case 'geography_genius':
      return (
        buildGlobiBodySvg({ hatTilt: -4, hideNormalEyes: true }) +
        `
        <!-- Confident smirk -->
        <path d="M50 74 Q60 83 72 72" fill="none" stroke="#0F172A" stroke-width="2.8" stroke-linecap="round"/>
        <!-- Cool dark sunglasses -->
        <g class="globi-prop">
          <rect x="40" y="54" width="17" height="12" rx="3.5" fill="#0F172A" stroke="#0F172A" stroke-width="2"/>
          <rect x="63" y="54" width="17" height="12" rx="3.5" fill="#0F172A" stroke="#0F172A" stroke-width="2"/>
          <line x1="57" y1="59" x2="63" y2="59" stroke="#0F172A" stroke-width="2.6"/>
          <line x1="43" y1="57" x2="48" y2="62" stroke="#93C5FD" stroke-width="2" stroke-linecap="round"/>
          <line x1="66" y1="57" x2="71" y2="62" stroke="#93C5FD" stroke-width="2" stroke-linecap="round"/>
        </g>
        <!-- Sparkle -->
        <path d="M96 42 L99 48 L105 51 L99 54 L96 60 L93 54 L87 51 L93 48 Z" fill="#FDE047" stroke="#0F172A" stroke-width="1.3"/>
        `
      );

    case 'my_last_brain_cell':
      return (
        buildGlobiBodySvg({ hatTilt: 8 }) +
        `
        <!-- Derpy misaligned pupils -->
        <circle cx="46" cy="59" r="3" fill="#0F172A"/>
        <circle cx="74" cy="64" r="3" fill="#0F172A"/>
        <circle cx="47" cy="58" r="1" fill="#FFFFFF"/>
        <circle cx="75" cy="63" r="1" fill="#FFFFFF"/>
        <!-- Crooked derpy tongue out -->
        <path d="M51 75 Q60 77 69 75" fill="none" stroke="#0F172A" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M60 76 C60 84, 67 84, 67 76 Z" fill="#FB7185" stroke="#0F172A" stroke-width="1.8"/>
        <!-- Bouncing tiny pink brain icon above head -->
        <g class="globi-prop">
          <path d="M52 16 C49 16, 48 21, 51 23 C49 26, 54 29, 60 27 C66 29, 71 26, 69 23 C72 21, 71 16, 68 16 C65 13, 55 13, 52 16 Z" fill="#F472B6" stroke="#0F172A" stroke-width="2"/>
          <path d="M60 15 L60 26" stroke="#BE185D" stroke-width="1.5"/>
        </g>
        `
      );

    case 'cant_stop_laughing':
      return (
        buildGlobiBodySvg({ hatTilt: -14, hideNormalEyes: true }) +
        `
        <!-- Happy curved ^^ laughing eyes -->
        <path d="M44 61 Q50 53 56 61" fill="none" stroke="#0F172A" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M64 61 Q70 53 76 61" fill="none" stroke="#0F172A" stroke-width="2.8" stroke-linecap="round"/>
        <!-- Wide open laughing mouth -->
        <path d="M47 69 Q60 86 73 69 Z" fill="#7F1D1D" stroke="#0F172A" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M53 77 Q60 73 67 77 Q60 82 53 77 Z" fill="#FB7185"/>
        <!-- Joy tears flying sideways -->
        <path d="M35 58 C29 55, 28 61, 33 63 Z" fill="#38BDF8" stroke="#0F172A" stroke-width="1.4"/>
        <path d="M85 58 C91 55, 92 61, 87 63 Z" fill="#38BDF8" stroke="#0F172A" stroke-width="1.4"/>
        `
      );

    case 'how_did_you_know':
      return (
        buildGlobiBodySvg({ hatTilt: -12, hideNormalEyes: true }) +
        `
        <!-- Giant shocked bulging eyes -->
        <circle cx="49" cy="58" r="8.2" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.3"/>
        <circle cx="71" cy="58" r="8.2" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.3"/>
        <circle cx="49" cy="58" r="2.6" fill="#0F172A"/>
        <circle cx="71" cy="58" r="2.6" fill="#0F172A"/>
        <!-- Huge jaw-dropped O mouth -->
        <ellipse cx="60" cy="79" rx="7.5" ry="9.5" fill="#7F1D1D" stroke="#0F172A" stroke-width="2.5"/>
        <ellipse cx="60" cy="84" rx="4.5" ry="3" fill="#FB7185"/>
        <!-- Shock lines -->
        <path d="M22 44 L30 49 M20 56 L28 57 M98 44 L90 49 M100 56 L92 57" stroke="#FBBF24" stroke-width="2.8" stroke-linecap="round"/>
        `
      );

    case 'suspicious_globe':
      return (
        buildGlobiBodySvg({ hatTilt: -2, hideNormalEyes: true }) +
        `
        <!-- Narrowed suspicious half-lidded eyes -->
        <rect x="43" y="57" width="14" height="7" rx="2" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.2"/>
        <rect x="63" y="57" width="14" height="7" rx="2" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.2"/>
        <line x1="41" y1="56" x2="57" y2="58" stroke="#0F172A" stroke-width="2.8" stroke-linecap="round"/>
        <line x1="63" y1="58" x2="79" y2="56" stroke="#0F172A" stroke-width="2.8" stroke-linecap="round"/>
        <circle cx="53" cy="61" r="2.4" fill="#0F172A"/>
        <circle cx="73" cy="61" r="2.4" fill="#0F172A"/>
        <!-- Flat skeptical line mouth -->
        <path d="M51 76 L69 75" fill="none" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round"/>
        `
      );

    case 'i_was_so_close':
      return (
        buildGlobiBodySvg({ hatTilt: -10, hideNormalArms: true }) +
        `
        <!-- Focused straining eyes looking right -->
        <circle cx="53" cy="61" r="3" fill="#0F172A"/>
        <circle cx="73" cy="61" r="3" fill="#0F172A"/>
        <path d="M50 75 Q60 72 68 76" fill="none" stroke="#0F172A" stroke-width="2.5" stroke-linecap="round"/>
        <!-- Left arm back, right arm reaching desperately toward map pin -->
        <path d="M31 68 C22 72, 18 76, 16 78" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <circle cx="16" cy="78" r="4" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.1"/>
        <path d="M89 65 L100 58" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <circle cx="101" cy="57" r="4.2" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.1"/>
        <!-- Out-of-reach red map pin -->
        <g class="globi-prop">
          <path d="M111 32 C106 32, 103 36, 103 40 C103 46, 111 53, 111 53 C111 53, 119 46, 119 40 C119 36, 116 32, 111 32 Z" fill="#F43F5E" stroke="#0F172A" stroke-width="2"/>
          <circle cx="111" cy="39" r="3" fill="#FFFFFF"/>
        </g>
        `
      );

    case 'too_easy':
      return (
        buildGlobiBodySvg({ hatTilt: -8, hideNormalArms: true }) +
        `
        <!-- Relaxed winking grin -->
        <circle cx="50" cy="61" r="2.9" fill="#0F172A"/>
        <circle cx="70" cy="61" r="2.9" fill="#0F172A"/>
        <circle cx="51" cy="60" r="1" fill="#FFFFFF"/>
        <circle cx="71" cy="60" r="1" fill="#FFFFFF"/>
        <path d="M49 74 Q60 82 71 73" fill="none" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round"/>
        <!-- Casual hip arm & raised finger spinning mini globe -->
        <path d="M31 68 C23 70, 24 80, 32 82" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <circle cx="32" cy="82" r="4" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.1"/>
        <path d="M89 65 L94 49" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <circle cx="94" cy="48" r="4" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.1"/>
        <!-- Mini spinning globe on fingertip -->
        <g class="globi-prop">
          <circle cx="94" cy="35" r="9.5" fill="#38BDF8" stroke="#0F172A" stroke-width="2"/>
          <path d="M89 31 Q94 34 98 30 M88 38 Q95 35 100 39" fill="none" stroke="#22C55E" stroke-width="3" stroke-linecap="round"/>
        </g>
        `
      );

    case 'geography_tears':
      return (
        buildGlobiBodySvg({ hatTilt: 8, hideNormalEyes: true }) +
        `
        <!-- Crying shut eyes -->
        <path d="M44 62 Q50 57 56 62" fill="none" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M64 62 Q70 57 76 62" fill="none" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round"/>
        <!-- Wailing mouth -->
        <path d="M49 78 Q60 70 71 78 Q60 85 49 78 Z" fill="#7F1D1D" stroke="#0F172A" stroke-width="2.3"/>
        <!-- Twin cartoon waterfalls of tears -->
        <g class="globi-tears">
          <path d="M46 64 C42 74, 42 86, 44 96 L50 96 C50 86, 50 74, 49 64 Z" fill="#38BDF8" opacity="0.88"/>
          <path d="M71 64 C70 74, 70 86, 70 96 L76 96 C78 86, 78 74, 74 64 Z" fill="#38BDF8" opacity="0.88"/>
        </g>
        `
      );

    case 'atlas_champion':
      return (
        buildGlobiBodySvg({ hatTilt: -6, hideNormalArms: true }) +
        `
        <!-- Joyful eyes & huge victory grin -->
        <circle cx="50" cy="61" r="3" fill="#0F172A"/>
        <circle cx="70" cy="61" r="3" fill="#0F172A"/>
        <circle cx="51" cy="60" r="1.1" fill="#FFFFFF"/>
        <circle cx="71" cy="60" r="1.1" fill="#FFFFFF"/>
        <path d="M48 73 Q60 85 72 73 Z" fill="#7F1D1D" stroke="#0F172A" stroke-width="2.2"/>
        <!-- Both arms raised holding golden trophy overhead -->
        <path d="M32 60 C27 46, 36 32, 46 28" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <path d="M88 60 C93 46, 84 32, 74 28" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <g class="globi-prop">
          <path d="M49 11 L71 11 L68 23 C66 28, 54 28, 52 23 Z" fill="#FACC15" stroke="#0F172A" stroke-width="2.2"/>
          <rect x="57" y="25" width="6" height="5" fill="#EAB308" stroke="#0F172A" stroke-width="1.8"/>
          <rect x="52" y="30" width="16" height="4" rx="1.5" fill="#CA8A04" stroke="#0F172A" stroke-width="1.8"/>
          <circle cx="24" cy="24" r="3" fill="#F43F5E"/>
          <rect x="92" y="20" width="5" height="5" transform="rotate(25 94 22)" fill="#34D399"/>
          <circle cx="99" cy="40" r="2.5" fill="#FBBF24"/>
          <rect x="20" y="42" width="4" height="4" fill="#60A5FA"/>
        </g>
        <circle cx="47" cy="29" r="3.8" fill="#F8FAFC" stroke="#0F172A" stroke-width="2"/>
        <circle cx="73" cy="29" r="3.8" fill="#F8FAFC" stroke="#0F172A" stroke-width="2"/>
        `
      );

    case 'respect':
      return (
        buildGlobiBodySvg({ hatTilt: -3, hideNormalArms: true }) +
        `
        <!-- Warm respectful eyes & smile -->
        <circle cx="50" cy="61" r="3" fill="#0F172A"/>
        <circle cx="70" cy="61" r="3" fill="#0F172A"/>
        <circle cx="51" cy="60" r="1.1" fill="#FFFFFF"/>
        <circle cx="71" cy="60" r="1.1" fill="#FFFFFF"/>
        <path d="M51 74 Q60 81 69 74" fill="none" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round"/>
        <!-- Left arm relaxed, right arm raised in crisp salute to hat brim -->
        <path d="M31 68 C23 71, 24 78, 28 80" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <circle cx="28" cy="80" r="4" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.1"/>
        <path d="M89 66 C98 56, 94 42, 82 39" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <ellipse cx="80" cy="39" rx="5.5" ry="3.8" transform="rotate(-15 80 39)" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.1"/>
        `
      );

    case 'brain_explosion':
      return (
        buildGlobiBodySvg({ hatTilt: 18, sootHat: true }) +
        `
        <!-- Comic star-burst explosion behind hat -->
        <g class="globi-prop">
          <polygon points="60,6 67,18 82,11 77,25 94,26 81,36 91,48 76,45 60,55 44,45 29,48 39,36 26,26 43,25 38,11 53,18" fill="#F97316" fill-opacity="0.88" stroke="#0F172A" stroke-width="2.2" stroke-linejoin="round"/>
          <polygon points="60,13 65,22 75,18 71,27 81,29 72,35 76,43 60,39 44,43 48,35 39,29 49,27 45,18 55,22" fill="#FDE047"/>
        </g>
        <!-- Wide bewildered eyes + squiggly mouth -->
        <circle cx="50" cy="61" r="2.6" fill="#0F172A"/>
        <circle cx="70" cy="61" r="2.6" fill="#0F172A"/>
        <path d="M51 77 Q56 74 60 77 Q64 80 69 77" fill="none" stroke="#0F172A" stroke-width="2.5" stroke-linecap="round"/>
        `
      );

    case 'liberty_blaster':
      return (
        buildGlobiBodySvg({ hatTilt: -8, hideNormalEyes: true, hideNormalArms: true }) +
        `
        <!-- Star-spangled dark shades + fearless grin -->
        <rect x="40" y="54" width="17" height="11" rx="3" fill="#1E3A8A" stroke="#0F172A" stroke-width="2"/>
        <rect x="63" y="54" width="17" height="11" rx="3" fill="#B91C1C" stroke="#0F172A" stroke-width="2"/>
        <line x1="57" y1="59" x2="63" y2="59" stroke="#FACC15" stroke-width="2.5"/>
        <polygon points="48,56 49.5,59 52.5,59 50,61 51,64 48,62 45,64 46,61 43.5,59 46.5,59" fill="#FFFFFF"/>
        <path d="M50 74 Q60 83 72 72" fill="none" stroke="#0F172A" stroke-width="2.7" stroke-linecap="round"/>
        <!-- Left fist + Right arcade star-blaster -->
        <path d="M31 68 C22 70, 21 77, 26 80" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <circle cx="26" cy="80" r="4" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.1"/>
        <path d="M87 68 L97 65" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <g class="globi-prop">
          <rect x="93" y="55" width="19" height="9" rx="2.5" fill="#DC2626" stroke="#0F172A" stroke-width="2"/>
          <rect x="93" y="62" width="7" height="11" rx="2" fill="#1D4ED8" stroke="#0F172A" stroke-width="2"/>
          <polygon points="116,52 117.5,56 121,56 118,58.5 119,62 116,60 113,62 114,58.5 111,56 114.5,56" fill="#FACC15" stroke="#0F172A" stroke-width="1.2"/>
        </g>
        `
      );

    case 'maple_chill':
      return (
        buildGlobiBodySvg({ hatTilt: -4, hideNormalArms: true }) +
        `
        <!-- Cozy red/white winter toque band + calm half-smile -->
        <path d="M36 41 Q60 46 84 41 L82 32 Q60 27 38 32 Z" fill="#EF4444" stroke="#0F172A" stroke-width="2.3"/>
        <rect x="37" y="38" width="46" height="6" rx="3" fill="#F8FAFC" stroke="#0F172A" stroke-width="2"/>
        <circle cx="60" cy="24" r="6" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.2"/>
        <circle cx="50" cy="61" r="2.8" fill="#0F172A"/>
        <circle cx="70" cy="61" r="2.8" fill="#0F172A"/>
        <path d="M52 75 Q60 79 68 75" fill="none" stroke="#0F172A" stroke-width="2.5" stroke-linecap="round"/>
        <!-- Holding warm mug -->
        <path d="M88 68 L96 74" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <g class="globi-prop">
          <rect x="92" y="70" width="15" height="15" rx="3" fill="#F8FAFC" stroke="#0F172A" stroke-width="2"/>
          <path d="M107 73 C112 73, 112 82, 107 82" fill="none" stroke="#0F172A" stroke-width="2"/>
          <path d="M97 62 Q99 66 96 68 M102 61 Q104 65 101 68" fill="none" stroke="#93C5FD" stroke-width="2" stroke-linecap="round"/>
        </g>
        `
      );

    case 'tea_time_sip':
      return (
        buildGlobiBodySvg({ hatTilt: 0, hideNormalArms: true }) +
        `
        <!-- Top hat & monocle + raised pinky teacup -->
        <rect x="44" y="13" width="32" height="22" rx="3" fill="#1E293B" stroke="#0F172A" stroke-width="2.3"/>
        <rect x="44" y="29" width="32" height="5" fill="#F59E0B" stroke="#0F172A" stroke-width="1.6"/>
        <ellipse cx="60" cy="36" rx="26" ry="4.5" fill="#1E293B" stroke="#0F172A" stroke-width="2.2"/>
        <circle cx="50" cy="61" r="2.8" fill="#0F172A"/>
        <circle cx="70" cy="61" r="2.8" fill="#0F172A"/>
        <circle cx="70" cy="61" r="7.5" fill="none" stroke="#FACC15" stroke-width="2.2"/>
        <line x1="77" y1="65" x2="77" y2="81" stroke="#FACC15" stroke-width="1.6"/>
        <path d="M52 76 Q60 73 67 76" fill="none" stroke="#0F172A" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M31 68 L24 76" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <g class="globi-prop">
          <path d="M88 70 L106 70 L103 82 C101 86, 93 86, 91 82 Z" fill="#FFFFFF" stroke="#0F172A" stroke-width="2"/>
          <ellipse cx="97" cy="85" rx="11" ry="2.8" fill="#E2E8F0" stroke="#0F172A" stroke-width="1.8"/>
        </g>
        `
      );

    case 'samurai_focus':
      return (
        buildGlobiBodySvg({ hatTilt: -3, hideNormalEyes: true }) +
        `
        <!-- Crimson headband + glowing intense eyes -->
        <path d="M33 48 Q60 44 87 48 L86 55 Q60 51 34 55 Z" fill="#EF4444" stroke="#0F172A" stroke-width="2"/>
        <path d="M86 51 L101 44 M86 53 L103 55" stroke="#EF4444" stroke-width="3.5" stroke-linecap="round"/>
        <polygon points="41,58 56,61 43,66" fill="#FEF08A" stroke="#0F172A" stroke-width="2"/>
        <polygon points="79,58 64,61 77,66" fill="#FEF08A" stroke="#0F172A" stroke-width="2"/>
        <path d="M51 77 L69 77" fill="none" stroke="#0F172A" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M22 30 L28 40 M98 30 L92 40" stroke="#38BDF8" stroke-width="2.8" stroke-linecap="round"/>
        `
      );

    case 'samba_party':
      return (
        buildGlobiBodySvg({ hatTilt: -8, hideNormalEyes: true }) +
        `
        <!-- Festive emerald/gold plumage + party shades + big grin -->
        <g class="globi-prop">
          <path d="M60 28 C50 8, 36 10, 40 28" fill="#10B981" stroke="#0F172A" stroke-width="2"/>
          <path d="M60 28 C58 5, 65 5, 64 28" fill="#FACC15" stroke="#0F172A" stroke-width="2"/>
          <path d="M60 28 C70 8, 84 10, 80 28" fill="#3B82F6" stroke="#0F172A" stroke-width="2"/>
        </g>
        <polygon points="39,55 57,57 54,66 41,65" fill="#FACC15" stroke="#0F172A" stroke-width="2"/>
        <polygon points="81,55 63,57 66,66 79,65" fill="#FACC15" stroke="#0F172A" stroke-width="2"/>
        <line x1="57" y1="59" x2="63" y2="59" stroke="#0F172A" stroke-width="2.2"/>
        <path d="M48 73 Q60 86 72 73 Z" fill="#7F1D1D" stroke="#0F172A" stroke-width="2.2"/>
        `
      );

    case 'viking_roar':
      return (
        buildGlobiBodySvg({ hatTilt: 0, hideNormalEyes: true, hideNormalArms: true }) +
        `
        <!-- Steel helmet with curved horns + fierce roar -->
        <path d="M35 42 C36 22, 84 22, 85 42 Z" fill="#94A3B8" stroke="#0F172A" stroke-width="2.5"/>
        <path d="M36 35 C22 29, 19 16, 26 11 C27 20, 32 24, 39 27 Z" fill="#FEF3C7" stroke="#0F172A" stroke-width="2.2"/>
        <path d="M84 35 C98 29, 101 16, 94 11 C93 20, 88 24, 81 27 Z" fill="#FEF3C7" stroke="#0F172A" stroke-width="2.2"/>
        <path d="M43 56 L55 61 L43 64" fill="none" stroke="#0F172A" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M77 56 L65 61 L77 64" fill="none" stroke="#0F172A" stroke-width="2.8" stroke-linecap="round"/>
        <ellipse cx="60" cy="77" rx="9" ry="7.5" fill="#7F1D1D" stroke="#0F172A" stroke-width="2.4"/>
        <path d="M31 63 L21 50 M89 63 L99 50" stroke="#0F172A" stroke-width="3.2" stroke-linecap="round"/>
        <circle cx="20" cy="48" r="4.5" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.2"/>
        <circle cx="100" cy="48" r="4.5" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.2"/>
        `
      );

    case 'pyramid_mystic':
      return (
        buildGlobiBodySvg({ hatTilt: 0, hideNormalEyes: true }) +
        `
        <!-- Golden crown headdress + glowing cyan eyes -->
        <polygon points="36,41 44,18 60,29 76,18 84,41" fill="#FACC15" stroke="#0F172A" stroke-width="2.3" stroke-linejoin="round"/>
        <circle cx="60" cy="31" r="4" fill="#38BDF8" stroke="#0F172A" stroke-width="1.8"/>
        <ellipse cx="50" cy="61" rx="6" ry="4.5" fill="#38BDF8" stroke="#0F172A" stroke-width="2"/>
        <ellipse cx="70" cy="61" rx="6" ry="4.5" fill="#38BDF8" stroke="#0F172A" stroke-width="2"/>
        <path d="M51 75 Q60 79 69 75" fill="none" stroke="#0F172A" stroke-width="2.5" stroke-linecap="round"/>
        `
      );

    case 'spartan_clutch':
      return (
        buildGlobiBodySvg({ hatTilt: 0, hideNormalArms: true }) +
        `
        <!-- Crimson crest helmet + golden shield + lightning -->
        <path d="M40 24 C45 7, 75 7, 80 24 Z" fill="#DC2626" stroke="#0F172A" stroke-width="2.2"/>
        <path d="M35 42 C36 22, 84 22, 85 42 Z" fill="#F59E0B" stroke="#0F172A" stroke-width="2.4"/>
        <circle cx="50" cy="61" r="3" fill="#0F172A"/>
        <circle cx="70" cy="61" r="3" fill="#0F172A"/>
        <path d="M50 75 Q60 80 70 74" fill="none" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round"/>
        <g class="globi-prop">
          <circle cx="24" cy="72" r="12" fill="#FACC15" stroke="#0F172A" stroke-width="2.3"/>
          <circle cx="24" cy="72" r="5" fill="#DC2626" stroke="#0F172A" stroke-width="1.6"/>
          <polygon points="99,45 92,62 99,62 94,77 109,57 102,57" fill="#38BDF8" stroke="#0F172A" stroke-width="1.8"/>
        </g>
        `
      );

    case 'good_game':
    default:
      return (
        buildGlobiBodySvg({ hatTilt: -7, hideNormalArms: true }) +
        `
        <!-- Friendly cheerful eyes & warm smile -->
        <circle cx="50" cy="61" r="3" fill="#0F172A"/>
        <circle cx="70" cy="61" r="3" fill="#0F172A"/>
        <circle cx="51" cy="60" r="1.1" fill="#FFFFFF"/>
        <circle cx="71" cy="60" r="1.1" fill="#FFFFFF"/>
        <ellipse cx="42" cy="68" rx="3.8" ry="2.2" fill="#FB7185" opacity="0.55"/>
        <ellipse cx="78" cy="68" rx="3.8" ry="2.2" fill="#FB7185" opacity="0.55"/>
        <path d="M49 73 Q60 83 71 73" fill="none" stroke="#0F172A" stroke-width="2.7" stroke-linecap="round"/>
        <!-- Left arm relaxed, right arm waving goodbye -->
        <path d="M31 68 C23 71, 24 78, 28 80" fill="none" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/>
        <circle cx="28" cy="80" r="4" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.1"/>
        <g class="globi-arm-wave">
          <path d="M89 64 C98 56, 102 44, 98 36" fill="none" stroke="#0F172A" stroke-width="3.2" stroke-linecap="round"/>
          <circle cx="98" cy="35" r="5" fill="#F8FAFC" stroke="#0F172A" stroke-width="2.2"/>
          <path d="M105 30 Q109 34 106 40" fill="none" stroke="#93C5FD" stroke-width="2" stroke-linecap="round"/>
        </g>
        `
      );
  }
}

export function buildStandaloneGlobiSvg(emoteId: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none">
${getGlobiEmoteInnerSvg(emoteId)}
</svg>`;
}
