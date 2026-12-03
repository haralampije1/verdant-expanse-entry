// World generation, tile map, buildings, and pathfinding

import { TILE_SIZE, WORLD_WIDTH, WORLD_HEIGHT, TILE_TYPES, DIRECTIONS } from './config.js';
import { rng } from './random.js';

export class Tile {
  constructor(type = 'GRASS') {
    this.type = type;
    this.building = null;
    this.zone = null;
    this.pathCost = 1;
  }

  get data() {
    return TILE_TYPES[this.type];
  }

  get walkable() {
    if (this.building) return this.building.walkable;
    return this.data.walkable;
  }

  get buildable() {
    if (this.building) return false;
    return this.data.buildable;
  }
}

export class Building {
  constructor(def, x, y, id) {
    this.def = def;
    this.id = id;
    this.x = x;
    this.y = y;
    this.width = def.width;
    this.height = def.height;
    this.workers = [];
    this.maxWorkers = def.capacity || 0;
    this.operational = true;
    this.progress = 0;
    this.storage = { ...(def.storage || {}) };
    this.powerConnected = false;
    this.lastProduction = 0;
    this.condition = 100;
  }

  get tiles() {
    const result = [];
    for (let dy = 0; dy < this.height; dy++) {
      for (let dx = 0; dx < this.width; dx++) {
        result.push({ x: this.x + dx, y: this.y + dy });
      }
    }
    return result;
  }

  get center() {
    return {
      x: this.x + this.width / 2,
      y: this.y + this.height / 2,
    };
  }

  get bounds() {
    return {
      x: this.x,
      y: this.y,
      width: this.width,
      height: this.height,
    };
  }

  containsTile(tx, ty) {
    return tx >= this.x && tx < this.x + this.width && ty >= this.y && ty < this.y + this.height;
  }

  canAcceptWorker() {
    return this.workers.length < this.maxWorkers;
  }

  addWorker(colonist) {
    if (this.canAcceptWorker()) {
      this.workers.push(colonist);
      colonist.assignedBuilding = this;
      return true;
    }
    return false;
  }

  removeWorker(colonist) {
    const idx = this.workers.indexOf(colonist);
    if (idx >= 0) {
      this.workers.splice(idx, 1);
      colonist.assignedBuilding = null;
      return true;
    }
    return false;
  }

  getProductionMultiplier(world) {
    let mult = 1.0;
    // Season effects
    const season = world.season;
    if (this.def.id === 'farm' || this.def.id === 'greenhouse') {
      mult *= season.cropBoost;
    }
    if (this.def.id === 'solar_array') {
      mult *= season.cropBoost; // Use cropBoost as proxy for sun intensity
    }
    // Weather effects
    if (world.weather === 'storm') {
      if (this.def.id === 'solar_array') mult *= 0.1;
      if (this.def.id === 'wind_turbine') mult *= 1.5;
    } else if (world.weather === 'drought') {
      if (this.def.id === 'farm' || this.def.id === 'greenhouse') mult *= 0.5;
      if (this.def.id === 'water_extractor') mult *= 0.3;
    }
    // Research bonuses
    if (world.research.has('advanced_farming') && (this.def.id === 'farm' || this.def.id === 'greenhouse')) {
      mult *= 1.25;
    }
    if (world.research.has('efficient_power') && (this.def.id === 'solar_array' || this.def.id === 'wind_turbine' || this.def.id === 'reactor')) {
      mult *= 1.0; // Handled via power draw reduction
    }
    return mult;
  }

  canProduce(world) {
    if (!this.operational) return false;
    if (!this.powerConnected && this.def.powerDraw > 0) return false;
    if (this.maxWorkers > 0 && this.workers.length === 0) return false;

    // Check requirements
    for (const [resource, amount] of Object.entries(this.def.requires || {})) {
      if (world.resources.get(resource) < amount) return false;
    }
    return true;
  }

