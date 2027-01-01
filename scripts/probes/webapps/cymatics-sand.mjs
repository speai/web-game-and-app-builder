// 自动生成：scripts/gen-curio-apps.mjs —— 声波沙盘 (Cymatics Sand Table) 应用探针契约
export default {
  slug: "cymatics-sand",
  title: "声波沙盘",
  titleEn: "Cymatics Sand Table",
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
    }
  ],
  share: false,
  storage: true,
  audio: true,
  offline: true,
  pwa: true,
};
