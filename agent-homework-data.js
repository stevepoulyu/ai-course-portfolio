// AI 作业演示台的示例题目与分步解答。用于展示 Agent 协作方式，不是真实作业提交记录。
window.AGENT_HOMEWORK_PROBLEMS = [
  {
    id: 'python-dedup',
    subject: 'python',
    subjectLabel: 'Python',
    number: '01',
    title: '列表去重并保留原顺序',
    question: '给定列表 nums = [3, 1, 3, 2, 1, 5]，编写代码去除重复元素，并保留每个元素第一次出现的顺序。',
    expected: '[3, 1, 2, 5]',
    code: `nums = [3, 1, 3, 2, 1, 5]
result = list(dict.fromkeys(nums))
print(result)`,
    steps: [
      '明确约束：去重之后还要保留原顺序，不能直接使用无序集合。',
      '利用字典键的唯一性保存元素，同时利用 Python 3.7+ 字典的插入顺序保留首次出现的位置。',
      '用 dict.fromkeys(nums) 生成以原列表元素为键的字典，再通过 list() 取回所有键。',
      '运行验证，输出 [3, 1, 2, 5]，与预期一致。'
    ],
    check: '边界检查：空列表会返回 []；列表中含有不可哈希元素时，需要改用其他去重策略。'
  },
  {
    id: 'python-sum',
    subject: 'python',
    subjectLabel: 'Python',
    number: '02',
    title: '统计列表中偶数的和',
    question: '编写函数 even_sum(numbers)，返回列表中所有偶数的和。例如 even_sum([1, 2, 3, 4, 6]) 的结果应为 12。',
    expected: '12',
    code: `def even_sum(numbers):
    return sum(n for n in numbers if n % 2 == 0)

print(even_sum([1, 2, 3, 4, 6]))`,
    steps: [
      '把问题拆成三个小任务：遍历列表、筛选偶数、求和。',
      '使用生成表达式 n for n in numbers 遍历每个元素。',
      '通过 n % 2 == 0 判断偶数，负数中的偶数也会被正确选中。',
      '将筛选结果交给 sum()，测试样例得到 12。'
    ],
    check: '边界检查：空列表的和为 0；如果输入不是数字列表，需要先补充类型校验。'
  },
  {
    id: 'math-limit',
    subject: 'math',
    subjectLabel: '高等数学',
    number: '03',
    title: '重要极限',
    question: '计算极限：lim(x→0) sin x / x，并说明它为什么不能直接把 x = 0 代入。',
    expected: '1',
    code: `lim  sin x      1
x→0  ───── =  1
       x`,
    steps: [
      '观察形式：当 x→0 时，分子 sin x 与分母 x 都趋近于 0，属于 0/0 型未定式。',
      '不能直接代入 x = 0，因为分母在 x = 0 时无定义。',
      '利用第一个重要极限：lim(x→0) sin x / x = 1，其中角度使用弧度制。',
      '因此原极限等于 1。也可以用洛必达法则验证：分子分母分别求导后得到 cos x，其在 x→0 时为 1。'
    ],
    check: '概念提醒：这个极限成立的关键是 sin x 与 x 使用相同的弧度单位。'
  },
  {
    id: 'math-derivative',
    subject: 'math',
    subjectLabel: '高等数学',
    number: '04',
    title: '函数求导',
    question: '设 y = x²eˣ，求 dy/dx，并写出使用的求导法则。',
    expected: 'eˣ(x² + 2x)',
    code: `y = x² · eˣ

y′ = (x²)′ · eˣ + x² · (eˣ)′
   = 2x · eˣ + x² · eˣ
   = eˣ(x² + 2x)`,
    steps: [
      '识别函数结构：x² 与 eˣ 的乘积，应使用乘积求导法则。',
      '乘积法则：(uv)′ = u′v + uv′。',
      '令 u = x²、v = eˣ，则 u′ = 2x、v′ = eˣ。',
      '代入并合并同类项，得到 y′ = eˣ(x² + 2x)。'
    ],
    check: '易错点：不能只对 x² 求导而漏掉 eˣ，乘积中的两个因子都需要参与求导。'
  }
];
