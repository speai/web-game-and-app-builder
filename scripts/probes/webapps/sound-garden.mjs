// 自动生成：scripts/gen-curio-apps.mjs —— 声音花园 (Sound Garden) 应用探针契约
export default {
  slug: "sound-garden",
  title: "声音花园",
  titleEn: "Sound Garden",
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
      "cap": "image-export",
      "sel": "[data-export=\"png\"]",
      "kind": "png"
    }
  ],
  share: true,
  storage: true,
  audio: true,
  offline: true,
  pwa: true,
};
