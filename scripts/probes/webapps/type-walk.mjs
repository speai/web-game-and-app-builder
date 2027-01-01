// 自动生成：scripts/gen-curio-apps.mjs —— 字在散步 (Type Walk) 应用探针契约
export default {
  slug: "type-walk",
  title: "字在散步",
  titleEn: "Type Walk",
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
      "cap": "webm-export",
      "sel": "[data-export=\"webm\"]",
      "kind": "webm",
      "fallback": [
        "png",
        "json"
      ]
    }
  ],
  share: false,
  storage: true,
  audio: false,
  offline: true,
  pwa: true,
};
