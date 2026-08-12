/**
 * 启动流程：首页 → 世界界面 → 章节入口 → 游戏
 * 独立于关卡、合成、存档核心逻辑
 */

const ScreenFlow = {
  screens: {
    home: null,
    world: null,
    chapter: null,
    ending: null,
    game: null,
  },

  init() {
    this.screens.home = document.getElementById('screen-home');
    this.screens.world = document.getElementById('screen-world');
    this.screens.chapter = document.getElementById('screen-chapter');
    this.screens.ending = document.getElementById('screen-ending');
    this.screens.game = document.getElementById('screen-game');
    this.show('home');
  },

  show(name) {
    Object.entries(this.screens).forEach(([key, el]) => {
      if (!el) return;
      el.classList.toggle('is-active', key === name);
    });
    this.current = name;
  },

  /** 填充世界界面：第一章状态与入口按钮 */
  renderWorld(saveData) {
    const chapter = LEVEL_DATA.chapters[0];
    if (!chapter) return;

    const status = SaveManager.getChapter1Status(saveData);
    const statusLabels = {
      'not-started': '未开始',
      'in-progress': '进行中',
      completed: '已完成',
    };
    const buttonLabels = {
      'not-started': '进入第一章',
      'in-progress': '继续试炼',
      completed: '重温第一章',
    };

    const titleEl = document.getElementById('world-chapter-title');
    const statusEl = document.getElementById('world-chapter-status');
    const btnEl = document.getElementById('btn-enter-chapter-1');

    if (titleEl) {
      titleEl.textContent = chapter.name;
    }
    if (statusEl) {
      statusEl.textContent = statusLabels[status];
      statusEl.dataset.status = status;
    }
    if (btnEl) {
      btnEl.textContent = buttonLabels[status];
    }
  },

  /** 填充第一章介绍页内容 */
  renderChapterIntro(chapterIndex = 0) {
    const chapter = LEVEL_DATA.chapters[chapterIndex];
    if (!chapter) return;

    const titleEl = document.getElementById('chapter-intro-title');
    const textEl = document.getElementById('chapter-intro-text');

    if (titleEl) {
      titleEl.textContent = `第一章·${chapter.introTitle ?? chapter.name}`;
    }
    if (textEl) {
      textEl.textContent = chapter.introText ?? '';
    }
  },

  /** 填充第一章终局庆祝页内容 */
  renderEnding(saveData) {
    const chapter = LEVEL_DATA.chapters[0];
    if (!chapter) return;

    const titleEl = document.getElementById('ending-title');
    const messageEl = document.getElementById('ending-message');

    if (titleEl) {
      titleEl.textContent = `${chapter.name}·试炼完成`;
    }

    if (messageEl) {
      const highest = saveData?.highestSynthesis;
      const highestText =
        highest?.level > 0
          ? `历史最高合成：Lv${highest.level} ${highest.name}。`
          : '';
      messageEl.textContent = `恭喜完成第一章全部 5 关试炼。${highestText}灵脉已在你手中重新苏醒。`;
    }
  },

  /** 首页「进入世界」→ 世界界面 */
  enterFromHome(getSaveData) {
    ScreenFlow.renderWorld(getSaveData());
    ScreenFlow.show('world');
  },

  /**
   * 世界界面「进入第一章」分流：
   * - 未开始 → 章节介绍
   * - 进行中 → 续玩
   * - 已完成 → 重温第一章
   */
  enterChapter1(getSaveData, callbacks) {
    const save = getSaveData();
    const status = SaveManager.getChapter1Status(save);
    const { onEnterGame, onReplayChapter } = callbacks;

    if (status === 'completed') {
      onReplayChapter?.();
      return;
    }

    if (status === 'in-progress') {
      onEnterGame?.();
      return;
    }

    ScreenFlow.renderChapterIntro(0);
    ScreenFlow.show('chapter');
  },
};

function bindLaunchFlow(callbacks) {
  const {
    onEnterGame,
    getSaveData,
    onMarkStarted,
    onReplayChapter,
    onBackHome,
    onShowWorld,
    onOpenSettings,
  } = callbacks;

  document.getElementById('btn-enter-world')?.addEventListener('click', () => {
    ScreenFlow.enterFromHome(getSaveData);
  });

  document.getElementById('btn-enter-chapter-1')?.addEventListener('click', () => {
    ScreenFlow.enterChapter1(getSaveData, {
      onEnterGame,
      onReplayChapter,
    });
  });

  document.getElementById('btn-world-settings')?.addEventListener('click', () => {
    onOpenSettings?.();
  });

  document.getElementById('btn-world-back-home')?.addEventListener('click', () => {
    onBackHome?.();
  });

  document.getElementById('btn-start-trial')?.addEventListener('click', () => {
    onMarkStarted();
    ScreenFlow.show('game');
    onEnterGame();
  });

  document.getElementById('btn-ending-to-world')?.addEventListener('click', () => {
    onShowWorld?.();
  });

  document.getElementById('btn-ending-back-home')?.addEventListener('click', () => {
    onBackHome?.();
  });
}
