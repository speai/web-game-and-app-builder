// 自动生成：scripts/gen-curio-apps.mjs —— 词海水族馆 (Word Aquarium) 应用探针契约
export default {
  slug: "word-aquarium",
  title: "词海水族馆",
  titleEn: "Word Aquarium",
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
      "cap": "file-import",
      "sel": "input[data-import=\"file\"]",
      "kind": "file"
    }
  ],
  share: true,
  storage: true,
  audio: false,
  offline: true,
  pwa: true,
};
