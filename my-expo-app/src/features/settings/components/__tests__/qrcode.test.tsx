import { render } from '@testing-library/react-native';
import QRCode from 'qrcode';

import { QrCode } from '@/features/settings/components/QrCode';

describe('QrCode', () => {
  it('draws one rect per dark module plus the background', async () => {
    const value =
      'otpauth://totp/True%20Casting:a@b.test?secret=JBSWY3DPEHPK3PXP&issuer=True%20Casting';
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const dark = Array.from(qr.modules.data).filter(Boolean).length;
    const view = await render(<QrCode value={value} size={160} />);
    // Background rect + one per dark module.
    const rects = (JSON.stringify(view.toJSON()).match(/RNSVGRect/g) ?? []).length;
    expect(rects).toBe(dark + 1);
  });
});
