// Regenerate public/qr.svg from the "homepage" URL in package.json: npm run qr
import fs from 'node:fs';
import QRCode from 'qrcode';

const { homepage } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url)));
const svg = await QRCode.toString(homepage, {
  type: 'svg',
  errorCorrectionLevel: 'M',
  margin: 2,
  // ink on paper, matching the game; a solid background keeps it scannable on dark pages
  color: { dark: '#4a3d33', light: '#f5ecdf' },
});
fs.writeFileSync(new URL('../public/qr.svg', import.meta.url), svg);
console.log('public/qr.svg ->', homepage);
