// 自动生成：scripts/gen-curio-apps.mjs —— 墨滴观察室 (Ink Drop Observatory) 应用探针契约
export default {
  slug: "ink-observatory",
  title: "墨滴观察室",
  titleEn: "Ink Drop Observatory",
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
    }
  ],
  share: false,
  storage: true,
  audio: false,
  offline: true,
  pwa: true,
};
