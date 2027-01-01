// 自动生成：scripts/gen-curio-apps.mjs —— 秘密基地门禁卡 (Secret Base Access Card) 应用探针契约
export default {
  slug: "secret-base",
  title: "秘密基地门禁卡",
  titleEn: "Secret Base Access Card",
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
