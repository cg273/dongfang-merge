/**
 * 本地存档（localStorage）
 * 负责读写进度，不介入关卡、合成、移动逻辑
 */

const SAVE_STORAGE_KEY = 'dongfang-merge-save';
const SAVE_VERSION = 1;

/**
 * 版本迁移表（预留）
 * 键为目标 version，值为从上一版迁移到此版的函数
 */
const SAVE_MIGRATIONS = {
  // 2: migrateV1ToV2,
};

function getDefaultChapterAndLevel() {
  const chapter = LEVEL_DATA.chapters[0];
  const level = chapter?.levels[0];
  return { chapter, level };
}

/** 创建默认存档（首次进入游戏） */
function createDefaultSave() {
  const { chapter, level } = getDefaultChapterAndLevel();

  return {
    version: SAVE_VERSION,
    chapterId: chapter?.id ?? '',
    levelId: level?.id ?? '',
    completedLevelIds: [],
    moveCount: 0,
    spiritEnergy: 0,
    synthesisCounts: {},
    highestSynthesis: {
      category: 'plant',
      level: 0,
      name: '—',
    },
    isAllComplete: false,
    isLevelComplete: false,
    hasStarted: false,
  };
}

/** 棋盘上是否有棋子 */
function hasTilesOnBoard(board) {
  if (!Array.isArray(board)) return false;
  return board.some((row) => Array.isArray(row) && row.some((tile) => tile !== null));
}

/** 是否已有游戏进度（用于启动流程判断） */
function hasGameProgress(saveData) {
  if (!saveData) return false;
  if (saveData.hasStarted) return true;
  if (saveData.completedLevelIds?.length > 0) return true;
  if (saveData.moveCount > 0) return true;
  if (saveData.spiritEnergy > 0) return true;
  if (hasTilesOnBoard(saveData.board)) return true;
  if (Object.values(saveData.synthesisCounts || {}).some((count) => count > 0)) {
    return true;
  }
  if (saveData.isLevelComplete || saveData.isAllComplete) return true;

  const { level } = getDefaultChapterAndLevel();
  if (level && saveData.levelId && saveData.levelId !== level.id) {
    return true;
  }

  return false;
}

/** 检查存档必要字段（不校验 version 是否等于当前版本） */
function isValidSaveStructure(data) {
  if (!data || typeof data !== 'object') return false;
  if (!data.chapterId || !data.levelId) return false;
  if (!Array.isArray(data.completedLevelIds)) return false;
  return true;
}

/** 补全可选字段缺省值，不改变已有合法数据 */
function normalizeSave(data) {
  const normalized = { ...data };
  normalized.version =
    typeof normalized.version === 'number' ? normalized.version : 1;
  normalized.completedLevelIds = [...(normalized.completedLevelIds ?? [])];
  normalized.moveCount = normalized.moveCount ?? 0;
  normalized.spiritEnergy = normalized.spiritEnergy ?? 0;
  normalized.synthesisCounts = { ...(normalized.synthesisCounts ?? {}) };
  normalized.isAllComplete = Boolean(normalized.isAllComplete);
  normalized.isLevelComplete = Boolean(normalized.isLevelComplete);
  normalized.hasStarted = Boolean(normalized.hasStarted);

  if (!normalized.highestSynthesis) {
    normalized.highestSynthesis = {
      category: 'plant',
      level: 0,
      name: '—',
    };
  }

  return normalized;
}

/** 将旧版存档逐步迁移到 SAVE_VERSION */
function migrateSave(data) {
  let current = normalizeSave(data);

  while (current.version < SAVE_VERSION) {
    const nextVersion = current.version + 1;
    const migrator = SAVE_MIGRATIONS[nextVersion];
    if (!migrator) break;
    current = migrator(current);
    current.version = nextVersion;
  }

  if (current.version < SAVE_VERSION) {
    current.version = SAVE_VERSION;
  }

  return normalizeSave(current);
}

/** 从合成统计中推算已达成的最高等级 */
function getHighestFromSynthesisCounts(synthesisCounts) {
  let highest = 0;
  let name = '—';
  let category = 'plant';

  for (const [key, count] of Object.entries(synthesisCounts || {})) {
    if (count <= 0) continue;
    const [cat, levelStr] = key.split('-');
    const level = Number(levelStr);
    if (level > highest) {
      const info = getItemInfo(cat, level);
      highest = level;
      name = info?.name ?? name;
      category = cat;
    }
  }

  return { category, level: highest, name };
}

/** 合并棋盘与合成记录，得到最高合成等级 */
function computeHighestSynthesis(game, previousHighest) {
  let highest = previousHighest?.level ?? 0;
  let name = previousHighest?.name ?? '—';
  let category = previousHighest?.category ?? 'plant';

  const boardHighest = game.getHighestPlantLevel();
  if (boardHighest.level > highest) {
    highest = boardHighest.level;
    name = boardHighest.name;
    category = 'plant';
  }

  const synthHighest = getHighestFromSynthesisCounts(game.synthesisCounts);
  if (synthHighest.level > highest) {
    highest = synthHighest.level;
    name = synthHighest.name;
    category = synthHighest.category;
  }

  return { category, level: highest, name };
}

