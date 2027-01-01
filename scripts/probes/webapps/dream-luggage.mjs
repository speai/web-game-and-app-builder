// 自动生成：scripts/gen-curio-apps.mjs —— 梦境寄存处 (Dream Left-Luggage) 应用探针契约
export default {
  slug: "dream-luggage",
  title: "梦境寄存处",
  titleEn: "Dream Left-Luggage",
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
      "cap": "json-export",
      "sel": "[data-export=\"json\"]",
      "kind": "json"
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