  produce(world, dt) {
    if (!this.canProduce(world)) return {};

    const mult = this.getProductionMultiplier(world);
    const output = {};

    for (const [resource, baseRate] of Object.entries(this.def.produces || {})) {
      const rate = baseRate * mult * dt;
      const produced = Math.floor(rate + this.progress);
      this.progress = (rate + this.progress) % 1;

      if (produced > 0) {
        const stored = world.resources.add(resource, produced, this.def.storage || {});
        output[resource] = stored;
      }
    }

    // Consume requirements
    for (const [resource, amount] of Object.entries(this.def.requires || {})) {
      world.resources.consume(resource, amount * dt);
    }

    // Handle recipes (workshop)
    if (this.def.recipes && this.workers.length > 0) {
      for (const recipe of this.def.recipes) {
        let canCraft = true;
        for (const [res, amt] of Object.entries(recipe.input)) {
          if (world.resources.get(res) < amt) { canCraft = false; break; }
        }
        if (canCraft && rng.next() < 0.02 * dt) { // 2% chance per tick per worker
          for (const [res, amt] of Object.entries(recipe.input)) {
            world.resources.consume(res, amt);
          }
          for (const [res, amt] of Object.entries(recipe.output)) {
            world.resources.add(res, amt);
          }
          world.addLog(`Workshop: Crafted ${recipe.name}`, 'success');
        }
      }
    }

    return output;
  }

  degrade(dt) {
    this.condition = Math.max(0, this.condition - dt * 0.01);
    if (this.condition < 30) this.operational = false;
  }

  repair(amount) {
    this.condition = Math.min(100, this.condition + amount);
    if (this.condition >= 30) this.operational = true;
  }
}

export class World {
  constructor(seed = Date.now()) {
    this.seed = seed;
    this.rng = new (class extends rng.constructor {})(); // Simplified - use seeded RNG
    this.tiles = [];
    this.buildings = [];
    this.buildingIdCounter = 0;
    this.resources = new ResourceManager();
    this.colonists = [];
    this.colonistIdCounter = 0;
    this.selectedBuilding = null;
    this.selectedColonist = null;
    this.hoveredTile = null;
    this.hoveredBuilding = null;
    this.buildMode = null;
    this.buildRotation = 0;

    // Time
    this.tick = 0;
    this.day = 1;
    this.hour = 6;
    this.seasonIndex = 0;
    this.seasonDay = 1;
    this.speed = 1;
    this.paused = false;

    // Weather
    this.weather = 'clear';
    this.weatherTimer = 0;
    this.weatherDuration = 0;

    // Research
    this.research = new Set();
    this.researchPoints = 0;

    // Logs
    this.logs = [];
    this.maxLogs = 100;

    // Pathfinding cache
    this.pathCache = new Map();
    this.pathCacheMaxSize = 500;

    this.generate();
  }

  generate() {
    // Initialize tiles
    this.tiles = [];
    for (let y = 0; y < WORLD_HEIGHT; y++) {
      const row = [];
      for (let x = 0; x < WORLD_WIDTH; x++) {
        row.push(new Tile('GRASS'));
      }
      this.tiles.push(row);
    }

    // Generate terrain using noise
    this.generateTerrain();

    // Place starting resources
    this.resources.initialize();

    // Spawn initial colonists
    for (let i = 0; i < 4; i++) {
      this.spawnColonist(WORLD_WIDTH / 2 + rng.int(-2, 2), WORLD_HEIGHT / 2 + rng.int(-2, 2));
    }

    // Place starter habitat
    this.placeBuilding('habitat', Math.floor(WORLD_WIDTH / 2) - 1, Math.floor(WORLD_HEIGHT / 2) - 1, true);
  }

