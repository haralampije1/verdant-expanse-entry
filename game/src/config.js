// Game configuration and constants

export const TILE_SIZE = 32;
export const CHUNK_SIZE = 16;
export const WORLD_WIDTH = 80;
export const WORLD_HEIGHT = 60;

export const TILE_TYPES = {
  GRASS: { id: 0, name: 'Grass', color: '#2d5a2d', walkable: true, buildable: true, fertility: 1.0 },
  DIRT: { id: 1, name: 'Dirt', color: '#5a4a2a', walkable: true, buildable: true, fertility: 0.5 },
  STONE: { id: 2, name: 'Stone', color: '#4a4a5a', walkable: true, buildable: false, fertility: 0.0 },
  WATER: { id: 3, name: 'Water', color: '#2a4a6a', walkable: false, buildable: false, fertility: 0.0 },
  SAND: { id: 4, name: 'Sand', color: '#7a6a4a', walkable: true, buildable: true, fertility: 0.2 },
  FLOOR: { id: 5, name: 'Floor', color: '#3a4a3a', walkable: true, buildable: false, fertility: 0.0 },
};

export const SEASONS = [
  { id: 0, name: 'Spring', color: '#4a8a4a', duration: 15, cropBoost: 1.2, waterBoost: 1.1 },
  { id: 1, name: 'Summer', color: '#8a7a3a', duration: 15, cropBoost: 1.0, waterBoost: 0.7 },
  { id: 2, name: 'Autumn', color: '#8a5a3a', duration: 15, cropBoost: 0.8, waterBoost: 0.9 },
  { id: 3, name: 'Winter', color: '#5a6a8a', duration: 15, cropBoost: 0.3, waterBoost: 1.2 },
];

export const DAY_LENGTH = 1200; // ticks per day (20 minutes at 1x)
export const TICKS_PER_HOUR = DAY_LENGTH / 24;
export const BASE_TICK_RATE = 60; // ticks per second at 1x

export const RESOURCE_TYPES = {
  FOOD: { id: 'food', name: 'Food', icon: '🌾', color: '#8ac868', decay: 0.0001 },
  WATER: { id: 'water', name: 'Water', icon: '💧', color: '#4ac8e8', decay: 0.0002 },
  POWER: { id: 'power', name: 'Power', icon: '⚡', color: '#e8c848', decay: 0 },
  MATERIALS: { id: 'materials', name: 'Materials', icon: '🔧', color: '#a89878', decay: 0 },
  MEDICINE: { id: 'medicine', name: 'Medicine', icon: '💊', color: '#e868a8', decay: 0.00005 },
  RESEARCH: { id: 'research', name: 'Research', icon: '🔬', color: '#88a8e8', decay: 0 },
};

