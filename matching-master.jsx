import React, { useState, useEffect, useCallback, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import axios from 'axios';
// ======================
// 音效 - 预加载 + 同步播放修复
// ======================
const sounds = {
  match: new Audio('/audio/match.mp3'),
  win: new Audio('/audio/win.mp3'),
  lose: new Audio('/audio/lose.mp3'),
  dida: new Audio('/audio/dida.mp3'),
};

// 预加载 + 修复播放
const playSound = (type) => {
  const audio = sounds[type];
  if (!audio) return;

  try {
    audio.volume = 0.6;
    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {}); // 静默吞掉浏览器错误，不影响功能
    }
  } catch (e) {}
};
// 图案库定义
const PATTERN_SETS = {
  simple: ['🔴', '🔵', '🟢', '🟡', '🟣', '🟠', '⬛', '⬜'],
  objects: ['🍎', '🚗', '📚', '⭐', '🎈', '🎁', '🏠', '🌸', '☀️', '🌙', '⚽', '🎨', '🎵', '💎', '🔔', '🎀', '🌈', '🍦'],
  geometry: ['◆', '▲', '●', '■', '⬟', '⬡', '◇', '△', '○', '□', '⬠', '⬢'],
  fruits: ['🍎', '🍊', '🍋', '🍇', '🍓', '🍑', '🍒', '🍌', '🥝', '🍐', '🫐', '🥭', '🍈', '🍉', '🍍', '🥥', '🍏', '🍅'],
  transport: ['🚗', '🚕', '🚙', '🚌', '🚎', '🏎️', '🚓', '🚑', '🚒', '🛵', '🚲', '🛴', '✈️', '🚀', '🚁', '⛵', '🚂', '🚃'],
  arrows: ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖', '⇑', '⇒', '⇓', '⇐', '⟰', '⟱', '↺', '↻', '⤴', '⤵'],
  symbols: ['永', '和', '平', '安', '福', '寿', '喜', '乐', '美', '善', '真', '爱', '心', '意', '志', '慧', '智', '勇'],
  abstract: ['◐', '◑', '◒', '◓', '◔', '◕', '◖', '◗', '◠', '◡', '◢', '◣', '◤', '◥', '▣', '▤', '▥', '▦']
};

// 关卡配置 - 调整卡片数量确保为偶数
  const LEVEL_CONFIG = [
            { level: 1, name: '规则介绍', grid: [2, 2], cards: 4, memorizeTime: 5000, patternSet: 'simple', description: '极简图形，熟悉游戏规则' },
            { level: 2, name: '基础练习 I', grid: [2, 4], cards: 8, memorizeTime: 3000, patternSet: 'objects', description: '日常物品，基础配对' },
            { level: 3, name: '基础练习 II', grid: [3, 4], cards: 12, memorizeTime: 6000, patternSet: 'objects', description: '日常物品，数量增加' },
            { level: 4, name: '进阶挑战 I', grid: [4, 4], cards: 16, memorizeTime: 4000, patternSet: 'objects', description: '日常物品，时间缩短' },
            { level: 5, name: '进阶挑战 II', grid: [4, 4], cards: 16, memorizeTime: 10000, patternSet: 'geometry', description: '几何图形，低干扰' },
            { level: 6, name: '记忆提升 I', grid: [4, 6], cards: 24, memorizeTime: 8000, patternSet: 'geometry', description: '几何图形，数量增加' },
            { level: 7, name: '记忆提升 II', grid: [4, 6], cards: 24, memorizeTime: 12000, patternSet: 'fruits', description: '同类水果，中等干扰' },
            { level: 8, name: '专家挑战 I', grid: [6, 6], cards: 36, memorizeTime: 10000, patternSet: 'transport', description: '交通工具，中等干扰' },
            { level: 9, name: '专家挑战 II', grid: [6, 6], cards: 36, memorizeTime: 15000, patternSet: 'arrows', description: '方向箭头，高干扰' },
            { level: 10, name: '大师试炼', grid: [6, 6], cards: 36, memorizeTime: 12000, patternSet: 'symbols', description: '汉字符号，高干扰' },
            { level: 11, name: '极限挑战', grid: [6, 6], cards: 36, memorizeTime: 20000, patternSet: 'abstract', description: '抽象纹理，极高干扰' },
            { level: 12, name: '瞬时记忆', grid: [6, 6], cards: 36, memorizeTime: 5000, patternSet: 'abstract', description: '极短时间，考察瞬时记忆' }
        ];

