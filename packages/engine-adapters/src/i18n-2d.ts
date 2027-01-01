/**
 * 2D 游戏内固定标签英文化（A2 / M3）。
 *
 * 设计：不改 engines/2d 的 123 个运行时 bundle（独立仓库、历史 dirty 保留），
 * 而是在 root 仓的 2D 适配器拼装运行时前注入一段自包含脚本。脚本只在英文模式激活：
 *  - 翻译 DOM 文本节点与 aria-label / title / placeholder / alt（MutationObserver 持续覆盖动态内容）
 *  - 翻译 Canvas 2D 的 fillText / strokeText / measureText（覆盖 Canvas HUD 与 Canvas 内文字）
 *  - 词典覆盖共享固定标签（工具栏 / 统计标签 / 按钮 / 弹窗动作 / 状态标题 / 常见模式与计数），
 *    规则覆盖带数字的动态标签；各模板独有的玩法提示、题库、剧情、成语与汉字学习内容属于游戏内容，
 *    不做逐字机翻，保持中文原文（与 docs/06 A2“2D 游戏内固定标签词典”的口径一致）。
 */

export const EN_2D_DICT: Record<string, string> = {
  // —— 顶栏 / 无障碍 / PWA / 离线 ——
  '背景音乐：点击静音': 'Background music: click to mute',
  '播放背景音乐': 'Play background music',
  '关闭音效': 'Mute sound',
  '开启音效': 'Unmute sound',
  '切换皮肤': 'Switch theme',
  '进入全屏': 'Enter fullscreen',
  '退出全屏': 'Exit fullscreen',
  '重新开始': 'Restart',
  '游戏启动失败：': 'Failed to start game: ',
  '安装到桌面 · 离线可玩': 'Install to home screen · Play offline',
  '安装到桌面：点「分享」→「添加到主屏幕」': 'Install to home screen: tap Share → Add to Home Screen',
  '离线模式 · 已缓存内容仍可游玩': 'Offline mode · Cached content remains playable',
  '有新版本，点击更新': 'New version — click to update',
  '对局信息': 'Match info',
  '答题信息': 'Quiz info',
  '选项': 'Options',
  '答案选项': 'Answer options',
  '当前题目': 'Current question',
  '方向键': 'Arrow keys',
  '手牌': 'Hand',
  '本局星级': 'Round stars',
  '当前订单': 'Current order',

  // —— 统计标签 ——
  '得分': 'Score',
  '分数': 'Score',
  '最高': 'Best',
  '最高分': 'Best',
  '最佳': 'Best',
  '本局得分': 'Score',
  '最佳得分': 'Best Score',
  '最高得分': 'High Score',
  '本轮得分': 'Round Score',
  '本次得分': 'Round Score',
  '当前得分': 'Score',
  '你的得分': 'Your Score',
  '总分': 'Total Score',
  '本局分数': 'Score',
  '最佳成绩': 'Best Score',
  '最高纪录': 'Best Record',
  '历史最佳': 'Personal Best',
  '最佳纪录': 'Best',
  '最高连击': 'Best Combo',
  '最佳连击': 'Best Combo',
  '完美连击': 'Perfect Combo',
  '连击': 'Combo',
  '连对': 'Streak',
  '最佳连对': 'Best Streak',
  '连中': 'Streak',
  '连消': 'Chain',
  '连拍': 'Combo',
  '连跳': 'Combo Jumps',
  '步数': 'Moves',
  '本局步数': 'Moves',
  '本关步数': 'Level Moves',
  '最佳步数': 'Best Moves',
  '最少步数': 'Min Moves',
  '剩余步数': 'Moves Left',
  '参考步数': 'Par Moves',
  '步数上限': 'Move Limit',
  '时间': 'Time',
  '用时': 'Time',
  '最佳用时': 'Best Time',
  '本局用时': 'Round Time',
  '本次用时': 'Round Time',
  '最快用时': 'Best Time',
  '剩余时间': 'Time Left',
  '剩余秒': 'Time Left',
  '倒计时': 'Countdown',
  '最快': 'Fastest',
  '剩余': 'Left',
  '剩余次数': 'Tries Left',
  '剩余套数': 'Sets Left',
  '剩余棋子': 'Pieces Left',
  '剩余镖': 'Darts Left',
  '剩余竿': 'Casts Left',
  '剩余桥数': 'Bridges Left',
  '剩余雷数': 'Mines Left',
  '最高关卡': 'Highest Level',
  '最高轮数': 'Best Round',
  '最高阶': 'Top Tier',
  '最高长度': 'Best Length',
  '最大合成': 'Largest Merge',
  '长度': 'Length',
  '生命': 'Lives',
  '爱心': 'Hearts',
  '血量': 'HP',
  '生命值': 'HP',
  '护盾': 'Shield',
  '能量': 'Energy',
  '攻击': 'Attack',
  '防御': 'Defense',
  '金币': 'Coins',
  '经验': 'XP',
  '等级': 'Level',
  '关卡': 'Level',
  '楼层': 'Floor',
  '层数': 'Floor',
  '波次': 'Wave',
  '回合': 'Turn',
  '距离': 'Distance',
  '里程': 'Distance',
  '最佳里程': 'Best Distance',
  '速度': 'Speed',
  '进度': 'Progress',
  '准确率': 'Accuracy',
  '命中率': 'Accuracy',
  '答对': 'Correct',
  '答错': 'Wrong',
  '失误': 'Mistakes',
  '错误': 'Errors',
  '提示': 'Hint',
  '提示一步': 'Hint',
  '目标': 'Goal',
  '目标分数': 'Target',
  '胜场': 'Wins',
  '负场': 'Losses',
  '胜局': 'Wins',
  '冠军次数': 'Titles',
  '得分倍率': 'Score Multiplier',
  '弹药': 'Ammo',
  '墨量': 'Ink',
  '油量': 'Fuel',
  '氮气': 'Nitro',
  '发射': 'Fire',
  '出餐': 'Served',
  '摊位收益': 'Stall Income',
  '每秒产出': 'Per Second',
  '每秒': '/sec',
  '永久加成': 'Permanent Bonus',
  '现有星级': 'Current Stars',
  '获得星级': 'Stars Earned',
  '转生星级': 'Prestige Stars',
  '收获': 'Harvest',
  '已找到': 'Found',
  '已猜': 'Guesses',
  '已收': 'Collected',
  '已读结局': 'Endings Read',
  '已配对': 'Matched',
  '已解': 'Solved',
  '已放置': 'Placed',
  '已连': 'Connected',
  '已选': 'Selected',
  '已开': 'Opened',
  '已抓': 'Grabbed',
  '已叫': 'Called',
  '已找': 'Found',
  '图案': 'Pattern',
  '线索': 'Clues',
  '章节': 'Chapter',
  '结局': 'Ending',
  '洞察': 'Insight',
  '勇气': 'Courage',
  '温度': 'Temperature',
  '节奏': 'Rhythm',
  '模式': 'Mode',
  '难度': 'Difficulty',
  '赛道': 'Track',
  '座驾': 'Ride',
  '曲目': 'Track',
  '当前': 'Now',
  '下一个': 'Next',
  '下一颗': 'Next',
  '下一件': 'Next',
  '下一幅': 'Next',
  '下一局': 'Next Round',
  '下一间': 'Next Room',
  '下一首': 'Next Track',
  '今日最佳': "Today's Best",
  '今日成绩': "Today's Score",
  '连续': 'Streak',
  '对手': 'Opponent',
  '你': 'You',
  '玩家 1': 'Player 1',
  '玩家 2': 'Player 2',
  '本局杆数': 'Round Strokes',
  '最佳杆数': 'Best Strokes',
  '杆数': 'Strokes',
  '本局词语': 'Round Words',
  '候选字库': 'Word Bank',

  // —— 按钮 / 动作 ——
  '再来一局': 'Play Again',
  '再来一局？': 'Play again?',
  '再来一次': 'Play Again',
  '再玩一次': 'Play Again',
  '再试一次': 'Try Again',
  '再飞一次': 'Fly Again',
  '再骑一次': 'Ride Again',
  '再开一班': 'Next Shift',
  '再战一局': 'Rematch',
  '再认一局': 'Play Again',
  '再配一局': 'Play Again',
  '再拼一次': 'Play Again',
  '再搭一套': 'Style Again',
  '再插一束': 'Arrange Again',
  '再收一次': 'Collect Again',
  '再修一间': 'Repair Again',
  '再下一锅': 'Cook Again',
  '再擦一幅': 'Clean Again',
  '再涂一张': 'Color Again',
  '再叠一座': 'Stack Again',
  '再滑一次': 'Slide Again',
  '再翻一次': 'Flip Again',
  '再养一只': 'Raise Another',
  '再抓一局': 'Play Again',
  '再记一遍': 'Remember Again',
  '再读一遍': 'Read Again',
  '再来八竿': 'Eight More Casts',
  '再来一遍': 'Play Again',
  '再来一张': 'One More Sheet',
  '重开': 'Restart',
  '重来': 'Retry',
  '重开本局': 'Restart Round',
  '重玩本关': 'Replay Level',
  '从头开始': 'Start Over',
  '从头读': 'Read Again',
  '继续': 'Continue',
  '继续经营': 'Keep Going',
  '继续游戏': 'Resume',
  '继续挑战': 'Continue',
  '开始': 'Start',
  '开始游戏': 'Start Game',
  '开始挑战': 'Start Challenge',
  '开始作战': 'Start Battle',
  '开始答题': 'Start Quiz',
  '暂停': 'Pause',
  '已暂停': 'Paused',
  '确定': 'OK',
  '确认': 'Confirm',
  '取消': 'Cancel',
  '提交': 'Submit',
  '重置': 'Reset',
  '清空': 'Clear',
  '清除': 'Clear',
  '撤销': 'Undo',
  '撤销一步': 'Undo Move',
  '悔棋': 'Undo',
  '悔一步': 'Undo Move',
  '重排': 'Shuffle',
  '擦除': 'Erase',
  '标记': 'Flag',
  '标旗': 'Flag',
  '笔记': 'Notes',
  '跳过': 'Skip',
  '跳过本句': 'Skip Sentence',
  '翻看答案': 'Show Answer',
  '不认识': "Don't Know",
  '认识': 'Know',
  '模糊': 'Vague',
  '熟悉': 'Familiar',
  '答案': 'Answer',
  '提示本词': 'Hint',
  '发牌': 'Deal',
  '一键收牌': 'Auto-Finish',
  '换一题': 'New Question',
  '换阵': 'Rearrange',
  '开火': 'Fire',
  '掷骰子': 'Roll Dice',
  '翻转': 'Flip',
  '消行': 'Clear Lines',
  '暂存': 'Hold',
  '落下方块': 'Drop',
  '插旗': 'Flag',
  '开始第 1 波': 'Start Wave 1',
  '提交拼写': 'Submit Spelling',
  '播放发音': 'Play Pronunciation',

  // —— 模式 / 描述词 ——
  '标准': 'Standard',
  '简单': 'Easy',
  '困难': 'Hard',
  '噩梦': 'Nightmare',
  '初级': 'Beginner',
  '中级': 'Intermediate',
  '高级': 'Advanced',
  '普通': 'Normal',
  '入门': 'Beginner',
  '进阶': 'Advanced',
  '高手': 'Expert',
  '休闲': 'Casual',
  '经典': 'Classic',
  '经典模式': 'Classic Mode',
  '挑战模式': 'Challenge Mode',
  '无限模式': 'Endless Mode',
  '每日': 'Daily',
  '每日一题': 'Daily Puzzle',
  '每日挑战': 'Daily Challenge',
  '随机': 'Random',
  '自定义': 'Custom',
  '不限时': 'Untimed',
  '开启': 'On',
  '关闭': 'Off',
  '开': 'On',
  '关': 'Off',
  '道具开启': 'Power-ups On',
  '道具关闭': 'Power-ups Off',
  '黑棋': 'Black',
  '白棋': 'White',
  '黑子': 'Black',
  '白子': 'White',
  '你执': 'You play',
  '主': 'Main',
  '横': 'Across',
  '竖': 'Down',
  '上区': 'Upper Section',
  '合计': 'Total',
  '奖励': 'Bonus',
  '上区奖励': 'Upper Bonus',
  '三条': 'Three of a Kind',
  '四条': 'Four of a Kind',
  '葫芦': 'Full House',
  '小顺': 'Small Straight',
  '大顺': 'Large Straight',
  '快艇': 'Yahtzee',
  '一点': 'One',
  '二点': 'Two',
  '三点': 'Three',
  '四点': 'Four',
  '五点': 'Five',
  '六点': 'Six',
  '标准杆': 'Par',
  '洞杯': 'In the Hole',
  '最近一镖': 'Last Dart',
  '命中': 'Hit',
  '进球': 'Goal',
  '机会': 'Chance',
  '待凑齐': 'To Collect',
  '已完成': 'Completed',
  '最高难度': 'Highest Difficulty',
  '完成轮数': 'Rounds Completed',
  '音序长度': 'Sequence Length',

  // —— 状态 / 弹窗标题与常见文案 ——
  '时间到！': "Time's up!",
  '过关！': 'Level Clear!',
  '过关成功！': 'Level Clear!',
  '闯关完成！': 'Challenge Complete!',
  '解出来了！': 'Solved!',
  '接通了！': 'Connected!',
  '分好啦！': 'Sorted!',
  '全部消除！': 'All Clear!',
  '全部连通！': 'All Connected!',
  '全部配对成功！': 'All Matched!',
  '目标达成！': 'Goal Reached!',
  '通关啦！': 'You Win!',
  '你赢了！': 'You Win!',
  '游戏结束': 'Game Over',
  '冒险结束': 'Adventure Over',
  '本局结束': 'Round Over',
  '对战结束': 'Match Over',
  '挑战结束': 'Challenge Over',
  '演出结束': 'Show Over',
  '答完啦！': 'All Done!',
  '猜中了！': 'Correct!',
  '答对了！': 'Correct!',
  '答错啦！': 'Incorrect!',
  '干得漂亮。': 'Nicely done.',
  '这一局填得漂亮。': 'Well played.',
  '这一局填得怎么样？': 'How did this puzzle go?',
  '记忆力不错。': 'Great memory.',
  '手起刀落，一副好牌。': 'Sharp work — nice hand.',
  '五子连珠，漂亮。': 'Five in a row — nicely done.',
  '箱子都归位了。': 'Every box is in place.',
  '所有颜色都回到了自己的试管。': 'Every color is back in its tube.',
  '水流到了终点。': 'Water reached the goal.',
  '四色基础牌堆全部集齐。': 'All four suits are complete.',
  '棋盘已经填满，没有能合并的方块了。': 'The board is full and no tiles can merge.',
  '无处可走了': 'No Moves Left',
  '没有可合并的方块了': 'No Moves Left',
  '棋盘已经走满，换一局再来。': 'Board full — try another round.',
  '撞到啦！': 'Crashed!',
  '撞到障碍啦': 'Crashed!',
  '泡泡触底啦': 'Bubbles reached the bottom',
  '罐子满啦': 'Jar Full',
  '球用完啦': 'Out of Balls',
  '战机坠毁': 'Ship Down',
  '没站稳！': 'Lost Balance!',
  '叠歪啦！': 'Stack Toppled!',
  '塔倒了！': 'Tower Fell!',
  '迫降了！': 'Crashed!',
  '撞墙了！': 'Hit the Wall!',
  '曲终！': 'Track Ended!',
  '打烊啦！': 'Closing Time!',
  '这一局敲得怎么样？': 'How did this round go?',
  '这次飞过了几道缝？': 'How many gaps did you clear?',
  '这次击落了几架敌机？': 'How many enemies did you shoot down?',
  '这一局吃得不错，再来一条？': 'Nice run — go again?',
  '看看这一轮答对了几道。': 'See how many you got right.',
  '看看这局答对了几道。': 'See how many you got right.',
  '水果堆过警戒线了，再来一局？': 'The fruit stack crossed the line — try again?',
  '三块都放不下啦，再来一局。': 'No room for any of the three pieces — try again.',
  // —— 固定彩蛋/模式文案（共享） ——
  '点击或按空格发球': 'Click or press Space to serve',
  '下一关': 'Next Level',
  '上一关': 'Previous Level',
  '下一题': 'Next Question',
  '上一题': 'Previous Question',
  '退格': 'Backspace',
  '订单': 'Order',
  '题目': 'Question',
  '选择答案后继续': 'Choose an answer to continue',
  '结束回合': 'End Turn',
  '连线': 'Connect',
  '星星': 'Stars',
  '提示 · 本题 −25%': 'Hint · −25% this question',
  '铅笔': 'Pencil',
  '手数': 'Moves',
  '当前资源': 'Resources',
  '转生成功！': 'Prestige Complete!',
  '用了几次': 'Guesses Used',
  '上限': 'Limit',
  '出口': 'Exit',
  '防线结果': 'Defense Result',
  '打击': 'Strike',
  '重击': 'Heavy Blow',
  '全部找齐！': 'All Found!',
  '拿下比赛！': 'Match Won!',
  '扫雷成功！': 'Minesweeper Cleared!',
  '点一下起飞': 'Tap to Take Off',
  '没有位置了': 'No Space Left',
  '轮到你落子': 'Your Turn',
  '图案完成！': 'Pattern Complete!',
  '主块出关！': 'Main Block Out!',
  '目标清空！': 'Target Cleared!',
  '故事结局': 'Story Ending',
  '对话轮次': 'Dialogue Turns',
  '案子结了': 'Case Closed',
  '重新调查': 'Investigate Again',
  '全部找到了': 'All Found',
  '换一张再来': 'New Sheet',
  '舰队胜利！': 'Fleet Victorious!',
  '抵达出口！': 'Exit Reached!',
  '换一座迷宫': 'New Maze',
  '必胜提示': 'Winning Hint',
  '一子定局！': 'Decisive Move!',
  '黑棋获胜！': 'Black Wins!',
  '一笔画成！': 'One-Line Drawing Complete!',
  '堆叠见顶！': 'Stack Topped Out!',
  '清场成功！': 'Board Cleared!',
  '达标过关！': 'Target Reached!',
  '清台成功！': 'Table Cleared!',
  '完成球场！': 'Course Complete!',
  '全部罚完！': 'All Shots Taken!',
  '三镖投完！': 'Three Darts Thrown!',
  '石子用完了！': 'Out of Stones!',
  '八竿收工！': 'All Casts Done!',
  '画作完成！': 'Artwork Complete!',
  '整张捏完啦！': 'Pottery Complete!',
  '平稳落地！': 'Smooth Landing!',
  '全部出锅！': 'All Dishes Served!',
  '全部修好！': 'All Repaired!',
  '方阵满了！': 'Grid Full!',
  '拼盘结束！': 'Platter Complete!',
  '拼图完成！': 'Puzzle Complete!',
  '速算完成！': 'Speed Math Complete!',
  '五题全解！': 'All Five Solved!',
  '记忆完成！': 'Memory Round Complete!',
  '练习完成！': 'Practice Complete!',
  '接龙完成！': 'Word Chain Complete!',
  '填字完成！': 'Crossword Complete!',
  '到达终点！': 'Finish Reached!',
  '长大啦！': 'Grown Up!',
  '全部答完啦！': 'All Answered!',
  '完整跳完啦！': 'Full Routine Complete!',
  '落爪！': 'Claw Drop!',
  '弹珠结束！': 'Marbles Over!',
  '极速抵达！': 'Speedy Finish!',
  '拆得漂亮！': 'Nicely Dismantled!',
  '本次骑行结束': 'Ride Complete',
  '守住了！': 'Defended!',
  '通关成功！': 'Stage Cleared!',
  '逃出这间房！': 'Room Escaped!',
  '脑洞全开！': 'Brainstorm Complete!',
  '全部认对啦！': 'All Recognized!',
  '向左移动': 'Move left',
  '向右移动': 'Move right',
  '向上移动': 'Move up',
  '向下移动': 'Move down',
  '向左': 'Left',
  '向右': 'Right',
  '向上': 'Up',
  '向下': 'Down',
  '左移': 'Move left',
  '右移': 'Move right',
  '数字键盘': 'Numeric keypad',
  '数字合并棋盘': 'Number Merge board',
  '打地鼠棋盘': 'Whack-a-Mole board',
  '扫雷棋盘': 'Minesweeper board',
  '贪吃蛇棋盘': 'Snake board',
  '合成棋盘': 'Merge board',
  '试管区域': 'Test tube area',
  '剩余爱心': 'Hearts left',
  '四个选项': 'Four options',
  '操作': 'Controls',
  '游戏区': 'Game area',
  '空格': 'Space',
  '暂停游戏': 'Pause game',
  '重新开始游戏': 'Restart game',
};

