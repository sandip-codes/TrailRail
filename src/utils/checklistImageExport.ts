import type { TrekChecklist } from '../data/accountStore';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 3 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

function drawTrailRailMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, size * 0.22);
  ctx.fillStyle = '#FAF7F0';
  ctx.fill();

  const pad = size * 0.16;
  const inner = size - pad * 2;
  ctx.fillStyle = '#244B36';
  ctx.beginPath();
  ctx.moveTo(x + pad, y + size - pad);
  ctx.lineTo(x + pad + inner * 0.36, y + pad + inner * 0.22);
  ctx.lineTo(x + pad + inner * 0.62, y + pad + inner * 0.6);
  ctx.lineTo(x + pad + inner * 0.78, y + pad + inner * 0.38);
  ctx.lineTo(x + size - pad, y + size - pad);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#B68A5C';
  ctx.beginPath();
  ctx.arc(x + pad + inner * 0.78, y + pad + inner * 0.2, size * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export async function generateChecklistCardBlob(
  checklist: {
    title: string;
    targetDate?: string;
    items: TrekChecklist['items'];
  },
  websiteHost = typeof window !== 'undefined' ? window.location.host : 'trailrail.ai.studio',
): Promise<{ blob: Blob; filename: string }> {
  const width = 1080;
  const height = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is not available.');
  }

  const items = checklist.items ?? [];
  const total = items.length;
  const packedItems = items.filter((i) => i.packed);
  const pendingItems = items.filter((i) => !i.packed);
  const packed = packedItems.length;
  const pct = total === 0 ? 0 : Math.round((packed / total) * 100);

  // Warm parchment background
  ctx.fillStyle = '#F5F3EB';
  ctx.fillRect(0, 0, width, height);

  // Forest green hero header banner
  const headerH = 330;
  ctx.fillStyle = '#244B36';
  ctx.fillRect(0, 0, width, headerH);

  // Subtle contour ridges in header
  ctx.strokeStyle = 'rgba(250, 247, 240, 0.09)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.moveTo(0, 220 + i * 26);
    ctx.bezierCurveTo(
      260,
      160 + i * 20,
      620,
      290 + i * 16,
      width,
      195 + i * 24,
    );
    ctx.stroke();
  }

  // Logo mark + TrailRail brand
  drawTrailRailMark(ctx, 64, 52, 64);
  ctx.fillStyle = '#FAF7F0';
  ctx.font = '700 34px Outfit, system-ui, -apple-system, sans-serif';
  ctx.fillText('TrailRail', 146, 93);
  ctx.fillStyle = 'rgba(250, 247, 240, 0.78)';
  ctx.font = '500 20px "DM Sans", system-ui, sans-serif';
  ctx.fillText('TREK GEAR CHECKLIST', 146, 120);

  // Shared badge top-right
  drawRoundedRect(ctx, width - 290, 62, 226, 44, 10);
  ctx.fillStyle = '#C09366';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 18px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('READINESS SNAPSHOT', width - 177, 90);
  ctx.textAlign = 'left';

  // Checklist Title & Target Date
  ctx.fillStyle = '#FAF7F0';
  ctx.font = '700 46px Outfit, system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateLine(ctx, checklist.title || 'My Trek Checklist', width - 128), 64, 212);

  ctx.fillStyle = 'rgba(250, 247, 240, 0.85)';
  ctx.font = '500 24px "DM Sans", system-ui, sans-serif';
  const subLabel = [
    checklist.targetDate ? `Trip: ${checklist.targetDate}` : null,
    `Shared ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`,
  ]
    .filter(Boolean)
    .join('  •  ');
  ctx.fillText(truncateLine(ctx, subLabel, width - 128), 64, 256);

  // Readiness progress card overlapping header
  const progY = 290;
  drawRoundedRect(ctx, 64, progY, width - 128, 152, 18);
  ctx.fillStyle = '#FAF7F0';
  ctx.fill();
  ctx.strokeStyle = '#DDD7C8';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#244B36';
  ctx.font = '700 48px Outfit, system-ui, -apple-system, sans-serif';
  ctx.fillText(`${pct}% Ready`, 96, progY + 68);

  ctx.fillStyle = '#535D56';
  ctx.font = '600 24px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${packed} of ${total} items packed  •  ${total - packed} left`, width - 96, progY + 64);
  ctx.textAlign = 'left';

  // Progress bar
  const barX = 96;
  const barY = progY + 94;
  const barW = width - 192;
  drawRoundedRect(ctx, barX, barY, barW, 24, 12);
  ctx.fillStyle = '#E6E1D3';
  ctx.fill();

  if (pct > 0) {
    drawRoundedRect(ctx, barX, barY, Math.max(24, (barW * pct) / 100), 24, 12);
    ctx.fillStyle = '#244B36';
    ctx.fill();
  }

  // Two columns: Packed vs Still To Pack
  const colY = 472;
  const colH = 810;
  const colW = (width - 128 - 28) / 2;

  const columns = [
    {
      x: 64,
      title: `Packed (${packedItems.length})`,
      accent: '#244B36',
      badgeBg: '#E4EFE8',
      list: packedItems,
      emptyText: 'No items packed yet',
      isPacked: true,
    },
    {
      x: 64 + colW + 28,
      title: `Still To Pack (${pendingItems.length})`,
      accent: '#B68A5C',
      badgeBg: '#F4EAE0',
      list: pendingItems,
      emptyText: 'Everything is packed!',
      isPacked: false,
    },
  ];

  const maxRows = 12;
  for (const col of columns) {
    drawRoundedRect(ctx, col.x, colY, colW, colH, 18);
    ctx.fillStyle = '#FAF7F0';
    ctx.fill();
    ctx.strokeStyle = '#DDD7C8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Column Header pill strip
    drawRoundedRect(ctx, col.x + 24, colY + 24, colW - 48, 54, 12);
    ctx.fillStyle = col.badgeBg;
    ctx.fill();

    ctx.fillStyle = col.accent;
    ctx.font = '700 24px Outfit, system-ui, -apple-system, sans-serif';
    ctx.fillText(col.title, col.x + 42, colY + 59);

    if (col.list.length === 0) {
      ctx.fillStyle = '#6A736D';
      ctx.font = '500 22px "DM Sans", system-ui, sans-serif';
      ctx.fillText(col.emptyText, col.x + 32, colY + 138);
      continue;
    }

    const visible = col.list.slice(0, maxRows);
    visible.forEach((item, idx) => {
      const rowY = colY + 114 + idx * 54;
      // Status indicator dot/check
      ctx.beginPath();
      ctx.arc(col.x + 38, rowY + 4, 11, 0, Math.PI * 2);
      if (col.isPacked) {
        ctx.fillStyle = '#244B36';
        ctx.fill();
        ctx.strokeStyle = '#FAF7F0';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(col.x + 33, rowY + 4);
        ctx.lineTo(col.x + 37, rowY + 8);
        ctx.lineTo(col.x + 44, rowY);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#B68A5C';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      ctx.fillStyle = col.isPacked ? '#4B5650' : '#1E2722';
      ctx.font = '500 21px "DM Sans", system-ui, sans-serif';
      const label = `${item.name}${(item.quantity ?? 1) > 1 ? ` (×${item.quantity})` : ''}`;
      ctx.fillText(truncateLine(ctx, label, colW - 84), col.x + 62, rowY + 11);
    });

    if (col.list.length > maxRows) {
      ctx.fillStyle = '#6A736D';
      ctx.font = '600 19px "DM Sans", system-ui, sans-serif';
      ctx.fillText(
        `+${col.list.length - maxRows} more items on TrailRail`,
        col.x + 32,
        colY + colH - 26,
      );
    }
  }

  // Footer Branding Bar
  const footY = 1316;
  drawRoundedRect(ctx, 64, footY, width - 128, 86, 16);
  ctx.fillStyle = '#244B36';
  ctx.fill();

  ctx.fillStyle = '#FAF7F0';
  ctx.font = '700 24px Outfit, system-ui, -apple-system, sans-serif';
  ctx.fillText('Plan smarter. Explore further.', 96, footY + 42);

  ctx.fillStyle = 'rgba(250, 247, 240, 0.84)';
  ctx.font = '500 20px "DM Sans", system-ui, sans-serif';
  ctx.fillText(`Discover TrailRail • ${websiteHost}`, 96, footY + 69);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not encode PNG image.'))),
      'image/png',
      0.95,
    );
  });

  const slug =
    (checklist.title || 'trek-checklist')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'trek-checklist';

  return {
    blob,
    filename: `${slug}-trailrail-checklist.png`,
  };
}

export async function downloadChecklistImage(
  checklist: {
    title: string;
    targetDate?: string;
    items: TrekChecklist['items'];
  },
  websiteHost?: string,
): Promise<string> {
  const { blob, filename } = await generateChecklistCardBlob(checklist, websiteHost);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return filename;
}