// 洗牌算法
const shuffleArray = (array) => {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

// 生成卡片
const generateCards = (config) => {
  const pairCount = config.cards / 2;
  const patterns = PATTERN_SETS[config.patternSet];
  const selectedPatterns = shuffleArray(patterns).slice(0, pairCount);
  const cardPatterns = [...selectedPatterns, ...selectedPatterns];
  return shuffleArray(cardPatterns).map((pattern, index) => ({
    id: index,
    pattern,
    isFlipped: false,
    isMatched: false
  }));
};

// 星级计算
const calculateStars = (accuracy) => {
  if (accuracy >= 95) return 3;
  if (accuracy >= 90) return 2;
  if (accuracy >= 80) return 1;
  return 0;
};

// 单张卡片组件
const Card = ({ card, onClick, isMemorizing, gridSize }) => {
  const isRevealed = isMemorizing || card.isFlipped || card.isMatched;
  const cardSize = gridSize <= 4 ? 'w-20 h-20' : gridSize <= 5 ? 'w-16 h-16' : 'w-14 h-14';
  const fontSize = gridSize <= 4 ? 'text-4xl' : gridSize <= 5 ? 'text-3xl' : 'text-2xl';
  
  return (
    <div
      className={`${cardSize} perspective-1000 cursor-pointer transition-transform duration-150 hover:scale-105 active:scale-95`}
      onClick={() => !isMemorizing && !card.isMatched && !card.isFlipped && onClick(card.id)}
    >
      <div
        className={`relative w-full h-full transition-transform duration-500 transform-style-preserve-3d ${
          isRevealed ? 'rotate-y-180' : ''
        }`}
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* 卡片背面 */}
        <div
          className="absolute w-full h-full rounded-xl flex items-center justify-center backface-hidden"
          style={{
            backfaceVisibility: 'hidden',
            background: 'linear-gradient(145deg, #667eea 0%, #764ba2 100%)',
            boxShadow: '0 8px 32px rgba(102, 126, 234, 0.3), inset 0 1px 0 rgba(255,255,255,0.2)'
          }}
        >
          <div className="text-white text-3xl font-bold opacity-30">?</div>
          <div className="absolute inset-2 border-2 border-white/20 rounded-lg" />
        </div>
        
        {/* 卡片正面 */}
        <div
          className={`absolute w-full h-full rounded-xl flex items-center justify-center ${fontSize}`}
          style={{
            backfaceVisibility: 'hidden',
            transform: 'rotateY(180deg)',
            background: card.isMatched 
              ? 'linear-gradient(145deg, #10b981 0%, #059669 100%)'
              : 'linear-gradient(145deg, #ffffff 0%, #f3f4f6 100%)',
            boxShadow: card.isMatched
              ? '0 8px 32px rgba(16, 185, 129, 0.4)'
              : '0 8px 32px rgba(0, 0, 0, 0.1)'
          }}
        >
          {card.pattern}
          {card.isMatched && (
            <div className="absolute top-1 right-1 text-white text-xs">✓</div>
          )}
        </div>
      </div>
    </div>
  );
};

// 星星显示组件
const StarDisplay = ({ stars, size = 'normal' }) => {
  const starSize = size === 'large' ? 'text-4xl' : 'text-2xl';
  return (
    //修复中心问题
    <div className="flex gap-1 justify-center">
      {[1, 2, 3].map((star) => (
        <span
          key={star}
          className={`${starSize} transition-all duration-300 ${
            star <= stars ? 'text-yellow-400 drop-shadow-lg animate-pulse' : 'text-gray-300'
          }`}
        >
          ★
        </span>
      ))}
    </div>
  );
};

// 进度条组件
const ProgressBar = ({ current, total, label }) => (
  <div className="w-full">
    <div className="flex justify-between text-sm text-gray-600 mb-1">
      <span>{label}</span>
      <span>{current}/{total}</span>
    </div>
    <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
      <div
        className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-500"
        style={{ width: `${(current / total) * 100}%` }}
      />
    </div>
  </div>
);

