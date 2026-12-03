// Create placeholder screenshots for the colony sim entry
import { createCanvas } from 'canvas';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const WIDTH = 1024;
const HEIGHT = 768;

const screenshots = [
  { name: '1-cover.png', title: 'Verdant Expanse - Colony Overview' },
  { name: '2-settlement.png', title: 'Settlement with Buildings' },
  { name: '3-production.png', title: 'Production Chains' },
  { name: '4-research.png', title: 'Research Tree' },
];

for (const shot of screenshots) {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');

  // Background - dark green theme
  const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  gradient.addColorStop(0, '#0d1a0d');
  gradient.addColorStop(1, '#1a3a1a');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Grid pattern
  ctx.strokeStyle = '#1a3a1a';
  ctx.lineWidth = 1;
  for (let x = 0; x < WIDTH; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y < HEIGHT; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WIDTH, y);
    ctx.stroke();
  }

  // Draw some buildings
  const buildings = [
    { x: 150, y: 200, w: 96, h: 96, color: '#4a6a4a', label: 'Habitat' },
    { x: 300, y: 180, w: 128, h: 96, color: '#3a7a3a', label: 'Farm' },
    { x: 500, y: 220, w: 96, h: 64, color: '#3a6a8a', label: 'Water' },
    { x: 650, y: 160, w: 96, h: 64, color: '#8a8a3a', label: 'Solar' },
    { x: 200, y: 380, w: 96, h: 96, color: '#5a5a8a', label: 'Lab' },
    { x: 400, y: 400, w: 96, h: 64, color: '#7a4a6a', label: 'Medbay' },
  ];

  for (const b of buildings) {
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(b.x + 2, b.y + b.h - 4, b.w - 4, 4);

    // Building
    const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    grad.addColorStop(0, lighten(b.color, 0.3));
    grad.addColorStop(1, darken(b.color, 0.2));
    ctx.fillStyle = grad;
    roundRect(ctx, b.x, b.y, b.w, b.h, 4);
    ctx.fill();

    // Border
    ctx.strokeStyle = lighten(b.color, 0.4);
    ctx.lineWidth = 2;
    roundRect(ctx, b.x, b.y, b.w, b.h, 4);
    ctx.stroke();

    // Windows
    ctx.fillStyle = '#e8f8e8';
    for (let wx = b.x + 8; wx < b.x + b.w - 8; wx += 16) {
      for (let wy = b.y + 8; wy < b.y + b.h - 8; wy += 16) {
        if (Math.random() > 0.3) ctx.fillRect(wx, wy, 6, 6);
      }
    }

    // Label
    ctx.fillStyle = '#c8e8c8';
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w/2, b.y + b.h + 16);
  }

  // Draw some colonists
  const colonists = [
    { x: 200, y: 320, job: 'farmer' },
    { x: 350, y: 290, job: 'farmer' },
    { x: 520, y: 300, job: 'water_worker' },
    { x: 680, y: 240, job: 'engineer' },
    { x: 240, y: 480, job: 'researcher' },
    { x: 430, y: 480, job: 'doctor' },
  ];

  const jobColors = {
    farmer: '#6ac868',
    water_worker: '#4ac8e8',
    engineer: '#e8c848',
    researcher: '#88a8e8',
    doctor: '#e868a8',
  };

  for (const c of colonists) {
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + 14, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    const bodyGrad = ctx.createRadialGradient(c.x, c.y - 4, 0, c.x, c.y, 12);
    bodyGrad.addColorStop(0, '#6a9a6a');
    bodyGrad.addColorStop(1, '#3a6a3a');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 8, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = '#e8d8b8';
    ctx.beginPath();
    ctx.arc(c.x, c.y - 16, 6, 0, Math.PI * 2);
    ctx.fill();

    // Job indicator
    ctx.fillStyle = jobColors[c.job] || '#888';
    ctx.fillRect(c.x - 5, c.y - 24, 10, 3);
  }

  // UI elements - top bar
  ctx.fillStyle = 'rgba(10,25,10,0.9)';
  ctx.fillRect(0, 0, WIDTH, 40);
  ctx.strokeStyle = '#2a4a2a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 40);
  ctx.lineTo(WIDTH, 40);
  ctx.stroke();

  // Resources
  const resources = [
    { icon: '🌾', label: 'Food', value: '127' },
    { icon: '💧', label: 'Water', value: '89' },
    { icon: '⚡', label: 'Power', value: '45/100' },
    { icon: '🔧', label: 'Materials', value: '234' },
    { icon: '👥', label: 'Colonists', value: '6' },
  ];

  let rx = 16;
  for (const r of resources) {
    ctx.fillStyle = '#c8e8c8';
    ctx.font = '12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${r.icon} ${r.label}: ${r.value}`, rx, 26);
    rx += 180;
  }

  // Time display
  ctx.fillStyle = 'rgba(10,25,10,0.9)';
  ctx.fillRect(WIDTH - 220, 0, 220, 40);
  ctx.strokeStyle = '#2a4a2a';
  ctx.beginPath();
  ctx.moveTo(WIDTH - 220, 0);
  ctx.lineTo(WIDTH - 220, 40);
  ctx.stroke();

  ctx.fillStyle = '#e8f8e8';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('Day 12', WIDTH - 110, 20);
  ctx.fillStyle = '#8ab88a';
  ctx.font = '10px monospace';
  ctx.fillText('SPRING', WIDTH - 110, 36);

  // Title
  ctx.fillStyle = '#e8f8e8';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(shot.title, WIDTH/2, HEIGHT - 60);

  // Subtitle
  ctx.fillStyle = '#8ab88a';
  ctx.font = '14px monospace';
  ctx.fillText('A complete colony simulation', WIDTH/2, HEIGHT - 30);

  // Save
  const buffer = canvas.toBuffer('image/png');
  const outPath = join('screenshots', shot.name);
  writeFileSync(outPath, buffer);
  console.log(`Created ${shot.name} (${buffer.length} bytes)`);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function lighten(color, amount) {
  const hex = color.replace('#', '');
  const r = Math.min(255, parseInt(hex.substr(0, 2), 16) + 255 * amount);
  const g = Math.min(255, parseInt(hex.substr(2, 2), 16) + 255 * amount);
  const b = Math.min(255, parseInt(hex.substr(4, 2), 16) + 255 * amount);
  return `rgb(${r},${g},${b})`;
}

function darken(color, amount) {
  const hex = color.replace('#', '');
  const r = Math.max(0, parseInt(hex.substr(0, 2), 16) - 255 * amount);
  const g = Math.max(0, parseInt(hex.substr(2, 2), 16) - 255 * amount);
  const b = Math.max(0, parseInt(hex.substr(4, 2), 16) - 255 * amount);
  return `rgb(${r},${g},${b})`;
}