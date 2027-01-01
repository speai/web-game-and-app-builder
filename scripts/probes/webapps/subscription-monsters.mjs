// 自动生成：scripts/gen-curio-apps.mjs —— 订阅怪兽饲养员 (Subscription Monster Keeper) 应用探针契约
export default {
  slug: "subscription-monsters",
  title: "订阅怪兽饲养员",
  titleEn: "Subscription Monster Keeper",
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
