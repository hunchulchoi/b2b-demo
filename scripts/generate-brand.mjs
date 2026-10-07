import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

// Run from any directory: node scripts/generate-brand.mjs
const root = new URL("../", import.meta.url);
const blue = "#2457E6";
const ink = "#202522";
const ivory = "#F6F5F0";
const mark = `<rect width="64" height="64" rx="16" fill="${blue}"/>
  <g fill="none" stroke="#FFFFFF" stroke-width="5" transform="rotate(-35 32 32)">
    <rect x="12" y="23" width="26" height="18" rx="6"/>
    <rect x="26" y="23" width="26" height="18" rx="6"/>
  </g>`;
const letters = [
  [82, "M0 0H12Q20 0 20 6Q20 12 12 12H0M12 12Q22 12 22 18Q22 24 12 24H0V0"],
  [114, "M0 5Q0 0 10 0Q20 0 20 6Q20 11 10 15L0 24H20"],
  [146, "M0 0H12Q20 0 20 6Q20 12 12 12H0M12 12Q22 12 22 18Q22 24 12 24H0V0"],
  [178, "M0 12H12"],
  [202, "M0 0H9Q22 0 22 12Q22 24 9 24H0Z"],
  [234, "M20 0H0V24H20M0 12H16"],
  [266, "M0 24V0L12 14L24 0V24"],
  [302, "M11 0Q22 0 22 12Q22 24 11 24Q0 24 0 12Q0 0 11 0Z"],
];
const svg = (width, height, content, title) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" fill="none"><title>${title}</title>${content}</svg>\n`;
const logo = (color) => svg(336, 64, `${mark}<g stroke="${color}" stroke-width="4.5" stroke-linecap="square" stroke-linejoin="round">${letters.map(([x, d]) => `<path transform="translate(${x} 16) scale(1 1.333333)" d="${d}"/>`).join("")}</g>`, "B2B-DEMO");
const icon = svg(64, 64, mark, "B2B-DEMO 연결 심볼");
await mkdir(new URL("public/brand/", root), { recursive: true });
await writeFile(new URL("public/brand/logo.svg", root), logo(ink));
await writeFile(new URL("public/brand/logo-inverse.svg", root), logo(ivory));
await writeFile(new URL("public/brand/symbol.svg", root), icon);
// 탭에서는 더 굵은 선과 단순한 비율로 식별성을 확보한다.
const tabMark = `<rect width="64" height="64" rx="14" fill="${blue}"/>
  <g fill="none" stroke="#FFFFFF" stroke-width="7" transform="rotate(-35 32 32)">
    <rect x="12" y="22" width="24" height="20" rx="7"/>
    <rect x="28" y="22" width="24" height="20" rx="7"/>
  </g>`;
const tabIcon = svg(64, 64, tabMark, "B2B-DEMO 탭 전용 연결 심볼");
await writeFile(new URL("app/icon.svg", root), tabIcon);

const sizes = [16, 32];
const pngs = await Promise.all(sizes.map((size) => sharp(Buffer.from(tabIcon)).resize(size, size).png().toBuffer()));
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((size, index) => {
  const entry = 6 + index * 16;
  header[entry] = size;
  header[entry + 1] = size;
  header.writeUInt16LE(1, entry + 4);
  header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(pngs[index].length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  offset += pngs[index].length;
});
await writeFile(new URL("app/favicon.ico", root), Buffer.concat([header, ...pngs]));
// Solid background: the OS applies its own home screen mask.
const touch = svg(64, 64, `<rect width="64" height="64" fill="${blue}"/>${mark}`, "B2B-DEMO");
await sharp(Buffer.from(touch)).resize(180, 180).png().toFile(fileURLToPath(new URL("app/apple-icon.png", root)));
console.log("Generated SVG logos, favicon.ico (16/32px), and apple-icon.png (180px).");
