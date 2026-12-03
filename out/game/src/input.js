// Input handling

export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false, rightDown: false };
    this.touch = { x: 0, y: 0, active: false };

    this.setupListeners();
  }

  setupListeners() {
    // Keyboard
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.key.toLowerCase());
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
      this.keys.delete(e.code);
    });

    // Mouse
    this.canvas.addEventListener('mousedown', (e) => {
      this.mouse.down = e.button === 0;
      this.mouse.rightDown = e.button === 2;
      this.updateMousePos(e);
    });

    this.canvas.addEventListener('mouseup', (e) => {
      this.mouse.down = false;
      this.mouse.rightDown = false;
    });

    this.canvas.addEventListener('mousemove', (e) => {
      this.updateMousePos(e);
    });

    this.canvas.addEventListener('wheel', (e) => {
      this.mouse.wheel = e.deltaY;
    }, { passive: true });

    // Touch
    this.canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.touch.active = true;
      this.updateTouchPos(e);
    }, { passive: false });

    this.canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      this.updateTouchPos(e);
    }, { passive: false });

    this.canvas.addEventListener('touchend', (e) => {
      this.touch.active = false;
    });

    // Prevent context menu
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  updateMousePos(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX - rect.left;
    this.mouse.y = e.clientY - rect.top;
  }

  updateTouchPos(e) {
    if (e.touches.length > 0) {
      const rect = this.canvas.getBoundingClientRect();
      this.touch.x = e.touches[0].clientX - rect.left;
      this.touch.y = e.touches[0].clientY - rect.top;
    }
  }

  isKeyDown(key) {
    return this.keys.has(key.toLowerCase()) || this.keys.has(key);
  }

  getMouseWorldPos(camera) {
    return {
      x: this.mouse.x / camera.zoom + camera.x,
      y: this.mouse.y / camera.zoom + camera.y,
    };
  }

  getTouchWorldPos(camera) {
    return {
      x: this.touch.x / camera.zoom + camera.x,
      y: this.touch.y / camera.zoom + camera.y,
    };
  }

  clearWheel() {
    this.mouse.wheel = 0;
  }

  // Check for key combinations
  isModifierDown() {
    return this.isKeyDown('control') || this.isKeyDown('ctrl') ||
           this.isKeyDown('shift') || this.isKeyDown('alt') ||
           this.isKeyDown('meta');
  }
}