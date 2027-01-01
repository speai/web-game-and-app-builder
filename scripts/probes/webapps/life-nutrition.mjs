// 自动生成：scripts/gen-curio-apps.mjs —— 今日成分表 (Today’s Nutrition Label) 应用探针契约
export default {
  slug: "life-nutrition",
  title: "今日成分表",
  titleEn: "Today’s Nutrition Label",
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
      "cap": "csv-export",
      "sel": "[data-export=\"csv\"]",
      "kind": "csv"
    },
    {
      "cap": "json-export",
      "sel": "[data-export=\"json\"]",
      "kind": "json"
    }
  ],
  share: false,
  storage: true,
  audio: false,
  offline: true,
  pwa: true,
};
