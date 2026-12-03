// UI management and interactions

import { BUILDING_TYPES, BUILDING_CATEGORIES, RESOURCE_TYPES, COLONIST_NEEDS, JOB_TYPES, SEASONS } from './config.js';

export class UIManager {
  constructor(world, renderer) {
    this.world = world;
    this.renderer = renderer;
    this.canvas = renderer.canvas;

    // DOM elements
    this.elements = {
      // Resources
      food: document.getElementById('res-food'),
      water: document.getElementById('res-water'),
      power: document.getElementById('res-power'),
      powerMax: document.getElementById('res-power-max'),
      materials: document.getElementById('res-materials'),
      colonists: document.getElementById('res-colonists'),

      // Time
      day: document.getElementById('time-day'),
      season: document.getElementById('time-season'),

      // Build menu
      buildCategories: document.getElementById('build-categories'),
      buildList: document.getElementById('build-list'),
      buildMenu: document.getElementById('build-menu'),
      buildMenuToggle: document.getElementById('build-menu-toggle'),

      // Speed controls
      speedButtons: document.querySelectorAll('.speed-btn'),

      // Selection panel
      selectionPanel: document.getElementById('selection-panel'),
      selectionTitle: document.getElementById('selection-title'),
      selectionDetails: document.getElementById('selection-details'),
      selectionActions: document.getElementById('selection-actions'),

      // Colonist list
      colonistListContent: document.getElementById('colonist-list-content'),

      // Log panel
      logPanel: document.getElementById('log-panel'),
      logContent: document.getElementById('log-content'),

      // Tooltip
      tooltip: document.getElementById('tooltip'),

      // Notification
      notification: document.getElementById('notification'),
    };

    this.hoveredBuildItem = null;
    this.tooltipTimeout = null;

    this.setupEventListeners();
    this.buildCategoryButtons();
    this.updateBuildList('life');
  }

