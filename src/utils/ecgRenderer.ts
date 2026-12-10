import type { TimelineMonth } from '../types/attendance';

export interface ECGOptions {
  cleanPrint?: boolean;
}

export function createECGImageDataUrl(
  monthObj: TimelineMonth,
  options: ECGOptions = {},
): string {
  const c = document.createElement('canvas');
  c.width = 740;
  c.height = 148;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  const cleanPrint = Boolean(options.cleanPrint);

  // Background & Grid (minimalist crisp grid in cleanPrint mode, subtle clinical grid in UI)
  ctx.fillStyle = cleanPrint ? '#ffffff' : '#fffdfd';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = cleanPrint ? '#f1f5f9' : '#fce7f3';
  ctx.lineWidth = 0.75;
  for (let x = 0; x <= c.width; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, c.height);
    ctx.stroke();
  }
  for (let y = 0; y <= c.height; y += 12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(c.width, y);
    ctx.stroke();
  }
  ctx.strokeStyle = cleanPrint ? '#e2e8f0' : '#fbcfe8';
  ctx.lineWidth = 1;
  for (let x = 0; x <= c.width; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, c.height);
    ctx.stroke();
  }
  for (let y = 0; y <= c.height; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(c.width, y);
    ctx.stroke();
  }

  const padL = 16;
  const padR = 16;
  const usableW = c.width - padL - padR;
  const days = monthObj.days;
  if (!days.length) return c.toDataURL('image/png');

  const segW = usableW / days.length;
  const baseY = 78;

  // Baseline reference
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, baseY);
  ctx.lineTo(c.width - padR, baseY);
  ctx.stroke();

  days.forEach((day, i) => {
    const x0 = padL + i * segW;
    const x1 = x0 + segW;
    const mid = (x0 + x1) / 2;

    ctx.save();
    if (day.status === 'present') {
      ctx.strokeStyle = cleanPrint ? '#15803d' : '#059669';
      ctx.lineWidth = 2.1;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, baseY);
      ctx.lineTo(x0 + segW * 0.18, baseY - 4);
      ctx.lineTo(x0 + segW * 0.3, baseY);
      ctx.lineTo(x0 + segW * 0.39, baseY + 7);
      ctx.lineTo(mid, baseY - 46);
      ctx.lineTo(x0 + segW * 0.61, baseY + 12);
      ctx.lineTo(x0 + segW * 0.7, baseY);
      ctx.lineTo(x0 + segW * 0.85, baseY - 5);
      ctx.lineTo(x1, baseY);
      ctx.stroke();

      ctx.fillStyle = cleanPrint ? '#15803d' : '#059669';
      ctx.beginPath();
      ctx.arc(mid, baseY - 46, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (day.status === 'absent') {
      ctx.strokeStyle = cleanPrint ? '#b91c1c' : '#dc2626';
      ctx.lineWidth = 2.1;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, baseY);
      ctx.lineTo(x0 + segW * 0.32, baseY);
      ctx.lineTo(mid, baseY + 32);
      ctx.lineTo(x0 + segW * 0.68, baseY);
      ctx.lineTo(x1, baseY);
      ctx.stroke();

      ctx.fillStyle = cleanPrint ? '#b91c1c' : '#dc2626';
      ctx.beginPath();
      ctx.arc(mid, baseY + 32, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (day.status === 'future') {
      ctx.strokeStyle = '#cbd5e1';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x0, baseY);
      ctx.lineTo(x1, baseY);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x0, baseY);
      ctx.lineTo(x1, baseY);
      ctx.stroke();
    }
    ctx.restore();

    ctx.font =
      day.status === 'present' || day.status === 'absent' ? 'bold 10px Arial' : '10px Arial';
    ctx.textAlign = 'center';
    ctx.fillStyle =
      day.status === 'present'
        ? cleanPrint
          ? '#15803d'
          : '#059669'
        : day.status === 'absent'
          ? cleanPrint
            ? '#b91c1c'
            : '#dc2626'
          : '#64748b';
    ctx.fillText(String(day.dayNum), mid, 136);
  });

  return c.toDataURL('image/png');
}