export const BUILDING_TYPES = {
  HABITAT: {
    id: 'habitat',
    name: 'Habitat',
    category: 'life',
    desc: 'Houses 4 colonists. Provides shelter and rest.',
    width: 3,
    height: 3,
    costs: { materials: 50, power: 10 },
    powerDraw: 5,
    capacity: 4,
    produces: {},
    requires: {},
    icon: '🏠',
    color: '#4a6a4a',
  },
  FARM: {
    id: 'farm',
    name: 'Hydroponics Bay',
    category: 'production',
    desc: 'Grows food. Requires water and power. Yield varies by season.',
    width: 4,
    height: 3,
    costs: { materials: 80, power: 15 },
    powerDraw: 10,
    capacity: 2,
    produces: { food: 8 },
    requires: { water: 2, power: 10 },
    icon: '🌱',
    color: '#3a7a3a',
  },
  WATER_EXTRACTOR: {
    id: 'water_extractor',
    name: 'Water Extractor',
    category: 'production',
    desc: 'Extracts water from ground. Must be placed on dirt or sand.',
    width: 2,
    height: 2,
    costs: { materials: 60, power: 10 },
    powerDraw: 8,
    capacity: 1,
    produces: { water: 12 },
    requires: { power: 8 },
    validTiles: ['DIRT', 'SAND'],
    icon: '💧',
    color: '#3a6a8a',
  },
  SOLAR_ARRAY: {
    id: 'solar_array',
    name: 'Solar Array',
    category: 'power',
    desc: 'Generates power during day. Output varies by season and weather.',
    width: 3,
    height: 2,
    costs: { materials: 70 },
    powerDraw: 0,
    capacity: 0,
    produces: { power: 25 },
    requires: {},
    icon: '☀️',
    color: '#8a8a3a',
  },
  WIND_TURBINE: {
    id: 'wind_turbine',
    name: 'Wind Turbine',
    category: 'power',
    desc: 'Generates steady power day and night. Less affected by seasons.',
    width: 2,
    height: 3,
    costs: { materials: 100 },
    powerDraw: 0,
    capacity: 0,
    produces: { power: 15 },
    requires: {},
    icon: '💨',
    color: '#6a7a8a',
  },
  BATTERY: {
    id: 'battery',
    name: 'Battery Bank',
    category: 'power',
    desc: 'Stores excess power for night and emergencies. 200 capacity.',
    width: 2,
    height: 2,
    costs: { materials: 80 },
    powerDraw: 1,
    capacity: 0,
    produces: {},
    requires: {},
    storage: { power: 200 },
    icon: '🔋',
    color: '#7a6a8a',
  },
  RESEARCH_LAB: {
    id: 'research_lab',
    name: 'Research Lab',
    category: 'advanced',
    desc: 'Generates research points. Unlocks advanced buildings.',
    width: 3,
    height: 3,
    costs: { materials: 120, power: 20 },
    powerDraw: 15,
    capacity: 2,
    produces: { research: 5 },
    requires: { power: 15 },
    icon: '🔬',
    color: '#5a5a8a',
  },
  MEDICAL_BAY: {
    id: 'medical_bay',
    name: 'Medical Bay',
    category: 'life',
    desc: 'Heals colonists and produces medicine from food.',
    width: 3,
    height: 3,
    costs: { materials: 100, power: 15 },
    powerDraw: 10,
    capacity: 2,
    produces: { medicine: 2 },
    requires: { food: 3, power: 10 },
    icon: '🏥',
    color: '#7a4a6a',
  },
  STORAGE: {
    id: 'storage',
    name: 'Storage Depot',
    category: 'logistics',
    desc: 'Increases resource storage capacity by 500 per resource.',
    width: 3,
    height: 2,
    costs: { materials: 40 },
    powerDraw: 2,
    capacity: 0,
    produces: {},
    requires: {},
    storage: { food: 500, water: 500, materials: 500, medicine: 100 },
    icon: '📦',
    color: '#6a6a4a',
  },
  WORKSHOP: {
    id: 'workshop',
    name: 'Workshop',
    category: 'advanced',
    desc: 'Converts materials to advanced components. Enables upgrades.',
    width: 3,
    height: 3,
    costs: { materials: 150, power: 20 },
    powerDraw: 12,
    capacity: 2,
    produces: {},
    requires: { power: 12, materials: 5 },
    recipes: [
      { input: { materials: 10 }, output: { food: 5 }, name: 'Process Rations' },
      { input: { materials: 15 }, output: { medicine: 3 }, name: 'Synthesize Medicine' },
    ],
    icon: '⚙️',
    color: '#6a5a4a',
  },
  GREENHOUSE: {
    id: 'greenhouse',
    name: 'Greenhouse',
    category: 'production',
    desc: 'Advanced farm. Higher yield, protected from seasons. Requires research.',
    width: 4,
    height: 4,
    costs: { materials: 200, power: 30 },
    powerDraw: 20,
    capacity: 3,
    produces: { food: 20 },
    requires: { water: 5, power: 20 },
    researchRequired: 'greenhouse',
    icon: '🌿',
    color: '#2a8a2a',
  },
  WATER_PURIFIER: {
    id: 'water_purifier',
    name: 'Water Purifier',
    category: 'production',
    desc: 'Recycles waste water. High output, no terrain requirement.',
    width: 3,
    height: 2,
    costs: { materials: 180, power: 25 },
    powerDraw: 18,
    capacity: 2,
    produces: { water: 20 },
    requires: { power: 18 },
    researchRequired: 'water_purifier',
    icon: '♻️',
    color: '#2a7a9a',
  },
  REACTOR: {
    id: 'reactor',
    name: 'Compact Reactor',
    category: 'power',
    desc: 'Massive power output. Requires research and materials to run.',
    width: 4,
    height: 4,
    costs: { materials: 500, power: 50 },
    powerDraw: 30,
    capacity: 3,
    produces: { power: 100 },
    requires: { power: 30, materials: 10 },
    researchRequired: 'reactor',
    icon: '⚛️',
    color: '#8a3a3a',
  },
};

