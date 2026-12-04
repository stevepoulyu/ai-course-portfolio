// 项目数据：首页简介 + 项目详情页内容都从这里渲染。
// 新增项目时，复制一项、改好字段即可，两处页面会自动同步。
window.HECTOR_PROJECTS = [
  {
    id: 'agent',
    file: 'agent.html',
    cover: 'assets/projects/agent-cover.webp',
    visual: 'agent',
    num: '01',
    theme: 'theme-agent',
    tag: '01 / AI AGENT',
    emoji: '🤖',
    title: 'Agent 协作体验',
    sub: '第一次把想法交给 AI 一起完成',
    badge: '',
    homeTitle: '我的 Agent 协作体验 ✦',
    homeDesc: '记录一次真实的人机协作：从说出想法、排查问题，到做出这个网站。也写下了我对 Agent 能力与边界的理解。',
    homeTags: 'AI Agent · 人机协作 · 复盘',
    lead: '一次真实的人机协作：从说出想法、排查问题，到做出这个网站。',
    slots: [
      { label: '项目背景', value: '课程第一章的 Agent 体验作业，选择从零搭建个人网站作为实践任务。' },
      { label: '我做了什么', value: '明确审美与内容结构，让 Agent 写代码、找资源，并在每轮预览后继续反馈。' },
      { label: '遇到的问题', value: '视频嵌入失败、自动播放无声、播放列表不完整，逐一判断限制来源并修复。' },
      { label: '收获与思考', value: 'Agent 能加速实现，但目标取舍、事实核验与结果判断仍然需要人参与。' }
    ],
    media: { icon: '🖼️', text: '交互流程图 · 故障博物馆 · AI 作业演示台' }
  },
  {
    id: 'machine-learning',
    file: 'machine-learning.html',
    cover: 'assets/projects/machine-learning-cover.webp',
    visual: 'machine-learning',
    num: '02',
    theme: 'theme-ml',
    tag: '02 / MACHINE LEARNING',
    emoji: '🧠',
    title: '机器学习知识地图',
    sub: '把复杂的概念整理成一张能看懂的图',
    badge: '',
    homeTitle: '机器学习知识地图 ◈',
    homeDesc: '把机器学习的流程和三种学习方式——监督、无监督、强化学习，整理成一张能看懂、能记住的知识地图。',
    homeTags: '监督学习 · 无监督学习 · 强化学习',
    lead: '把机器学习的流程和三种学习方式整理成一张可交互的知识地图。',
    slots: [
      { label: '项目背景', value: '避免只按列表记忆名词，用关系图理解不同方法的适用场景。' },
      { label: '地图结构', value: '以监督学习、无监督学习、强化学习为主线，连接代表任务与核心概念。' },
      { label: '我做了什么', value: '梳理知识层级，设计可点击节点和概念说明，把“关系”作为组织方式。' },
      { label: '收获与思考', value: '知识地图的价值不在于节点数量，而在于能解释为什么把这些概念连在一起。' }
    ],
    media: { icon: '🗺️', text: '知识图谱 · 分类实验室 · K-means 聚类 · 训练流程沙盘' }
  },
  {
    id: 'ai-game',
    file: 'ai-game.html',
    cover: 'assets/projects/ai-game-cover.webp',
    visual: 'ai-game',
    num: '03',
    theme: 'theme-game',
    tag: '03 / AI GAME',
    emoji: '🎮',
    title: 'AI 游戏智能体',
    sub: '正在深入的项目',
    badge: '研究中',
    homeTitle: 'AI 游戏智能体 ♟',
    homeDesc: '一个正在深入的项目：不告诉智能体规则答案，只给它奖励，看它能不能自己学会玩游戏。探索策略是怎么「长出来」的。',
    homeTags: '强化学习 · 策略学习 · 游戏 AI',
    lead: '不告诉智能体规则答案，只给它奖励，看它能否自己学会玩游戏。',
    slots: [
      { label: '研究问题', value: '只提供目标和奖励，智能体能否通过试错学会抵达终点？' },
      { label: '方法思路', value: '使用 Q-learning，让智能体在探索与利用之间逐步形成策略。' },
      { label: '当前进展', value: '已完成 9×7 迷宫教学演示，可观察训练轮次、探索比例和最短步数。' },
      { label: '下一步计划', value: '改变地图与奖励设计，比较不同参数对成功率、收敛速度和策略稳定性的影响。' }
    ],
    media: { icon: '🎞️', text: '奖励曲线 · 可训练迷宫 · Q-learning 实时指标' }
  }
];