  generateTerrain() {
    // Simple noise-based terrain generation
    const noiseScale = 0.08;
    const waterThreshold = 0.3;
    const stoneThreshold = 0.7;

    for (let y = 0; y < WORLD_HEIGHT; y++) {
      for (let x = 0; x < WORLD_WIDTH; x++) {
        const n = this.noise2D(x * noiseScale, y * noiseScale);
        let type = 'GRASS';

        if (n < waterThreshold) type = 'WATER';
        else if (n < waterThreshold + 0.1) type = 'SAND';
        else if (n > stoneThreshold) type = 'STONE';
        else if (n > stoneThreshold - 0.1) type = 'DIRT';

        this.tiles[y][x] = new Tile(type);
      }
    }

    // Ensure starting area is clear
    const cx = Math.floor(WORLD_WIDTH / 2);
    const cy = Math.floor(WORLD_HEIGHT / 2);
    for (let dy = -5; dy <= 5; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < WORLD_WIDTH && y >= 0 && y < WORLD_HEIGHT) {
          if (this.tiles[y][x].type === 'WATER' || this.tiles[y][x].type === 'STONE') {
            this.tiles[y][x] = new Tile('GRASS');
          }
        }
      }
    }
  }

  // Simple 2D noise
  noise2D(x, y) {
    const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return n - Math.floor(n);
  }

  getTile(x, y) {
    if (x < 0 || x >= WORLD_WIDTH || y < 0 || y >= WORLD_HEIGHT) return null;
    return this.tiles[y][x];
  }

  setTile(x, y, type) {
    const tile = this.getTile(x, y);
    if (tile) tile.type = type;
  }

  canPlaceBuilding(def, x, y) {
    if (x < 0 || y < 0 || x + def.width > WORLD_WIDTH || y + def.height > WORLD_HEIGHT) {
      return false;
    }

    for (let dy = 0; dy < def.height; dy++) {
      for (let dx = 0; dx < def.width; dx++) {
        const tile = this.getTile(x + dx, y + dy);
        if (!tile || !tile.buildable) return false;
        if (tile.building) return false;
        if (def.validTiles && !def.validTiles.includes(tile.type)) return false;
      }
    }
    return true;
  }

  placeBuilding(defId, x, y, free = false) {
    const def = Object.values(this.getBuildingDefs()).find(b => b.id === defId);
    if (!def) return null;

    if (!free && !this.canPlaceBuilding(def, x, y)) return null;
    if (!free && !this.resources.canAfford(def.costs)) return null;

    // Consume resources
    if (!free) {
      for (const [res, amount] of Object.entries(def.costs)) {
        this.resources.consume(res, amount);
      }
    }

    const building = new Building(def, x, y, this.buildingIdCounter++);
    this.buildings.push(building);

    // Mark tiles
    for (const { x: tx, y: ty } of building.tiles) {
      const tile = this.getTile(tx, ty);
      if (tile) {
        tile.building = building;
        tile.type = 'FLOOR';
      }
    }

    this.updatePowerGrid();
    this.addLog(`Built ${def.name}`, 'success');
    return building;
  }

  removeBuilding(building) {
    const idx = this.buildings.indexOf(building);
    if (idx < 0) return false;

    // Remove workers
    for (const colonist of building.workers) {
      building.removeWorker(colonist);
    }

    // Clear tiles
    for (const { x, y } of building.tiles) {
      const tile = this.getTile(x, y);
      if (tile) {
        tile.building = null;
        tile.type = 'DIRT';
      }
    }

    this.buildings.splice(idx, 1);
    this.updatePowerGrid();
    this.addLog(`Demolished ${building.def.name}`);
    return true;
  }

  getBuildingDefs() {
    // Import dynamically to avoid circular deps
    const { BUILDING_TYPES } = require('./config.js');
    return BUILDING_TYPES;
  }

  updatePowerGrid() {
    // Simple power grid: buildings connected if adjacent to powered building
    const poweredBuildings = new Set();
    const powerSources = this.buildings.filter(b => (b.def.produces?.power > 0 || b.def.storage?.power) && b.operational);

    // BFS from power sources
    const queue = [...powerSources];
    const visited = new Set();

    while (queue.length > 0) {
      const building = queue.shift();
      if (visited.has(building.id)) continue;
      visited.add(building.id);
      poweredBuildings.add(building.id);

      // Check adjacent buildings
      for (const other of this.buildings) {
        if (visited.has(other.id)) continue;
        if (this.areBuildingsAdjacent(building, other)) {
          queue.push(other);
        }
      }
    }

    for (const building of this.buildings) {
      building.powerConnected = poweredBuildings.has(building.id) || building.def.powerDraw === 0;
    }
  }

  areBuildingsAdjacent(a, b) {
    return !(a.x + a.width <= b.x || b.x + b.width <= a.x ||
             a.y + a.height <= b.y || b.y + b.height <= a.y);
  }

  spawnColonist(x, y) {
    const { COLONIST_NAMES, JOB_TYPES } = require('./config.js');
    const name = rng.choice(COLONIST_NAMES.filter(n => !this.colonists.some(c => c.name === n))) || `Colonist ${this.colonistIdCounter}`;

    const colonist = new Colonist(name, x, y, this.colonistIdCounter++);
    this.colonists.push(colonist);
    return colonist;
  }

  addLog(message, type = 'info') {
    this.logs.unshift({ message, type, time: this.tick });
    if (this.logs.length > this.maxLogs) this.logs.pop();
  }

  // Pathfinding using A*
  findPath(startX, startY, goalX, goalY, maxSteps = 2000) {
    const cacheKey = `${startX},${startY},${goalX},${goalY}`;
    if (this.pathCache.has(cacheKey)) {
      return this.pathCache.get(cacheKey);
    }

    const openSet = [];
    const closedSet = new Set();
    const cameFrom = new Map();
    const gScore = new Map();
    const fScore = new Map();

    const startKey = `${startX},${startY}`;
    const goalKey = `${goalX},${goalY}`;

    gScore.set(startKey, 0);
    fScore.set(startKey, this.heuristic(startX, startY, goalX, goalY));
    openSet.push(startKey);

    let steps = 0;
    while (openSet.length > 0 && steps < maxSteps) {
      steps++;

      // Find lowest fScore
      let current = openSet.reduce((min, key) =>
        (fScore.get(key) || Infinity) < (fScore.get(min) || Infinity) ? key : min
      );

      if (current === goalKey) {
        // Reconstruct path
        const path = [];
        let curr = current;
        while (cameFrom.has(curr)) {
          const [x, y] = curr.split(',').map(Number);
          path.unshift({ x, y });
          curr = cameFrom.get(curr);
        }
        const [sx, sy] = startKey.split(',').map(Number);
        path.unshift({ x: sx, y: sy });

        // Cache
        if (this.pathCache.size >= this.pathCacheMaxSize) {
          const firstKey = this.pathCache.keys().next().value;
          this.pathCache.delete(firstKey);
        }
        this.pathCache.set(cacheKey, path);
        return path;
      }

      openSet.splice(openSet.indexOf(current), 1);
      closedSet.add(current);

      const [cx, cy] = current.split(',').map(Number);

      for (const dir of DIRECTIONS) {
        const nx = cx + dir.dx;
        const ny = cy + dir.dy;
        const neighborKey = `${nx},${ny}`;

        if (closedSet.has(neighborKey)) continue;

        const tile = this.getTile(nx, ny);
        if (!tile || !tile.walkable) continue;

        const tentativeG = (gScore.get(current) || 0) + tile.pathCost;

        if (!openSet.includes(neighborKey)) openSet.push(neighborKey);
        else if (tentativeG >= (gScore.get(neighborKey) || Infinity)) continue;

        cameFrom.set(neighborKey, current);
        gScore.set(neighborKey, tentativeG);
        fScore.set(neighborKey, tentativeG + this.heuristic(nx, ny, goalX, goalY));
      }
    }

    return null; // No path found
  }

  heuristic(x1, y1, x2, y2) {
    return Math.abs(x1 - x2) + Math.abs(y1 - y2);
  }

  // Time management
  advanceTime(dt) {
    if (this.paused) return;

    const speedMult = this.speed;
    this.tick += dt * speedMult;

    // Hour/day/season progression
    const oldHour = this.hour;
    this.hour = Math.floor((this.tick / TICKS_PER_HOUR) % 24);

    const oldDay = this.day;
    this.day = Math.floor(this.tick / DAY_LENGTH) + 1;

    const seasonLength = DAY_LENGTH * 15; // 15 days per season
    this.seasonIndex = Math.floor((this.tick / seasonLength) % 4);
    this.seasonDay = Math.floor((this.tick % seasonLength) / DAY_LENGTH) + 1;

    // Weather system
    this.weatherTimer -= dt * speedMult;
    if (this.weatherTimer <= 0) {
      this.generateWeather();
    }

    // New day events
    if (this.day > oldDay) {
      this.onNewDay();
    }
  }

  generateWeather() {
    const roll = rng.next();
    const season = this.getSeason();

    if (season.id === 3) { // Winter
      if (roll < 0.3) { this.weather = 'storm'; this.weatherDuration = rng.float(2, 5) * DAY_LENGTH; }
      else if (roll < 0.5) { this.weather = 'clear'; this.weatherDuration = rng.float(3, 8) * DAY_LENGTH; }
      else { this.weather = 'overcast'; this.weatherDuration = rng.float(2, 6) * DAY_LENGTH; }
    } else if (season.id === 1) { // Summer
      if (roll < 0.2) { this.weather = 'drought'; this.weatherDuration = rng.float(5, 15) * DAY_LENGTH; }
      else if (roll < 0.3) { this.weather = 'storm'; this.weatherDuration = rng.float(1, 3) * DAY_LENGTH; }
      else { this.weather = 'clear'; this.weatherDuration = rng.float(4, 10) * DAY_LENGTH; }
    } else {
      if (roll < 0.15) { this.weather = 'storm'; this.weatherDuration = rng.float(1, 4) * DAY_LENGTH; }
      else if (roll < 0.25) { this.weather = 'overcast'; this.weatherDuration = rng.float(2, 6) * DAY_LENGTH; }
      else { this.weather = 'clear'; this.weatherDuration = rng.float(3, 10) * DAY_LENGTH; }
    }
    this.weatherTimer = this.weatherDuration;
  }

  onNewDay() {
    // Decay resources
    for (const [id, def] of Object.entries(require('./config.js').RESOURCE_TYPES)) {
      if (def.decay > 0) {
        const amount = this.resources.get(id) * def.decay;
        this.resources.consume(id, amount);
      }
    }

    // Colonist daily updates
    for (const colonist of this.colonists) {
      colonist.onNewDay(this);
    }

    this.addLog(`Day ${this.day} begins (${this.getSeason().name})`, 'info');
  }

  getSeason() {
    const { SEASONS } = require('./config.js');
    return SEASONS[this.seasonIndex];
  }

  getTimeOfDay() {
    if (this.hour >= 6 && this.hour < 18) return 'day';
    if (this.hour >= 18 || this.hour < 5) return 'night';
    return 'twilight';
  }

  getLightLevel() {
    const tod = this.getTimeOfDay();
    if (tod === 'day') return 1.0;
    if (tod === 'twilight') return 0.5;
    return 0.15;
  }
}

