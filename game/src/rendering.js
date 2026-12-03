// Canvas rendering engine

import { TILE_SIZE, WORLD_WIDTH, WORLD_HEIGHT, TILE_TYPES, BUILDING_TYPES, BUILDING_CATEGORIES, RESOURCE_TYPES, SEASONS, COLORS, DIRECTIONS } from './config.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = { x: 0, y: 0, zoom: 1 };
    this.targetCamera = { x: 0, y: 0, zoom: 1 };
    this.lastTime = 0;

    // Offscreen canvases for static layers
    this.terrainCanvas = null;
    this.terrainCtx = null;
    this.terrainDirty = true;

    // Animation
    this.time = 0;
    this.particles = [];

    // Sprites (procedural)
    this.spriteCache = new Map();

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.canvas.width = rect.width * devicePixelRatio;
    this.canvas.height = rect.height * devicePixelRatio;
    this.canvas.style.width = rect.width + 'px';
    this.canvas.style.height = rect.height + 'px';
    this.ctx.scale(devicePixelRatio, devicePixelRatio);

    // Recreate terrain canvas
    this.terrainCanvas = document.createElement('canvas');
    this.terrainCanvas.width = WORLD_WIDTH * TILE_SIZE;
    this.terrainCanvas.height = WORLD_HEIGHT * TILE_SIZE;
    this.terrainCtx = this.terrainCanvas.getContext('2d');
    this.terrainDirty = true;
  }

  setCamera(x, y, zoom = null) {
    this.targetCamera.x = x;
    this.targetCamera.y = y;
    if (zoom !== null) this.targetCamera.zoom = zoom;
  }

  screenToWorld(screenX, screenY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = (screenX - rect.left) / this.camera.zoom + this.camera.x;
    const y = (screenY - rect.top) / this.camera.zoom + this.camera.y;
    return { x, y };
  }

  worldToScreen(worldX, worldY) {
    return {
      x: (worldX - this.camera.x) * this.camera.zoom,
      y: (worldY - this.camera.y) * this.camera.zoom,
    };
  }

  updateCamera(dt) {
    // Smooth camera movement
    const lerp = 0.15;
    this.camera.x += (this.targetCamera.x - this.camera.x) * lerp;
    this.camera.y += (this.targetCamera.y - this.camera.y) * lerp;
    this.camera.zoom += (this.targetCamera.zoom - this.camera.zoom) * lerp;

    // Clamp camera
    const viewW = this.canvas.width / this.camera.zoom / devicePixelRatio;
    const viewH = this.canvas.height / this.camera.zoom / devicePixelRatio;
    this.camera.x = Math.max(0, Math.min(WORLD_WIDTH * TILE_SIZE - viewW, this.camera.x));
    this.camera.y = Math.max(0, Math.min(WORLD_HEIGHT * TILE_SIZE - viewH, this.camera.y));
  }

  render(world, dt) {
    this.time += dt;
    this.updateCamera(dt);

    // Clear
    this.ctx.fillStyle = COLORS.bg;
    this.ctx.fillRect(0, 0, this.canvas.width / devicePixelRatio, this.canvas.height / devicePixelRatio);

    // Render terrain (cached)
    if (this.terrainDirty) this.renderTerrain(world);
    this.ctx.drawImage(
      this.terrainCanvas,
      this.camera.x, this.camera.y,
      this.canvas.width / devicePixelRatio / this.camera.zoom,
      this.canvas.height / devicePixelRatio / this.camera.zoom,
      0, 0,
      this.canvas.width / devicePixelRatio,
      this.canvas.height / devicePixelRatio
    );

    // Render buildings
    this.renderBuildings(world);

    // Render colonists
    this.renderColonists(world);

    // Render selection/hover
    this.renderSelection(world);

    // Render build preview
    if (world.buildMode) this.renderBuildPreview(world);

    // Render particles
    this.renderParticles(dt);

    // Render grid (optional, subtle)
    this.renderGrid();
  }

  renderTerrain(world) {
    const ctx = this.terrainCtx;
    ctx.clearRect(0, 0, this.terrainCanvas.width, this.terrainCanvas.height);

    for (let y = 0; y < WORLD_HEIGHT; y++) {
      for (let x = 0; x < WORLD_WIDTH; x++) {
        const tile = world.tiles[y][x];
        const type = TILE_TYPES[tile.type];

        const px = x * TILE_SIZE;
        const py = y * TILE_SIZE;

        // Base color
        ctx.fillStyle = type.color;
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

        // Add texture variation
        const noise = this.noise2D(x * 0.5, y * 0.5);
        ctx.fillStyle = `rgba(0,0,0,${noise * 0.05})`;
        ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

        // Water animation
        if (tile.type === 'WATER') {
          const wave = Math.sin(this.time * 0.05 + x * 0.3 + y * 0.2) * 2;
          ctx.fillStyle = 'rgba(74, 180, 232, 0.3)';
          ctx.fillRect(px, py + 8 + wave, TILE_SIZE, 8);
        }
      }
    }

    this.terrainDirty = false;
  }

  renderBuildings(world) {
    // Sort by Y for proper layering
    const sorted = [...world.buildings].sort((a, b) => (a.y + a.height) - (b.y + b.height));

    for (const building of sorted) {
      this.drawBuilding(building, world);
    }
  }

  drawBuilding(building, world) {
    const def = building.def;
    const px = building.x * TILE_SIZE;
    const py = building.y * TILE_SIZE;
    const w = building.width * TILE_SIZE;
    const h = building.height * TILE_SIZE;

    const screenPos = this.worldToScreen(px, py);
    const sw = w * this.camera.zoom;
    const sh = h * this.camera.zoom;

    // Skip if off-screen
    if (screenPos.x + sw < 0 || screenPos.x > this.canvas.width / devicePixelRatio ||
        screenPos.y + sh < 0 || screenPos.y > this.canvas.height / devicePixelRatio) {
      return;
    }

    this.ctx.save();
    this.ctx.translate(screenPos.x, screenPos.y);
    this.ctx.scale(this.camera.zoom, this.camera.zoom);

    // Building shadow
    this.ctx.fillStyle = 'rgba(0,0,0,0.3)';
    this.ctx.fillRect(2, h - 4, w - 4, 4);

    // Main building shape
    const gradient = this.ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, this.lightenColor(def.color, 0.3));
    gradient.addColorStop(1, this.darkenColor(def.color, 0.2));
    this.ctx.fillStyle = gradient;
    this.roundRect(0, 0, w, h, 4);
    this.ctx.fill();

    // Building border
    this.ctx.strokeStyle = this.lightenColor(def.color, 0.4);
    this.ctx.lineWidth = 2;
    this.roundRect(0, 0, w, h, 4);
    this.ctx.stroke();

    // Roof detail
    this.ctx.fillStyle = this.darkenColor(def.color, 0.1);
    this.ctx.fillRect(4, 4, w - 8, h * 0.3);

    // Windows/lights
    if (building.operational && building.powerConnected) {
      this.drawWindows(building, w, h);
    } else if (!building.operational) {
      // Damaged overlay
      this.ctx.fillStyle = 'rgba(200, 50, 50, 0.3)';
      this.roundRect(0, 0, w, h, 4);
      this.ctx.fill();
    }

    // Icon
    this.drawIcon(def.icon, w / 2, h / 2, Math.min(w, h) * 0.4);

    // Worker indicators
    if (building.workers.length > 0) {
      for (let i = 0; i < Math.min(building.workers.length, 4); i++) {
        const angle = (i / Math.max(1, building.maxWorkers)) * Math.PI * 2;
        const rx = w / 2 + Math.cos(angle) * (w * 0.35);
        const ry = h / 2 + Math.sin(angle) * (h * 0.35);
        this.ctx.fillStyle = '#4ac868';
        this.ctx.beginPath();
        this.ctx.arc(rx, ry, 4 * this.camera.zoom, 0, Math.PI * 2);
        this.ctx.fill();
      }
    }

    // Production indicator
    if (building.lastProduction && building.lastProduction > this.time - 2) {
      this.ctx.fillStyle = '#e8c848';
      this.ctx.beginPath();
      this.ctx.arc(w - 8, 8, 5 * this.camera.zoom, 0, Math.PI * 2);
      this.ctx.fill();
    }

    this.ctx.restore();
  }

  drawWindows(building, w, h) {
    const windowSize = 6;
    const spacing = 12;
    const rows = Math.floor(h / spacing);
    const cols = Math.floor(w / spacing);

    this.ctx.fillStyle = '#e8f8e8';
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (this.noise2D(building.x + col, building.y + row) > 0.7) {
          const wx = col * spacing + 8;
          const wy = row * spacing + 8;
          if (wx + windowSize < w && wy + windowSize < h) {
            this.ctx.fillRect(wx, wy, windowSize, windowSize);
          }
        }
      }
    }
  }

  drawIcon(icon, x, y, size) {
    this.ctx.font = `${size}px Arial`;
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillText(icon, x, y + size * 0.1);
  }

  renderColonists(world) {
    for (const colonist of world.colonists) {
      this.drawColonist(colonist, world);
    }
  }

  drawColonist(colonist, world) {
    const px = colonist.x * TILE_SIZE;
    const py = colonist.y * TILE_SIZE;
    const screenPos = this.worldToScreen(px, py);

    // Skip if off-screen
    if (screenPos.x < -20 || screenPos.x > this.canvas.width / devicePixelRatio + 20 ||
        screenPos.y < -20 || screenPos.y > this.canvas.height / devicePixelRatio + 20) {
      return;
    }

    this.ctx.save();
    this.ctx.translate(screenPos.x, screenPos.y);
    this.ctx.scale(this.camera.zoom, this.camera.zoom);

    const size = 12;
    const bob = Math.sin(this.time * 0.2 + colonist.id * 10) * 1.5;

    // Shadow
    this.ctx.fillStyle = 'rgba(0,0,0,0.3)';
    this.ctx.beginPath();
    this.ctx.ellipse(0, size + 2, size * 0.6, size * 0.2, 0, 0, Math.PI * 2);
    this.ctx.fill();

    // Body
    const bodyGradient = this.ctx.createRadialGradient(0, -size * 0.3, 0, 0, 0, size);
    bodyGradient.addColorStop(0, '#6a9a6a');
    bodyGradient.addColorStop(1, '#3a6a3a');
    this.ctx.fillStyle = bodyGradient;
    this.ctx.beginPath();
    this.ctx.ellipse(0, bob, size * 0.7, size * 0.9, 0, 0, Math.PI * 2);
    this.ctx.fill();

    // Head
    this.ctx.fillStyle = '#e8d8b8';
    this.ctx.beginPath();
    this.ctx.arc(0, bob - size * 0.8, size * 0.5, 0, Math.PI * 2);
    this.ctx.fill();

    // Job color indicator
    if (colonist.job !== 'idle') {
      const jobColors = {
        farmer: '#6ac868',
        water_worker: '#4ac8e8',
        engineer: '#e8c848',
        researcher: '#88a8e8',
        doctor: '#e868a8',
        builder: '#c8a868',
        hauler: '#a8a8a8',
      };
      this.ctx.fillStyle = jobColors[colonist.job] || '#888888';
      this.ctx.fillRect(-size * 0.4, bob - size * 1.3, size * 0.8, 3);
    }

    // Carried resource
    if (colonist.carrying) {
      this.ctx.fillStyle = RESOURCE_TYPES[colonist.carrying]?.color || '#ffffff';
      this.ctx.beginPath();
      this.ctx.arc(size, bob - size * 0.5, 4, 0, Math.PI * 2);
      this.ctx.fill();
    }

    // Health bar if damaged
    if (colonist.needs.health < 80) {
      const barW = 20;
      this.ctx.fillStyle = '#3a1a1a';
      this.ctx.fillRect(-barW/2, bob - size * 1.5, barW, 3);
      this.ctx.fillStyle = colonist.needs.health > 50 ? '#4ac868' : '#e86848';
      this.ctx.fillRect(-barW/2, bob - size * 1.5, barW * (colonist.needs.health / 100), 3);
    }

    // Selection ring
    if (world.selectedColonist === colonist) {
      this.ctx.strokeStyle = '#5a8a5a';
      this.ctx.lineWidth = 2;
      this.ctx.beginPath();
      this.ctx.arc(0, bob, size * 1.3, 0, Math.PI * 2);
      this.ctx.stroke();
    }

    this.ctx.restore();
  }

  renderSelection(world) {
    // Hovered tile highlight
    if (world.hoveredTile) {
      const { x, y } = world.hoveredTile;
      const screenPos = this.worldToScreen(x * TILE_SIZE, y * TILE_SIZE);
      this.ctx.strokeStyle = COLORS.selection;
      this.ctx.lineWidth = 2;
      this.ctx.strokeRect(
        screenPos.x - 1, screenPos.y - 1,
        TILE_SIZE * this.camera.zoom + 2,
        TILE_SIZE * this.camera.zoom + 2
      );
    }

    // Selected building highlight
    if (world.selectedBuilding) {
      const b = world.selectedBuilding;
      const px = b.x * TILE_SIZE;
      const py = b.y * TILE_SIZE;
      const screenPos = this.worldToScreen(px, py);
      const w = b.width * TILE_SIZE * this.camera.zoom;
      const h = b.height * TILE_SIZE * this.camera.zoom;

      this.ctx.strokeStyle = COLORS.selection;
      this.ctx.lineWidth = 3;
      this.ctx.strokeRect(screenPos.x - 2, screenPos.y - 2, w + 4, h + 4);

      // Range indicator for certain buildings
      if (b.def.id === 'water_extractor' || b.def.id === 'water_purifier') {
        this.ctx.strokeStyle = 'rgba(74, 180, 232, 0.5)';
        this.ctx.lineWidth = 1;
        this.ctx.beginPath();
        this.ctx.arc(screenPos.x + w/2, screenPos.y + h/2, 80 * this.camera.zoom, 0, Math.PI * 2);
        this.ctx.stroke();
      }
    }
  }

  renderBuildPreview(world) {
    const def = BUILDING_TYPES[world.buildMode];
    if (!def) return;

    if (!world.hoveredTile) return;

    const { x, y } = world.hoveredTile;
    const canPlace = world.canPlaceBuilding(def, x, y);
    const screenPos = this.worldToScreen(x * TILE_SIZE, y * TILE_SIZE);
    const w = def.width * TILE_SIZE * this.camera.zoom;
    const h = def.height * TILE_SIZE * this.camera.zoom;

    this.ctx.save();
    this.ctx.globalAlpha = 0.6;

    // Preview shape
    this.ctx.fillStyle = canPlace ? COLORS.buildPreview : COLORS.buildPreviewInvalid;
    this.roundRect(screenPos.x, screenPos.y, w, h, 4);
    this.ctx.fill();

    // Border
    this.ctx.strokeStyle = canPlace ? '#5a8a5a' : '#8a4a4a';
    this.ctx.lineWidth = 2;
    this.ctx.setLineDash([8, 4]);
    this.roundRect(screenPos.x, screenPos.y, w, h, 4);
    this.ctx.stroke();
    this.ctx.setLineDash([]);

    // Icon
    this.ctx.font = `${Math.min(w, h) * 0.4}px Arial`;
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    this.ctx.fillStyle = canPlace ? '#ffffff' : '#ffaaaa';
    this.ctx.fillText(def.icon, screenPos.x + w/2, screenPos.y + h/2 + Math.min(w, h) * 0.05);

    this.ctx.restore();
  }

  renderGrid() {
    if (this.camera.zoom < 0.5) return;

    this.ctx.strokeStyle = COLORS.grid;
    this.ctx.lineWidth = 0.5 / this.camera.zoom;

    const viewX = this.camera.x;
    const viewY = this.camera.y;
    const viewW = this.canvas.width / devicePixelRatio / this.camera.zoom;
    const viewH = this.canvas.height / devicePixelRatio / this.camera.zoom;

    const startX = Math.floor(viewX / TILE_SIZE) * TILE_SIZE;
    const startY = Math.floor(viewY / TILE_SIZE) * TILE_SIZE;
    const endX = startX + viewW + TILE_SIZE;
    const endY = startY + viewH + TILE_SIZE;

    for (let x = startX; x <= endX; x += TILE_SIZE) {
      const sx = (x - viewX) * this.camera.zoom;
      this.ctx.beginPath();
      this.ctx.moveTo(sx, 0);
      this.ctx.lineTo(sx, viewH * this.camera.zoom);
      this.ctx.stroke();
    }

    for (let y = startY; y <= endY; y += TILE_SIZE) {
      const sy = (y - viewY) * this.camera.zoom;
      this.ctx.beginPath();
      this.ctx.moveTo(0, sy);
      this.ctx.lineTo(viewW * this.camera.zoom, sy);
      this.ctx.stroke();
    }
  }

  renderParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;

      const screenPos = this.worldToScreen(p.x, p.y);
      this.ctx.save();
      this.ctx.globalAlpha = p.life / p.maxLife;
      this.ctx.fillStyle = p.color;
      this.ctx.beginPath();
      this.ctx.arc(screenPos.x, screenPos.y, p.size * this.camera.zoom, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.restore();
    }
  }

  addParticle(x, y, color, count = 5) {
    for (let i = 0; i < count; i++) {
      const angle = rng.next() * Math.PI * 2;
      const speed = rng.float(10, 50);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        gravity: 100,
        size: rng.float(2, 5),
        color,
        life: rng.float(0.5, 1.5),
        maxLife: 1.5,
      });
    }
  }

  roundRect(x, y, w, h, r) {
    const ctx = this.ctx;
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

  lightenColor(color, amount) {
    const hex = color.replace('#', '');
    const r = Math.min(255, parseInt(hex.substr(0, 2), 16) + 255 * amount);
    const g = Math.min(255, parseInt(hex.substr(2, 2), 16) + 255 * amount);
    const b = Math.min(255, parseInt(hex.substr(4, 2), 16) + 255 * amount);
    return `rgb(${r},${g},${b})`;
  }

  darkenColor(color, amount) {
    const hex = color.replace('#', '');
    const r = Math.max(0, parseInt(hex.substr(0, 2), 16) - 255 * amount);
    const g = Math.max(0, parseInt(hex.substr(2, 2), 16) - 255 * amount);
    const b = Math.max(0, parseInt(hex.substr(4, 2), 16) - 255 * amount);
    return `rgb(${r},${g},${b})`;
  }

  noise2D(x, y) {
    const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return n - Math.floor(n);
  }
}

