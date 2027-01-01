// 自动生成：scripts/gen-curio-apps.mjs —— 一本正经办事处 (Deadpan Nonsense Bureau) 应用探针契约
export default {
  slug: "nonsense-bureau",
  title: "一本正经办事处",
  titleEn: "Deadpan Nonsense Bureau",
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
      "cap": "print",
      "sel": "[data-export=\"pdf\"]",
      "kind": "pdf"
    }
  ],
  share: true,
  storage: true,
  audio: false,
  offline: true,
  pwa: true,
};