const SaveManager = {
  /** 只读模式：检测到比当前程序更新的存档，禁止写入以免覆盖 */
  isReadOnly: false,
  lastWriteError: null,
  pendingLoadNotice: null,

  /** 读取存档；不存在或无效时创建并写入默认存档 */
  loadOrCreate() {
    this.isReadOnly = false;
    this.lastWriteError = null;
    this.pendingLoadNotice = null;

    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw);

        if (isValidSaveStructure(data)) {
          const normalized = normalizeSave(data);

          if (normalized.version > SAVE_VERSION) {
            this.isReadOnly = true;
            this.lastWriteError = 'newer-save';
            this.pendingLoadNotice =
              '发现更新的修炼记录，当前无法写入进度，请更新游戏后再继续';
            return normalized;
          }

          if (normalized.version < SAVE_VERSION) {
            const migrated = migrateSave(data);
            this.write(migrated);
            return migrated;
          }

          return normalized;
        }
      }
    } catch {
      this.pendingLoadNotice = '先前的记录已损坏，已为你重新开始';
    }

    const defaultSave = createDefaultSave();
    this.write(defaultSave);
    return defaultSave;
  },

  write(saveData) {
    if (this.isReadOnly) {
      this.lastWriteError = 'newer-save';
      return false;
    }

    try {
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(saveData));
      this.lastWriteError = null;
      return true;
    } catch (err) {
      this.lastWriteError =
        err?.name === 'QuotaExceededError' ? 'quota' : 'unknown';
      return false;
    }
  },

  getWriteErrorMessage() {
    if (this.lastWriteError === 'newer-save') {
      return '发现更新的修炼记录，当前无法写入进度，请更新游戏后再继续';
    }
    if (this.lastWriteError === 'quota') {
      return '小院记录已满，本次进度可能没能记下';
    }
    if (this.lastWriteError === 'unknown') {
      return '进度没能保存下来，请确认浏览器允许保存本地记录';
    }
    return '进度没能保存下来';
  },

  consumeLoadNotice() {
    const notice = this.pendingLoadNotice;
    this.pendingLoadNotice = null;
    return notice;
  },

  /** 从当前游戏状态构建存档对象 */
  buildFromState(game, levelManager, existingSave) {
    const current = levelManager.getCurrent();
    const chapterId = current?.chapter.id ?? existingSave.chapterId;
    const levelId = current?.level.id ?? existingSave.levelId;

    return {
      version: SAVE_VERSION,
      chapterId,
      levelId,
      completedLevelIds: [...levelManager.completedLevelIds],
      moveCount: game.moveCount,
      spiritEnergy: game.spiritEnergy,
      synthesisCounts: { ...game.synthesisCounts },
      board: game.getBoard(),
      highestSynthesis: computeHighestSynthesis(
        game,
        existingSave?.highestSynthesis
      ),
      isAllComplete: levelManager.isAllComplete,
      isLevelComplete: levelManager.isComplete,
      hasStarted: Boolean(existingSave?.hasStarted),
    };
  },

  hasGameProgress,

  /** 第一章进度状态：未开始 / 进行中 / 已完成 */
  getChapter1Status(saveData) {
    if (!saveData) return 'not-started';
    if (saveData.isAllComplete) return 'completed';
    if (this.hasGameProgress(saveData)) return 'in-progress';
    return 'not-started';
  },

  /** 清除存档并恢复为默认进度（不改变存档结构） */
  clearAndReset() {
    if (this.isReadOnly) {
      this.lastWriteError = 'newer-save';
      return null;
    }

    const defaultSave = createDefaultSave();
    if (!this.write(defaultSave)) {
      return null;
    }
    return defaultSave;
  },

  /** 标记玩家已开始游戏（通过章节介绍进入试炼） */
  markAsStarted(saveData) {
    saveData.hasStarted = true;
    this.write(saveData);
    return saveData;
  },

  /** 将存档应用到关卡管理器 */
  applyToLevelManager(saveData, levelManager) {
    const index = levelManager.findIndexByIds(
      saveData.chapterId,
      saveData.levelId
    );

    levelManager.currentIndex = index >= 0 ? index : 0;
    levelManager.completedLevelIds = [...saveData.completedLevelIds];
    levelManager.isAllComplete = Boolean(saveData.isAllComplete);
    levelManager.isComplete = Boolean(saveData.isLevelComplete);
  },

  /** 将存档中的关卡内进度应用到游戏 */
  applyToGame(saveData, game) {
    game.restoreSession({
      board: saveData.board,
      moveCount: saveData.moveCount ?? 0,
      spiritEnergy: saveData.spiritEnergy ?? 0,
      synthesisCounts: saveData.synthesisCounts ?? {},
    });
  },

  /** UI 展示用：棋盘与历史最高中的较大值 */
  getDisplayHighest(game, saveData) {
    const saved = saveData?.highestSynthesis ?? { level: 0, name: '—' };
    const board = game.getHighestPlantLevel();
    const session = getHighestFromSynthesisCounts(game.synthesisCounts);

    let level = Math.max(saved.level, board.level, session.level);
    let name = saved.name;

    if (board.level >= level) name = board.name;
    else if (session.level >= level) name = session.name;
    else if (saved.level >= level) name = saved.name;

    return { level, name };
  },
};