export class ResourceManager {
  constructor() {
    this.resources = {};
    this.storage = {};
    this.baseStorage = {};
  }

  initialize() {
    const { STARTING_RESOURCES, STORAGE_CAPS } = require('./config.js');
    this.resources = { ...STARTING_RESOURCES };
    this.baseStorage = { ...STORAGE_CAPS };
    this.storage = { ...STORAGE_CAPS };
  }

  get(id) {
    return Math.floor(this.resources[id] || 0);
  }

  getFloat(id) {
    return this.resources[id] || 0;
  }

  set(id, value) {
    this.resources[id] = Math.max(0, value);
  }

  add(id, amount, buildingStorage = {}) {
    const cap = (this.storage[id] || 0) + (buildingStorage[id] || 0);
    const current = this.resources[id] || 0;
    const newAmount = Math.min(cap, current + amount);
    const added = newAmount - current;
    this.resources[id] = newAmount;
    return added;
  }

  consume(id, amount) {
    const current = this.resources[id] || 0;
    const newAmount = Math.max(0, current - amount);
    const consumed = current - newAmount;
    this.resources[id] = newAmount;
    return consumed;
  }

  canAfford(costs) {
    for (const [id, amount] of Object.entries(costs)) {
      if (this.get(id) < amount) return false;
    }
    return true;
  }

