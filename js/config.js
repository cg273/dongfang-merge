/**
 * 游戏配置与合成规则
 * 新增植物、矿石、灵宠时，在此扩展 categories 与 synthesisRules
 */

const GAME_CONFIG = {
  boardSize: 4,
  /** 开局随机空格数量 */
  initialTileCount: 2,
  /** 每次有效移动后生成的棋子 */
  spawnRule: {
    category: 'plant',
    level: 1,
  },
};

/**
 * 棋子类别定义
 * 每个类别包含等级表，level 从 1 开始递增
 */
const ITEM_CATEGORIES = {
  plant: {
    id: 'plant',
    displayName: '植物',
    levels: {
      1: { id: 'lingzhong', name: '灵种' },
      2: { id: 'lingya', name: '灵芽' },
      3: { id: 'gencao', name: '根草' },
      4: { id: 'lingzhi', name: '灵枝' },
      5: { id: 'lingshu', name: '灵树' },
    },
    maxLevel: 5,
  },
  // 预留：矿石 ore、灵宠 pet 等
};

/**
 * 合成规则：两个相同输入合成一个输出
 * 规则独立于移动逻辑，按 category + level 匹配
 */
const SYNTHESIS_RULES = [
  {
    id: 'plant-1-merge',
    category: 'plant',
    inputLevel: 1,
    outputLevel: 2,
  },
  {
    id: 'plant-2-merge',
    category: 'plant',
    inputLevel: 2,
    outputLevel: 3,
  },
  {
    id: 'plant-3-merge',
    category: 'plant',
    inputLevel: 3,
    outputLevel: 4,
  },
  {
    id: 'plant-4-merge',
    category: 'plant',
    inputLevel: 4,
    outputLevel: 5,
  },
];

/**
 * 根据类别与等级获取棋子信息
 */
function getItemInfo(category, level) {
  const cat = ITEM_CATEGORIES[category];
  if (!cat || !cat.levels[level]) return null;
  return {
    category,
    level,
    ...cat.levels[level],
  };
}

/**
 * 查找合成规则：两个相同棋子能否合成
 */
function findSynthesisRule(category, level) {
  return SYNTHESIS_RULES.find(
    (rule) => rule.category === category && rule.inputLevel === level
  );
}

/**
 * 执行合成，返回输出棋子；无法合成则返回 null
 */
function synthesize(tileA, tileB) {
  if (!tileA || !tileB) return null;
  if (tileA.category !== tileB.category || tileA.level !== tileB.level) {
    return null;
  }

  const rule = findSynthesisRule(tileA.category, tileA.level);
  if (!rule) return null;

  const output = getItemInfo(rule.category, rule.outputLevel);
  if (!output) return null;

  return {
    category: output.category,
    level: output.level,
    id: output.id,
    name: output.name,
  };
}

/**
 * 获取某类别的最高等级名称（用于统计展示）
 */
function getCategoryMaxLevelName(category) {
  const cat = ITEM_CATEGORIES[category];
  if (!cat) return '—';
  return cat.levels[cat.maxLevel]?.name ?? '—';
}
