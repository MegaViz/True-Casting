import QRCode from 'qrcode';
import { useMemo } from 'react';
import Svg, { Rect } from 'react-native-svg';

/**
 * QR code drawn with react-native-svg from `QRCode.create()` (no canvas, no
 * image). Used to enrol a second device; the same secret is also offered as
 * "Open authenticator app" and as a key to copy.
 */
export function QrCode({ value, size = 200 }: { value: string; size?: number }) {
  const { count, dark } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    return { count: qr.modules.size, dark: qr.modules.data };
  }, [value]);
  const margin = 2;
  const total = count + margin * 2;
  const rects: { x: number; y: number }[] = [];
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (dark[row * count + col]) rects.push({ x: col + margin, y: row + margin });
    }
  }
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      accessibilityLabel="QR code for your authenticator app">
      <Rect x={0} y={0} width={total} height={total} fill="#FFFFFF" />
      {rects.map((r) => (
        <Rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={1.02} height={1.02} fill="#000000" />
      ))}
    </Svg>
  );
}