// 倒计时显示组件
const CountdownTimer = ({ time, totalTime }) => {
  const percentage = (time / totalTime) * 100;
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;
  
  return (
    <div className="relative w-28 h-28">
      <svg className="w-full h-full transform -rotate-90">
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          stroke="#e5e7eb"
          strokeWidth="8"
        />
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          stroke={percentage > 30 ? '#6366f1' : percentage > 10 ? '#f59e0b' : '#ef4444'}
          strokeWidth="8"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          className="transition-all duration-100"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className={`text-2xl font-bold ${percentage <= 10 ? 'text-red-500 animate-pulse' : 'text-gray-700'}`}>
          {Math.ceil(time / 1000)}s
        </span>
      </div>
    </div>
  );
};

// 关卡选择组件
        const LevelSelect = ({ levels, unlockedLevel, levelStars, onSelectLevel, userAvatar }) => {
            return (
                <div className="gradient-bg p-4 md:p-6 relative">
                    
                    {/* 右上角用户头像 */}
                    <div className="absolute top-4 right-4 md:top-6 md:right-6">
                        <div className="w-10 h-10 md:w-12 md:h-12 rounded-full overflow-hidden border-2 border-white/30 shadow-lg">
                            {userAvatar ? (
                                <img 
                                    src={userAvatar} 
                                    alt="用户头像" 
                                    className="w-full h-full object-cover"
                                />
                            ) : (
                                <div className="w-full h-full bg-white/20 flex items-center justify-center text-white text-lg">
                                    👤
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="max-w-4xl mx-auto">
                        <div className="text-center mb-8">
                            <h1 className="text-3xl md:text-5xl font-bold text-white mb-3 drop-shadow-lg">
                                🧩 匹配小专家
                            </h1>
                            <p className="text-white/80 text-lg">专注力训练 · 短时记忆 / 工作记忆</p>
                            <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-white/20 rounded-full text-white text-sm">
                                <span>🧠</span>
                                <span>基于 Immediate Memory Span Task 科学设计</span>
                            </div>
                        </div>
                        
                        <div className="glass-card rounded-3xl p-6 shadow-2xl">
                            <div className="flex items-center justify-between mb-6">
                                <h2 className="text-xl font-bold text-gray-800">🎮 选择关卡</h2>
                                <div className="flex items-center gap-2 text-sm text-gray-600">
                                    <span>已解锁</span>
                                    <span className="px-3 py-1 bg-indigo-100 text-indigo-700 rounded-full font-bold">
                                        {unlockedLevel}/12
                                    </span>
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-3 md:grid-cols-4 gap-3 md:gap-4">
                                {levels.map((config) => {
                                    const isUnlocked = config.level <= unlockedLevel;
                                    const stars = levelStars[config.level] || 0;
                                    
                                    return (
                                        <button
                                            key={config.level}
                                            onClick={() => isUnlocked && onSelectLevel(config.level)}
                                            disabled={!isUnlocked}
                                            className={`relative p-3 md:p-4 rounded-2xl level-card ${
                                                isUnlocked
                                                    ? 'btn-primary cursor-pointer'
                                                    : 'bg-gray-200 cursor-not-allowed'
                                            }`}
                                        >
                                            {!isUnlocked && (
                                                <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-gray-200">
                                                    <span className="text-3xl md:text-4xl opacity-50">🔒</span>
                                                </div>
                                            )}
                                            
                                            <div className={isUnlocked ? 'text-white' : 'text-gray-400 opacity-0'}>
                                                <div className="text-xl md:text-2xl font-bold mb-1">L{config.level}</div>
                                                <div className="text-xs opacity-80 truncate hidden md:block">{config.name}</div>
                                                {isUnlocked && (
                                                    <div className="mt-2">
                                                        <StarDisplay stars={stars} />
                                                    </div>
                                                )}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                            
                            <div className="mt-6 p-4 bg-gradient-to-r from-indigo-50 to-purple-50 rounded-xl">
                                <h3 className="font-bold text-indigo-800 mb-3">📖 游戏规则</h3>
                                <div className="grid md:grid-cols-2 gap-4 text-sm text-indigo-700">
                                    <div className="space-y-2">
                                        <div className="flex items-start gap-2">
                                            <span className="text-lg">👀</span>
                                            <span><strong>记忆阶段</strong>：观察并记住所有卡片图案的位置</span>
                                        </div>
                                        <div className="flex items-start gap-2">
                                            <span className="text-lg">🎯</span>
                                            <span><strong>配对阶段</strong>：翻开卡片找到相同图案的配对</span>
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <div className="flex items-start gap-2">
                                            <span className="text-lg">🏆</span>
                                            <span><strong>通关条件</strong>：每关5轮，总正确率≥80%</span>
                                        </div>
                                        <div className="flex items-start gap-2">
                                            <span className="text-lg">⭐</span>
                                            <span><strong>星级评定</strong>：80%=1★ | 90%=2★ | 95%=3★</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        
                        <div className="text-center mt-6 text-white/60 text-sm">
                            科学训练 · 提升专注力
                        </div>
                    </div>
                </div>
            );
        };

// 游戏结果组件
const GameResult = ({ 
  level, 
  levelConfig, 
  totalAttempts, 
  correctMatches, 
  accuracy, 
  stars, 
  isPassed, 
  previousBest,
  onRetry, 
  onNextLevel, 
  onBackToMenu 
}) => {
  const isNewRecord = stars > (previousBest || 0);
  
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div 
        className="bg-white rounded-3xl p-8 max-w-md w-full text-center shadow-2xl animate-scale-in"
        style={{ animation: 'scaleIn 0.3s ease-out' }}
      >
        <div className="text-6xl mb-4">
          {isPassed ? '🎉' : '💪'}
        </div>
        
        <h2 className="text-2xl font-bold text-gray-800 mb-2">
          {isPassed ? '关卡通过！' : '继续加油！'}
        </h2>
        
        <div className="text-gray-600 mb-4">
          Level {level} · {levelConfig.name}
        </div>
        
        <div className="my-6">
          <StarDisplay stars={stars} size="large" />
          {isNewRecord && isPassed && (
            <div className="text-sm text-yellow-600 font-bold mt-2 animate-bounce">
              🏆 新纪录！
            </div>
          )}
        </div>
        
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-indigo-50 rounded-xl p-4">
            <div className="text-3xl font-bold text-indigo-600">{accuracy}%</div>
            <div className="text-sm text-indigo-500">正确率</div>
          </div>
          <div className="bg-purple-50 rounded-xl p-4">
            <div className="text-3xl font-bold text-purple-600">{correctMatches}</div>
            <div className="text-sm text-purple-500">配对成功</div>
          </div>
        </div>
        
        {!isPassed && (
          <div className="text-sm text-gray-500 mb-4 p-3 bg-gray-50 rounded-xl">
            需要80%以上正确率才能通关哦，再试一次吧！
          </div>
        )}
        
        <div className="flex flex-col gap-3">
          <button
            onClick={onRetry}
            className="w-full py-3 px-6 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-xl font-bold hover:from-indigo-600 hover:to-purple-700 transition-all duration-300 hover:shadow-lg"
          >
            🔄 再玩一次
          </button>
          
          {isPassed && level < 12 && (
            <button
              onClick={onNextLevel}
              className="w-full py-3 px-6 bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-xl font-bold hover:from-green-600 hover:to-emerald-700 transition-all duration-300 hover:shadow-lg"
            >
              ▶️ 下一关
            </button>
          )}
          
          <button
            onClick={onBackToMenu}
            className="w-full py-3 px-6 bg-gray-100 text-gray-700 rounded-xl font-bold hover:bg-gray-200 transition-all duration-300"
          >
            📋 返回菜单
          </button>
        </div>
      </div>
    </div>
  );
};

// 主游戏组件
const MatchingMaster = () => {
    // 👇 新加：登录相关状态
  const [user, setUser] = useState(null);
  const [token, setToken] = useState('');
  const [showLogin, setShowLogin] = useState(true);
  // 游戏状态
  const [gamePhase, setGamePhase] = useState('menu'); // menu, ready, memorize, play, result
  const [currentLevel, setCurrentLevel] = useState(1);
  const [currentRound, setCurrentRound] = useState(1);
  const [unlockedLevel, setUnlockedLevel] = useState(1);
  const [levelStars, setLevelStars] = useState({});
  
  // 当前轮次状态
  const [cards, setCards] = useState([]);
  const [flippedCards, setFlippedCards] = useState([]);
  const [memorizeTime, setMemorizeTime] = useState(0);
  
  // 统计数据
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [correctMatches, setCorrectMatches] = useState(0);
  const [roundStats, setRoundStats] = useState([]);
  
  // 动画状态
  const [isChecking, setIsChecking] = useState(false);
  const [matchAnimation, setMatchAnimation] = useState(null);
  
  const timerRef = useRef(null);
  const roundEndedRef = useRef(false);
  
  const levelConfig = LEVEL_CONFIG[currentLevel - 1];
  const totalRounds = 5;
  
  // 初始化关卡
  const initLevel = useCallback((level) => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    // 停止倒计时音效
    const didaAudio = sounds['dida'];
    didaAudio.pause();
    didaAudio.currentTime = 0;
    roundEndedRef.current = false;
    setCurrentLevel(level);
    setCurrentRound(1);
    setTotalAttempts(0);
    setCorrectMatches(0);
    setRoundStats([]);
    setGamePhase('ready');
  }, []);
  // 👇 新加：登录后加载云端进度
useEffect(() => {
  if (!token) return;

  const loadProgress = async () => {
    try {
      const res = await axios.post('api/get-progress', {
        token
      });
      setUnlockedLevel(res.data.unlockedLevel);
      setLevelStars(res.data.levelStars);
    } catch (err) {
      console.log('加载进度失败');
    }
  };

  loadProgress();
}, [token]);
  // 开始轮次
  const startRound = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    roundEndedRef.current = false;

    const config = LEVEL_CONFIG[currentLevel - 1];
    const newCards = generateCards(config);
    setCards(newCards);
    setFlippedCards([]);
    setMemorizeTime(config.memorizeTime);
    setGamePhase('memorize');
    
    // 开始播放倒计时音效
    const didaAudio = sounds['dida'];
    didaAudio.loop = true; // 循环播放
    playSound('dida');
    
    // 开始倒计时
    const startTime = Date.now();
    const totalTime = config.memorizeTime;
    
    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, totalTime - elapsed);
      setMemorizeTime(remaining);
      
      // 根据剩余时间百分比调整播放速度
      const percentage = remaining / totalTime;
      if (percentage > 0.3) {
        didaAudio.playbackRate = 0.9;
      }else {
        didaAudio.playbackRate = 1.1;
      }

      if (remaining === 0) {
        didaAudio.pause();
        didaAudio.currentTime = 0;
        clearInterval(timerRef.current);
        timerRef.current = null;
        setGamePhase('play');
      }
    }, 50);
  }, [currentLevel]);
  
  // 处理卡片点击
  const handleCardClick = useCallback((cardId) => {
    if (isChecking || flippedCards.length >= 2) return;
    
    const card = cards.find(c => c.id === cardId);
    if (!card || card.isMatched || card.isFlipped) return;
    
    const newFlipped = [...flippedCards, cardId];
    setFlippedCards(newFlipped);
    setCards(prev => prev.map(c => 
      c.id === cardId ? { ...c, isFlipped: true } : c
    ));
    
    // 如果翻开了两张卡
    if (newFlipped.length === 2) {
      setIsChecking(true);
      setTotalAttempts(prev => prev + 1);
      
      const [first, second] = newFlipped;
      const card1 = cards.find(c => c.id === first);
      const card2 = cards.find(c => c.id === second);
      
      const isMatch = card1.pattern === card2.pattern;
      if (isMatch) {
        playSound('match');
      }else {
      playSound('lose'); // 👈 就加这一行
      }
      
      setTimeout(() => {
        if (isMatch) {
          // 匹配成功
          setCorrectMatches(prev => prev + 1);
          setMatchAnimation({ ids: [first, second] });
          setCards(prev => prev.map(c => 
            newFlipped.includes(c.id) ? { ...c, isMatched: true } : c
          ));
 
          setTimeout(() => setMatchAnimation(null), 500);
        } else {
          // 匹配失败 - 翻回去
          setCards(prev => prev.map(c => 
            newFlipped.includes(c.id) ? { ...c, isFlipped: false } : c
          ));
        }
        
        setFlippedCards([]);
        setIsChecking(false);
      }, 800);
    }
  }, [cards, flippedCards, isChecking]);
  
  // 检查轮次是否完成
  useEffect(() => {
    if (gamePhase === 'play' && cards.length > 0 && !roundEndedRef.current) {
      const allMatched = cards.every(c => c.isMatched);

      if (allMatched) {
        roundEndedRef.current = true;

        // 记录轮次统计
        const roundAttempts = totalAttempts - roundStats.reduce((sum, r) => sum + r.attempts, 0);
        const roundCorrect = correctMatches - roundStats.reduce((sum, r) => sum + r.correct, 0);

        setRoundStats(prev => [...prev, {
          round: currentRound,
          attempts: roundAttempts,
          correct: roundCorrect
        }]);

        playSound('win');

        setTimeout(() => {
          if (currentRound < totalRounds) {
            setCurrentRound(prev => prev + 1);
            setGamePhase('ready');
          } else {
            setGamePhase('result');
          }
        }, 1000);
      }
    }
  }, [cards, gamePhase, currentRound, totalAttempts, correctMatches, roundStats]);
  
  // 清理定时器
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      // 停止倒计时音效
      const didaAudio = sounds['dida'];
      didaAudio.pause();
      didaAudio.currentTime = 0;
    };
  }, []);
  
  // 计算最终结果
  const calculateResults = () => {
    const pairsPerRound = levelConfig.cards / 2;
    const totalPairs = pairsPerRound * totalRounds;
    const accuracy = totalAttempts > 0 ? Math.round((correctMatches / totalAttempts) * 100) : 0;
    const stars = calculateStars(accuracy);
    const isPassed = accuracy >= 80;
    
    return { accuracy, stars, isPassed, totalPairs };
  };
  
  // 处理结果
  const handleResult = (action) => {
    const { accuracy, stars, isPassed } = calculateResults();

  // ✅ 在这里保存成绩！
  if (isPassed && token) {
    // 发送成绩到后端
    axios.post('api/save-record', {
      token: token,
      level: currentLevel,
      stars: stars,
      accuracy: accuracy,
      totalAttempts: totalAttempts,
      correctMatches: correctMatches,
      unlockedLevel: isPassed ? Math.max(unlockedLevel, currentLevel + 1) : unlockedLevel
    }).then(res => {
      console.log('保存成功');
    }).catch(err => {
      console.log('保存失败', err);
    });
  }
    
    if (action === 'retry') {
      initLevel(currentLevel);
    } else if (action === 'next') {
      initLevel(currentLevel + 1);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      // 停止倒计时音效
      const didaAudio = sounds['dida'];
      didaAudio.pause();
      didaAudio.currentTime = 0;
      roundEndedRef.current = false;
      setGamePhase('menu');
    }
  };
       // 👇 新加：未登录就显示登录页