export const BUILDING_CATEGORIES = [
  { id: 'life', name: 'Life Support', icon: '🏠' },
  { id: 'production', name: 'Production', icon: '🏭' },
  { id: 'power', name: 'Power', icon: '⚡' },
  { id: 'logistics', name: 'Logistics', icon: '📦' },
  { id: 'advanced', name: 'Advanced', icon: '🔬' },
];

export const JOB_TYPES = {
  IDLE: { id: 'idle', name: 'Idle', priority: 0 },
  FARMER: { id: 'farmer', name: 'Farmer', priority: 10, buildingTypes: ['farm', 'greenhouse'] },
  WATER_WORKER: { id: 'water_worker', name: 'Water Worker', priority: 10, buildingTypes: ['water_extractor', 'water_purifier'] },
  ENGINEER: { id: 'engineer', name: 'Engineer', priority: 8, buildingTypes: ['solar_array', 'wind_turbine', 'battery', 'reactor'] },
  RESEARCHER: { id: 'researcher', name: 'Researcher', priority: 6, buildingTypes: ['research_lab'] },
  DOCTOR: { id: 'doctor', name: 'Doctor', priority: 9, buildingTypes: ['medical_bay'] },
  BUILDER: { id: 'builder', name: 'Builder', priority: 7, buildingTypes: ['workshop'] },
  HAULER: { id: 'hauler', name: 'Hauler', priority: 5, buildingTypes: ['storage'] },
};

export const COLONIST_NAMES = [
  'Aria', 'Bren', 'Cora', 'Dax', 'Elia', 'Finn', 'Gia', 'Hale', 'Iris', 'Joren',
  'Kira', 'Len', 'Mara', 'Nox', 'Orin', 'Pia', 'Quin', 'Rae', 'Syl', 'Toren',
  'Uma', 'Vex', 'Wren', 'Xan', 'Yara', 'Zev', 'Amos', 'Bex', 'Cade', 'Drea',
];

export const COLONIST_NEEDS = {
  HUNGER: { id: 'hunger', name: 'Hunger', max: 100, decay: 0.08, critical: 15 },
  THIRST: { id: 'thirst', name: 'Thirst', max: 100, decay: 0.12, critical: 10 },
  ENERGY: { id: 'energy', name: 'Energy', max: 100, decay: 0.05, critical: 20 },
  HEALTH: { id: 'health', name: 'Health', max: 100, decay: 0, critical: 25 },
  MORALE: { id: 'morale', name: 'Morale', max: 100, decay: 0.02, critical: 15 },
};

export const STARTING_RESOURCES = {
  food: 100,
  water: 80,
  power: 0,
  materials: 200,
  medicine: 10,
  research: 0,
};

export const STORAGE_CAPS = {
  food: 200,
  water: 200,
  materials: 300,
  medicine: 50,
  research: 1000,
  power: 100,
};

export const RESEARCH_TECHS = {
  greenhouse: { name: 'Greenhouse Tech', cost: 100, desc: 'Unlocks Greenhouse building' },
  water_purifier: { name: 'Water Purification', cost: 120, desc: 'Unlocks Water Purifier building' },
  reactor: { name: 'Compact Reactor', cost: 200, desc: 'Unlocks Reactor building' },
  advanced_farming: { name: 'Advanced Farming', cost: 80, desc: 'Farms +25% yield' },
  efficient_power: { name: 'Efficient Power Grid', cost: 80, desc: 'Power buildings -20% draw' },
  medical_tech: { name: 'Medical Technology', cost: 100, desc: 'Medical Bay +50% heal rate' },
};

export const DIRECTIONS = [
  { dx: 0, dy: -1 }, // N
  { dx: 1, dy: 0 },  // E
  { dx: 0, dy: 1 },  // S
  { dx: -1, dy: 0 }, // W
];

export const COLORS = {
  bg: '#0d1a0d',
  grid: '#1a3a1a',
  selection: '#5a8a5a',
  buildPreview: '#4a7a4a',
  buildPreviewInvalid: '#8a4a4a',
  text: '#c8e8c8',
  textDim: '#8ab88a',
  textDark: '#4a6a4a',
  panel: 'rgba(10,25,10,0.95)',
  panelBorder: '#2a4a2a',
  button: 'rgba(0,15,0,0.6)',
  buttonHover: '#1a3a1a',
  buttonActive: '#2a5a2a',
  healthHigh: '#4ac868',
  healthMed: '#e8c848',
  healthLow: '#e86848',
};