  addStorage(bonus) {
    for (const [id, amount] of Object.entries(bonus)) {
      this.storage[id] = (this.storage[id] || 0) + amount;
    }
  }

  getTotalStorage(id) {
    return this.storage[id] || 0;
  }

  getUsage(id) {
    return this.get(id) / Math.max(1, this.getTotalStorage(id));
  }
}

export class Colonist {
  constructor(name, x, y, id) {
    this.id = id;
    this.name = name;
    this.x = x;
    this.y = y;
    this.targetX = x;
    this.targetY = y;
    this.path = [];
    this.pathIndex = 0;
    this.moveSpeed = 0.08; // tiles per tick
    this.assignedBuilding = null;
    this.job = 'idle';
    this.needs = {
      hunger: 100,
      thirst: 100,
      energy: 100,
      health: 100,
      morale: 80,
    };
    this.carrying = null;
    this.carryAmount = 0;
    this.state = 'idle'; // idle, moving, working, resting, eating, drinking, seeking
    this.workTimer = 0;
    this.lastWorkBuilding = null;
  }

  getNeed(id) {
    return this.needs[id] || 0;
  }

  setNeed(id, value) {
    const { COLONIST_NEEDS } = require('./config.js');
    const def = COLONIST_NEEDS[id.toUpperCase()];
    const max = def?.max || 100;
    this.needs[id] = Math.max(0, Math.min(max, value));
  }

