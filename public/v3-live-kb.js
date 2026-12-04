/* v3 问答页：复用现有知识库接口与原型的三栏布局。 */
(function () {
  var root = document.getElementById('page-qa');
  if (!root) return;
  var topics = ['怎样提供帮助', '认识视障与无障碍', '设施与公共交通', '陪同出行', '景点与出游'];
  var topic = topics[2];
  var busy = false;
  var active = null;
  var history = {};
  var current = null;
  var input = document.getElementById('qaInput');
  var answer = document.getElementById('qaAnswer');
  var insufficient = document.getElementById('qaInsufficient');
  var sources = document.getElementById('qaSources');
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
  state('idle');
  root.addEventListener('submit', function (event) {
    if (event.target.id !== 'qaForm') return;
    event.preventDefault(); event.stopPropagation(); ask();
  }, true);
  root.addEventListener('click', function (event) {
    var button = event.target.closest('#topicList button');
    if (!button) return;
    event.stopPropagation();
    if (active) active.abort();
    active = null; busy = false;
    root.querySelector('#qaForm button[type="submit"]').disabled = false;
    topic = button.dataset.topic;
    list.querySelectorAll('button').forEach(function (other) {
      other.setAttribute('aria-pressed', String(other === button));
    });
    state('idle');
  }, true);
})();
