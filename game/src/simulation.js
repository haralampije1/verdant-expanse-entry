// Main simulation loop

import { World } from './world.js';
import { Renderer, setupCameraControls } from './rendering.js';
import { UIManager } from './ui.js';
import { InputManager } from './input.js';
import { TILE_SIZE, WORLD_WIDTH, WORLD_HEIGHT, BASE_TICK_RATE, DAY_LENGTH, TICKS_PER_HOUR, RESEARCH_TECHS } from './config.js';

export class Simulation {
  constructor(canvas) {
    this.canvas = canvas;
    this.world = new World();
    this.renderer = new Renderer(canvas);
    this.ui = new UIManager(this.world, this.renderer);
    this.input = new InputManager(canvas);

    this.running = false;
    this.lastTime = 0;
    this.accumulator = 0;
    this.fixedDt = 1 / BASE_TICK_RATE; // Fixed timestep
    this.maxSubsteps = 5;

    // Camera setup
    setupCameraControls(this.renderer, canvas);
    this.centerCamera();

    // Screenshot support
    this.screenshotCallback = null;
  }

  centerCamera() {
    this.renderer.setCamera(
      (WORLD_WIDTH * TILE_SIZE - this.canvas.width / devicePixelRatio) / 2,
      (WORLD_HEIGHT * TILE_SIZE - this.canvas.height / devicePixelRatio) / 2
    );
  }

  start() {
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame((time) => this.frame(time));
  }

  stop() {
    this.running = false;
  }

  frame(time) {
    if (!this.running) return;

    const dt = (time - this.lastTime) / 1000; // seconds
    this.lastTime = time;

    // Cap dt to prevent spiral of death
    const cappedDt = Math.min(dt, 0.1);
    this.accumulator += cappedDt;

    // Fixed timestep simulation
    let substeps = 0;
    while (this.accumulator >= this.fixedDt && substeps < this.maxSubsteps) {
      this.fixedUpdate(this.fixedDt);
      this.accumulator -= this.fixedDt;
      substeps++;
    }

    // Render with interpolation
    const alpha = this.accumulator / this.fixedDt;
    this.render(alpha);

    // UI update (every frame)
    this.ui.update();

    requestAnimationFrame((t) => this.frame(t));
  }

  fixedUpdate(dt) {
    const speedMult = this.world.speed;
    const simDt = dt * speedMult;

    // Advance time
    this.world.advanceTime(simDt);

    // Update buildings
    for (const building of this.world.buildings) {
      const output = building.produce(this.world, simDt);
      if (Object.keys(output).length > 0) {
        building.lastProduction = this.world.tick;
      }
      building.degrade(simDt);
    }

    // Update power grid periodically
    if (Math.floor(this.world.tick) % 60 === 0) {
      this.world.updatePowerGrid();
    }

    // Update colonists
    for (const colonist of this.world.colonists) {
      colonist.update(this.world, simDt);
    }

    // Research production
    const labs = this.world.buildings.filter(b => b.def.id === 'research_lab' && b.operational && b.powerConnected);
    for (const lab of labs) {
      this.world.researchPoints += 5 * simDt * lab.workers.length;
    }

    // Check research completion
    for (const [techId, tech] of Object.entries(RESEARCH_TECHS)) {
      if (!this.world.research.has(techId) && this.world.researchPoints >= tech.cost) {
        this.world.researchPoints -= tech.cost;
        this.world.research.add(techId);
        this.world.addLog(`Research complete: ${tech.name}`, 'success');
      }
    }

    // Weather effects on power
    if (this.world.weather === 'storm') {
      for (const building of this.world.buildings) {
        if (building.def.id === 'solar_array') {
          // Already handled in production multiplier
        }
      }
    }

    // Check win/lose conditions
    this.checkGameState();
  }

  render(alpha) {
    this.renderer.render(this.world, alpha);
  }

  checkGameState() {
    // Colony dies if all colonists dead
    if (this.world.colonists.length === 0 && this.world.day > 1) {
      this.world.addLog('Colony has perished. Game over.', 'error');
      // Could trigger game over screen
    }

    // Victory: survive 100 days with 10+ colonists
    if (this.world.day >= 100 && this.world.colonists.length >= 10) {
      if (!this.world.victory) {
        this.world.victory = true;
        this.world.addLog('Colony thriving! Victory achieved!', 'success');
      }
    }
  }

  // Screenshot functionality
  takeScreenshot() {
    return new Promise((resolve) => {
      // Render a clean frame
      this.renderer.render(this.world, 0);

      // Create a high-res version for screenshots
      const scale = 2;
      const screenshotCanvas = document.createElement('canvas');
      screenshotCanvas.width = this.canvas.width * scale;
      screenshotCanvas.height = this.canvas.height * scale;
      const ctx = screenshotCanvas.getContext('2d');
      ctx.scale(scale, scale);
      ctx.drawImage(this.canvas, 0, 0);

      screenshotCanvas.toBlob((blob) => {
        resolve(blob);
      }, 'image/png');
    });
  }

  // Save/Load
  save() {
    return {
      world: this.world,
      timestamp: Date.now(),
    };
  }

  load(data) {
    // Would need proper deserialization
    console.warn('Load not fully implemented');
  }
}

// Auto-start when DOM ready
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('game');
    if (canvas) {
      window.simulation = new Simulation(canvas);
      window.simulation.start();
    }
  });
}