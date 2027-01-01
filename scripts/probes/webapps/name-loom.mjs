// 自动生成：scripts/gen-curio-apps.mjs —— 名字织带机 (Name Loom) 应用探针契约
export default {
  slug: "name-loom",
  title: "名字织带机",
  titleEn: "Name Loom",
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
      "cap": "svg-export",
      "sel": "[data-export=\"svg\"]",
      "kind": "svg"
    }
  ],
  share: true,
  storage: true,
  audio: false,
  offline: true,
  pwa: true,
};
