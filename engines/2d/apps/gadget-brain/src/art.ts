// 脑洞解谜原创装饰插图：三套主题各一枚徽章。

const EMBLEMS: Record<string, string> = {
  daily: `<svg class="gb-emblem" viewBox="0 0 120 120" role="img" aria-label="灯泡">
  <circle cx="60" cy="60" r="54" fill="#fff1d6"/>
  <circle cx="60" cy="60" r="54" fill="none" stroke="#f5a623" stroke-width="2.5" stroke-dasharray="4 7" opacity=".65"/>
  <path d="M60 26c-15 0-26 11-26 25 0 9 5 16 11 21 3 2 4 5 4 8h22c0-3 1-6 4-8 6-5 11-12 11-21 0-14-11-25-26-25z" fill="#ffd166" stroke="#b86e00" stroke-width="4" stroke-linejoin="round"/>
  <path d="M49 88h22M51 97h18M55 106h10" stroke="#b86e00" stroke-width="5" stroke-linecap="round"/>
  <path d="M52 50c2-7 8-11 14-11" fill="none" stroke="#fffbe8" stroke-width="4" stroke-linecap="round"/>
  <g stroke="#f5a623" stroke-width="4" stroke-linecap="round">
    <path d="M60 14v6M28 28l5 5M92 28l-5 5M18 58h6M96 58h6"/>
  </g>
</svg>`,
  nature: `<svg class="gb-emblem" viewBox="0 0 120 120" role="img" aria-label="叶子">
  <circle cx="60" cy="60" r="54" fill="#e5f6ea"/>
  <circle cx="60" cy="60" r="54" fill="none" stroke="#2f9e66" stroke-width="2.5" stroke-dasharray="4 7" opacity=".55"/>
  <path d="M94 26C56 24 30 46 30 76c0 9 6 18 16 20 28 6 50-22 48-70z" fill="#7bd389" stroke="#1d7a4c" stroke-width="4" stroke-linejoin="round"/>
  <path d="M38 90C52 70 68 52 88 34" fill="none" stroke="#1d7a4c" stroke-width="4" stroke-linecap="round"/>
  <path d="M54 70l-2-14M66 58l-1-13M46 79l14-2M58 67l15-2" fill="none" stroke="#1d7a4c" stroke-width="3" stroke-linecap="round" opacity=".8"/>
  <circle cx="32" cy="38" r="5" fill="#ffe18a" stroke="#c98a00" stroke-width="2.5"/>
</svg>`,
  words: `<svg class="gb-emblem" viewBox="0 0 120 120" role="img" aria-label="汉字方印">
  <rect x="6" y="6" width="108" height="108" rx="26" fill="#fde8ef"/>
  <rect x="6" y="6" width="108" height="108" rx="26" fill="none" stroke="#d9467a" stroke-width="2.5" stroke-dasharray="4 7" opacity=".55"/>
  <rect x="28" y="28" width="64" height="64" rx="12" fill="#fff" stroke="#c02662" stroke-width="4"/>
  <path d="M43 44h34M60 38v14M44 62c4 8 10 14 16 17 6-3 12-9 16-17M50 78h20" fill="none" stroke="#c02662" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="88" cy="32" r="6" fill="#ffd166" stroke="#b86e00" stroke-width="2.5"/>
</svg>`,
};

export function brainEmblem(pack: string): string {
  return EMBLEMS[pack] ?? EMBLEMS.daily!;
}