// Pan/zoom controls
export function setupCameraControls(renderer, canvas) {
  let isPanning = false;
  let lastMouseX = 0;
  let lastMouseY = 0;

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      isPanning = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      canvas.style.cursor = 'grabbing';
      e.preventDefault();
    }
  });

  window.addEventListener('mousemove', (e) => {
    if (isPanning) {
      const dx = (e.clientX - lastMouseX) / renderer.camera.zoom;
      const dy = (e.clientY - lastMouseY) / renderer.camera.zoom;
      renderer.targetCamera.x -= dx;
      renderer.targetCamera.y -= dy;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    }
  });

  window.addEventListener('mouseup', () => {
    if (isPanning) {
      isPanning = false;
      canvas.style.cursor = '';
    }
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const worldBefore = {
      x: mouseX / renderer.camera.zoom + renderer.camera.x,
      y: mouseY / renderer.camera.zoom + renderer.camera.y,
    };

    const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
    renderer.targetCamera.zoom = Math.max(0.3, Math.min(3, renderer.targetCamera.zoom * zoomFactor));

    const worldAfter = {
      x: mouseX / renderer.targetCamera.zoom + renderer.targetCamera.x,
      y: mouseY / renderer.targetCamera.zoom + renderer.targetCamera.y,
    };

    renderer.targetCamera.x += worldBefore.x - worldAfter.x;
    renderer.targetCamera.y += worldBefore.y - worldAfter.y;
  }, { passive: false });

  // Keyboard camera controls
  window.addEventListener('keydown', (e) => {
    const speed = 500 / renderer.camera.zoom;
    switch (e.key) {
      case 'ArrowLeft': case 'a': case 'A':
        renderer.targetCamera.x -= speed; break;
      case 'ArrowRight': case 'd': case 'D':
        renderer.targetCamera.x += speed; break;
      case 'ArrowUp': case 'w': case 'W':
        renderer.targetCamera.y -= speed; break;
      case 'ArrowDown': case 's': case 'S':
        renderer.targetCamera.y += speed; break;
      case '=': case '+':
        renderer.targetCamera.zoom = Math.min(3, renderer.targetCamera.zoom * 1.2); break;
      case '-': case '_':
        renderer.targetCamera.zoom = Math.max(0.3, renderer.targetCamera.zoom / 1.2); break;
      case '0':
        renderer.targetCamera.zoom = 1;
        renderer.targetCamera.x = (WORLD_WIDTH * TILE_SIZE - canvas.width / devicePixelRatio) / 2;
        renderer.targetCamera.y = (WORLD_HEIGHT * TILE_SIZE - canvas.height / devicePixelRatio) / 2;
        break;
    }
  });
}