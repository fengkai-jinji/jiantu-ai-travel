/* v3 问答页：复用现有知识库接口与原型的三栏布局。 */
(function () {
  var root = document.getElementById('page-qa');
  if (!root) return;
  var topics = ['怎样提供帮助', '认识视障与无障碍', '设施与公共交通', '陪同出行', '景点与出游'];
  var examples = {
    '怎样提供帮助': [
      ['先询问再帮忙', '遇到视障人士需要帮助时，应该先怎么询问？'],
      ['怎样描述方向', '给视障人士指路时，怎样清楚地描述方向？'],
      ['陪同时怎么沟通', '陪同视障朋友出行时，怎样沟通更合适？']
    ],
    '认识视障与无障碍': [
      ['视障等于全盲吗', '视障人士一定完全看不见吗？'],
      ['什么是数字无障碍', '什么是数字无障碍？'],
      ['无障碍环境建设法', '无障碍环境建设法涉及哪些无障碍要求？']
    ],
    '设施与公共交通': [
      ['电梯信息怎么确认', '出发前怎样确认地铁站无障碍电梯是否可用？'],
      ['导盲犬能进地铁吗', '导盲犬可以进入地铁站吗？'],
      ['盲道被占怎么办', '盲道被占用时可以向哪里反映？']
    ],
    '陪同出行': [
      ['陌生场所怎么准备', '陪同视障朋友去陌生场所，出发前需要确认什么？'],
      ['公交陪同怎么做', '陪同视障朋友乘坐公共交通时要注意什么？'],
      ['陪同时怎么沟通', '陪同视障朋友出行时，怎样沟通更合适？']
    ],
    '景点与出游': [
      ['雨花台出游准备', '去雨花台风景区出游，出发前应核实哪些无障碍信息？'],
      ['中山陵出游准备', '去中山陵出游，出发前应核实哪些无障碍信息？'],
      ['南京博物院参观', '去南京博物院参观，出发前应核实哪些无障碍信息？']
    ]
  };
  var topic = topics[2];
  var drafts = {};
  var busy = false;
  var active = null;
  var history = {};
  var current = null;
  var input = document.getElementById('qaInput');
  var answer = document.getElementById('qaAnswer');
  var insufficient = document.getElementById('qaInsufficient');
  var sources = document.getElementById('qaSources');
  var exampleButtons = root.querySelectorAll('.example-q button');
  function renderTopic() {
    input.value = drafts[topic] === undefined ? examples[topic][0][1] : drafts[topic];
    exampleButtons.forEach(function (button, index) {
      button.textContent = examples[topic][index][0];
      button.dataset.example = examples[topic][index][1];
    });
    root.querySelector('.panel[aria-label="问题与回答"] .panel-sub').textContent =
      '当前主题：' + topic + '。可修改问题或选择下方示例';
    root.querySelector('#qaIdle h3').textContent = '已选择「' + topic + '」';
    root.querySelector('#qaIdle p').textContent = '选择示例问题或输入自己的问题，再提交检索本主题的资料。';
    root.querySelector('#qaSourcesEmpty p').textContent = '等待检索「' + topic + '」的资料。提交问题后，这里会列出来源与核验状态。';
  }
  function el(tag, className, value) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = value;
    return node;
  }
  function state(name) {
    ['Idle', 'Loading', 'Answer', 'Insufficient'].forEach(function (key) {
      document.getElementById('qa' + key).hidden = key.toLowerCase() !== name;
    });
    document.getElementById('qaSourcesEmpty').hidden = name === 'answer';
    sources.hidden = name !== 'answer';
    document.getElementById('evidenceLine').classList.toggle('done', name === 'answer');
  }
  function addSource(source, index) {
    var card = el('article', 'source-card');
    card.appendChild(el('h4', '', (index + 1) + '. ' + source.title));
    var meta = el('dl', 'source-meta');
    [ ['发布机构', source.publisher], ['资料日期', source.date + '（非实时查询日期）'],
      ['适用地区', source.region], ['核验状态', source.verified ? '资料标记已核验' : '待核验']
    ].forEach(function (row) { meta.append(el('dt', '', row[0]), el('dd', '', row[1] || '未提供')); });
    card.appendChild(meta);
    card.appendChild(el('p', '', source.summary));
    if (source.url) {
      try {
        var url = new URL(source.url);
        if (url.protocol === 'https:' || url.protocol === 'http:') {
          var link = el('a', '', '查看原始页面 ↗');
          link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer';
          card.appendChild(link);
        }
      } catch (_) { /* 无效链接不展示 */ }
    }
    return card;
  }
  function display(data) {
    current = data;
    if (data.refusal || (!data.answer && !data.sources.length)) {
      insufficient.replaceChildren(el('h3', '', '资料不足，暂时不能给出有依据的回答'),
        el('p', '', data.answer || '现有资料无法确认，请换个具体问题或向发布机构核实。'));
      state('insufficient');
      return;
    }
    answer.replaceChildren(el('h3', '', data.answer ? '基于资料的回答' : '检索到的资料'));
    answer.appendChild(el('p', '', data.answer || '本次仅返回知识库资料摘要，尚未生成综合回答。请逐条查看来源。'));
    if (data.sources.some(function (item) { return !item.verified; })) {
      answer.appendChild(el('p', 'hint', '本次包含待核验来源；预约、设施运行等当前情况请向发布机构确认。'));
    }
    sources.replaceChildren(el('h2', '', '资料来源 · ' + data.sources.length + ' 条'));
    data.sources.forEach(function (source, index) { sources.appendChild(addSource(source, index)); });
    sources.appendChild(el('p', 'hint', '核验标记仅指资料负责人对条目的标记，不代表实时查询。'));
    state('answer');
  }
  async function ask() {
    var question = input.value.trim();
    if (busy || !question) return;
    busy = true;
    root.querySelector('#qaForm button[type="submit"]').disabled = true;
    state('loading');
    var turns = (history[topic] || []).slice(-3);
    var messages = turns.flatMap(function (turn) {
      return [{ role: 'user', content: turn.question },
        { role: 'assistant', content: turn.answer || '仅检索到参考摘要，尚未生成回答。' }];
    });
    messages.push({ role: 'user', content: question });
    var controller = new AbortController();
    active = controller;
    var timeout = setTimeout(function () { controller.abort(); }, 35000);
    try {
      var response = await fetch('/trip-api/kb', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: topic, messages: messages }), signal: controller.signal });
      var data = await response.json().catch(function () { return {}; });
      if (active !== controller) return;
      if (!response.ok || !Array.isArray(data.sources) || typeof data.answer !== 'string') {
        throw new Error(data.error || '知识库暂时不可用，请稍后重试。');
      }
      if (!data.refusal && data.answer.trim().length < 12) data.answer = '';
      history[topic] = (history[topic] || []).concat({ question: question, answer: data.answer });
      display(data);
    } catch (error) {
      if (active !== controller) return;
      insufficient.replaceChildren(el('h3', '', '本次查询未完成'),
        el('p', '', controller.signal.aborted ? '查询超时，请稍后重试。' : error.message));
      state('insufficient');
    } finally {
      clearTimeout(timeout);
      if (active === controller) {
        active = null;
        busy = false;
        root.querySelector('#qaForm button[type="submit"]').disabled = false;
      }
    }
  }

  root.querySelector('.state-switch').style.display = 'none';
  root.querySelector('.state-switch').nextElementSibling.textContent = '回答与来源来自现有知识库服务';
  var list = document.getElementById('topicList');
  list.replaceChildren();
  topics.forEach(function (name) {
    var item = el('li'); var button = el('button', '', name);
    button.type = 'button'; button.dataset.topic = name;
    button.setAttribute('aria-pressed', String(topic === name));
    item.appendChild(button); list.appendChild(item);
  });
  root.querySelector('.panel[aria-label="问题主题"] .panel-sub').textContent = '按知识库实际主题选择，再提出具体问题';
  answer.replaceChildren(); sources.replaceChildren();
  renderTopic();
  state('idle');
  root.addEventListener('submit', function (event) {
    if (event.target.id !== 'qaForm') return;
    event.preventDefault(); event.stopPropagation(); ask();
  }, true);
  root.addEventListener('click', function (event) {
    var button = event.target.closest('#topicList button');
    if (!button) return;
    event.stopPropagation();
    if (topic === button.dataset.topic) return;
    if (active) active.abort();
    active = null; busy = false;
    root.querySelector('#qaForm button[type="submit"]').disabled = false;
    drafts[topic] = input.value;
    topic = button.dataset.topic;
    list.querySelectorAll('button').forEach(function (other) {
      other.setAttribute('aria-pressed', String(other === button));
    });
    renderTopic();
    state('idle');
  }, true);
})();
