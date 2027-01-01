// 自动生成：scripts/gen-curio-apps.mjs —— 派对角色徽章 (Party Role Badge) 应用探针契约
export default {
  slug: "party-badge",
  title: "派对角色徽章",
  titleEn: "Party Role Badge",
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
      "cap": "svg-export",
      "sel": "[data-export=\"svg\"]",
      "kind": "svg"
    }
  ],
  share: true,
  storage: true,
  audio: false,
  offline: true,
  pwa: true,
};