  modifyNeed(id, delta) {
    this.setNeed(id, this.getNeed(id) + delta);
  }

  getMostCriticalNeed() {
    const { COLONIST_NEEDS } = require('./config.js');
    let worst = null;
    let worstRatio = 1;

    for (const [id, value] of Object.entries(this.needs)) {
      const def = COLONIST_NEEDS[id.toUpperCase()];
      if (!def) continue;
      const ratio = value / def.max;
      if (ratio < worstRatio) {
        worstRatio = ratio;
        worst = id;
      }
    }
    return worst;
  }

  isCritical(needId) {
    const { COLONIST_NEEDS } = require('./config.js');
    const def = COLONIST_NEEDS[needId.toUpperCase()];
    return def && this.needs[needId] <= def.critical;
  }

  update(world, dt) {
    // Decay needs
    const { COLONIST_NEEDS } = require('./config.js');
    for (const [id, value] of Object.entries(this.needs)) {
      const def = COLONIST_NEEDS[id.toUpperCase()];
      if (def && def.decay > 0) {
        this.modifyNeed(id, -def.decay * dt);
      }
    }

    // Health damage from critical needs
    if (this.isCritical('hunger') || this.isCritical('thirst')) {
      this.modifyNeed('health', -0.5 * dt);
    }
    if (this.isCritical('energy')) {
      this.modifyNeed('health', -0.2 * dt);
    }

    // Morale effects
    if (this.needs.health < 30) this.modifyNeed('morale', -0.5 * dt);
    if (this.needs.hunger < 30 || this.needs.thirst < 30) this.modifyNeed('morale', -0.3 * dt);

    // Death check
    if (this.needs.health <= 0) {
      this.die(world);
      return;
    }

    // State machine
    switch (this.state) {
      case 'moving': this.updateMoving(world, dt); break;
      case 'working': this.updateWorking(world, dt); break;
      case 'resting': this.updateResting(world, dt); break;
      case 'eating': this.updateEating(world, dt); break;
      case 'drinking': this.updateDrinking(world, dt); break;
      case 'seeking': this.updateSeeking(world, dt); break;
      default: this.updateIdle(world, dt); break;
    }

    // Auto-assign job if idle
    if (this.state === 'idle' && this.job === 'idle') {
      this.findWork(world);
    }
  }

