import { defineConfig, type Preset } from '@vite-pwa/assets-generator/config';

// Lime barbell on #0E0F11 (DESIGN.md). Regenerate with `npm run icons`.
const BG = '#0E0F11';

const preset: Preset = {
  transparent: { sizes: [64, 192, 512], favicons: [[48, 'favicon.ico']] },
  maskable: { sizes: [192, 512], padding: 0.3, resizeOptions: { background: BG } },
  apple: { sizes: [180], padding: 0.3, resizeOptions: { background: BG } },
};

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset,
  images: ['public/favicon.svg'],
});
