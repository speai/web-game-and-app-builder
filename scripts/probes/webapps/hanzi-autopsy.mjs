// 自动生成：scripts/gen-curio-apps.mjs —— 汉字解剖台 (Hanzi Dissection Table) 应用探针契约
export default {
  slug: "hanzi-autopsy",
  title: "汉字解剖台",
  titleEn: "Hanzi Dissection Table",
  marker: '#appMain',
  primary: '#primaryBtn',
  cjkContent: true,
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
  audio: false,
  offline: true,
  pwa: true,
};
