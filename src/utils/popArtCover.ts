/**
 * Original procedural Pop Art album cover generator (SVG Data URL).
 * Guarantees zero broken covers for extra catalog items or user-uploaded local files without artwork.
 */
const PALETTES = [
  { bg: '#A2D9F7', primary: '#FF408F', accent: '#FFE34D', ink: '#111111' },
  { bg: '#FF408F', primary: '#A2D9F7', accent: '#FFE34D', ink: '#111111' },
  { bg: '#FFFFFF', primary: '#FF408F', accent: '#A2D9F7', ink: '#111111' },
  { bg: '#111111', primary: '#A2D9F7', accent: '#FF408F', ink: '#FFFFFF' },
];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generatePopArtCoverDataUrl(title: string, artist: string): string {
  const hash = hashString(`${title}:${artist}`);
  const palette = PALETTES[hash % PALETTES.length];
  const patternType = hash % 3;
  const safeTitle = escapeXml(title.slice(0, 22).toUpperCase());
  const safeArtist = escapeXml(artist.slice(0, 24).toUpperCase());

  const motif =
    patternType === 0
      ? `<circle cx="256" cy="240" r="146" fill="${palette.primary}" stroke="#111111" stroke-width="10"/>
         <circle cx="256" cy="240" r="98" fill="${palette.accent}" stroke="#111111" stroke-width="8"/>
         <circle cx="256" cy="240" r="44" fill="#111111"/>
         <circle cx="256" cy="240" r="14" fill="#FFFFFF"/>`
      : patternType === 1
        ? `<polygon points="256,64 316,184 446,192 346,274 378,402 256,334 134,402 166,274 66,192 196,184" fill="${palette.accent}" stroke="#111111" stroke-width="10"/>
           <circle cx="256" cy="248" r="76" fill="${palette.primary}" stroke="#111111" stroke-width="9"/>
           <circle cx="256" cy="248" r="22" fill="#111111"/>`
        : `<rect x="86" y="72" width="340" height="270" rx="18" fill="${palette.primary}" stroke="#111111" stroke-width="10"/>
           <path d="M86 220 Q 170 140 256 220 T 426 220" fill="none" stroke="${palette.accent}" stroke-width="22"/>
           <path d="M86 268 Q 170 188 256 268 T 426 268" fill="none" stroke="#111111" stroke-width="10"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
    <defs>
      <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="4" r="2.6" fill="#111111" fill-opacity="0.16"/>
      </pattern>
    </defs>
    <rect width="512" height="512" fill="${palette.bg}"/>
    <rect width="512" height="512" fill="url(#dots)"/>
    <rect x="14" y="14" width="484" height="484" fill="none" stroke="#111111" stroke-width="14"/>
    ${motif}
    <rect x="26" y="388" width="460" height="96" fill="#FFFFFF" stroke="#111111" stroke-width="8"/>
    <text x="44" y="432" font-family="system-ui, sans-serif" font-weight="900" font-size="28" fill="#111111">${safeTitle}</text>
    <text x="44" y="466" font-family="monospace" font-weight="700" font-size="18" fill="#FF408F">${safeArtist}</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