/** 带数字的动态标签：替换为英文后仍保留数字。 */
export const EN_2D_RULES: Array<[string, string, string]> = [
  ['^第 (\\d+) 行第 (\\d+) 列[，,](?:空位?|空格)$', '', 'Row $1, Column $2, empty'],
  ['^第 (\\d+) 行第 (\\d+) 列[，, ](.+)$', '', 'Row $1, Column $2, $3'],
  ['^第 (\\d+) 行第 (\\d+) 列$', '', 'Row $1, Column $2'],
  ['^第 (\\d+) 列$', '', 'Column $1'],
  ['^第 (\\d+) 行$', '', 'Row $1'],
  ['^第 (\\d+)\\s*/\\s*(\\d+) 题$', '', 'Question $1 / $2'],
  ['^第 (\\d+)/(\\d+) 题$', '', 'Question $1/$2'],
  ['^第 (\\d+) 题$', '', 'Question $1'],
  ['^第 (\\d+) 关$', '', 'Level $1'],
  ['^入门 · 第 (\\d+) 关$', '', 'Beginner · Level $1'],
  ['^入门 · 经典模式$', '', 'Beginner · Classic Mode'],
  ['^开始第 (\\d+) 波$', '', 'Start Wave $1'],
  ['^剩余 (\\d+) 颗心$', '', '$1 hearts left'],
  ['^剩余 (\\d+) 步$', '', '$1 moves left'],
  ['^剩余 (\\d+) 秒$', '', '$1s left'],
  ['^剩余 (\\d+) 张$', '', '$1 cards left'],
  ['^剩余 (\\d+) 次$', '', '$1 tries left'],
  ['^提示 (\\d+)$', '', 'Hint $1'],
  ['^提示 (\\d+) 次$', '', '$1 hints'],
  ['^难度：(.+) · 提示 (\\d+) 次$', '', 'Difficulty: $1 · $2 hints'],
  ['^难度：(.+)$', '', 'Difficulty: $1'],
  ['^笔记 开$', '', 'Notes On'],
  ['^笔记 关$', '', 'Notes Off'],
  ['^标旗 开$', '', 'Flag On'],
  ['^标旗 关$', '', 'Flag Off'],
  ['^划叉 开$', '', 'Mark On'],
  ['^划叉 关$', '', 'Mark Off'],
  ['^难度：初级 · (\\d+)×(\\d+) · (\\d+) 雷$', '', 'Difficulty: Beginner · $1×$2 · $3 mines'],
  ['^(.+) · (\\d+) 秒$', '', '$1 · $2s'],
  ['^(.+)难度 · (\\d+) 秒 · (\\d+) 题$', '', '$1 difficulty · $2s · $3 questions'],
  ['^(.+) · (\\d+) 波防守$', '', '$1 · $2-wave defense'],
  ['^已接通 (\\d+) / (\\d+) 格$', '', 'Connected $1 / $2'],
  ['^已找到 (\\d+) / (\\d+)$', '', 'Found $1 / $2'],
  ['^目标 (\\d+) 分 · 还剩 (\\d+) 步$', '', 'Target $1 pts · $2 moves left'],
  ['^目标 (\\d+) · (\\d+)%$', '', 'Target $1 · $2%'],
  ['^历史最佳 (.+)$', '', 'Best $1'],
  ['^连击 (\\d+)$', '', 'Combo $1'],
  ['^订单 #(\\d+)$', '', 'Order #$1'],
  ['^金币 (\\d+)$', '', 'Coins $1'],
  ['^(\\d+) 金$', '', '$1 gold'],
  ['^玩家 (\\d+)$', '', 'Player $1'],
  ['^(\\d+)天$', '', '$1 days'],
  ['^需 (\\d+)$', '', 'Cost $1'],
  ['^\\+(\\d+)/秒$', '', '+$1/s'],
  ['^已选：(.+)$', '', 'Selected: $1'],
  ['^第 (\\d+) / (\\d+) 关$', '', 'Level $1 / $2'],
  ['^第 (\\d+) / (\\d+) 波$', '', 'Wave $1 / $2'],
  ['^还有 (\\d+) 次机会$', '', '$1 tries left'],
  ['^第 (\\d+) 回合$', '', 'Turn $1'],
  ['^数字 (\\d+)$', '', 'Number $1'],
  ['^空位，第 (\\d+) 行第 (\\d+) 列$', '', 'Empty — Row $1, Column $2'],
  ['^(.+) 棋盘$', '', '$1 board'],
];

