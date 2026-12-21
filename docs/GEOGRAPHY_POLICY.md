# Geography Content Policy & Dataset Provenance

## Sources
- **Boundaries & Geometry**: Natural Earth 1:50m cultural vector dataset (`world-atlas/countries-50m.json`).
- **Country Metadata & Sovereign Status**: `world-countries` ISO 3166-1 / UN M49 dataset.
- **National Flags**: `flag-icons` 4:3 SVG vector flag collection.

## Sovereign Country Inclusion Policy
1. Country Clash challenges only select **internationally recognized sovereign states** (`independent === true` in ISO/UN M49 metadata: the 193 UN member states plus Vatican City / Holy See).
2. **Non-sovereign dependencies, overseas territories, and disputed regions** (e.g., Greenland, Puerto Rico, French Polynesia, Western Sahara, Antarctica) are rendered on the Flag Roulette world map with `sovereign: false` for complete geographic visual context, but are **excluded** from challenge answer pools and cannot be submitted as sovereign country answers.
3. **Mode Eligibility Criteria**:
   - **Flag Roulette**: Sovereign states with valid Natural Earth 50m polygon geometry and area >= 400 km² so countries are reliably clickable on desktop and mobile viewports.
   - **Country Hangman**: Sovereign states whose common English name normalizes cleanly to Latin letters, spaces, and standard punctuation (`-`, `'`, `.`, `&`).
   - **Border Battle**: Sovereign states with valid polygon geometry, area >= 2,000 km², and >= 12 polygon vertices so silhouettes are visually distinct and unambiguous. Distant overseas departments (> 22° latitude or > 35° longitude from primary landmass) are excluded from the Border Battle silhouette bbox so homeland borders remain recognizable.
4. **Disambiguation & Naming**:
   - Hangman solves accept official names, common names, and well-established English aliases (e.g., `USA` / `United States` / `United States of America`, `Turkey` / `Turkiye`, `Ivory Coast` / `Cote d'Ivoire`, `Czechia` / `Czech Republic`).
