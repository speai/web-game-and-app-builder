// 自动生成：scripts/gen-curio-apps.mjs —— 蚁路工坊 (Ant Trails) 应用探针契约
export default {
  slug: "ant-trails",
  title: "蚁路工坊",
  titleEn: "Ant Trails",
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
  audio: false,
  offline: true,
  pwa: true,
};
