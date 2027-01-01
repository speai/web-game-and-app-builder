// 儿童识字原创插图：24 个常用字各配一幅大图（viewBox 0 0 120 120）。

const wrap = (inner: string, bg = '#fff4de'): string =>
  `<svg class="kl-ico" viewBox="0 0 120 120" role="img" aria-hidden="true"><rect x="4" y="4" width="112" height="112" rx="30" fill="${bg}"/>${inner}</svg>`;

const ICONS: Record<string, string> = {
  // —— 自然启蒙 ——
  sun: wrap(
    `<g stroke="#f59e0b" stroke-width="6" stroke-linecap="round"><path d="M60 16v10M60 94v10M16 60h10M94 60h10M29 29l7 7M84 84l7 7M91 29l-7 7M36 84l-7 7"/></g>
     <circle cx="60" cy="60" r="25" fill="#ffd166" stroke="#d97706" stroke-width="5"/>
     <path d="M49 58c2 4 6 6 11 6s9-2 11-6" fill="none" stroke="#b45309" stroke-width="4" stroke-linecap="round"/>`,
    '#fff7dc',
  ),
  moon: wrap(
    `<path d="M78 22c-25 5-38 24-34 46 3 18 19 30 38 29-9 10-24 15-39 11C23 103 10 84 13 62 17 37 45 18 78 22z" fill="#ffe08a" stroke="#b8860b" stroke-width="5" stroke-linejoin="round"/>
     <circle cx="80" cy="36" r="4" fill="#f5c542"/><circle cx="94" cy="52" r="3" fill="#f5c542"/><circle cx="70" cy="18" r="2.5" fill="#f5c542"/>`,
    '#eef2ff',
  ),
  mountain: wrap(
    `<path d="M12 94L46 38l18 28 12-16 32 44z" fill="#8bc6a0" stroke="#2f7a55" stroke-width="5" stroke-linejoin="round"/>
     <path d="M46 38l10 15-8-2-6 6-6-5z" fill="#fff" opacity=".9"/>
     <circle cx="86" cy="30" r="10" fill="#ffd166" stroke="#d97706" stroke-width="3"/>
     <path d="M20 96c14-8 26-8 38 0s24 8 42 0" fill="none" stroke="#2f7a55" stroke-width="4" stroke-linecap="round"/>`,
    '#e4f6ee',
  ),
  water: wrap(
    `<path d="M60 14C42 40 30 56 30 72c0 18 13 30 30 30s30-12 30-30c0-16-12-32-30-58z" fill="#7cc7f2" stroke="#1d6fa5" stroke-width="5" stroke-linejoin="round"/>
     <path d="M44 72c0-8 5-15 11-23" fill="none" stroke="#e6f6ff" stroke-width="5" stroke-linecap="round"/>
     <path d="M80 84c5 3 10 3 14 0M26 88c5 3 10 3 14 0" fill="none" stroke="#1d6fa5" stroke-width="4" stroke-linecap="round"/>`,
    '#e6f5ff',
  ),
  fire: wrap(
    `<path d="M62 12c6 20 26 28 26 54 0 20-12 34-28 34S32 86 32 66c0-12 6-20 12-28 2 8 6 12 10 14 0-16 4-28 8-40z" fill="#ff8a4c" stroke="#c2410c" stroke-width="5" stroke-linejoin="round"/>
     <path d="M60 54c4 10 12 15 12 25 0 10-6 17-12 17s-12-7-12-17c0-10 6-15 12-25z" fill="#ffd166"/>
     <path d="M28 26l6 4M92 26l-6 4" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/>`,
    '#fff0e5',
  ),
  tree: wrap(
    `<rect x="53" y="72" width="14" height="34" rx="5" fill="#b07a4a" stroke="#7c4a22" stroke-width="4"/>
     <circle cx="42" cy="52" r="19" fill="#7bd389" stroke="#2f7a55" stroke-width="5"/>
     <circle cx="78" cy="52" r="19" fill="#7bd389" stroke="#2f7a55" stroke-width="5"/>
     <circle cx="60" cy="34" r="21" fill="#92e09c" stroke="#2f7a55" stroke-width="5"/>
     <path d="M60 62v28" stroke="#7c4a22" stroke-width="4" stroke-linecap="round"/>`,
    '#e8f7e9',
  ),
  stone: wrap(
    `<path d="M22 82c-4-16 8-30 24-34 10-14 28-18 42-8 12 4 18 18 14 30 0 12-8 20-20 22H38C30 92 24 88 22 82z" fill="#b9c2cc" stroke="#586677" stroke-width="5" stroke-linejoin="round"/>
     <path d="M42 66c4-8 12-12 20-12M70 56c6 0 12 4 14 10" fill="none" stroke="#e8edf2" stroke-width="5" stroke-linecap="round"/>
     <path d="M28 98c8 4 16 4 24 0s16-4 24 0 14 4 20 0" fill="none" stroke="#8b98a8" stroke-width="4" stroke-linecap="round"/>`,
    '#eef1f5',
  ),
  field: wrap(
    `<path d="M14 92L36 54h48l22 38z" fill="#a8dc8f" stroke="#3b7a3a" stroke-width="5" stroke-linejoin="round"/>
     <path d="M42 92l10-38M60 92V54M78 92L68 54M28 74h64M22 84h76" fill="none" stroke="#3b7a3a" stroke-width="4" stroke-linecap="round"/>
     <circle cx="88" cy="30" r="11" fill="#ffd166" stroke="#d97706" stroke-width="3"/>`,
    '#effae6',
  ),

  // —— 生活伙伴 ——
  door: wrap(
    `<rect x="30" y="16" width="60" height="90" rx="6" fill="#c98d55" stroke="#7c4a22" stroke-width="5"/>
     <rect x="38" y="26" width="44" height="32" rx="4" fill="#f3d9b1" stroke="#7c4a22" stroke-width="3"/>
     <rect x="38" y="66" width="44" height="30" rx="4" fill="#b47a47" stroke="#7c4a22" stroke-width="3"/>
     <circle cx="76" cy="62" r="4" fill="#ffd166" stroke="#7c4a22" stroke-width="2"/>`,
    '#fff1e0',
  ),
  car: wrap(
    `<path d="M14 76V58c0-4 3-8 8-8h10l10-18c3-5 8-8 14-8h14c6 0 11 3 14 8l10 18h8c5 0 8 4 8 8v18z" fill="#ff8a7a" stroke="#b42318" stroke-width="5" stroke-linejoin="round"/>
     <rect x="44" y="38" width="18" height="14" rx="3" fill="#d9f1ff" stroke="#b42318" stroke-width="3"/>
     <rect x="66" y="38" width="16" height="14" rx="3" fill="#d9f1ff" stroke="#b42318" stroke-width="3"/>
     <circle cx="36" cy="80" r="10" fill="#3b4252" stroke="#1f2430" stroke-width="4"/>
     <circle cx="84" cy="80" r="10" fill="#3b4252" stroke="#1f2430" stroke-width="4"/>
     <circle cx="36" cy="80" r="3.5" fill="#cbd5e1"/><circle cx="84" cy="80" r="3.5" fill="#cbd5e1"/>`,
    '#ffeceb',
  ),
  umbrella: wrap(
    `<path d="M16 62C18 36 36 20 60 20s42 16 44 42c-8-6-14-6-22 0-8-6-14-6-22 0-8-6-14-6-22 0-8-6-14-6-22 0z" fill="#7cc7f2" stroke="#1d6fa5" stroke-width="5" stroke-linejoin="round"/>
     <path d="M60 20v58c0 8 5 12 10 12s10-4 10-10" fill="none" stroke="#7c4a22" stroke-width="5" stroke-linecap="round"/>
     <path d="M60 20c-6 10-8 24-8 42M60 20c6 10 8 24 8 42" fill="none" stroke="#1d6fa5" stroke-width="3"/>`,
    '#e6f5ff',
  ),
  book: wrap(
    `<path d="M18 26c16-4 30-2 42 6 12-8 26-10 42-6v66c-16-4-30-2-42 6-12-8-26-10-42-6z" fill="#fffdf7" stroke="#7c4a22" stroke-width="5" stroke-linejoin="round"/>
     <path d="M60 32v66" stroke="#7c4a22" stroke-width="5"/>
     <path d="M28 42c8-2 16-1 24 2M28 54c8-2 16-1 24 2M28 66c8-2 16-1 24 2M68 44c8-3 16-4 24-2M68 56c8-3 16-4 24-2M68 68c8-3 16-4 24-2" fill="none" stroke="#b08a5a" stroke-width="3.5" stroke-linecap="round"/>`,
    '#fdf1dd',
  ),
  pencil: wrap(
    `<g transform="rotate(-38 60 60)"><rect x="24" y="48" width="60" height="24" rx="4" fill="#ffd166" stroke="#b45309" stroke-width="5"/>
     <path d="M84 48l22 12-22 12z" fill="#f5d3a1" stroke="#b45309" stroke-width="5" stroke-linejoin="round"/>
     <path d="M98 56l8 4-8 4z" fill="#3b332b"/>
     <rect x="24" y="48" width="14" height="24" rx="4" fill="#ff8a7a" stroke="#b45309" stroke-width="5"/></g>`,
    '#fff6df',
  ),
  shirt: wrap(
    `<path d="M40 22L20 34l10 18 10-4v48h40V48l10 4 10-18-20-12c-2 8-8 12-20 12s-18-4-20-12z" fill="#8fd3f4" stroke="#1d6fa5" stroke-width="5" stroke-linejoin="round"/>
     <path d="M44 32c4 6 10 8 16 8s12-2 16-8" fill="none" stroke="#1d6fa5" stroke-width="4" stroke-linecap="round"/>
     <circle cx="60" cy="66" r="9" fill="#fff" stroke="#1d6fa5" stroke-width="3.5"/>`,
    '#eaf6ff',
  ),
  lamp: wrap(
    `<path d="M30 44l30-24 30 24z" fill="#ffd166" stroke="#b45309" stroke-width="5" stroke-linejoin="round"/>
     <path d="M36 44h48l-6 20H42z" fill="#ffe08a" stroke="#b45309" stroke-width="5" stroke-linejoin="round"/>
     <path d="M60 64v24" stroke="#7c4a22" stroke-width="6" stroke-linecap="round"/>
     <rect x="36" y="88" width="48" height="10" rx="5" fill="#b07a4a" stroke="#7c4a22" stroke-width="4"/>
     <path d="M18 60l8 4M102 60l-8 4" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/>`,
    '#fff7dc',
  ),
  cup: wrap(
    `<path d="M28 40h50v28c0 16-11 26-25 26S28 84 28 68z" fill="#ffd6a5" stroke="#b45309" stroke-width="5" stroke-linejoin="round"/>
     <path d="M78 46h10c9 0 14 6 14 13s-5 13-14 13H78" fill="none" stroke="#b45309" stroke-width="5" stroke-linecap="round"/>
     <path d="M44 26c-4 5 4 8 0 13M58 26c-4 5 4 8 0 13" fill="none" stroke="#d97706" stroke-width="4" stroke-linecap="round"/>
     <path d="M40 58h26" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>`,
    '#fff4e8',
  ),

  // —— 可爱动物 ——
  cat: wrap(
    `<path d="M30 44L24 18l26 14h20l26-14-6 26c8 8 12 18 12 28 0 18-18 28-42 28S18 90 18 72c0-10 4-20 12-28z" fill="#ffb86b" stroke="#9a4a00" stroke-width="5" stroke-linejoin="round"/>
     <circle cx="45" cy="62" r="5" fill="#3b332b"/><circle cx="75" cy="62" r="5" fill="#3b332b"/>
     <path d="M55 72l5 5 5-5" fill="#ff8a9b" stroke="#9a4a00" stroke-width="3.5" stroke-linejoin="round"/>
     <path d="M28 70l-14-2M28 76l-13 5M92 70l14-2M92 76l13 5" stroke="#9a4a00" stroke-width="3.5" stroke-linecap="round"/>`,
    '#fff1de',
  ),
  dog: wrap(
    `<path d="M32 44c0-16 12-26 28-26s28 10 28 26v8c0 18-12 36-28 36S32 70 32 52z" fill="#d9a066" stroke="#6b3e17" stroke-width="5" stroke-linejoin="round"/>
     <path d="M32 38C18 38 14 54 22 66c6 2 12-2 14-10zM88 38c14 0 18 16 10 28-6 2-12-2-14-10z" fill="#a56a36" stroke="#6b3e17" stroke-width="5" stroke-linejoin="round"/>
     <circle cx="48" cy="54" r="4.5" fill="#3b332b"/><circle cx="72" cy="54" r="4.5" fill="#3b332b"/>
     <ellipse cx="60" cy="68" rx="10" ry="8" fill="#fff3df" stroke="#6b3e17" stroke-width="3.5"/>
     <ellipse cx="60" cy="64" rx="5" ry="3.5" fill="#3b332b"/>
     <path d="M60 68v6M54 74c2 3 4 3 6 1 2 2 4 2 6-1" fill="none" stroke="#6b3e17" stroke-width="3" stroke-linecap="round"/>`,
    '#fff1de',
  ),
  bird: wrap(
    `<path d="M26 66c0-20 16-34 36-34 8 0 14 2 20 6l16-12-4 20c4 6 6 12 6 20 0 16-16 26-36 26S26 82 26 66z" fill="#7cc7f2" stroke="#1d6fa5" stroke-width="5" stroke-linejoin="round"/>
     <path d="M40 66c8-8 24-8 34 4-8 10-24 12-34-4z" fill="#bfe6ff" stroke="#1d6fa5" stroke-width="3.5"/>
     <circle cx="76" cy="52" r="4.5" fill="#3b332b"/>
     <path d="M86 56l14 4-14 6z" fill="#ffb703" stroke="#b45309" stroke-width="3" stroke-linejoin="round"/>
     <path d="M46 96l-4 8M62 96l2 8M76 94l6 6" stroke="#b45309" stroke-width="4" stroke-linecap="round"/>`,
    '#eaf6ff',
  ),
  fish: wrap(
    `<path d="M18 60c14-22 36-30 58-22 8 3 14 8 18 14l14-12v40l-14-12c-4 6-10 11-18 14-22 8-44 0-58-22z" fill="#7cd4c8" stroke="#0f6b63" stroke-width="5" stroke-linejoin="round"/>
     <circle cx="42" cy="54" r="5" fill="#0f3d3a"/><circle cx="44" cy="52" r="1.6" fill="#fff"/>
     <path d="M52 68c6-4 12-4 18 0M64 38v10M72 40v8" fill="none" stroke="#0f6b63" stroke-width="3.5" stroke-linecap="round"/>
     <circle cx="28" cy="84" r="4" fill="none" stroke="#7cc7f2" stroke-width="3"/>
     <circle cx="40" cy="96" r="3" fill="none" stroke="#7cc7f2" stroke-width="3"/>`,
    '#e3f7f4',
  ),
  horse: wrap(
    `<path d="M28 64c0-16 10-26 26-28l8-16 20 12c10 6 14 16 14 28v18h-14l-4 14H44l-4-14H28z" fill="#c68a55" stroke="#6b3e17" stroke-width="5" stroke-linejoin="round"/>
     <path d="M62 20l6 14" stroke="#6b3e17" stroke-width="5" stroke-linecap="round"/>
     <circle cx="66" cy="52" r="4.5" fill="#2f2318"/>
     <path d="M78 60c-4 6-10 8-16 8" fill="none" stroke="#6b3e17" stroke-width="3.5" stroke-linecap="round"/>
     <path d="M54 22c8 4 18 10 24 20" fill="none" stroke="#4a2a10" stroke-width="6" stroke-linecap="round"/>
     <path d="M34 92l-4 10M84 92l4 10" stroke="#6b3e17" stroke-width="5" stroke-linecap="round"/>`,
    '#fff0e0',
  ),
  cow: wrap(
    `<path d="M24 42c-4-10 0-18 6-20 4 6 6 10 6 14M96 42c4-10 0-18-6-20-4 6-6 10-6 14" fill="#f3e3c8" stroke="#6b3e17" stroke-width="5" stroke-linejoin="round"/>
     <ellipse cx="60" cy="58" rx="34" ry="28" fill="#fffaf0" stroke="#6b3e17" stroke-width="5"/>
     <path d="M34 48c8-8 18-8 24 0-8 6-18 6-24 0zM68 56c8-8 18-8 24 0-8 6-18 6-24 0z" fill="#3b332b"/>
     <ellipse cx="60" cy="76" rx="18" ry="12" fill="#ffc9c9" stroke="#6b3e17" stroke-width="4"/>
     <circle cx="52" cy="76" r="3" fill="#6b3e17"/><circle cx="68" cy="76" r="3" fill="#6b3e17"/>
     <circle cx="44" cy="54" r="4" fill="#2f2318"/><circle cx="76" cy="54" r="4" fill="#2f2318"/>`,
    '#fdf3e6',
  ),
  sheep: wrap(
    `<g fill="#fffdf8" stroke="#6b3e17" stroke-width="4">
       <circle cx="36" cy="44" r="15"/><circle cx="60" cy="34" r="16"/><circle cx="84" cy="44" r="15"/>
       <circle cx="30" cy="64" r="13"/><circle cx="90" cy="64" r="13"/><circle cx="60" cy="78" r="16"/>
     </g>
     <ellipse cx="60" cy="62" rx="20" ry="22" fill="#f0d2b0" stroke="#6b3e17" stroke-width="4"/>
     <circle cx="52" cy="58" r="4" fill="#2f2318"/><circle cx="68" cy="58" r="4" fill="#2f2318"/>
     <ellipse cx="60" cy="68" rx="5" ry="4" fill="#6b3e17"/>
     <path d="M44 46c-6-8-14-6-12 2M76 46c6-8 14-6 12 2" fill="none" stroke="#6b3e17" stroke-width="4" stroke-linecap="round"/>`,
    '#f3f8ee',
  ),
  rabbit: wrap(
    `<ellipse cx="42" cy="30" rx="9" ry="22" fill="#fffaf0" stroke="#8d6e63" stroke-width="5"/>
     <ellipse cx="42" cy="32" rx="4" ry="14" fill="#ffc9d4"/>
     <ellipse cx="78" cy="30" rx="9" ry="22" fill="#fffaf0" stroke="#8d6e63" stroke-width="5"/>
     <ellipse cx="78" cy="32" rx="4" ry="14" fill="#ffc9d4"/>
     <ellipse cx="60" cy="68" rx="30" ry="28" fill="#fffaf0" stroke="#8d6e63" stroke-width="5"/>
     <circle cx="48" cy="62" r="5" fill="#3b332b"/><circle cx="72" cy="62" r="5" fill="#3b332b"/>
     <path d="M55 72l5 5 5-5z" fill="#ff8a9b" stroke="#8d6e63" stroke-width="3" stroke-linejoin="round"/>
     <path d="M60 77v5M52 82c3 3 5 3 8 1 3 2 5 2 8-1" fill="none" stroke="#8d6e63" stroke-width="3" stroke-linecap="round"/>
     <circle cx="32" cy="100" r="8" fill="#ffb86b" stroke="#b45309" stroke-width="3"/>`,
    '#fff2f4',
  ),
};

export function literacyIcon(key: string): string {
  return ICONS[key] ?? ICONS.sun!;
}