  setupEventListeners() {
    // Build menu toggle
    this.elements.buildMenuToggle.addEventListener('click', () => {
      this.elements.buildMenu.classList.toggle('collapsed');
      this.elements.buildMenuToggle.textContent =
        this.elements.buildMenu.classList.contains('collapsed') ? '▶' : '◀';
    });

    // Speed buttons
    this.elements.speedButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        this.setSpeed(parseInt(btn.dataset.speed));
      });
    });

    // Canvas mouse events
    this.canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
    this.canvas.addEventListener('click', (e) => this.onClick(e));
    this.canvas.addEventListener('contextmenu', (e) => this.onRightClick(e));
    this.canvas.addEventListener('mouseleave', () => this.onMouseLeave());

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => this.onKeyDown(e));

    // Resource tooltips
    document.querySelectorAll('.resource').forEach(el => {
      el.addEventListener('mouseenter', (e) => this.showResourceTooltip(e));
      el.addEventListener('mouseleave', () => this.hideTooltip());
    });
  }

  buildCategoryButtons() {
    this.elements.buildCategories.innerHTML = '';
    for (const cat of BUILDING_CATEGORIES) {
      const btn = document.createElement('button');
      btn.className = 'category-btn';
      btn.dataset.category = cat.id;
      btn.textContent = `${cat.icon} ${cat.name}`;
      if (cat.id === 'life') btn.classList.add('active');
      btn.addEventListener('click', () => this.selectCategory(cat.id));
      this.elements.buildCategories.appendChild(btn);
    }
  }

  selectCategory(categoryId) {
    document.querySelectorAll('.category-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.category === categoryId);
    });
    this.updateBuildList(categoryId);
  }

  updateBuildList(categoryId) {
    this.elements.buildList.innerHTML = '';
    const buildings = Object.values(BUILDING_TYPES).filter(b => b.category === categoryId);

    for (const def of buildings) {
      const item = document.createElement('div');
      item.className = 'build-item';
      item.dataset.building = def.id;

      const canAfford = this.world.resources.canAfford(def.costs);
      const researched = !def.researchRequired || this.world.research.has(def.researchRequired);
      const enabled = canAfford && researched;

      if (!enabled) item.classList.add('disabled');

      item.innerHTML = `
        <div class="icon">${def.icon}</div>
        <div class="info">
          <div class="name">${def.name}</div>
          <div class="desc">${def.desc}</div>
          <div class="costs">
            ${Object.entries(def.costs).map(([res, amt]) => `
              <span class="cost"><span class="icon" data-icon="${res}"></span>${amt}</span>
            `).join('')}
            ${def.researchRequired && !researched ? '<span class="cost" style="color:#e88868">🔒 Requires Research</span>' : ''}
          </div>
        </div>
      `;

      item.addEventListener('click', () => {
        if (enabled) this.startBuildMode(def.id);
      });

      item.addEventListener('mouseenter', (e) => this.showBuildTooltip(e, def));
      item.addEventListener('mouseleave', () => this.hideTooltip());

      this.elements.buildList.appendChild(item);
    }
  }

  startBuildMode(buildingId) {
    this.world.buildMode = buildingId;
    this.world.buildRotation = 0;
    this.canvas.style.cursor = 'crosshair';
    this.showNotification(`Place ${BUILDING_TYPES[buildingId].name} (R to rotate)`);
  }

  cancelBuildMode() {
    if (this.world.buildMode) {
      this.world.buildMode = null;
      this.canvas.style.cursor = '';
      this.hideTooltip();
    }
  }

  onMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    const worldPos = this.renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const tileX = Math.floor(worldPos.x / 32);
    const tileY = Math.floor(worldPos.y / 32);

    // Update hovered tile
    const tile = this.world.getTile(tileX, tileY);
    if (tile) {
      this.world.hoveredTile = { x: tileX, y: tileY };
    } else {
      this.world.hoveredTile = null;
    }

    // Check hovered building
    this.world.hoveredBuilding = null;
    for (const building of this.world.buildings) {
      if (tileX >= building.x && tileX < building.x + building.width &&
          tileY >= building.y && tileY < building.y + building.height) {
        this.world.hoveredBuilding = building;
        break;
      }
    }

    // Update build preview rotation
    if (this.world.buildMode && e.shiftKey) {
      this.world.buildRotation = (this.world.buildRotation + 1) % 4;
    }
  }

  onClick(e) {
    const rect = this.canvas.getBoundingClientRect();
    const worldPos = this.renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const tileX = Math.floor(worldPos.x / 32);
    const tileY = Math.floor(worldPos.y / 32);

    if (this.world.buildMode) {
      // Place building
      const def = BUILDING_TYPES[this.world.buildMode];
      if (this.world.canPlaceBuilding(def, tileX, tileY) && this.world.resources.canAfford(def.costs)) {
        const building = this.world.placeBuilding(this.world.buildMode, tileX, tileY);
        if (building) {
          this.renderer.addParticle(
            (tileX + def.width/2) * 32,
            (tileY + def.height/2) * 32,
            '#4ac868',
            15
          );
        }
      } else {
        this.showNotification('Cannot place building here', 'error');
      }
      return;
    }

    // Select building
    let clickedBuilding = null;
    for (const building of this.world.buildings) {
      if (tileX >= building.x && tileX < building.x + building.width &&
          tileY >= building.y && tileY < building.y + building.height) {
        clickedBuilding = building;
        break;
      }
    }

    if (clickedBuilding) {
      this.selectBuilding(clickedBuilding);
    } else {
      this.deselectAll();
    }

    // Select colonist
    for (const colonist of this.world.colonists) {
      const cx = Math.round(colonist.x);
      const cy = Math.round(colonist.y);
      if (cx === tileX && cy === tileY) {
        this.selectColonist(colonist);
        break;
      }
    }
  }

  onRightClick(e) {
    e.preventDefault();

    if (this.world.buildMode) {
      this.cancelBuildMode();
      return;
    }

    const rect = this.canvas.getBoundingClientRect();
    const worldPos = this.renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const tileX = Math.floor(worldPos.x / 32);
    const tileY = Math.floor(worldPos.y / 32);

    // Move selected colonist
    if (this.world.selectedColonist) {
      const tile = this.world.getTile(tileX, tileY);
      if (tile && tile.walkable) {
        this.world.selectedColonist.moveTo(this.world, tileX, tileY);
        this.renderer.addParticle(tileX * 32, tileY * 32, '#5a8a5a', 5);
      }
    }
  }

  onMouseLeave() {
    this.world.hoveredTile = null;
    this.world.hoveredBuilding = null;
  }

  onKeyDown(e) {
    // Ignore if typing in input
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    switch (e.key.toLowerCase()) {
      case 'escape':
        this.cancelBuildMode();
        this.deselectAll();
        break;
      case 'r':
        if (this.world.buildMode) {
          this.world.buildRotation = (this.world.buildRotation + 1) % 4;
        }
        break;
      case '1': this.setSpeed(0); break;
      case '2': this.setSpeed(1); break;
      case '3': this.setSpeed(2); break;
      case '4': this.setSpeed(4); break;
      case ' ':
        e.preventDefault();
        this.togglePause();
        break;
      case 'c':
        this.centerCamera();
        break;
    }
  }

  setSpeed(speed) {
    this.world.speed = speed;
    this.world.paused = speed === 0;

    this.elements.speedButtons.forEach(btn => {
      btn.classList.toggle('active', parseInt(btn.dataset.speed) === speed);
    });
  }

  togglePause() {
    this.setSpeed(this.world.paused ? 1 : 0);
  }

  centerCamera() {
    const centerX = (WORLD_WIDTH * 32) / 2;
    const centerY = (WORLD_HEIGHT * 32) / 2;
    this.renderer.setCamera(centerX, centerY);
  }

  selectBuilding(building) {
    this.world.selectedBuilding = building;
    this.world.selectedColonist = null;
    this.showSelectionPanel(building);
    this.hideColonistList();
  }

  selectColonist(colonist) {
    this.world.selectedColonist = colonist;
    this.world.selectedBuilding = null;
    this.showColonistSelection(colonist);
    this.hideSelectionPanel();
  }

  deselectAll() {
    this.world.selectedBuilding = null;
    this.world.selectedColonist = null;
    this.hideSelectionPanel();
    this.hideColonistSelection();
  }

  showSelectionPanel(building) {
    this.elements.selectionPanel.classList.remove('hidden');
    this.elements.selectionTitle.textContent = building.def.name;

    let details = `Workers: ${building.workers.length}/${building.maxWorkers}\n`;
    details += `Power: ${building.powerConnected ? 'Connected' : 'Disconnected'}\n`;
    details += `Condition: ${Math.round(building.condition)}%\n`;
    details += `Operational: ${building.operational ? 'Yes' : 'No'}\n`;

    if (Object.keys(building.def.produces).length > 0) {
      details += '\nProduces:\n';
      for (const [res, rate] of Object.entries(building.def.produces)) {
        details += `  ${RESOURCE_TYPES[res]?.icon} ${res}: ${rate}/day\n`;
      }
    }

    if (Object.keys(building.def.requires).length > 0) {
      details += '\nRequires:\n';
      for (const [res, rate] of Object.entries(building.def.requires)) {
        const available = this.world.resources.get(res);
        details += `  ${RESOURCE_TYPES[res]?.icon} ${res}: ${rate}/day (have ${available})\n`;
      }
    }

    this.elements.selectionDetails.textContent = details;

    // Actions
    this.elements.selectionActions.innerHTML = '';

    if (building.maxWorkers > 0) {
      const assignBtn = document.createElement('button');
      assignBtn.className = 'action-btn';
      assignBtn.textContent = building.workers.length < building.maxWorkers ? 'Assign Worker' : 'Remove Worker';
      assignBtn.addEventListener('click', () => {
        if (building.workers.length < building.maxWorkers) {
          this.showWorkerAssignment(building);
        } else {
          building.removeWorker(building.workers[0]);
          this.showSelectionPanel(building);
        }
      });
      this.elements.selectionActions.appendChild(assignBtn);
    }

    if (building.condition < 100) {
      const repairBtn = document.createElement('button');
      repairBtn.className = 'action-btn';
      repairBtn.textContent = `Repair (${Math.ceil((100 - building.condition) * 2)} materials)`;
      repairBtn.disabled = this.world.resources.get('materials') < (100 - building.condition) * 2;
      repairBtn.addEventListener('click', () => {
        const cost = Math.ceil((100 - building.condition) * 2);
        if (this.world.resources.consume('materials', cost)) {
          building.repair(cost);
          this.showSelectionPanel(building);
          this.showNotification('Building repaired', 'success');
        }
      });
      this.elements.selectionActions.appendChild(repairBtn);
    }

    const demolishBtn = document.createElement('button');
    demolishBtn.className = 'action-btn';
    demolishBtn.textContent = 'Demolish';
    demolishBtn.style.borderColor = '#8a4a4a';
    demolishBtn.style.color = '#e88888';
    demolishBtn.addEventListener('click', () => {
      if (confirm(`Demolish ${building.def.name}?`)) {
        this.world.removeBuilding(building);
        this.deselectAll();
      }
    });
    this.elements.selectionActions.appendChild(demolishBtn);
  }

  showWorkerAssignment(building) {
    this.elements.selectionActions.innerHTML = '';

    const available = this.world.colonists.filter(c => !c.assignedBuilding && c.job === 'idle');

    if (available.length === 0) {
      const msg = document.createElement('div');
      msg.style.padding = '8px';
      msg.style.color = '#a8c8a8';
      msg.textContent = 'No available colonists';
      this.elements.selectionActions.appendChild(msg);
    } else {
      for (const colonist of available) {
        const btn = document.createElement('button');
        btn.className = 'action-btn';
        btn.textContent = `${colonist.name} (${colonist.needs.health > 50 ? 'Fit' : 'Weak'})`;
        btn.addEventListener('click', () => {
          building.addWorker(colonist);
          this.showSelectionPanel(building);
          this.showNotification(`${colonist.name} assigned to ${building.def.name}`, 'success');
        });
        this.elements.selectionActions.appendChild(btn);
      }
    }

    const backBtn = document.createElement('button');
    backBtn.className = 'action-btn';
    backBtn.textContent = 'Back';
    backBtn.addEventListener('click', () => this.showSelectionPanel(building));
    this.elements.selectionActions.appendChild(backBtn);
  }

  showColonistSelection(colonist) {
    this.elements.selectionPanel.classList.remove('hidden');
    this.elements.selectionTitle.textContent = colonist.name;

    let details = `Job: ${JOB_TYPES[colonist.job]?.name || 'Idle'}\n`;
    details += `Health: ${Math.round(colonist.needs.health)}%\n`;
    details += `Hunger: ${Math.round(colonist.needs.hunger)}%\n`;
    details += `Thirst: ${Math.round(colonist.needs.thirst)}%\n`;
    details += `Energy: ${Math.round(colonist.needs.energy)}%\n`;
    details += `Morale: ${Math.round(colonist.needs.morale)}%\n`;
    details += `State: ${colonist.state}\n`;

    this.elements.selectionDetails.textContent = details;

    // Job assignment buttons
    this.elements.selectionActions.innerHTML = '';

    for (const [jobId, jobDef] of Object.entries(JOB_TYPES)) {
      if (jobId === 'IDLE') continue;
      const btn = document.createElement('button');
      btn.className = 'action-btn';
      btn.textContent = `${jobDef.name} ${colonist.job === jobId ? '✓' : ''}`;
      btn.disabled = colonist.job === jobId;
      btn.addEventListener('click', () => {
        colonist.assignJob(this.world, jobId);
        this.showColonistSelection(colonist);
      });
      this.elements.selectionActions.appendChild(btn);
    }

    const idleBtn = document.createElement('button');
    idleBtn.className = 'action-btn';
    idleBtn.textContent = 'Unassign (Idle)';
    idleBtn.disabled = colonist.job === 'idle';
    idleBtn.addEventListener('click', () => {
      colonist.assignJob(this.world, 'idle');
      this.showColonistSelection(colonist);
    });
    this.elements.selectionActions.appendChild(idleBtn);
  }

  hideColonistSelection() {
    // Handled by hideSelectionPanel
  }

  hideSelectionPanel() {
    this.elements.selectionPanel.classList.add('hidden');
  }

  hideColonistList() {
    // Colonist list is always visible
  }

  updateColonistList() {
    const content = this.elements.colonistListContent;
    content.innerHTML = '';

    for (const colonist of this.world.colonists) {
      const entry = document.createElement('div');
      entry.className = 'colonist-entry';
      if (this.world.selectedColonist === colonist) entry.classList.add('selected');

      const healthColor = colonist.needs.health > 60 ? '#4ac868' : colonist.needs.health > 30 ? '#e8c848' : '#e86848';

      entry.innerHTML = `
        <div class="avatar" style="background:${healthColor}">${colonist.name[0]}</div>
        <div class="info">
          <div class="name">${colonist.name}</div>
          <div class="job">${JOB_TYPES[colonist.job]?.name || 'Idle'}</div>
          <div class="needs">
            <div class="need-bar"><div class="need-bar fill" style="width:${colonist.needs.hunger}%;background:#8ac868"></div></div>
            <div class="need-bar"><div class="need-bar fill" style="width:${colonist.needs.thirst}%;background:#4ac8e8"></div></div>
            <div class="need-bar"><div class="need-bar fill" style="width:${colonist.needs.energy}%;background:#e8c848"></div></div>
            <div class="need-bar"><div class="need-bar fill" style="width:${colonist.needs.health}%;background:${healthColor}"></div></div>
          </div>
        </div>
      `;

      entry.addEventListener('click', () => this.selectColonist(colonist));
      content.appendChild(entry);
    }
  }

  updateResources() {
    this.elements.food.textContent = this.world.resources.get('food');
    this.elements.water.textContent = this.world.resources.get('water');
    this.elements.power.textContent = this.world.resources.get('power');
    this.elements.powerMax.textContent = this.world.resources.getTotalStorage('power');
    this.elements.materials.textContent = this.world.resources.get('materials');
    this.elements.colonists.textContent = this.world.colonists.length;
  }

  updateTime() {
    this.elements.day.textContent = `Day ${this.world.day}`;
    const season = this.world.getSeason();
    this.elements.season.textContent = season.name;
  }

  updateLogs() {
    const content = this.elements.logContent;
    content.innerHTML = '';

    for (const log of this.world.logs.slice(0, 20)) {
      const entry = document.createElement('div');
      entry.className = `log-entry ${log.type}`;
      entry.textContent = `[Day ${Math.floor(log.time / 1200) + 1}] ${log.message}`;
      content.appendChild(entry);
    }

    // Auto-scroll to bottom (newest at top, so scroll to top)
    content.scrollTop = 0;
  }

  showBuildTooltip(e, def) {
    const tooltip = this.elements.tooltip;
    const rect = e.target.getBoundingClientRect();

    tooltip.innerHTML = `
      <div class="title">${def.icon} ${def.name}</div>
      <div class="desc">${def.desc}</div>
      <div class="costs">
        ${Object.entries(def.costs).map(([res, amt]) => `
          <span>${RESOURCE_TYPES[res]?.icon} ${res}: ${amt}</span>
        `).join('')}
        ${def.powerDraw ? `<span>⚡ Draw: ${def.powerDraw}/day</span>` : ''}
        ${def.researchRequired ? `<span style="color:#e8c868">🔒 Requires: ${def.researchRequired}</span>` : ''}
      </div>
    `;

    tooltip.style.left = (rect.right + 10) + 'px';
    tooltip.style.top = rect.top + 'px';
    tooltip.style.display = 'block';
  }

  showResourceTooltip(e) {
    const resourceId = e.currentTarget.dataset.resource;
    const def = RESOURCE_TYPES[resourceId];
    if (!def) return;

    const tooltip = this.elements.tooltip;
    const rect = e.currentTarget.getBoundingClientRect();
    const amount = this.world.resources.get(resourceId);
    const storage = this.world.resources.getTotalStorage(resourceId);

    tooltip.innerHTML = `
      <div class="title">${def.icon} ${def.name}</div>
      <div class="desc">${amount} / ${storage}</div>
      <div class="costs">
        <span>Storage: ${storage}</span>
        <span>Usage: ${Math.round(this.world.resources.getUsage(resourceId) * 100)}%</span>
      </div>
    `;

    tooltip.style.left = rect.left + 'px';
    tooltip.style.top = (rect.bottom + 5) + 'px';
    tooltip.style.display = 'block';
  }

  hideTooltip() {
    this.elements.tooltip.style.display = 'none';
  }

  showNotification(message, type = 'info') {
    const notif = this.elements.notification;
    notif.textContent = message;
    notif.className = type;
    notif.style.display = 'block';

    clearTimeout(this.notificationTimeout);
    this.notificationTimeout = setTimeout(() => {
      notif.style.display = 'none';
    }, 3000);
  }

  update() {
    this.updateResources();
    this.updateTime();
    this.updateColonistList();
    this.updateLogs();
    this.updateBuildListButtons();
  }

  updateBuildListButtons() {
    // Update enabled/disabled state
    document.querySelectorAll('.build-item').forEach(item => {
      const def = BUILDING_TYPES[item.dataset.building];
      if (!def) return;

      const canAfford = this.world.resources.canAfford(def.costs);
      const researched = !def.researchRequired || this.world.research.has(def.researchRequired);
      const enabled = canAfford && researched;

      item.classList.toggle('disabled', !enabled);
    });
  }
}

// Import WORLD_WIDTH for centerCamera
import { WORLD_WIDTH, WORLD_HEIGHT } from './config.js';