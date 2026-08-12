/**
 * 开发测试工具（不影响正式玩法逻辑）
 *
 * 用法：
 * 1. URL 参数：index.html?dev=deadend → 进入游戏后自动加载死局棋盘
 * 2. 控制台：DevTools.loadDeadEndBoard()
 */

const DevTools = {
  hooks: null,

  init(hooks) {
    this.hooks = hooks;
    window.DevTools = this;

    console.info('[DevTools] 死局测试：DevTools.loadDeadEndBoard()');
    console.info('[DevTools] 或访问 index.html?dev=deadend 自动加载');
  },

  /**
   * 固定死局棋盘：满盘且相邻格子均无法合成
   * 使用 Lv4/Lv5 交替，确保无合法移动
   */
  getDeadEndBoard() {
    const tile = (level) => {
      const info = getItemInfo('plant', level);
      return {
        category: info.category,
        level: info.level,
        id: info.id,
        name: info.name,
      };
    };

    return [
      [tile(5), tile(4), tile(5), tile(4)],
      [tile(4), tile(5), tile(4), tile(5)],
      [tile(5), tile(4), tile(5), tile(4)],
      [tile(4), tile(5), tile(4), tile(5)],
    ];
  },

  /** 加载死局棋盘并触发死局提示 */
  loadDeadEndBoard() {
    if (!this.hooks) {
      console.warn('[DevTools] 尚未初始化');
      return;
    }

    const {
      game,
      levelManager,
      persistProgress,
      refreshUI,
      deactivateGameInput,
      UI,
    } = this.hooks;

    if (typeof ScreenFlow !== 'undefined' && ScreenFlow.current !== 'game') {
      console.warn('[DevTools] 请先进入游戏主界面');
      return;
    }

    levelManager.restartCurrent();
    levelManager.isComplete = false;

    game.board = this.getDeadEndBoard().map((row) =>
      row.map((tile) => game.cloneTile(tile))
    );

    persistProgress();
    refreshUI();

    if (!game.canMove()) {
      deactivateGameInput();
      UI.showGameOver();
      console.info('[DevTools] 死局棋盘已加载');
    } else {
      console.error('[DevTools] 棋盘仍有合法移动，请检查 getDeadEndBoard()');
    }
  },

  /** 进入游戏后，根据 URL 参数自动加载测试棋盘 */
  tryAutoLoad() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('dev') !== 'deadend') return;
    this.loadDeadEndBoard();
  },
};
