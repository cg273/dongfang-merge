/**
 * 入口：启动流程 + 游戏、关卡、存档
 */

const SWIPE_THRESHOLD = 40;

const game = new Game();
const levelManager = new LevelManager();
let saveData = SaveManager.loadOrCreate();
let gameUiReady = false;
let gameControlsBound = false;
let gameInputActive = false;

/** 游戏输入：只初始化一次，通过 gameInputActive 控制是否响应 */
const GameInput = {
  initialized: false,
  touchTarget: null,
  touchStartX: 0,
  touchStartY: 0,

  init() {
    if (this.initialized) return;
    this.initialized = true;

    window.addEventListener(
      'keydown',
      (event) => {
        if (!gameInputActive) return;

        const keyMap = {
          ArrowUp: 'up',
          ArrowDown: 'down',
          ArrowLeft: 'left',
          ArrowRight: 'right',
          w: 'up',
          s: 'down',
          a: 'left',
          d: 'right',
        };

        const direction = keyMap[event.key];
        if (!direction) return;

        event.preventDefault();
        handleMove(direction);
      },
      true
    );

    this.touchTarget = document.querySelector('.board-wrapper');
    if (!this.touchTarget) return;

    this.touchTarget.addEventListener(
      'touchstart',
      (event) => {
        if (!gameInputActive) return;
        const touch = event.touches[0];
        this.touchStartX = touch.clientX;
        this.touchStartY = touch.clientY;
      },
      { passive: true }
    );

    this.touchTarget.addEventListener(
      'touchend',
      (event) => {
        if (!gameInputActive) return;

        const touch = event.changedTouches[0];
        const deltaX = touch.clientX - this.touchStartX;
        const deltaY = touch.clientY - this.touchStartY;
        const absX = Math.abs(deltaX);
        const absY = Math.abs(deltaY);

        if (Math.max(absX, absY) < SWIPE_THRESHOLD) return;

        if (absX > absY) {
          handleMove(deltaX > 0 ? 'right' : 'left');
        } else {
          handleMove(deltaY > 0 ? 'down' : 'up');
        }
      },
      { passive: true }
    );

    let mouseStartX = 0;
    let mouseStartY = 0;
    let mouseDown = false;

    this.touchTarget.addEventListener('mousedown', (event) => {
      if (!gameInputActive) return;
      mouseDown = true;
      mouseStartX = event.clientX;
      mouseStartY = event.clientY;
    });

    window.addEventListener('mouseup', (event) => {
      if (!gameInputActive || !mouseDown) return;
      mouseDown = false;

      const deltaX = event.clientX - mouseStartX;
      const deltaY = event.clientY - mouseStartY;
      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);

      if (Math.max(absX, absY) < SWIPE_THRESHOLD) return;

      if (absX > absY) {
        handleMove(deltaX > 0 ? 'right' : 'left');
      } else {
        handleMove(deltaY > 0 ? 'down' : 'up');
      }
    });
  },
};

function activateGameInput() {
  gameInputActive = true;
  UI.setInputLocked(false);

  const gameScreen = document.getElementById('screen-game');
  if (gameScreen) {
    gameScreen.focus({ preventScroll: true });
  }
}

function deactivateGameInput() {
  gameInputActive = false;
  UI.setInputLocked(true);
}

function isInputBlocked() {
  return !gameInputActive || !levelManager.getCurrentLevel();
}

function persistProgress() {
  saveData = SaveManager.buildFromState(game, levelManager, saveData);
  if (!SaveManager.write(saveData)) {
    UI.showSaveToast(SaveManager.getWriteErrorMessage());
  }
}

function refreshUI() {
  UI.render(game, levelManager, saveData);
}

function restoreFromSave() {
  SaveManager.applyToLevelManager(saveData, levelManager);
  SaveManager.applyToGame(saveData, game);
}

function handleMove(direction) {
  if (isInputBlocked()) return;

  const moved = game.move(direction);
  if (!moved) {
    UI.showInvalidMoveFeedback();
    return;
  }

  persistProgress();
  refreshUI();

  if (levelManager.checkGoalComplete(game)) {
    levelManager.markComplete();
    persistProgress();
    deactivateGameInput();
    UI.showLevelComplete(levelManager);
  } else if (!game.canMove()) {
    deactivateGameInput();
    UI.showGameOver();
  }
}

function startCurrentLevel() {
  levelManager.restartCurrent();
  levelManager.isAllComplete = false;
  game.reset();
  UI.hideLevelComplete();
  persistProgress();
  refreshUI();
  activateGameInput();
}

function ensureGameUiReady() {
  if (gameUiReady) return;
  UI.init();
  GameInput.init();
  bindGameControls();
  gameUiReady = true;
}

function showWorldPage() {
  ensureGameUiReady();
  deactivateGameInput();
  UI.hideLevelComplete();
  restoreFromSave();
  ScreenFlow.renderWorld(saveData);
  ScreenFlow.show('world');
}

