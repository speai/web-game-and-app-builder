// 自动生成：scripts/gen-curio-apps.mjs —— 弹珠唱片店 (Marble Records) 应用探针契约
export default {
  slug: "marble-records",
  title: "弹珠唱片店",
  titleEn: "Marble Records",
  marker: '#appMain',
  primary: '#primaryBtn',
  cjkContent: false,
  exports: [
    {
      "cap": "audio-export",
      "sel": "[data-export=\"wav\"]",
      "kind": "wav"
    },
    {
      "cap": "midi-export",
      "sel": "[data-export=\"midi\"]",
      "kind": "midi"
    },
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