if (showLogin) {
  return (
    <LoginPage
      onLogin={(userData, userToken) => {
        setUser(userData);
        setToken(userToken);
        setShowLogin(false);
      }}
    />
  );
}
  // 渲染菜单
  if (gamePhase === 'menu') {
    return (
      <LevelSelect
        levels={LEVEL_CONFIG}
        unlockedLevel={unlockedLevel}
        levelStars={levelStars}
        onSelectLevel={initLevel}
        userAvatar={user ? user.avatar : null}
      />
    );


  }
  
  const { accuracy, stars, isPassed } = calculateResults();
  
  return (
    <div className="min-h-screen p-4" style={{
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 50%, #f093fb 100%)'
    }}>
      <div className="max-w-2xl mx-auto">
        {/* 顶部信息栏 */}
        <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 mb-4 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <button
              onClick={() => {
                if (timerRef.current) {
                  clearInterval(timerRef.current);
                  timerRef.current = null;
                }
                // 停止倒计时音效
                const didaAudio = sounds['dida'];
                didaAudio.pause();
                didaAudio.currentTime = 0;
                roundEndedRef.current = false;
                setGamePhase('menu');
              }}
              className="p-2 hover:bg-gray-100 rounded-xl transition-colors"
            >
              ← 返回
            </button>
            <div className="text-center">
              <div className="font-bold text-gray-800">Level {currentLevel}</div>
              <div className="text-sm text-gray-500">{levelConfig.name}</div>
            </div>
            <div className="text-right">
              <div className="text-sm text-gray-500">轮次</div>
              <div className="font-bold text-indigo-600">{currentRound}/{totalRounds}</div>
            </div>
          </div>
          
          <ProgressBar 
            current={correctMatches} 
            total={totalAttempts || 1} 
            label={`正确率: ${totalAttempts > 0 ? Math.round((correctMatches / totalAttempts) * 100) : 0}%`}
          />
        </div>
        
        {/* 准备阶段 */}
        {gamePhase === 'ready' && (
                            <div className="glass-card rounded-3xl p-8 text-center shadow-xl animate-scale-in">
                                <div className="text-6xl mb-4">🎯</div>
                                <h2 className="text-2xl font-bold text-gray-800 mb-2">
                                    第 {currentRound} 轮准备
                                </h2>
                                <div className="flex justify-center gap-4 mb-4 text-gray-600">
                                    <div className="flex items-center gap-1">
                                        <span>⏱️</span>
                                        <span>{levelConfig.memorizeTime / 1000}秒</span>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <span>🃏</span>
                                        <span>{levelConfig.cards}张</span>
                                    </div>
                                </div>
                                <div className="text-sm text-gray-500 mb-6 p-3 bg-indigo-50 rounded-xl inline-block">
                                    {levelConfig.description}
                                </div>
                                <div>
                                    <button
                                        onClick={startRound}
                                        className="px-8 py-4 btn-primary text-white rounded-xl font-bold text-lg"
                                    >
                                        开始记忆 →
                                    </button>
                                </div>
                            </div>
                        )}
        
        {/* 记忆阶段 */}
        {gamePhase === 'memorize' && (
          <div className="bg-white/95 backdrop-blur-sm rounded-3xl p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl font-bold text-gray-800">👀记忆阶段</h2>
                <p className="text-sm text-gray-500">仔细观察每张卡片的位置</p>
              </div>
              <CountdownTimer time={memorizeTime} totalTime={levelConfig.memorizeTime} />
            </div>
            
            <div 
              className="grid gap-2 justify-center items-center p-4 bg-gradient-to-br from-indigo-50 to-purple-50 rounded-2xl"
              style={{ 
                gridTemplateColumns: `repeat(${levelConfig.grid[1]}, minmax(0, 1fr))`,
                maxWidth: 'fit-content',
                margin: '0 auto'
              }}
            >
              {cards.map(card => (
                <Card 
                  key={card.id} 
                  card={{ ...card, isFlipped: true }} 
                  onClick={() => {}} 
                  isMemorizing={true}
                  gridSize={Math.max(levelConfig.grid[0], levelConfig.grid[1])}
                />
              ))}
            </div>
          </div>
        )}
        
        {/* 游戏阶段 */}
        {gamePhase === 'play' && (
          <div className="bg-white/95 backdrop-blur-sm rounded-3xl p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl font-bold text-gray-800">🎮配对阶段</h2>
                <p className="text-sm text-gray-500">找到相同图案的卡片配对</p>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-indigo-600">
                  {cards.filter(c => c.isMatched).length / 2}/{levelConfig.cards / 2}
                </div>
                <div className="text-xs text-gray-500">已配对</div>
              </div>
            </div>
            
            <div 
              className="grid gap-2 justify-center items-center p-4 bg-gradient-to-br from-indigo-50 to-purple-50 rounded-2xl"
              style={{ 
                gridTemplateColumns: `repeat(${levelConfig.grid[1]}, minmax(0, 1fr))`,
                maxWidth: 'fit-content',
                margin: '0 auto'
              }}
            >
              {cards.map(card => (
                <Card 
                  key={card.id} 
                  card={card} 
                  onClick={handleCardClick} 
                  isMemorizing={false}
                  gridSize={Math.max(levelConfig.grid[0], levelConfig.grid[1])}
                />
              ))}
            </div>
            
            {matchAnimation && (
              <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
                <div className="text-6xl animate-bounce">✨</div>
              </div>
            )}
          </div>
        )}
        
        {/* 结果弹窗 */}
        {gamePhase === 'result' && (
          <GameResult
            level={currentLevel}
            levelConfig={levelConfig}
            totalAttempts={totalAttempts}
            correctMatches={correctMatches}
            accuracy={accuracy}
            stars={stars}
            isPassed={isPassed}
            previousBest={levelStars[currentLevel]}
            onRetry={() => handleResult('retry')}
            onNextLevel={() => handleResult('next')}
            onBackToMenu={() => handleResult('menu')}
          />
        )}
      </div>
      
      <style>{`
        @keyframes scaleIn {
          from {
            transform: scale(0.9);
            opacity: 0;
          }
          to {
            transform: scale(1);
            opacity: 1;
          }
        }
        
        .perspective-1000 {
          perspective: 1000px;
        }
        
        .rotate-y-180 {
          transform: rotateY(180deg);
        }
        
        .backface-hidden {
          backface-visibility: hidden;
        }
        
        .transform-style-preserve-3d {
          transform-style: preserve-3d;
        }
      `}</style>
    </div>
  );
};

