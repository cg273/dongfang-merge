/**
 * 核心游戏逻辑：棋盘、移动、合成、生成
 */

const DIRECTIONS = {
  up: { row: -1, col: 0, axis: 'row', sign: -1 },
  down: { row: 1, col: 0, axis: 'row', sign: 1 },
  left: { row: 0, col: -1, axis: 'col', sign: -1 },
  right: { row: 0, col: 1, axis: 'col', sign: 1 },
};

class Game {
  constructor(config = GAME_CONFIG) {
    this.config = config;
    this.size = config.boardSize;
    this.board = this.createEmptyBoard();
    this.moveCount = 0;
    this.spiritEnergy = 0;
    this.synthesisCounts = {};
    this.reset();
  }

  createEmptyBoard() {
    return Array.from({ length: this.size }, () =>
      Array.from({ length: this.size }, () => null)
    );
  }

  reset() {
    this.board = this.createEmptyBoard();
    this.moveCount = 0;
    this.spiritEnergy = 0;
    this.synthesisCounts = {};

    for (let i = 0; i < this.config.initialTileCount; i++) {
      this.spawnTile();
    }
  }

  /** 恢复关卡内进度（步数、灵气值、合成统计），不改变移动/合成逻辑 */
  applySessionState(state) {
    this.moveCount = state.moveCount ?? 0;
    this.spiritEnergy = state.spiritEnergy ?? 0;
    this.synthesisCounts = { ...(state.synthesisCounts ?? {}) };
  }

  isValidBoard(board) {
    if (!Array.isArray(board) || board.length !== this.size) return false;
    return board.every((row) => Array.isArray(row) && row.length === this.size);
  }

  /** 导出当前关卡完整状态（含棋盘） */
  exportSession() {
    return {
      board: this.getBoard(),
      moveCount: this.moveCount,
      spiritEnergy: this.spiritEnergy,
      synthesisCounts: { ...this.synthesisCounts },
    };
  }

  /**
   * 从存档恢复关卡状态；有合法棋盘则完整还原，否则回退为 reset + 统计数据
   */
  restoreSession(state) {
    if (state.board && this.isValidBoard(state.board)) {
      this.board = state.board.map((row) =>
        row.map((tile) => this.cloneTile(tile))
      );
      this.applySessionState(state);
      return;
    }

    this.reset();
    this.applySessionState(state);
  }

  recordMerge(tile) {
    const key = getSynthesisKey(tile.category, tile.level);
    this.synthesisCounts[key] = (this.synthesisCounts[key] || 0) + 1;
    this.spiritEnergy += getSpiritEnergy(tile.category, tile.level);
  }

  /** 复制棋子对象，避免引用污染 */
  cloneTile(tile) {
    if (!tile) return null;
    return {
      category: tile.category,
      level: tile.level,
      id: tile.id,
      name: tile.name,
    };
  }

  getEmptyCells() {
    const cells = [];
    for (let row = 0; row < this.size; row++) {
      for (let col = 0; col < this.size; col++) {
        if (!this.board[row][col]) {
          cells.push({ row, col });
        }
      }
    }
    return cells;
  }

  spawnTile() {
    const empty = this.getEmptyCells();
    if (empty.length === 0) return false;

    const { row, col } = empty[Math.floor(Math.random() * empty.length)];
    const { category, level } = this.config.spawnRule;
    const info = getItemInfo(category, level);

    this.board[row][col] = {
      category: info.category,
      level: info.level,
      id: info.id,
      name: info.name,
    };

    return true;
  }

  /**
   * 对一行或一列执行 2048 式移动与合成
   * @param {Array|null>} line - 4 个格子的棋子数组
   * @returns {{ line: Array, changed: boolean, score: number }}
   */
  processLine(line) {
    const tiles = line.filter(Boolean).map((t) => this.cloneTile(t));
    const result = [];
    const merges = [];

    for (let i = 0; i < tiles.length; i++) {
      const current = tiles[i];
      const next = tiles[i + 1];

      if (next && current.category === next.category && current.level === next.level) {
        const synthesized = synthesize(current, next);
        if (synthesized) {
          result.push(synthesized);
          merges.push(this.cloneTile(synthesized));
          i++;
          continue;
        }
      }

      result.push(current);
    }

    while (result.length < this.size) {
      result.push(null);
    }

    const changed = line.some((tile, index) => {
      const before = tile ? `${tile.category}-${tile.level}` : 'empty';
      const after = result[index] ? `${result[index].category}-${result[index].level}` : 'empty';
      return before !== after;
    });

    return { line: result, changed, merges };
  }

  /**
   * 计算指定方向的移动结果，不修改当前棋盘
   * @returns {{ changed: boolean, board: Array, merges: Array }}
   */
  computeMove(direction) {
    const dir = DIRECTIONS[direction];
    if (!dir) return { changed: false, board: null, merges: [] };

    const newBoard = this.createEmptyBoard();
    let changed = false;
    const allMerges = [];

    if (dir.axis === 'row') {
      for (let col = 0; col < this.size; col++) {
        const line = [];
        for (let row = 0; row < this.size; row++) {
          const r = dir.sign === 1 ? this.size - 1 - row : row;
          line.push(this.board[r][col]);
        }

        const processed = this.processLine(line);
        if (processed.changed) changed = true;
        allMerges.push(...processed.merges);

        for (let row = 0; row < this.size; row++) {
          const r = dir.sign === 1 ? this.size - 1 - row : row;
          newBoard[r][col] = processed.line[row];
        }
      }
    } else {
      for (let row = 0; row < this.size; row++) {
        const line = [];
        for (let col = 0; col < this.size; col++) {
          const c = dir.sign === 1 ? this.size - 1 - col : col;
          line.push(this.board[row][c]);
        }

        const processed = this.processLine(line);
        if (processed.changed) changed = true;
        allMerges.push(...processed.merges);

        for (let col = 0; col < this.size; col++) {
          const c = dir.sign === 1 ? this.size - 1 - col : col;
          newBoard[row][c] = processed.line[col];
        }
      }
    }

    return { changed, board: newBoard, merges: allMerges };
  }

  /** 当前棋盘是否还有合法移动 */
  canMove() {
    return Object.keys(DIRECTIONS).some(
      (direction) => this.computeMove(direction).changed
    );
  }

  /**
   * 提取指定方向的行/列并处理，再写回棋盘
   */
  move(direction) {
    const result = this.computeMove(direction);
    if (!result.changed) return false;

    this.board = result.board;
    this.moveCount += 1;
    result.merges.forEach((tile) => this.recordMerge(tile));
    this.spawnTile();
    return true;
  }

  /** 当前棋盘上最高植物等级 */
  getHighestPlantLevel() {
    let highest = 0;
    let highestName = '—';

    for (let row = 0; row < this.size; row++) {
      for (let col = 0; col < this.size; col++) {
        const tile = this.board[row][col];
        if (tile && tile.category === 'plant' && tile.level > highest) {
          highest = tile.level;
          highestName = tile.name;
        }
      }
    }

    return { level: highest, name: highestName };
  }

  /** 获取当前棋盘快照（只读） */
  getBoard() {
    return this.board.map((row) => row.map((tile) => this.cloneTile(tile)));
  }
}
