// 自动生成：scripts/gen-curio-apps.mjs —— 游戏 Press Kit (Game Press Kit) 应用探针契约
export default {
  slug: "game-press-kit",
  title: "游戏 Press Kit",
  titleEn: "Game Press Kit",
  marker: '#appMain',
  primary: '#primaryBtn',
  cjkContent: false,
  exports: [
    {
      "cap": "image-export",
      "sel": "[data-export=\"png\"]",
      "kind": "png"
    },
    {
      "cap": "print",
      "sel": "[data-export=\"pdf\"]",
      "kind": "pdf"
    }
  ],
  share: false,
  storage: true,
  audio: false,
  offline: true,
  pwa: true,
};