function buildBoot(): string {
  const dict = JSON.stringify(EN_2D_DICT);
  const rules = JSON.stringify(EN_2D_RULES);
  return `(function(){
  try {
    var cfg = window.__GAME_CONFIG__ || {};
    if (document.documentElement.lang !== 'en' && cfg.htmlLang !== 'en') return;
    var D = ${dict};
    var RS = ${rules};
    var R = RS.map(function(r){ return [new RegExp(r[0], r[1]), r[2]]; });
    var CJK = /[\\u3400-\\u9fff]/;
    var POST = [['噩梦','Nightmare'],['标准','Standard'],['简单','Easy'],['困难','Hard'],['初级','Beginner'],['中级','Intermediate'],['高级','Advanced'],['普通','Normal'],['入门','Beginner'],['进阶','Advanced'],['高手','Expert'],['休闲','Casual'],['经典','Classic'],['道具开启','Power-ups On'],['道具关闭','Power-ups Off'],['开启','On'],['关闭','Off']];
    function post(s) {
      for (var p = 0; p < POST.length; p++) if (s.indexOf(POST[p][0]) >= 0) s = s.split(POST[p][0]).join(POST[p][1]);
      s = s.replace(/(\\d+)\\s*秒/g, '$1s').replace(/(\\d+)\\s*雷/g, '$1 mines').replace(/(\\d+)\\s*题/g, '$1 questions').replace(/(\\d+)\\s*步/g, '$1 moves').replace(/(\\d+)\\s*波/g, '$1 waves');
      return s;
    }
    function tr(s) {
      if (typeof s !== 'string' || !CJK.test(s)) return s;
      var lead = (s.match(/^\\s*/) || [''])[0];
      var tail = (s.match(/\\s*$/) || [''])[0];
      var core = s.slice(lead.length, s.length - tail.length);
      var out = Object.prototype.hasOwnProperty.call(D, core) ? D[core] : undefined;
      if (out === undefined) {
        for (var i = 0; i < R.length; i++) {
          if (R[i][0].test(core)) { out = post(core.replace(R[i][0], R[i][1])); break; }
        }
      }
      if (out === undefined || out === core) return s;
      return lead + out + tail;
    }
    window.__SF_I18N_2D__ = { tr: tr, dict: D, dictSize: Object.keys(D).length, rules: R.length };
    var ATTRS = ['aria-label', 'title', 'placeholder', 'alt'];
    var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1 };
    var active = false;
    function txNode(n) {
      var v = n.nodeValue; if (!v || !CJK.test(v)) return;
      var out = tr(v); if (out !== v) n.nodeValue = out;
    }
    function txAttr(el, name) {
      if (!el.getAttribute) return;
      var v = el.getAttribute(name); if (!v || !CJK.test(v)) return;
      var out = tr(v); if (out !== v && el.setAttribute) el.setAttribute(name, out);
    }
    function walk(root) {
      if (!root) return;
      if (root.nodeType === 3) { txNode(root); return; }
      if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
      if (root.nodeType === 1) {
        if (SKIP[root.tagName]) return;
        for (var a = 0; a < ATTRS.length; a++) txAttr(root, ATTRS[a]);
      }
      var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      var n;
      while ((n = tw.nextNode())) {
        var pe = n.parentElement; if (pe && SKIP[pe.tagName]) continue;
        txNode(n);
      }
      if (root.querySelectorAll) {
        var els = root.querySelectorAll('[aria-label],[title],[placeholder],[alt]');
        for (var i = 0; i < els.length; i++) for (var j = 0; j < ATTRS.length; j++) txAttr(els[i], ATTRS[j]);
      }
    }
    function run(fn) { if (active) return; active = true; try { fn(); } finally { active = false; } }
    function boot() {
      run(function(){ walk(document.body || document.documentElement); });
      try {
        var mo = new MutationObserver(function(list){
          run(function(){
            for (var i = 0; i < list.length; i++) {
              var m = list[i];
              if (m.type === 'characterData') txNode(m.target);
              else if (m.type === 'attributes') txAttr(m.target, m.attributeName);
              else if (m.type === 'childList') for (var k = 0; k < m.addedNodes.length; k++) walk(m.addedNodes[k]);
            }
          });
        });
        mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
      } catch (e) {}
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
    try {
      var P = window.CanvasRenderingContext2D && window.CanvasRenderingContext2D.prototype;
      if (P && !P.__sfI18nPatched) {
        P.__sfI18nPatched = true;
        ['fillText', 'strokeText'].forEach(function(name){
          var orig = P[name];
          if (typeof orig !== 'function') return;
          P[name] = function(text) {
            if (CJK.test(String(text))) {
              var args = Array.prototype.slice.call(arguments);
              args[0] = tr(String(text));
              return orig.apply(this, args);
            }
            return orig.apply(this, arguments);
          };
        });
        var om = P.measureText;
        if (typeof om === 'function') {
          P.measureText = function(text) { return om.call(this, CJK.test(String(text)) ? tr(String(text)) : text); };
        }
      }
    } catch (e) {}
  } catch (e) {}
})();`;
}

const BOOT = buildBoot();

/** 英文模式把固定标签翻译脚本前置到 2D 运行时之前；中文模式原样返回（零体积开销）。 */
export function localizeRuntime2d(runtimeJs: string, lang: 'zh' | 'en' | undefined): string {
  if (lang !== 'en') return runtimeJs;
  return `${BOOT}\n;${runtimeJs}`;
}
