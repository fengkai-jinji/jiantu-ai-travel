/* v3 出行页：沿用现有地图服务，只把真实结果放进原型布局。 */
(function () {
  var root = document.getElementById('page-travel');
  if (!root) return;
  var city = '南京';
  var places = { from: null, to: null };
  var selected = null;
  var result = null;
  var requestId = 0;
  var inputs = { from: document.getElementById('fromInput'), to: document.getElementById('toInput') };
  var lists = { from: document.getElementById('fromCands'), to: document.getElementById('toCands') };
  var timers = {};
  var controllers = {};
  var messages = [];
  var agentBusy = false;
  var mapWrap = document.getElementById('route3d');
  var mapCanvas = el('div', 'live-amap-canvas');
  var mapFrame = el('iframe', 'live-amap-frame');
  var mapCaption = el('div', 'live-amap-caption');
  var mapInstance = null;
  var mapApi = null;
  var mapPromise = null;
  var mapToken = 0;
  var mapMotion = null;
  var mapDrawLines = [];
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function finishMapMotion() {
    if (mapMotion) { mapMotion.kill(); mapMotion = null; }
    mapDrawLines.forEach(function (line) { line.overlay.setPath(line.path); });
  }
  reducedMotion.addEventListener('change', function () {
    if (reducedMotion.matches) finishMapMotion();
  });

  function el(tag, className, content) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (content != null) node.textContent = content;
    return node;
  }
  function info(text) { document.getElementById('canvasStateTag').textContent = text; }
  function line() {
    document.getElementById('canvasRouteLine').textContent = places.from && places.to
      ? '起点：' + places.from.name + ' → 终点：' + places.to.name
      : '请从高德候选中确认起点与终点';
  }
  function status(state, label) {
    ['empty', 'loading', 'result', 'error'].forEach(function (key) {
      document.getElementById('travel' + key[0].toUpperCase() + key.slice(1)).hidden = key !== state;
    });
    info(label);
    line();
  }
  async function post(path, body, signal) {
    var response = await fetch('/trip-api/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: signal
    });
    var data = await response.json().catch(function () { return {}; });
    if (!response.ok) throw new Error(data.error || '地图服务暂时不可用，请稍后重试。');
    return data;
  }
  function clearPlace(which) {
    requestId++;
    mapToken++;
    finishMapMotion();
    if (controllers[which]) controllers[which].abort();
    lists[which].hidden = true;
    places[which] = null;
    var chip = document.getElementById(which === 'from' ? 'fromChip' : 'toChip');
    chip.classList.remove('show');
    if (result) { result = null; selected = null; status('empty', '地点已变更，请重新查询'); }
    line();
  }
  function choose(which, place) {
    if (!places[which] || places[which].id !== place.id) { requestId++; mapToken++; finishMapMotion(); }
    if (places[which] && places[which].id !== place.id && result) {
      result = null; selected = null; status('empty', '地点已变更，请重新查询');
    }
    places[which] = place;
    inputs[which].value = place.name;
    lists[which].hidden = true;
    var chip = document.getElementById(which === 'from' ? 'fromChip' : 'toChip');
    chip.querySelector('b').textContent = place.name;
    chip.classList.add('show');
    line();
  }
  async function search(which) {
    var query = inputs[which].value.trim();
    var list = lists[which];
    if (!query) { list.hidden = true; return; }
    if (controllers[which]) controllers[which].abort();
    var controller = new AbortController();
    controllers[which] = controller;
    list.replaceChildren(el('div', 'cand-head', '正在搜索高德地点…'));
    list.hidden = false;
    try {
      var data = await post('places', { city: city, keywords: query }, controller.signal);
      if (controller !== controllers[which]) return;
      list.replaceChildren(el('div', 'cand-head', '高德地点候选'));
      if (!data.places || !data.places.length) {
        list.appendChild(el('div', 'cand-head', '未找到地点，请换个关键词'));
      } else {
        data.places.forEach(function (place) {
          var button = el('button', 'cand-item');
          button.type = 'button';
          var content = el('span', '');
          content.append(el('span', 'ci-name', place.name), el('br'), el('span', 'ci-addr', place.address));
          button.append(el('span', 'ci-pin', '⌖'), content);
          button.addEventListener('click', function () { choose(which, place); });
          list.appendChild(button);
        });
      }
    } catch (error) {
      if (error.name === 'AbortError') return;
      list.replaceChildren(el('div', 'cand-head', error.message));
    }
  }
  function metric(value, unit) { return value == null ? '暂无数据' : Math.ceil(value) + unit; }
  function amapUrl(route, embed) {
    var query = new URLSearchParams({
      from: places.from.location + ',' + places.from.name,
      to: places.to.location + ',' + places.to.name,
      [embed ? 'type' : 'mode']: route.mode === '步行' ? 'walk' : 'bus',
      ...(embed ? { platform: 'pc' } : { src: 'jiantu', callnative: '0' })
    });
    return (embed ? 'https://www.amap.com/ssr/embed/dir?' : 'https://uri.amap.com/navigation?') + query;
  }
  function fallbackMap(route) {
    mapFrame.src = amapUrl(route, true);
    mapFrame.title = '高德地图独立规划的' + (route.mode === '步行' ? '步行' : '公交') + '路线，可拖动和缩放';
    mapFrame.hidden = false;
    mapCanvas.style.display = 'none';
    mapCaption.replaceChildren(el('span', '', '高德地图 · 地图内独立算路，请以左侧所选方案文字为准'));
    var link = el('a', '', '在高德打开 ↗');
    link.href = amapUrl(route, false);
    link.target = '_blank'; link.rel = 'noopener noreferrer';
    mapCaption.appendChild(link);
  }
  function loadAmap() {
    if (mapPromise) return mapPromise;
    mapPromise = fetch('/trip-api/map-config').then(function (response) {
      if (!response.ok) throw new Error('网页地图配置不可用');
      return response.json();
    }).then(function (config) {
      if (!config.key || !config.serviceHost) throw new Error('网页地图 Key 尚未配置');
      window._AMapSecurityConfig = { serviceHost: location.origin + config.serviceHost };
      return new Promise(function (resolve, reject) {
        if (window.AMapLoader) { resolve(); return; }
        var script = document.createElement('script');
        script.src = 'https://webapi.amap.com/loader.js';
        script.onload = resolve;
        script.onerror = function () { reject(new Error('高德地图脚本加载失败')); };
        document.head.appendChild(script);
      }).then(function () {
        return window.AMapLoader.load({ key: config.key, version: '2.0', plugins: ['AMap.Scale', 'AMap.ToolBar'] });
      }).then(function (AMap) {
        mapApi = AMap;
        mapCanvas.style.display = 'block';
        mapInstance = new AMap.Map(mapCanvas, { zoom: 14, viewMode: '2D', mapStyle: 'amap://styles/normal' });
        mapInstance.addControl(new AMap.Scale());
        mapInstance.addControl(new AMap.ToolBar({ position: { right: '14px', top: '14px' } }));
      });
    });
    mapPromise.catch(function () { mapPromise = null; });
    return mapPromise;
  }
  async function showMap(route) {
    if (!places.from || !places.to) return;
    var token = ++mapToken;
    finishMapMotion();
    mapWrap.style.display = 'block';
    fallbackMap(route);
    if (!route.geometry || !route.geometry.length) return;
    try {
      await loadAmap();
      if (token !== mapToken || !result) return;
      mapInstance.clearMap();
      var overlays = [];
      mapDrawLines = [];
      route.geometry.forEach(function (segment) {
        if (!segment.path || segment.path.length < 2) return;
        var color = segment.kind === '地铁' ? '#144D5C' : segment.kind === '公交' ? '#357F91' : '#73AE52';
        var overlay = new mapApi.Polyline({ path: segment.path, strokeColor: color, strokeWeight: 7,
          strokeOpacity: 0.95, lineJoin: 'round', showDir: false });
        overlays.push(overlay);
        mapDrawLines.push({ overlay: overlay, path: segment.path });
      });
      overlays.push(new mapApi.Marker({ position: places.from.location.split(',').map(Number), title: '起点',
        label: { content: '起点', direction: 'top' } }));
      overlays.push(new mapApi.Marker({ position: places.to.location.split(',').map(Number), title: '终点',
        label: { content: '终点', direction: 'top' } }));
      mapInstance.add(overlays);
      mapFrame.hidden = true;
      mapCanvas.style.display = 'block';
      mapInstance.resize();
      mapInstance.setFitView(overlays, true, [42, 42, 42, 42], 17);
      mapCaption.replaceChildren(el('span', '', '高德底图 · 线条来自当前所选方案的真实坐标'));
      if (!reducedMotion.matches && window.gsap && mapDrawLines.length) {
        var total = mapDrawLines.reduce(function (sum, line) { return sum + line.path.length - 1; }, 0);
        var progress = { points: 0 };
        mapDrawLines.forEach(function (line) { line.overlay.setPath([line.path[0], line.path[0]]); });
        mapMotion = gsap.to(progress, { points: total, duration: 1.35, ease: 'power2.inOut',
          onUpdate: function () {
            if (token !== mapToken) return;
            var remaining = Math.floor(progress.points);
            mapDrawLines.forEach(function (line) {
              var count = Math.max(1, Math.min(line.path.length, remaining + 1));
              line.overlay.setPath(count === 1 ? [line.path[0], line.path[0]] : line.path.slice(0, count));
              remaining -= line.path.length - 1;
            });
          },
          onComplete: finishMapMotion });
      }
    } catch (_) {
      if (token === mapToken) fallbackMap(route);
    }
  }
  function showRoute(route, updateMap) {
    selected = route;
    var planList = document.getElementById('planList');
    planList.querySelectorAll('.plan-card').forEach(function (card) {
      var active = card.dataset.routeId === route.id;
      card.classList.toggle('selected', active);
      card.setAttribute('aria-pressed', String(active));
      card.querySelector('.plan-badge').hidden = !active;
      if (active) planList.prepend(card);
    });
    document.getElementById('countTime').textContent = route.duration == null ? '—' : String(Math.ceil(route.duration / 60));
    document.getElementById('countWalk').textContent = route.walkingDistance == null ? '—' : String(Math.ceil(route.walkingDistance));
    root.querySelector('.travel-summary .line-no').textContent = route.mode;
    root.querySelector('.travel-summary .ts-line p').textContent = route.transfers + ' 次换乘 · ' + metric(route.distance, ' 米');
    document.getElementById('agentPin').replaceChildren(el('span', '', '当前方案：' + route.mode + ' · ' + metric(route.duration == null ? null : route.duration / 60, ' 分钟')));
    if (updateMap !== false) showMap(route);
  }
  function renderRoutes(data) {
    var planList = document.getElementById('planList');
    planList.replaceChildren();
    data.routes.forEach(function (route) {
      var card = el('button', 'plan-card');
      card.type = 'button';
      card.dataset.routeId = route.id;
      var top = el('span', 'plan-top');
      var badge = el('span', 'plan-badge', '当前选择');
      badge.hidden = true;
      top.append(el('span', 'plan-mode', route.mode), el('span', 'plan-time', metric(route.duration == null ? null : route.duration / 60, ' 分钟')),
        el('span', 'plan-meta', '步行 ' + metric(route.walkingDistance, ' 米') + ' · 换乘 ' + route.transfers + ' 次'), badge);
      var detail = el('span', 'plan-detail');
      var timeline = el('ol', 'timeline');
      route.steps.forEach(function (step) {
        var item = el('li', route.mode === '步行' ? 'walk' : '');
        item.append(el('span', 'tl-dot'), el('span', 'tl-title', step));
        timeline.appendChild(item);
      });
      detail.appendChild(timeline);
      card.append(top, detail);
      card.addEventListener('click', function () { showRoute(route); });
      planList.appendChild(card);
    });
    showRoute(data.routes[0], false);
    status('result', '已返回 ' + data.routes.length + ' 个方案');
    showMap(data.routes[0]);
    var note = document.getElementById('liveRouteNote');
    note.textContent = data.source + ' · ' + data.ranking + '。' + data.notice + (data.warnings.length ? ' 部分查询提示：' + data.warnings.join('；') : '');
  }
  async function compare() {
    if (!places.from || !places.to) {
      status('empty', '请先从候选中确认两个地点');
      return;
    }
    var id = ++requestId;
    mapToken++;
    finishMapMotion();
    result = null;
    selected = null;
    status('loading', '正在查询高德路线…');
    var pref = root.querySelector('input[name="pref"]:checked').value;
    var preferences = { '少步行': ['减少步行'], '少换乘': ['少换乘'], '无障碍优先': ['关注台阶与电梯'] }[pref] || [];
    try {
      var data = await post('compare', { origin: places.from.location, destination: places.to.location, city: city, preferences: preferences, departure: '' });
      if (id !== requestId) return;
      if (!data.routes || !data.routes.length) throw new Error('未查到可用路线，请更换地点。');
      result = data;
      renderRoutes(data);
    } catch (error) {
      if (id !== requestId) return;
      status('error', '查询失败 · 可重试');
      root.querySelector('#travelError .status-note span').textContent = error.message;
    }
  }
  async function ask(question) {
    if (agentBusy || !question.trim()) return;
    var input = document.getElementById('agentInput');
    var log = document.getElementById('agentLog');
    var next = messages.slice(-8).concat({ role: 'user', content: question.trim() });
    log.appendChild(el('div', 'msg me', question.trim()));
    input.value = '';
    agentBusy = true;
    input.disabled = true;
    root.querySelector('#agentForm button').disabled = true;
    var waiting = el('div', 'msg agent agent-streaming');
    var phase = el('span', 'agent-phase', '请求已发送，等待服务接收…');
    phase.setAttribute('role', 'status');
    var draft = el('span', 'agent-draft');
    waiting.append(phase, draft);
    log.appendChild(waiting);
    var flow = el('ol', 'agent-live-flow');
    flow.hidden = true;
    log.appendChild(flow);
    var toolRows = new Map();
    var toolNames = { search_places: '搜索准确地点', search_nearby: '查询周边地点',
      compare_routes: '比较出行路线', lookup_knowledge: '检索知识资料' };
    function onAgentEvent(event) {
      var payload = event.payload;
      if (event.type === 'accepted') phase.textContent = '服务已接收，正在处理需求…';
      if (event.type === 'model_start') phase.textContent = '正在组织回答…';
      if (event.type === 'answer_delta' && typeof payload.text === 'string') {
        draft.textContent += payload.text;
        phase.textContent = '回答正在生成 · 尚未完成';
      }
      if (event.type === 'tool_start' || event.type === 'tool_end') {
        var id = String(payload.toolId);
        var name = toolNames[payload.name] || '工具调用';
        var row = toolRows.get(id);
        if (!row) { row = el('li', '', name); toolRows.set(id, row); flow.appendChild(row); flow.hidden = false; }
        row.textContent = name + ' · ' + (event.type === 'tool_start' ? '执行中' : payload.status || '未完成');
        row.dataset.state = event.type === 'tool_start' ? 'active' : payload.status === '完成' ? 'done' : 'error';
        phase.textContent = event.type === 'tool_start' ? name + '中…' : payload.status === '完成' ? name + '已返回' : name + '未完成';
      }
      if (event.type === 'model_end' && payload.status === '未完成') phase.textContent = '回答生成未完成';
    }
    log.scrollTop = log.scrollHeight;
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 70000);
    var pref = root.querySelector('input[name="pref"]:checked').value;
    var preferences = { '少步行': ['减少步行'], '少换乘': ['少换乘'], '无障碍优先': ['关注台阶与电梯'] }[pref] || [];
    try {
      var body = { messages: next, context: {
        city: city, origin: places.from && places.from.location,
        destination: places.to && places.to.location,
        originName: places.from && places.from.name,
        destinationName: places.to && places.to.name,
        preferences: preferences, departure: '', needs: ''
      } };
      var response = await fetch('/trip-api/chat-stream', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal });
      var data;
      if (response.status === 404 || response.status === 405) {
        phase.textContent = '当前服务不支持流式事件，等待完整回答…';
        data = await post('chat', body, controller.signal);
      } else {
        if (!response.ok) {
          var problem = await response.json().catch(function () { return {}; });
          throw new Error(problem.error || '出行助手连接失败，请重试。');
        }
        var stream = await import('/v3-agent-stream.mjs');
        data = await stream.readAgentStream(response, onAgentEvent, controller.signal);
      }
      waiting.textContent = data.answer || '本次未获得有效回答，请重试。';
      if (data.answer) messages = next.concat({ role: 'assistant', content: data.answer });
      if (data.comparison && data.comparison.routes && data.comparison.routes.length && places.from && places.to) {
        result = data.comparison;
        renderRoutes(data.comparison);
      }
      (data.nearby || []).forEach(function (nearby) {
        var section = el('section', 'agent-nearby');
        section.appendChild(el('h3', '', nearby.centerName + '附近的' + (nearby.keywords || '地点')));
        nearby.places.forEach(function (place) {
          var card = el('div', 'agent-nearby-item');
          card.append(el('b', '', place.name), el('span', '', place.address || '地址未提供'),
            el('span', '', place.distance == null ? '距离未提供' : '直线距离约 ' + place.distance + ' 米'));
          var pick = el('button', 'btn', '设为目的地');
          pick.type = 'button';
          pick.addEventListener('click', function () { choose('to', place); });
          card.appendChild(pick);
          section.appendChild(card);
        });
        section.appendChild(el('p', 'hint', '来源：' + nearby.source + '。直线距离不等于步行距离；营业、价格与无障碍条件需核实。'));
        log.appendChild(section);
      });
    } catch (error) {
      waiting.textContent = controller.signal.aborted ? '请求超时，原有路线已保留，请重试。' : error.message;
    } finally {
      toolRows.forEach(function (row) {
        if (row.dataset.state === 'active') { row.dataset.state = 'error'; row.textContent += ' · 未完成'; }
      });
      clearTimeout(timeout);
      agentBusy = false;
      input.disabled = false;
      root.querySelector('#agentForm button').disabled = false;
      log.scrollTop = log.scrollHeight;
    }
  }

  // 在捕获阶段接管旧原型事件，保留 v3 的导航、布局和其他页面动效。
  root.addEventListener('input', function (event) {
    var which = event.target === inputs.from ? 'from' : event.target === inputs.to ? 'to' : null;
    if (!which) return;
    event.stopPropagation();
    clearPlace(which);
    clearTimeout(timers[which]);
    timers[which] = setTimeout(function () { search(which); }, 350);
  }, true);
  root.addEventListener('focus', function (event) {
    var which = event.target === inputs.from ? 'from' : event.target === inputs.to ? 'to' : null;
    if (which) { event.stopPropagation(); if (inputs[which].value.trim() && !places[which]) search(which); }
  }, true);
  root.addEventListener('submit', function (event) {
    if (event.target.id === 'routeForm') { event.preventDefault(); event.stopPropagation(); compare(); }
    if (event.target.id === 'agentForm') {
      event.preventDefault(); event.stopPropagation();
      ask(document.getElementById('agentInput').value);
    }
  }, true);
  root.addEventListener('click', function (event) {
    var target = event.target.closest('#swapBtn, #retryRoute, [data-q]');
    if (!target) return;
    event.preventDefault(); event.stopPropagation();
    if (target.id === 'retryRoute') compare();
    if (target.hasAttribute('data-q')) ask(target.getAttribute('data-q'));
    if (target.id === 'swapBtn') {
      var oldFrom = places.from, oldTo = places.to;
      inputs.from.value = oldTo ? oldTo.name : '';
      inputs.to.value = oldFrom ? oldFrom.name : '';
      clearPlace('from'); clearPlace('to');
      if (oldTo) choose('from', oldTo);
      if (oldFrom) choose('to', oldFrom);
    }
  }, true);

  Object.values(lists).forEach(function (list) { list.replaceChildren(); list.hidden = true; });
  document.getElementById('planList').replaceChildren();
  root.querySelector('.state-switch').style.display = 'none';
  root.querySelector('.state-switch').nextElementSibling.textContent = '路线数据由高德接口实时返回';
  root.querySelector('#routeForm > .hint').textContent = '请选择高德地点候选后查询；路线及耗时以服务返回为准。';
  document.getElementById('fromHint').textContent = '输入地点后，从候选中点击或使用 Tab 键选择';
  root.querySelector('#travelEmpty .canvas-empty p').textContent = '从左侧确认两个地点后查询。这里只展示实际返回的步行、公交或地铁方案。';
  mapWrap.setAttribute('aria-label', '当前所选方案的高德路线地图');
  mapFrame.loading = 'lazy';
  mapFrame.referrerPolicy = 'no-referrer-when-downgrade';
  mapFrame.hidden = true;
  mapWrap.replaceChildren(mapCanvas, mapFrame, mapCaption);
  document.getElementById('segBar').style.display = 'none';
  var note = el('p', 'hint', '普通路线尚未核实台阶、电梯、盲道或临时障碍。');
  note.id = 'liveRouteNote';
  document.getElementById('planList').after(note);
  var checklist = document.getElementById('checklist');
  checklist.replaceChildren();
  ['确认目的地开放时间与实际入口', '核实沿途台阶、电梯及盲道情况', '出发前检查天气和临时施工信息'].forEach(function (text) {
    var item = el('li'); var label = el('label', 'check-item');
    var checkbox = el('input'); checkbox.type = 'checkbox';
    var main = el('span', 'ck-main'); main.appendChild(el('b', '', text));
    label.append(checkbox, main, el('span', 'ck-need', '需核实'));
    item.appendChild(label); checklist.appendChild(item);
  });
  document.getElementById('checkProgress').textContent = '已核实 0 / 3';
  document.getElementById('agentPin').textContent = '尚未选择路线';
  document.getElementById('agentLog').replaceChildren(el('div', 'msg agent', '可以问我路线、换乘或周围小吃。店铺信息来自高德；无障碍设施与营业状态仍需核实。'));
  root.querySelector('.agent-col .panel-sub').textContent = '根据已确认地点查询；切换方案后可继续追问，具体路线请在问题中说明';
  root.querySelector('.agent-col .chip-row').querySelector('[data-q*="铁心桥"]').setAttribute('data-q', '出发前怎样核实车站无障碍电梯？');
  root.querySelector('.agent-col .chip-row').querySelector('[data-q*="哪一段"]').setAttribute('data-q', '已确认起终点有哪些少步行路线？');
  root.querySelector('.agent-col .chip-row').querySelector('[data-q*="吃饭"]').setAttribute('data-q', '推荐出发地附近的小吃');
  var style = el('style');
  style.textContent = '.route3d#route3d{height:360px;border-radius:16px;background:#e5ecdf;border-color:#b6c9b8}.route3d .live-amap-canvas,.route3d .live-amap-frame{position:absolute;inset:0;width:100%;height:100%;border:0}.route3d .live-amap-frame[hidden]{display:none}.route3d .live-amap-caption{position:absolute;bottom:12px;left:12px;right:12px;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:12px;width:max-content;max-width:calc(100% - 24px);padding:8px 12px;border:1px solid #ffffff80;border-radius:10px;background:#fffffff0;color:#214538;font-size:12px;box-shadow:0 4px 18px #16382825}.route3d .live-amap-caption a{color:#164b3b;font-weight:700;text-decoration:underline}.agent-nearby{margin:12px 0;padding:14px;background:var(--paper,#f7f8f1);border:1px solid #d8e3d6;border-radius:14px}.agent-nearby h3{font-size:15px;margin:0 0 10px}.agent-nearby-item{display:grid;gap:4px;padding:10px 0;border-top:1px solid #d8e3d6;font-size:13px}.agent-nearby-item span{color:var(--text-soft)}.agent-nearby-item button{justify-self:start;padding:7px 12px;font-size:12px}.agent-streaming{display:grid;gap:6px}.agent-phase{font-size:12px;color:var(--pine)}.agent-draft{white-space:pre-wrap}.agent-draft:empty{display:none}.agent-live-flow{list-style:none;display:grid;gap:6px;align-self:flex-start;width:min(100%,330px);padding:10px 12px;border-left:3px solid var(--apple);background:var(--mist);border-radius:6px;font-size:12px}.agent-live-flow[hidden]{display:none}.agent-live-flow li::before{content:"○";margin-right:8px;color:var(--pine)}.agent-live-flow li[data-state="done"]::before{content:"✓"}.agent-live-flow li[data-state="error"]::before{content:"!";color:#9b5839}';
  document.head.appendChild(style);
  status('empty', '等待确认地点');
})();
