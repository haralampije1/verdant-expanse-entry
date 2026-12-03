// Game entry point

import { Simulation } from './simulation.js';

// Initialize simulation when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('game');
  if (!canvas) {
    console.error('Canvas element not found');
    return;
  }

  // Create and start simulation
  window.simulation = new Simulation(canvas);
  window.simulation.start();

  // Global helpers for debugging
  window.takeScreenshot = () => window.simulation.takeScreenshot();
  window.getWorld = () => window.simulation.world;

  console.log('Verdant Expanse - Colony Sim initialized');
  console.log('Controls: WASD/Arrows to pan, Scroll to zoom, Space to pause');
  console.log('1-4: Speed controls, C: Center camera, R: Rotate building');
  console.log('Click to select, Right-click to move colonist');
});