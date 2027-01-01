// 自动生成：scripts/gen-curio-apps.mjs —— 橡皮筋琴房 (Rubber Band Studio) 应用探针契约
export default {
  slug: "rubber-band",
  title: "橡皮筋琴房",
  titleEn: "Rubber Band Studio",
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
    }
  ],
  share: false,
  storage: true,
  audio: true,
  offline: true,
  pwa: true,
};
