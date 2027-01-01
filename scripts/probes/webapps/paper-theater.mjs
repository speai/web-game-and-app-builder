// 自动生成：scripts/gen-curio-apps.mjs —— 纸片剧场 (Paper Theater) 应用探针契约
export default {
  slug: "paper-theater",
  title: "纸片剧场",
  titleEn: "Paper Theater",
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
      "cap": "json-import",
      "sel": "input[data-import=\"json\"]",
      "kind": "file-json"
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