  updateMoving(world, dt) {
    if (this.path.length === 0 || this.pathIndex >= this.path.length) {
      this.x = this.targetX;
      this.y = this.targetY;
      this.state = this.nextStateAfterMove();
      return;
    }

    const target = this.path[this.pathIndex];
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist < this.moveSpeed * dt) {
      this.x = target.x;
      this.y = target.y;
      this.pathIndex++;
    } else {
      this.x += (dx / dist) * this.moveSpeed * dt;
      this.y += (dy / dist) * this.moveSpeed * dt;
    }
  }

  nextStateAfterMove() {
    if (this.carrying) return 'working';
    if (this.job !== 'idle' && this.assignedBuilding) return 'working';
    if (this.needs.energy < 30) return 'resting';
    if (this.needs.hunger < 40) return 'seeking';
    if (this.needs.thirst < 40) return 'seeking';
    return 'idle';
  }

  updateWorking(world, dt) {
    if (!this.assignedBuilding) {
      this.state = 'idle';
      return;
    }

    this.workTimer += dt;
    if (this.workTimer >= 100) { // Work cycle
      this.workTimer = 0;
      this.assignedBuilding.produce(world, dt);

      // Small morale boost from productive work
      this.modifyNeed('morale', 0.1);
    }

    // Check if should stop working
    if (this.needs.energy < 20) this.state = 'resting';
    else if (this.needs.hunger < 25) this.state = 'seeking';
    else if (this.needs.thirst < 25) this.state = 'seeking';
  }

  updateResting(world, dt) {
    this.modifyNeed('energy', 2 * dt);
    if (this.needs.energy >= 90) {
      this.state = 'idle';
    }
  }

  updateEating(world, dt) {
    const foodConsumed = world.resources.consume('food', 1 * dt);
    if (foodConsumed > 0) {
      this.modifyNeed('hunger', 3 * dt);
      if (this.needs.hunger >= 90) {
        this.state = 'idle';
      }
    } else {
      this.state = 'seeking';
    }
  }

  updateDrinking(world, dt) {
    const waterConsumed = world.resources.consume('water', 1 * dt);
    if (waterConsumed > 0) {
      this.modifyNeed('thirst', 4 * dt);
      if (this.needs.thirst >= 90) {
        this.state = 'idle';
      }
    } else {
      this.state = 'seeking';
    }
  }

  updateSeeking(world, dt) {
    // Find food/water source
    if (this.needs.hunger < this.needs.thirst) {
      this.seekResource(world, 'food', 'eating');
    } else {
      this.seekResource(world, 'water', 'drinking');
    }
  }

  seekResource(world, resource, targetState) {
    // Find building that produces this resource
    const sources = world.buildings.filter(b =>
      b.operational && b.powerConnected &&
      b.def.produces && b.def.produces[resource] > 0 &&
      world.resources.get(resource) > 5
    );

    if (sources.length > 0) {
      const source = sources[0];
      const tile = this.findAdjacentWalkableTile(world, source);
      if (tile) {
        this.moveTo(world, tile.x, tile.y);
        this.state = targetState;
        return;
      }
    }

    // Fallback: check stockpile
    if (world.resources.get(resource) > 10) {
      // Go to storage or habitat
      const storage = world.buildings.find(b => b.def.id === 'storage' || b.def.id === 'habitat');
      if (storage) {
        const tile = this.findAdjacentWalkableTile(world, storage);
        if (tile) {
          this.moveTo(world, tile.x, tile.y);
          this.state = targetState;
          return;
        }
      }
    }

    this.state = 'idle';
  }

  findAdjacentWalkableTile(world, building) {
    for (let dy = -1; dy <= building.height; dy++) {
      for (let dx = -1; dx <= building.width; dx++) {
        if (dx >= 0 && dx < building.width && dy >= 0 && dy < building.height) continue;
        const x = building.x + dx;
        const y = building.y + dy;
        const tile = world.getTile(x, y);
        if (tile && tile.walkable && !tile.building) {
          return { x, y };
        }
      }
    }
    return null;
  }

  updateIdle(world, dt) {
    // Wander slightly
    if (rng.next() < 0.001 * dt) {
      const dx = rng.int(-1, 1);
      const dy = rng.int(-1, 1);
      if (dx !== 0 || dy !== 0) {
        const tile = world.getTile(this.x + dx, this.y + dy);
        if (tile && tile.walkable) {
          this.moveTo(world, this.x + dx, this.y + dy);
        }
      }
    }
  }

  moveTo(world, tx, ty) {
    const startX = Math.round(this.x);
    const startY = Math.round(this.y);
    const goalX = Math.round(tx);
    const goalY = Math.round(ty);

    if (startX === goalX && startY === goalY) {
      this.targetX = goalX;
      this.targetY = goalY;
      this.path = [];
      this.pathIndex = 0;
      return true;
    }

    const path = world.findPath(startX, startY, goalX, goalY);
    if (path && path.length > 1) {
      this.path = path.slice(1); // Skip current position
      this.pathIndex = 0;
      this.targetX = goalX;
      this.targetY = goalY;
      this.state = 'moving';
      return true;
    }
    return false;
  }

  findWork(world) {
    // Prioritize by job needs
    const jobPriorities = [
      { job: 'doctor', building: 'medical_bay', need: 'health', threshold: 50 },
      { job: 'farmer', building: 'farm', need: 'hunger', threshold: 60 },
      { job: 'farmer', building: 'greenhouse', need: 'hunger', threshold: 60 },
      { job: 'water_worker', building: 'water_extractor', need: 'thirst', threshold: 60 },
      { job: 'water_worker', building: 'water_purifier', need: 'thirst', threshold: 60 },
      { job: 'engineer', building: 'solar_array', need: 'power', threshold: 30 },
      { job: 'engineer', building: 'wind_turbine', need: 'power', threshold: 30 },
      { job: 'engineer', building: 'reactor', need: 'power', threshold: 30 },
      { job: 'engineer', building: 'battery', need: 'power', threshold: 30 },
      { job: 'researcher', building: 'research_lab', need: 'research', threshold: 0 },
      { job: 'builder', building: 'workshop', need: 'materials', threshold: 50 },
      { job: 'hauler', building: 'storage', need: 'materials', threshold: 0 },
    ];

    for (const { job, building: buildingId, need, threshold } of jobPriorities) {
      const buildings = world.buildings.filter(b =>
        b.def.id === buildingId && b.operational && b.canAcceptWorker()
      );

      if (buildings.length > 0) {
        // Check if this colonist is suited/needed
        const needValue = this.needs[need] || 100;
        if (needValue < threshold || need === 'research' || need === 'materials') {
          const building = buildings[0];
          if (building.addWorker(this)) {
            this.job = job;
            const tile = this.findAdjacentWalkableTile(world, building);
            if (tile) {
              this.moveTo(world, tile.x, tile.y);
              return true;
            }
          }
        }
      }
    }

    return false;
  }

  onNewDay(world) {
    // Morale recovery if needs met
    if (this.needs.hunger > 60 && this.needs.thirst > 60 && this.needs.energy > 60) {
      this.modifyNeed('morale', 5);
    }

    // Random events
    if (rng.next() < 0.05) {
      this.modifyNeed('health', -rng.int(5, 15));
      world.addLog(`${this.name} caught a minor illness`, 'warning');
    }
  }

  die(world) {
    world.addLog(`${this.name} has perished`, 'error');
    if (this.assignedBuilding) {
      this.assignedBuilding.removeWorker(this);
    }
    const idx = world.colonists.indexOf(this);
    if (idx >= 0) world.colonists.splice(idx, 1);
  }

  assignJob(world, jobId) {
    if (this.assignedBuilding) {
      this.assignedBuilding.removeWorker(this);
    }
    this.job = jobId;
    this.findWork(world);
  }
}

// Simple class for the RNG copy
class SeededRandom {
  constructor(seed) {
    this.state = seed >>> 0;
  }
  next() {
    this.state = (this.state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = Math.imul(t ^ (t >>> 7), 61 | t) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(min, max) { return Math.floor(this.next() * (max - min + 1)) + min; }
  float(min, max) { return this.next() * (max - min) + min; }
  choice(arr) { return arr[this.int(0, arr.length - 1)]; }
}