// 登录页面组件
function LoginPage({ onLogin }) {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [msg, setMsg] = useState('');
  const [avatarFile, setAvatarFile] = useState(null);
const [avatarPreview, setAvatarPreview] = useState('');


  const handleAvatarChange = (e) => {
  const file = e.target.files[0];
  if (!file) return;

  setAvatarFile(file);
  const reader = new FileReader();
  reader.onload = () => setAvatarPreview(reader.result);
  reader.readAsDataURL(file);
};
  const handleSubmit = async () => {
  try {
    const url = isLogin
      ? 'api/login'
      : 'api/register';

    let res;

    if (isLogin) {
      // 登录：完全不变
      const data = { username, password };
      res = await axios.post(url, data);
    } else {
      // 注册：改用 FormData，三个字段照样传
      const formData = new FormData();
      formData.append('username', username);
      formData.append('password', password);
      formData.append('nickname', nickname);

      // 有头像就加进去
      if (avatarFile) {
        formData.append('avatar', avatarFile);
      }

      res = await axios.post(url, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    }

    if (isLogin) {
      onLogin(res.data.user, res.data.token);
    } else {
      setMsg('注册成功，请登录');
      setIsLogin(true);
    }
  } catch (err) {
    setMsg(err.response?.data?.msg || '请求失败');
  }
};

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20
    }}>
      <div style={{
        background: 'white',
        padding: 40,
        borderRadius: 24,
        width: '100%',
        maxWidth: 400,
        boxShadow: '0 20px 40px rgba(0,0,0,0.1)'
      }}>
        <h1 style={{ fontSize: 28, fontWeight: 'bold', textAlign: 'center', marginBottom: 8 }}>🧩 匹配小专家</h1>
        <p style={{ textAlign: 'center', color: '#666', marginBottom: 24 }}>{isLogin ? '请登录' : '注册账号'}</p>

        {msg && <p style={{ color: 'red', textAlign: 'center', marginBottom: 16 }}>{msg}</p>}

        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="用户名"
          style={{
            width: '100%',
            padding: 12,
            borderRadius: 12,
            border: '1px solid #ddd',
            marginBottom: 12
          }}
        />

        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="密码"
          style={{
            width: '100%',
            padding: 12,
            borderRadius: 12,
            border: '1px solid #ddd',
            marginBottom: 12
          }}
        />

  {!isLogin && (
  <>
    <input
      value={nickname}
      onChange={(e) => setNickname(e.target.value)}
      placeholder="昵称"
      style={{
        width: '100%',
        padding: 12,
        borderRadius: 12,
        border: '1px solid #ddd',
        marginBottom: 12
      }}
    />

    {/* 头像上传区域 */}
    <div style={{ marginBottom: 16, textAlign: 'center' }}>
      <label style={{ fontSize:14, color:'#666', marginBottom:6, display:'block', textAlign: 'center' }}>
        上传头像（可选）
      </label>

      <input
        type="file"
        accept="image/*"
        onChange={handleAvatarChange}
        style={{ display: 'none' }}
        id="avatar-input"
      />

      <label htmlFor="avatar-input" style={{ cursor: 'pointer', display: 'inline-block' }}>
        {avatarPreview ? (
          <img
            src={avatarPreview}
            style={{
              width: 80,
              height: 80,
              objectFit: 'cover',
              borderRadius: '50%',
              border: '2px solid #667eea'
            }}
          />
        ) : (
          <div
            style={{
              width: 80,
              height: 80,
              borderRadius: '50%',
              border: '2px dashed #9ca3af',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#9ca3af',
              fontSize: '24px'
            }}
          >
            📷
          </div>
        )}
      </label>
    </div>
  </>
)}
        <button
          onClick={handleSubmit}
          style={{
            width: '100%',
            padding: 14,
            background: '#667eea',
            color: 'white',
            border: 'none',
            borderRadius: 12,
            fontWeight: 'bold',
            marginBottom: 16
          }}
        >
          {isLogin ? '登录' : '注册'}
        </button>

        <p
          onClick={() => setIsLogin(!isLogin)}
          style={{ textAlign: 'center', color: '#666', cursor: 'pointer' }}
        >
          {isLogin ? '没有账号？去注册' : '已有账号？去登录'}
        </p>
      </div>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<MatchingMaster />);

