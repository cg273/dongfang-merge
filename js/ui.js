/**
 * UI 渲染：棋盘、关卡、统计、通关弹窗
 */

const UI = {
  boardEl: null,
  highestLevelEl: null,
  spiritEnergyEl: null,
  moveCountEl: null,
  legendListEl: null,
  levelNameEl: null,
  levelGoalEl: null,
  levelProgressEl: null,
  modalEl: null,
  modalTitleEl: null,
  modalMessageEl: null,
  btnNextLevelEl: null,
  /** 'level-complete' | 'game-over' | null */
  modalMode: null,
  settingsModalEl: null,
  settingsClearConfirmEl: null,
  boardWrapperEl: null,
  invalidMoveHintEl: null,
  invalidMoveHintTimer: null,
  invalidMoveShakeTimer: null,
  saveToastEl: null,
  saveToastTimer: null,
  lastSaveToastMessage: null,
  lastSaveToastAt: 0,

  initSettingsRefs() {
    if (this.settingsModalEl) return;
    this.settingsModalEl = document.getElementById('settings-modal');
    this.settingsClearConfirmEl = document.getElementById('settings-clear-confirm');
  },

  showSettings() {
    this.initSettingsRefs();
    if (!this.settingsModalEl) return;
    this.hideClearConfirm();
    this.settingsModalEl.classList.remove('hidden');
  },

  hideSettings() {
    this.initSettingsRefs();
    if (!this.settingsModalEl) return;
    this.hideClearConfirm();
    this.settingsModalEl.classList.add('hidden');
  },

  showClearConfirm() {
    this.initSettingsRefs();
    this.settingsClearConfirmEl?.classList.remove('hidden');
  },

  hideClearConfirm() {
    this.initSettingsRefs();
    this.settingsClearConfirmEl?.classList.add('hidden');
  },

  init() {
    this.boardEl = document.getElementById('board');
    this.highestLevelEl = document.getElementById('highest-level');
    this.spiritEnergyEl = document.getElementById('spirit-energy');
    this.moveCountEl = document.getElementById('move-count');
    this.legendListEl = document.getElementById('legend-list');
    this.levelNameEl = document.getElementById('level-name');
    this.levelGoalEl = document.getElementById('level-goal');
    this.levelProgressEl = document.getElementById('level-progress');
    this.modalEl = document.getElementById('level-complete-modal');
    this.modalTitleEl = document.getElementById('modal-title');
    this.modalMessageEl = document.getElementById('modal-message');
    this.btnNextLevelEl = document.getElementById('btn-next-level');

    this.renderLegend();
    this.buildBoardCells();
  },

  buildBoardCells() {
    this.boardEl.innerHTML = '';
    const size = GAME_CONFIG.boardSize;

    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        const cell = document.createElement('div');
        cell.className = 'cell cell--empty';
        cell.dataset.row = row;
        cell.dataset.col = col;
        this.boardEl.appendChild(cell);
      }
    }
  },

  renderLegend() {
    const plant = ITEM_CATEGORIES.plant;
    const levels = Object.entries(plant.levels).sort(
      ([a], [b]) => Number(a) - Number(b)
    );

    this.legendListEl.innerHTML = levels
      .map(([level, info], index) => {
        const mergeHint =
          index < levels.length - 1
            ? `<span class="legend-arrow">+ 同名 → ${levels[index + 1][1].name}</span>`
            : '';
        return `
          <li class="legend-item">
            <span class="legend-level">Lv${level}</span>
            <span class="legend-name">${info.name}</span>
            ${mergeHint}
          </li>
        `;
      })
      .join('');
  },

  render(game, levelManager, saveData) {
    if (typeof ScreenFlow !== 'undefined' && ScreenFlow.current !== 'game') {
      return;
    }

    const board = game.getBoard();
    const cells = this.boardEl.querySelectorAll('.cell');

    cells.forEach((cell) => {
      const row = Number(cell.dataset.row);
      const col = Number(cell.dataset.col);
      const tile = board[row][col];

      cell.textContent = tile ? tile.name : '';
      cell.className = 'cell';

      if (!tile) {
        cell.classList.add('cell--empty');
      } else {
        cell.classList.add(`cell--${tile.category}-${tile.level}`);
      }
    });

    const highest = SaveManager.getDisplayHighest(game, saveData);
    this.highestLevelEl.textContent =
      highest.level > 0 ? `Lv${highest.level} ${highest.name}` : '—';
    this.spiritEnergyEl.textContent = String(game.spiritEnergy);
    this.moveCountEl.textContent = String(game.moveCount);

    this.levelNameEl.textContent = levelManager.getLevelDisplayName();
    this.levelGoalEl.textContent = levelManager.getGoalText();
    this.levelProgressEl.textContent = levelManager.getProgressText(game);
  },

  showLevelComplete(levelManager) {
    this.modalMode = 'level-complete';
    const current = levelManager.getCurrent();
    const levelNumber = current?.level.number ?? '—';

    if (levelManager.hasNextLevel()) {
      this.modalTitleEl.textContent = '通关！';
      this.modalMessageEl.textContent = `第 ${levelNumber} 关目标已达成，准备进入下一关。`;
      this.btnNextLevelEl.textContent = '下一关';
      this.btnNextLevelEl.style.display = '';
    } else {
      this.modalTitleEl.textContent = '全部通关！';
      this.modalMessageEl.textContent = `恭喜完成第 ${levelNumber} 关，第一章试炼已全部通关。`;
      this.btnNextLevelEl.textContent = '完成';
      this.btnNextLevelEl.style.display = '';
    }

    this.modalEl.classList.remove('hidden');
  },

  showGameOver() {
    this.modalMode = 'game-over';
    this.modalTitleEl.textContent = '灵气枯竭';
    this.modalMessageEl.textContent =
      '棋盘已无可用步数，灵脉阻塞。请重开本关再试。';
    this.btnNextLevelEl.textContent = '重开本关';
    this.btnNextLevelEl.style.display = '';
    this.modalEl.classList.remove('hidden');
  },

  hideLevelComplete() {
    if (!this.modalEl) return;
    this.modalEl.classList.add('hidden');
    this.modalMode = null;
  },

  initInvalidMoveRefs() {
    if (!this.boardWrapperEl) {
      this.boardWrapperEl = document.querySelector('.board-wrapper');
    }
    if (!this.invalidMoveHintEl) {
      this.invalidMoveHintEl = document.getElementById('invalid-move-hint');
    }
  },

  showInvalidMoveFeedback() {
    this.initInvalidMoveRefs();

    if (this.boardWrapperEl) {
      this.boardWrapperEl.classList.remove('board-wrapper--shake');
      void this.boardWrapperEl.offsetWidth;
      this.boardWrapperEl.classList.add('board-wrapper--shake');

      if (this.invalidMoveShakeTimer) {
        clearTimeout(this.invalidMoveShakeTimer);
      }
      this.invalidMoveShakeTimer = setTimeout(() => {
        this.boardWrapperEl?.classList.remove('board-wrapper--shake');
        this.invalidMoveShakeTimer = null;
      }, 350);
    }

    if (this.invalidMoveHintEl) {
      this.invalidMoveHintEl.classList.remove('hidden');

      if (this.invalidMoveHintTimer) {
        clearTimeout(this.invalidMoveHintTimer);
      }
      this.invalidMoveHintTimer = setTimeout(() => {
        this.invalidMoveHintEl?.classList.add('hidden');
        this.invalidMoveHintTimer = null;
      }, 1500);
    }
  },

  initSaveToastRef() {
    if (!this.saveToastEl) {
      this.saveToastEl = document.getElementById('save-toast');
    }
  },

  showSaveToast(message) {
    if (!message) return;
    this.initSaveToastRef();
    if (!this.saveToastEl) return;

    const now = Date.now();
    if (
      message === this.lastSaveToastMessage &&
      now - this.lastSaveToastAt < 4000
    ) {
      return;
    }

    this.lastSaveToastMessage = message;
    this.lastSaveToastAt = now;
    this.saveToastEl.textContent = message;
    this.saveToastEl.classList.remove('hidden');

    if (this.saveToastTimer) {
      clearTimeout(this.saveToastTimer);
    }
    this.saveToastTimer = setTimeout(() => {
      this.saveToastEl?.classList.add('hidden');
      this.saveToastTimer = null;
    }, 3200);
  },

  setInputLocked(locked) {
    const wrapper = document.querySelector('.board-wrapper');
    if (!wrapper) return;
    wrapper.style.opacity = locked ? '0.6' : '1';
    wrapper.style.pointerEvents = locked ? 'none' : 'auto';
  },
};