function showEndingPage() {
  ensureGameUiReady();
  deactivateGameInput();
  UI.hideLevelComplete();
  ScreenFlow.renderEnding(saveData);
  ScreenFlow.show('ending');
  persistProgress();
}

function replayChapter() {
  ensureGameUiReady();
  levelManager.currentIndex = 0;
  levelManager.completedLevelIds = [];
  levelManager.isAllComplete = false;
  levelManager.isComplete = false;
  game.reset();
  UI.hideLevelComplete();
  persistProgress();
  ScreenFlow.show('game');
  refreshUI();
  activateGameInput();
}

function backToHome() {
  ensureGameUiReady();
  deactivateGameInput();
  UI.hideLevelComplete();
  ScreenFlow.show('home');
}

function goToNextLevel() {
  UI.hideLevelComplete();

  if (levelManager.isAllComplete) {
    showEndingPage();
    return;
  }

  if (levelManager.isComplete) {
    const current = levelManager.getCurrent();
    if (current) {
      levelManager.addCompletedLevel(current.level.id);
    }

    const hasNext = levelManager.advanceToNext();
    if (!hasNext) {
      persistProgress();
      showEndingPage();
      return;
    }
  }

  game.reset();
  persistProgress();
  refreshUI();
  ScreenFlow.show('game');
  activateGameInput();
}

function returnToWorld() {
  ensureGameUiReady();
  persistProgress();
  deactivateGameInput();
  UI.hideLevelComplete();
  ScreenFlow.renderWorld(saveData);
  ScreenFlow.show('world');
}

function bindGameControls() {
  if (gameControlsBound) return;
  gameControlsBound = true;

  document.getElementById('btn-restart').addEventListener('click', () => {
    startCurrentLevel();
  });

  document.getElementById('btn-return-world').addEventListener('click', () => {
    returnToWorld();
  });

  document.getElementById('btn-next-level').addEventListener('click', () => {
    if (UI.modalMode === 'game-over') {
      startCurrentLevel();
      return;
    }
    goToNextLevel();
  });
}

function syncGameInputState() {
  if (levelManager.isComplete) {
    deactivateGameInput();
    UI.showLevelComplete(levelManager);
    return;
  }

  if (!game.canMove()) {
    deactivateGameInput();
    UI.showGameOver();
    return;
  }

  UI.hideLevelComplete();
  activateGameInput();
}

/** 进入游戏：初始化 UI、恢复存档、同步状态 */
function enterGame() {
  ensureGameUiReady();

  restoreFromSave();

  if (!saveData.board) {
    persistProgress();
  }

  ScreenFlow.show('game');
  refreshUI();
  syncGameInputState();
  DevTools.tryAutoLoad();
}

function markGameStarted() {
  saveData = SaveManager.markAsStarted(saveData);
  if (SaveManager.lastWriteError) {
    UI.showSaveToast(SaveManager.getWriteErrorMessage());
  }
}

let settingsControlsBound = false;

function bindSettingsControls() {
  if (settingsControlsBound) return;
  settingsControlsBound = true;

  document.getElementById('btn-settings-close')?.addEventListener('click', () => {
    UI.hideSettings();
  });

  document.getElementById('btn-clear-save')?.addEventListener('click', () => {
    UI.showClearConfirm();
  });

  document.getElementById('btn-clear-save-confirm')?.addEventListener('click', () => {
    confirmClearSave();
  });

  document.getElementById('btn-clear-save-cancel')?.addEventListener('click', () => {
    UI.hideClearConfirm();
  });
}

function openSettings() {
  bindSettingsControls();
  UI.showSettings();
}

function confirmClearSave() {
  const nextSave = SaveManager.clearAndReset();
  if (!nextSave) {
    UI.showSaveToast(SaveManager.getWriteErrorMessage());
    UI.hideClearConfirm();
    return;
  }

  saveData = nextSave;
  SaveManager.applyToLevelManager(saveData, levelManager);
  SaveManager.applyToGame(saveData, game);
  deactivateGameInput();
  UI.hideSettings();

  if (ScreenFlow.current === 'world') {
    ScreenFlow.renderWorld(saveData);
  }
}

function init() {
  ScreenFlow.init();
  bindSettingsControls();
  bindLaunchFlow({
    onEnterGame: enterGame,
    getSaveData: () => saveData,
    onMarkStarted: markGameStarted,
    onReplayChapter: replayChapter,
    onBackHome: backToHome,
    onShowWorld: showWorldPage,
    onOpenSettings: openSettings,
  });
  DevTools.init({
    game,
    levelManager,
    persistProgress,
    refreshUI,
    deactivateGameInput,
    UI,
  });

  const loadNotice = SaveManager.consumeLoadNotice();
  if (loadNotice) {
    UI.showSaveToast(loadNotice);
  }
}

init();
