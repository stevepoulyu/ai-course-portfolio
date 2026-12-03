// ===== 机器学习互动实验室：真实算法在浏览器内运行 =====
(function () {
  'use strict';
  const root = document.getElementById('detailRoot');
  if (!root || document.body.dataset.project !== 'machine-learning') return;
  const W = 720, H = 440, PAD = 34;
  const plotW = W - PAD * 2, plotH = H - PAD * 2;
  const colors = ['#5b7eda', '#da7491', '#45a98b', '#d59a45', '#9677cf'];
  let activeTab = 'classification';
  let classificationToken = 0;
  let kmeansTimer = null;
  let sandboxToken = 0;
  const $ = id => document.getElementById(id);

  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mapX = x => PAD + x * plotW;
  const mapY = y => H - PAD - y * plotH;
  const unmap = (px, py) => [clamp((px - PAD) / plotW, 0, 1), clamp((H - PAD - py) / plotH, 0, 1)];
  const rand = (a, b) => a + Math.random() * (b - a);
  const gaussian = () => Math.sqrt(-2 * Math.log(Math.random() || 1e-9)) * Math.cos(2 * Math.PI * Math.random());

  function sectionMarkup() {
    return `<section class="ml-lab-section theme-ml" id="ml-lab" aria-labelledby="mlLabHeading">
      <div class="ml-lab-inner">
        <div class="ml-lab-heading">
          <div><div class="section-kicker">MACHINE LEARNING PLAYGROUND</div><h2 id="mlLabHeading">机器学习互动实验室</h2></div>
          <p>不只读定义。亲手添加样本、训练模型、调整参数，观察数据如何变成预测，以及模型为什么会过拟合。</p>
        </div>
        <div class="ml-lab-tabs" role="tablist" aria-label="选择实验">
          <button class="ml-lab-tab" id="mlTabClassification" type="button" role="tab" data-ml-tab="classification" aria-selected="true" aria-controls="mlPaneClassification">① 分类实验室</button>
          <button class="ml-lab-tab" id="mlTabClustering" type="button" role="tab" data-ml-tab="clustering" aria-selected="false" aria-controls="mlPaneClustering" tabindex="-1">② K-means 聚类</button>
          <button class="ml-lab-tab" id="mlTabSandbox" type="button" role="tab" data-ml-tab="sandbox" aria-selected="false" aria-controls="mlPaneSandbox" tabindex="-1">③ 训练流程沙盘</button>
        </div>
        <div class="ml-lab-panel" id="mlPaneClassification" role="tabpanel" aria-labelledby="mlTabClassification">
          <div class="ml-lab-intro"><div><h3>监督学习：让模型画出分界线</h3><p>选择类别后点击画布添加样本，再训练逻辑回归。模型会根据两类样本学习一条线性决策边界。</p></div><span class="ml-demo-badge">LOGISTIC REGRESSION</span></div>
          <div class="ml-workspace">
            <div><div class="ml-canvas-wrap"><canvas id="classificationCanvas" width="${W}" height="${H}" aria-label="分类实验画布，点击添加样本"></canvas><span class="ml-canvas-caption">点击画布添加当前类别的样本</span></div>
              <div class="ml-legend"><span><i style="background:#5b7eda"></i>类别 A</span><span><i style="background:#da7491"></i>类别 B</span><span>背景颜色表示模型预测概率</span></div>
              <div class="ml-metrics"><div class="ml-metric"><span>训练准确率</span><strong id="classificationAccuracy">—</strong></div><div class="ml-metric"><span>交叉熵损失</span><strong id="classificationLoss">—</strong></div><div class="ml-metric"><span>训练轮次</span><strong id="classificationEpoch">0</strong></div></div>
              <p class="ml-status" id="classificationStatus" aria-live="polite">已生成示例数据。可以添加样本后开始训练。</p>
            </div>
            <div class="ml-controls">
              <div class="ml-control-group"><div class="ml-control-label"><span>添加样本类别</span></div><div class="ml-button-row"><button class="ml-btn class-a" id="classA" type="button" aria-pressed="true">● 类别 A</button><button class="ml-btn class-b" id="classB" type="button" aria-pressed="false">● 类别 B</button></div></div>
              <div class="ml-control-group"><label class="ml-control-label" for="classLr"><span>学习率</span><output id="classLrValue">0.50</output></label><input class="ml-range" id="classLr" type="range" min="0.05" max="1.5" step="0.05" value="0.5" /></div>
              <div class="ml-control-group"><div class="ml-button-row"><button class="ml-btn primary" id="classTrain" type="button">开始训练</button><button class="ml-btn" id="classRandom" type="button">随机数据</button><button class="ml-btn" id="classClear" type="button">清空</button></div></div>
              <div class="ml-control-group"><div class="ml-formula">σ(z) = 1 / (1 + e⁻ᶻ)<br>z = w₀ + w₁x + w₂y</div></div>
            </div>
          </div>
          <p class="ml-note">这是线性分类器：如果两类样本交错复杂，一条直线可能无法完全分开。这正好能帮助你理解模型容量与数据分布的关系。</p>
        </div>
        <div class="ml-lab-panel" id="mlPaneClustering" role="tabpanel" aria-labelledby="mlTabClustering" hidden>
          <div class="ml-lab-intro"><div><h3>无监督学习：让数据自己分组</h3><p>点击画布添加无标签数据，选择 K 值后运行 K-means。观察簇中心如何一步步移动到簇的平均位置。</p></div><span class="ml-demo-badge">K-MEANS</span></div>
          <div class="ml-workspace">
            <div><div class="ml-canvas-wrap"><canvas id="clusteringCanvas" width="${W}" height="${H}" aria-label="聚类实验画布，点击添加数据点"></canvas><span class="ml-canvas-caption">点击画布添加无标签数据点</span></div>
              <div class="ml-legend" id="clusterLegend"></div>
              <div class="ml-metrics"><div class="ml-metric"><span>数据点</span><strong id="clusterCount">0</strong></div><div class="ml-metric"><span>簇数量 K</span><strong id="clusterK">3</strong></div><div class="ml-metric"><span>簇内平方和</span><strong id="clusterInertia">—</strong></div></div>
              <p class="ml-status" id="clusterStatus" aria-live="polite">已生成无标签样本，点击运行查看聚类过程。</p>
            </div>
            <div class="ml-controls">
              <div class="ml-control-group"><label class="ml-control-label" for="clusterKRange"><span>K 值</span><output id="clusterKValue">3</output></label><input class="ml-range" id="clusterKRange" type="range" min="2" max="5" step="1" value="3" /></div>
              <div class="ml-control-group"><div class="ml-button-row"><button class="ml-btn primary" id="clusterRun" type="button">运行聚类</button><button class="ml-btn" id="clusterStep" type="button">单步迭代</button><button class="ml-btn" id="clusterRandom" type="button">随机数据</button><button class="ml-btn" id="clusterClear" type="button">清空</button></div></div>
              <div class="ml-control-group"><div class="ml-formula">1. 初始化 K 个中心<br>2. 点分配给最近中心<br>3. 中心移动到自己簇的均值<br>4. 重复直到收敛</div></div>
            </div>
          </div>
          <p class="ml-note">K-means 需要提前指定 K，并且对初始中心敏感。尝试增加或减少 K，观察簇内平方和与分组结果如何变化。</p>
        </div>
        <div class="ml-lab-panel" id="mlPaneSandbox" role="tabpanel" aria-labelledby="mlTabSandbox" hidden>
          <div class="ml-lab-intro"><div><h3>模型评估：在“记住”与“学会”之间</h3><p>用多项式回归拟合带噪声的数据。调整阶数、样本量和训练轮数，比较训练误差与测试误差。</p></div><span class="ml-demo-badge">POLYNOMIAL REGRESSION</span></div>
          <div class="ml-workspace">
            <div><div class="ml-canvas-wrap"><canvas id="sandboxCanvas" width="${W}" height="${H}" aria-label="训练流程沙盘曲线图"></canvas><span class="ml-canvas-caption">虚线为真实规律，实线为模型拟合</span></div>
              <div class="ml-legend"><span><i style="background:#5b7eda"></i>训练样本</span><span><i style="background:#da7491"></i>测试样本</span><span>虚线：真实规律</span></div>
              <div class="ml-metrics"><div class="ml-metric"><span>训练 MSE</span><strong id="sandboxTrainMse">—</strong></div><div class="ml-metric"><span>测试 MSE</span><strong id="sandboxTestMse">—</strong></div><div class="ml-metric"><span>多项式阶数</span><strong id="sandboxDegreeMetric">3</strong></div></div>
              <canvas class="ml-error-chart" id="sandboxErrorChart" width="${W}" height="120" aria-label="训练与测试误差曲线"></canvas>
              <p class="ml-status" id="sandboxStatus" aria-live="polite">调整参数后点击训练，观察模型拟合与泛化误差。</p>
            </div>
            <div class="ml-controls">
              <div class="ml-control-group"><label class="ml-control-label" for="sandboxDegree"><span>多项式阶数</span><output id="sandboxDegreeValue">3</output></label><input class="ml-range" id="sandboxDegree" type="range" min="1" max="7" step="1" value="3" /></div>
              <div class="ml-control-group"><label class="ml-control-label" for="sandboxSamples"><span>训练样本数</span><output id="sandboxSamplesValue">40</output></label><input class="ml-range" id="sandboxSamples" type="range" min="12" max="100" step="4" value="40" /></div>
              <div class="ml-control-group"><label class="ml-control-label" for="sandboxNoise"><span>噪声强度</span><output id="sandboxNoiseValue">0.18</output></label><input class="ml-range" id="sandboxNoise" type="range" min="0" max="0.5" step="0.02" value="0.18" /></div>
              <div class="ml-control-group"><label class="ml-control-label" for="sandboxEpochs"><span>训练轮次</span><output id="sandboxEpochsValue">800</output></label><input class="ml-range" id="sandboxEpochs" type="range" min="100" max="2000" step="100" value="800" /></div>
              <div class="ml-control-group"><label class="ml-control-label" for="sandboxLr"><span>学习率</span><output id="sandboxLrValue">0.50</output></label><input class="ml-range" id="sandboxLr" type="range" min="0.05" max="1.5" step="0.05" value="0.5" /></div>
              <div class="ml-control-group"><div class="ml-button-row"><button class="ml-btn primary" id="sandboxTrain" type="button">训练模型</button><button class="ml-btn" id="sandboxRegenerate" type="button">重新生成数据</button></div></div>
              <div class="ml-diagnosis" id="sandboxDiagnosis">等待训练结果。</div>
            </div>
          </div>
          <p class="ml-note">测试集不参与训练。如果训练误差继续下降，但测试误差开始上升，通常说明模型过拟合；如果两者都高，则可能欠拟合。</p>
        </div>
      </div>
    </section>`;
  }

  function setupCanvas(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#f4f7fd'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(125,143,199,.16)'; ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
      ctx.beginPath(); ctx.moveTo(PAD + plotW * i / 10, PAD); ctx.lineTo(PAD + plotW * i / 10, H - PAD); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(PAD, PAD + plotH * i / 10); ctx.lineTo(W - PAD, PAD + plotH * i / 10); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(90,105,150,.35)'; ctx.strokeRect(PAD, PAD, plotW, plotH);
    return ctx;
  }

  // ---------- 分类：逻辑回归 ----------
  const classification = { points: [], selected: 0, weights: [0, 0, 0], epoch: 0, loss: 0, accuracy: 0, training: false };
  const sigmoid = z => 1 / (1 + Math.exp(-clamp(z, -40, 40)));
  function predictClassification(x, y, weights = classification.weights) { return sigmoid(weights[0] + weights[1] * x + weights[2] * y); }
  function classificationMetrics() {
    if (!classification.points.length) return { accuracy: 0, loss: 0 };
    let correct = 0, loss = 0;
    for (const p of classification.points) {
      const prob = predictClassification(p.x, p.y);
      if ((prob >= .5 ? 1 : 0) === p.label) correct++;
      loss += -(p.label * Math.log(prob + 1e-9) + (1 - p.label) * Math.log(1 - prob + 1e-9));
    }
    return { accuracy: correct / classification.points.length, loss: loss / classification.points.length };
  }
  function trainClassificationBatch(rate) {
    const grad = [0, 0, 0];
    for (const p of classification.points) {
      const error = predictClassification(p.x, p.y) - p.label;
      grad[0] += error; grad[1] += error * p.x; grad[2] += error * p.y;
    }
    const n = Math.max(1, classification.points.length);
    for (let i = 0; i < 3; i++) classification.weights[i] -= rate * grad[i] / n;
    classification.epoch++;
    const metrics = classificationMetrics();
    classification.loss = metrics.loss; classification.accuracy = metrics.accuracy;
  }
  function drawClassification() {
    const ctx = setupCanvas($('classificationCanvas'));
    if (classification.points.length) {
      const cell = 12;
      for (let y = PAD; y < H - PAD; y += cell) for (let x = PAD; x < W - PAD; x += cell) {
        const [nx, ny] = unmap(x + cell / 2, y + cell / 2);
        const prob = predictClassification(nx, ny);
        ctx.fillStyle = prob >= .5 ? `rgba(218,116,145,${.025 + prob * .09})` : `rgba(91,126,218,${.025 + (1 - prob) * .09})`;
        ctx.fillRect(x, y, cell, cell);
      }
    }
    for (const p of classification.points) {
      ctx.beginPath(); ctx.arc(mapX(p.x), mapY(p.y), 5.5, 0, Math.PI * 2);
      ctx.fillStyle = p.label ? '#da7491' : '#5b7eda'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2; ctx.stroke();
    }
    $('classificationAccuracy').textContent = classification.points.length ? (classification.accuracy * 100).toFixed(1) + '%' : '—';
    $('classificationLoss').textContent = classification.points.length ? classification.loss.toFixed(3) : '—';
    $('classificationEpoch').textContent = classification.epoch;
  }
  function generateClassification() {
    classificationToken++; classification.training = false; classification.weights = [0, 0, 0]; classification.epoch = 0;
    classification.points = [];
    for (let i = 0; i < 70; i++) classification.points.push({ x: clamp(.28 + gaussian() * .11, .03, .97), y: clamp(.68 + gaussian() * .11, .03, .97), label: 0 });
    for (let i = 0; i < 70; i++) classification.points.push({ x: clamp(.72 + gaussian() * .11, .03, .97), y: clamp(.32 + gaussian() * .11, .03, .97), label: 1 });
    classification.loss = classificationMetrics().loss;
    $('classTrain').disabled = false; $('classTrain').textContent = '开始训练';
    $('classificationStatus').textContent = '已生成两组示例样本。也可以点击画布添加自己的数据。';
    drawClassification();
  }
  function trainClassification() {
    if (classification.points.length < 2 || classification.training) return;
    classification.training = true;
    const token = ++classificationToken;
    $('classTrain').disabled = true; $('classTrain').textContent = '训练中…';
    $('classificationStatus').textContent = '模型正在根据样本误差调整权重…';
    const rate = Number($('classLr').value);
    function frame() {
      if (token !== classificationToken) return;
      for (let i = 0; i < 4; i++) trainClassificationBatch(rate);
      drawClassification();
      if (classification.epoch < 300) requestAnimationFrame(frame);
      else {
        classification.training = false; $('classTrain').disabled = false; $('classTrain').textContent = '继续训练';
        $('classificationStatus').textContent = `训练完成：准确率 ${(classification.accuracy * 100).toFixed(1)}%，损失 ${classification.loss.toFixed(3)}。可以继续添加样本观察边界变化。`;
      }
    }
    requestAnimationFrame(frame);
  }

  // ---------- K-means ----------
  const clustering = { points: [], k: 3, centers: [], assignments: [], inertia: 0, iteration: 0 };
  function clusterDistance(a, b) { return (a.x - b.x) ** 2 + (a.y - b.y) ** 2; }
  function initCenters() {
    clustering.centers = [{ ...clustering.points[Math.floor(Math.random() * clustering.points.length)] }];
    while (clustering.centers.length < clustering.k) {
      const weights = clustering.points.map(p => Math.min(...clustering.centers.map(c => clusterDistance(p, c))));
      let pick = Math.random() * weights.reduce((a, b) => a + b, 0);
      for (let i = 0; i < weights.length; i++) { pick -= weights[i]; if (pick <= 0) { clustering.centers.push({ ...clustering.points[i] }); break; } }
    }
    clustering.assignments = []; clustering.inertia = 0; clustering.iteration = 0;
  }
  function kmeansStep() {
    if (!clustering.points.length) return false;
    if (!clustering.centers.length || clustering.centers.length !== clustering.k) initCenters();
    let moved = false, inertia = 0;
    const sums = Array.from({ length: clustering.k }, () => ({ x: 0, y: 0, n: 0 }));
    clustering.assignments = clustering.points.map(p => {
      let best = 0, bestDist = Infinity;
      clustering.centers.forEach((c, i) => { const d = clusterDistance(p, c); if (d < bestDist) { bestDist = d; best = i; } });
      inertia += bestDist; sums[best].x += p.x; sums[best].y += p.y; sums[best].n++;
      return best;
    });
    clustering.centers = clustering.centers.map((c, i) => {
      if (!sums[i].n) return c;
      const next = { x: sums[i].x / sums[i].n, y: sums[i].y / sums[i].n };
      if (clusterDistance(c, next) > 1e-8) moved = true;
      return next;
    });
    clustering.inertia = inertia; clustering.iteration++;
    drawClustering();
    return moved;
  }
  function drawClustering() {
    const ctx = setupCanvas($('clusteringCanvas'));
    clustering.points.forEach((p, i) => {
      const assignment = clustering.assignments[i];
      ctx.beginPath(); ctx.arc(mapX(p.x), mapY(p.y), 4.5, 0, Math.PI * 2);
      ctx.fillStyle = assignment === undefined ? '#9aa7bf' : colors[assignment]; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.5; ctx.stroke();
    });
    clustering.centers.forEach((c, i) => {
      const x = mapX(c.x), y = mapY(c.y);
      ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 9, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 9, y); ctx.closePath();
      ctx.fillStyle = colors[i]; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#35415e'; ctx.font = 'bold 12px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(i + 1, x, y - 14);
    });
    $('clusterCount').textContent = clustering.points.length; $('clusterK').textContent = clustering.k;
    $('clusterInertia').textContent = clustering.centers.length ? clustering.inertia.toFixed(2) : '—';
    $('clusterLegend').innerHTML = colors.slice(0, clustering.k).map((color, i) => `<span><i style="background:${color}"></i>簇 ${i + 1}</span>`).join('');
  }
  function generateClustering() {
    clearInterval(kmeansTimer); clustering.points = []; clustering.centers = []; clustering.assignments = [];
    const centers = Array.from({ length: 4 }, () => ({ x: rand(.15, .85), y: rand(.15, .85) }));
    for (let i = 0; i < 75; i++) { const c = centers[i % centers.length]; clustering.points.push({ x: clamp(c.x + gaussian() * .055, .02, .98), y: clamp(c.y + gaussian() * .055, .02, .98) }); }
    $('clusterRun').disabled = false; $('clusterStep').disabled = false;
    $('clusterStatus').textContent = '已生成无标签样本。选择 K 值后运行，观察中心移动。'; drawClustering();
  }
  function runClustering() {
    if (clustering.points.length < clustering.k) {
      $('clusterStatus').textContent = `数据点不足：K=${clustering.k} 时至少需要 ${clustering.k} 个点，请先添加样本或降低 K。`;
      return;
    }
    clearInterval(kmeansTimer); initCenters(); drawClustering();
    $('clusterRun').disabled = true; $('clusterStep').disabled = true;
    $('clusterStatus').textContent = '正在迭代：分配数据点 → 更新簇中心…';
    let stable = false;
    kmeansTimer = setInterval(() => {
      const moved = kmeansStep();
      if (!moved && clustering.iteration > 1) stable = true;
      if (stable || clustering.iteration >= 30) {
        clearInterval(kmeansTimer); $('clusterRun').disabled = false; $('clusterStep').disabled = false;
        $('clusterStatus').textContent = `聚类收敛，共 ${clustering.iteration} 次迭代，簇内平方和 ${clustering.inertia.toFixed(2)}。试试改变 K 值。`;
      }
    }, 260);
  }

  // ---------- 多项式回归沙盘 ----------
  const sandbox = { train: [], test: [], weights: [], degree: 3, history: [] };
  const trueY = x => .5 + .27 * Math.sin(2 * Math.PI * x) + .12 * Math.cos(4 * Math.PI * x);
  function features(x, degree) { return Array.from({ length: degree + 1 }, (_, i) => x ** i); }
  function predictSandbox(x, weights = sandbox.weights) { return features(x, sandbox.degree).reduce((sum, value, i) => sum + value * (weights[i] || 0), 0); }
  function mse(data, weights) { return data.length ? data.reduce((sum, p) => sum + (predictSandbox(p.x, weights) - p.y) ** 2, 0) / data.length : 0; }
  function generateSandbox() {
    sandboxToken++; const n = Number($('sandboxSamples').value), noise = Number($('sandboxNoise').value);
    sandbox.train = []; sandbox.test = [];
    for (let i = 0; i < n + Math.round(n * .4); i++) {
      const x = rand(.02, .98), point = { x, y: trueY(x) + gaussian() * noise };
      (i < n ? sandbox.train : sandbox.test).push(point);
    }
    sandbox.degree = Number($('sandboxDegree').value); sandbox.weights = Array(sandbox.degree + 1).fill(0); sandbox.history = [];
    $('sandboxTrain').disabled = false; $('sandboxTrain').textContent = '训练模型';
    $('sandboxStatus').textContent = '数据已生成。蓝色点用于训练，粉色点只用于评估。';
    $('sandboxDiagnosis').textContent = '等待训练结果。'; updateSandboxMetrics(); drawSandbox(); drawErrorChart();
  }
  function updateSandboxMetrics() {
    const train = mse(sandbox.train), test = mse(sandbox.test);
    $('sandboxTrainMse').textContent = train.toFixed(4); $('sandboxTestMse').textContent = test.toFixed(4); $('sandboxDegreeMetric').textContent = sandbox.degree;
  }
  function trainSandboxBatch(rate) {
    const grad = Array(sandbox.degree + 1).fill(0);
    for (const p of sandbox.train) {
      const f = features(p.x, sandbox.degree), error = predictSandbox(p.x) - p.y;
      for (let j = 0; j < f.length; j++) grad[j] += error * f[j];
    }
    // 多项式特征之间存在较强相关性，使用保守步长避免高阶模型数值发散。
    const stableRate = rate * 0.35;
    for (let j = 0; j < grad.length; j++) sandbox.weights[j] -= stableRate * grad[j] / sandbox.train.length;
  }
  function drawSandbox() {
    const ctx = setupCanvas($('sandboxCanvas'));
    const minY = -.35, maxY = 1.15;
    const yMap = y => H - PAD - (clamp(y, minY, maxY) - minY) / (maxY - minY) * plotH;
    ctx.strokeStyle = 'rgba(90,105,150,.45)'; ctx.setLineDash([5, 5]); ctx.beginPath();
    for (let i = 0; i <= 100; i++) { const x = i / 100; i ? ctx.lineTo(mapX(x), yMap(trueY(x))) : ctx.moveTo(mapX(x), yMap(trueY(x))); }
    ctx.stroke(); ctx.setLineDash([]);
    if (sandbox.weights.length) {
      ctx.strokeStyle = '#6e63c7'; ctx.lineWidth = 3; ctx.beginPath();
      for (let i = 0; i <= 160; i++) { const x = i / 160; i ? ctx.lineTo(mapX(x), yMap(predictSandbox(x))) : ctx.moveTo(mapX(x), yMap(predictSandbox(x))); }
      ctx.stroke();
    }
    for (const [data, color] of [[sandbox.train, '#5b7eda'], [sandbox.test, '#da7491']]) for (const p of data) {
      ctx.beginPath(); ctx.arc(mapX(p.x), yMap(p.y), 4, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
  function drawErrorChart() {
    const canvas = $('sandboxErrorChart'), ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!sandbox.history.length) return;
    const maxError = Math.max(...sandbox.history.flatMap(h => [h.train, h.test]), .01);
    const xMap = i => 10 + i / Math.max(1, sandbox.history.length - 1) * (canvas.width - 20);
    const yMap = value => canvas.height - 10 - value / maxError * (canvas.height - 20);
    for (const [key, color] of [['train', '#5b7eda'], ['test', '#da7491']]) {
      ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = 2;
      sandbox.history.forEach((h, i) => i ? ctx.lineTo(xMap(i), yMap(h[key])) : ctx.moveTo(xMap(i), yMap(h[key]))); ctx.stroke();
    }
    ctx.fillStyle = '#66738e'; ctx.font = '10px Nunito, sans-serif'; ctx.fillText('训练轮次 →', 10, 12);
  }
  function trainSandbox() {
    if (!sandbox.train.length) return;
    sandboxToken++; const token = sandboxToken, epochs = Number($('sandboxEpochs').value), rate = Number($('sandboxLr').value);
    sandbox.degree = Number($('sandboxDegree').value); sandbox.weights = Array(sandbox.degree + 1).fill(0); sandbox.history = [];
    $('sandboxTrain').disabled = true; $('sandboxTrain').textContent = '训练中…';
    $('sandboxStatus').textContent = '模型正在最小化训练误差…';
    let epoch = 0;
    function frame() {
      if (token !== sandboxToken) return;
      for (let i = 0; i < 10; i++) { trainSandboxBatch(rate); epoch++; }
      if (epoch % 20 === 0 || epoch >= epochs) sandbox.history.push({ train: mse(sandbox.train), test: mse(sandbox.test) });
      updateSandboxMetrics(); drawSandbox(); drawErrorChart();
      if (epoch < epochs) requestAnimationFrame(frame);
      else {
        const train = mse(sandbox.train), test = mse(sandbox.test), ratio = test / Math.max(train, 1e-6);
        let diagnosis = '训练集与测试集表现接近，模型拟合较为均衡。';
        if (ratio > 2.2 && sandbox.degree >= 4) diagnosis = '测试误差明显高于训练误差，可能过拟合：高阶多项式记住了训练噪声。';
        else if (train > .035) diagnosis = '训练误差仍然较高，可能欠拟合：可以尝试提高阶数或增加训练轮次。';
        else if (test < .02) diagnosis = '训练与测试误差都较低，说明模型较好地学到了数据规律。';
        $('sandboxDiagnosis').textContent = diagnosis;
        $('sandboxStatus').textContent = `训练完成：训练 MSE ${train.toFixed(4)}，测试 MSE ${test.toFixed(4)}。`;
        $('sandboxTrain').disabled = false; $('sandboxTrain').textContent = '重新训练';
      }
    }
    requestAnimationFrame(frame);
  }

  // ---------- 标签页与事件 ----------
  function switchTab(tab, focus) {
    activeTab = tab;
    document.querySelectorAll('[data-ml-tab]').forEach(button => {
      const selected = button.dataset.mlTab === tab;
      button.setAttribute('aria-selected', String(selected)); button.tabIndex = selected ? 0 : -1;
      if (selected && focus) button.focus();
    });
    for (const name of ['Classification', 'Clustering', 'Sandbox']) $('mlPane' + name).hidden = name.toLowerCase() !== tab;
    if (tab === 'classification') drawClassification();
    if (tab === 'clustering') drawClustering();
    if (tab === 'sandbox') { drawSandbox(); drawErrorChart(); }
  }

  function bindEvents() {
    document.querySelectorAll('[data-ml-tab]').forEach(button => {
      button.addEventListener('click', () => switchTab(button.dataset.mlTab, false));
      button.addEventListener('keydown', event => {
        const tabs = ['classification', 'clustering', 'sandbox']; const index = tabs.indexOf(activeTab);
        if (event.key === 'ArrowRight') switchTab(tabs[(index + 1) % 3], true);
        if (event.key === 'ArrowLeft') switchTab(tabs[(index + 2) % 3], true);
      });
    });
    for (const [id, label] of [['classA', 0], ['classB', 1]]) $(id).addEventListener('click', () => {
      classification.selected = label; $('classA').setAttribute('aria-pressed', String(label === 0)); $('classB').setAttribute('aria-pressed', String(label === 1));
    });
    $('classificationCanvas').addEventListener('click', event => {
      const rect = event.currentTarget.getBoundingClientRect(), [x, y] = unmap((event.clientX - rect.left) / rect.width * W, (event.clientY - rect.top) / rect.height * H);
      classification.points.push({ x, y, label: classification.selected }); drawClassification();
      $('classificationStatus').textContent = `已添加一个类别 ${classification.selected ? 'B' : 'A'} 样本，当前共 ${classification.points.length} 个点。`;
    });
    $('classLr').addEventListener('input', event => { $('classLrValue').textContent = Number(event.target.value).toFixed(2); });
    $('classTrain').addEventListener('click', trainClassification);
    $('classRandom').addEventListener('click', generateClassification);
    $('classClear').addEventListener('click', () => {
      classificationToken++; classification.points = []; classification.weights = [0, 0, 0]; classification.epoch = 0; classification.training = false;
      $('classTrain').disabled = false; $('classTrain').textContent = '开始训练'; $('classificationStatus').textContent = '画布已清空。选择类别后点击添加样本。'; drawClassification();
    });
    $('clusteringCanvas').addEventListener('click', event => {
      const rect = event.currentTarget.getBoundingClientRect(), [x, y] = unmap((event.clientX - rect.left) / rect.width * W, (event.clientY - rect.top) / rect.height * H);
      clustering.points.push({ x, y }); clustering.centers = []; clustering.assignments = []; drawClustering();
      $('clusterStatus').textContent = `已添加数据点，当前共 ${clustering.points.length} 个。重新运行聚类以更新结果。`;
    });
    $('clusterKRange').addEventListener('input', event => {
      clustering.k = Number(event.target.value); clustering.centers = []; clustering.assignments = []; $('clusterKValue').textContent = clustering.k; drawClustering();
    });
    $('clusterRun').addEventListener('click', runClustering);
    $('clusterStep').addEventListener('click', () => {
      clearInterval(kmeansTimer);
      if (clustering.points.length < clustering.k) { $('clusterStatus').textContent = `数据点不足：至少需要 ${clustering.k} 个点。`; return; }
      kmeansStep(); $('clusterStatus').textContent = `已完成第 ${clustering.iteration} 次迭代。`;
    });
    $('clusterRandom').addEventListener('click', generateClustering);
    $('clusterClear').addEventListener('click', () => {
      clearInterval(kmeansTimer); clustering.points = []; clustering.centers = []; clustering.assignments = []; $('clusterRun').disabled = false; $('clusterStep').disabled = false;
      $('clusterStatus').textContent = '画布已清空。点击添加数据点，至少需要 K 个点。'; drawClustering();
    });
    for (const name of ['Degree', 'Samples', 'Noise', 'Epochs', 'Lr']) {
      $('sandbox' + name).addEventListener('input', event => {
        const decimals = name === 'Samples' || name === 'Epochs' ? 0 : name === 'Noise' || name === 'Lr' ? 2 : 0;
        $('sandbox' + name + 'Value').textContent = Number(event.target.value).toFixed(decimals);
        if (name === 'Degree' || name === 'Samples' || name === 'Noise') generateSandbox();
      });
    }
    $('sandboxTrain').addEventListener('click', trainSandbox);
    $('sandboxRegenerate').addEventListener('click', generateSandbox);
  }

  const visualSection = root.querySelector('.detail-visual-section');
  const host = document.createElement('div'); host.innerHTML = sectionMarkup(); const section = host.firstElementChild;
  if (visualSection) visualSection.insertAdjacentHTML('afterend', section.outerHTML);
  else root.appendChild(section);
  bindEvents(); generateClassification(); generateClustering(); generateSandbox();
})();
