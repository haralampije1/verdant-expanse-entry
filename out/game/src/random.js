// Seeded random number generator (Mulberry32)

export class Random {
  constructor(seed = Date.now()) {
    this.seed = seed >>> 0;
    this.state = this.seed;
  }

  // Mulberry32 algorithm
  next() {
    this.state = (this.state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = Math.imul(t ^ (t >>> 7), 61 | t) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Random integer [min, max]
  int(min, max) {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  // Random float [min, max)
  float(min, max) {
    return this.next() * (max - min) + min;
  }

  // Random element from array
  choice(arr) {
    return arr[this.int(0, arr.length - 1)];
  }

  // Weighted choice
  weightedChoice(items, weights) {
    const total = weights.reduce((a, b) => a + b, 0);
    let r = this.next() * total;
    for (let i = 0; i < items.length; i++) {
      r -= weights[i];
      if (r <= 0) return items[i];
    }
    return items[items.length - 1];
  }

  // Shuffle array in place (Fisher-Yates)
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(0, i);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // Normal distribution (Box-Muller)
  gaussian(mean = 0, stdDev = 1) {
    const u1 = this.next();
    const u2 = this.next();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return mean + z * stdDev;
  }

  // Reset to seed
  reset() {
    this.state = this.seed;
  }

  // Get state for saving
  getState() {
    return this.state;
  }

  // Set state for loading
  setState(state) {
    this.state = state >>> 0;
  }
}

// Global random instance
export const rng = new Random();