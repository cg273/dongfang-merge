/**
 * 关卡数据（独立于玩法逻辑，方便扩展章节与关卡）
 *
 * 目标类型：
 * - synthesize：合成指定 category + level 的棋子 count 次
 * - score：累计灵气值达到 target
 */

const LEVEL_DATA = {
  chapters: [
    {
      id: 'chapter-1',
      name: '初识灵植',
      introTitle: '荒院初醒',
      introText: '一座沉寂许久的小院，等待灵脉重新苏醒。',
      levels: [
        {
          id: '1-1',
          number: 1,
          title: '萌芽之始',
          goals: [
            { type: 'synthesize', category: 'plant', level: 2, count: 1 },
          ],
        },
        {
          id: '1-2',
          number: 2,
          title: '根草初成',
          goals: [
            { type: 'synthesize', category: 'plant', level: 3, count: 1 },
          ],
        },
        {
          id: '1-3',
          number: 3,
          title: '灵枝显现',
          goals: [
            { type: 'synthesize', category: 'plant', level: 4, count: 1 },
          ],
        },
        {
          id: '1-4',
          number: 4,
          title: '聚灵试炼',
          goals: [{ type: 'score', target: 500 }],
        },
        {
          id: '1-5',
          number: 5,
          title: '灵树大成',
          goals: [
            { type: 'synthesize', category: 'plant', level: 5, count: 1 },
          ],
        },
      ],
    },
    // 预留：chapter-2 ~ chapter-5，每章 5 关，共 25 关
  ],
};

/** 合成产出对应的灵气值 */
const SPIRIT_ENERGY_VALUES = {
  plant: {
    2: 20,
    3: 50,
    4: 150,
    5: 500,
  },
};

function getSpiritEnergy(category, level) {
  return SPIRIT_ENERGY_VALUES[category]?.[level] ?? 0;
}

function getSynthesisKey(category, level) {
  return `${category}-${level}`;
}

/** 将目标转为可读描述 */
function formatGoalDescription(goal) {
  if (goal.type === 'synthesize') {
    const info = getItemInfo(goal.category, goal.level);
    const name = info ? info.name : `Lv${goal.level}`;
    return `合成${name}×${goal.count}`;
  }
  if (goal.type === 'score') {
    return `获得灵气值 ${goal.target}`;
  }
  return '未知目标';
}

/** 获取关卡全部目标的描述文本 */
function getLevelGoalText(level) {
  return level.goals.map(formatGoalDescription).join('，');
}

/** 扁平化所有关卡，便于按索引推进 */
function getAllLevels() {
  const list = [];
  for (const chapter of LEVEL_DATA.chapters) {
    for (const level of chapter.levels) {
      list.push({ chapter, level });
    }
  }
  return list;
}

class LevelManager {
  constructor() {
    this.allLevels = getAllLevels();
    this.currentIndex = 0;
    this.completedLevelIds = [];
    this.isComplete = false;
    this.isAllComplete = false;
  }

  findIndexByIds(chapterId, levelId) {
    return this.allLevels.findIndex(
      (entry) => entry.chapter.id === chapterId && entry.level.id === levelId
    );
  }

  addCompletedLevel(levelId) {
    if (!this.completedLevelIds.includes(levelId)) {
      this.completedLevelIds.push(levelId);
    }
  }

  getCurrent() {
    return this.allLevels[this.currentIndex] ?? null;
  }

  getCurrentLevel() {
    return this.getCurrent()?.level ?? null;
  }

  getCurrentChapter() {
    return this.getCurrent()?.chapter ?? null;
  }

  /** 当前关卡显示名，如「第 1 关 · 萌芽之始」 */
  getLevelDisplayName() {
    const current = this.getCurrent();
    if (!current) return '—';
    return `第 ${current.level.number} 关 · ${current.level.title}`;
  }

  getGoalText() {
    const level = this.getCurrentLevel();
    if (!level) return '—';
    return getLevelGoalText(level);
  }

  /**
   * 计算单个目标的进度
   * @returns {{ current: number, target: number, label: string, done: boolean }}
   */
  getGoalProgress(goal, game) {
    if (goal.type === 'synthesize') {
      const key = getSynthesisKey(goal.category, goal.level);
      const current = game.synthesisCounts[key] ?? 0;
      const info = getItemInfo(goal.category, goal.level);
      const name = info ? info.name : `Lv${goal.level}`;
      return {
        current,
        target: goal.count,
        label: name,
        done: current >= goal.count,
      };
    }

    if (goal.type === 'score') {
      return {
        current: game.spiritEnergy,
        target: goal.target,
        label: '灵气值',
        done: game.spiritEnergy >= goal.target,
      };
    }

    return { current: 0, target: 1, label: '—', done: false };
  }

  /** 所有目标的进度列表 */
  getAllProgress(game) {
    const level = this.getCurrentLevel();
    if (!level) return [];
    return level.goals.map((goal) => ({
      goal,
      description: formatGoalDescription(goal),
      ...this.getGoalProgress(goal, game),
    }));
  }

  /** 合并为单行进度文案 */
  getProgressText(game) {
    const progress = this.getAllProgress(game);
    if (progress.length === 0) return '—';
    return progress
      .map((p) => `${p.label} ${p.current}/${p.target}`)
      .join('，');
  }

  checkGoalComplete(game) {
    if (this.isComplete || this.isAllComplete) return false;
    const level = this.getCurrentLevel();
    if (!level) return false;
    return level.goals.every((goal) => this.getGoalProgress(goal, game).done);
  }

  markComplete() {
    this.isComplete = true;
  }

  /** 进入下一关；返回是否成功 */
  advanceToNext() {
    if (this.currentIndex >= this.allLevels.length - 1) {
      this.isAllComplete = true;
      this.isComplete = false;
      return false;
    }

    this.currentIndex += 1;
    this.isComplete = false;
    return true;
  }

  /** 重玩当前关 */
  restartCurrent() {
    this.isComplete = false;
  }

  hasNextLevel() {
    return this.currentIndex < this.allLevels.length - 1;
  }
}
