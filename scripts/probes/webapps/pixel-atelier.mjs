// 自动生成：scripts/gen-curio-apps.mjs —— 像素画工坊 (Pixel Atelier) 应用探针契约
export default {
  slug: "pixel-atelier",
  title: "像素画工坊",
  titleEn: "Pixel Atelier",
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
  share: false,
  storage: true,
  audio: false,
  offline: true,
  pwa: true,
};
