import QRCode from '../vendor/qrcode/index.js';
import ErrorCorrection from '../vendor/qrcode/QRErrorCorrectLevel.js';

export function qrSvg(url) {
  const qr = new QRCode(-1, ErrorCorrection.M);
  qr.addData(url);
  qr.make();
  const modules = qr.getModuleCount();
  const size = modules + 8;
  const path = [];
  for (let row = 0; row < modules; row++) {
    for (let column = 0; column < modules; column++) {
      if (qr.isDark(row, column)) path.push(`M${column + 4} ${row + 4}h1v1h-1z`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="white"/><path d="${path.join('')}" fill="#14110f"/></svg>`;
}
