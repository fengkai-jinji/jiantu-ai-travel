/* v3 识别工作台：沿用项目已有的本地 YOLO 接口，只呈现真实输入和真实返回。 */
(function () {
  var configs = [
    { page: 'env', number: '03', noun: '街面', title: '先看画面，再决定下一步。',
      intro: '识别障碍、行人、水坑与车辆。危险等级来自二维检测框规则，只作辅助观察。',
      empty: '把街面照片放进来，或打开摄像头。识别后，目标会直接标在这张画面上。',
      endpoint: '/outdoor-api/image?conf=0.15', interval: 600,
      note: '照片或采样帧发送到本机室外模型。方位仅指画面位置，危险分级不是实际距离；不能替代盲杖、导盲犬和现场判断。' },
    { page: 'indoor', number: '04', noun: '室内', title: '选好目标，再找它在哪里。',
      intro: '寻找瓶／杯、椅子或门。模型把瓶和杯合并识别，不会虚构房间平面图或实际距离。',
      empty: '选择要找的东西，再上传室内照片或打开摄像头。未检出时会直接说明。',
      endpoint: '/api/image?conf=0.35&mode=project', interval: 500,
      note: '照片或采样帧发送到本机室内模型。瓶与杯合并为一类；检测框只说明画面方位，不说明物体距离。' }
  ];

  function make(tag, className, value) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = value;
    return node;
  }
  function message(error, fallback) {
    return error && error.message ? error.message : fallback;
  }
  function speech(text) {
    if (!('speechSynthesis' in window)) return false;
    window.speechSynthesis.cancel();
    var utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN'; utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
    return true;
  }
  function setup(config) {
    var page = document.getElementById('page-' + config.page);
    if (!page) return function () {};
    var wrap = page.querySelector('.wrap');
    Array.from(wrap.children).forEach(function (child) { if (!child.classList.contains('page-head')) child.remove(); });
    var work = make('div', 'live-vision');
    work.dataset.state = 'idle';
    work.innerHTML = '<div class="lv-intro"><p></p><span class="lv-index" aria-hidden="true"></span></div>' +
      '<div class="lv-controls"><button type="button" class="lv-primary lv-camera">打开摄像头</button>' +
      '<label>上传照片<input type="file" accept="image/jpeg,image/png,image/webp"></label>' +
      '<button type="button" class="lv-stop" disabled>停止识别</button></div>' +
      '<div class="lv-targets" role="group" aria-label="选择寻找目标"></div>' +
      '<div class="lv-status-line" role="status"><i aria-hidden="true"></i><span></span></div>' +
      '<div class="lv-grid"><div><div class="lv-stage"><div class="lv-stage-copy"><span class="lv-kicker"></span><strong></strong><p></p></div>' +
      '<img class="lv-media" alt="当前照片" hidden><video class="lv-media" autoplay playsinline muted aria-hidden="true" hidden></video>' +
      '<div class="lv-overlay" aria-hidden="true"></div><span class="lv-stamp">等待真实画面</span></div>' +
      '<div class="lv-stage-foot"><span>画面方位 / 左 · 中 · 右</span><span>识别仅供辅助观察</span></div></div>' +
      '<aside class="lv-panel"><span class="lv-kicker">识别反馈 / 当前画面</span><h2></h2><p class="lv-summary"></p>' +
      '<ul class="lv-results"></ul><button type="button" class="lv-speak" hidden>朗读当前结果</button><p class="lv-note"></p></aside></div>';
    wrap.appendChild(work);
    var $ = function (selector) { return work.querySelector(selector); };
    $('.lv-intro p').textContent = config.intro;
    $('.lv-index').textContent = config.number;
    $('.lv-stage-copy .lv-kicker').textContent = 'JIANTU / ' + config.noun + '感知';
    $('.lv-stage-copy strong').textContent = config.title;
    $('.lv-stage-copy p').textContent = config.empty;
    $('.lv-note').textContent = config.note;
    var image = $('.lv-stage img'), video = $('.lv-stage video'), overlay = $('.lv-overlay');
    var fileInput = $('.lv-controls input'), cameraButton = $('.lv-camera'), stopButton = $('.lv-stop');
    var current = null, target = 'bottle', source = '', previewUrl = '', stream = null, timer = null, request = null;
    var generation = 0, previous = new Set(), spokenText = '';
    if (config.page === 'indoor') {
      [['bottle', '瓶／杯'], ['chair', '椅子'], ['door', '门']].forEach(function (item) {
        var button = make('button', '', item[1]);
        button.type = 'button'; button.dataset.target = item[0];
        button.setAttribute('aria-pressed', String(item[0] === target));
        button.addEventListener('click', function () {
          target = item[0];
          $('.lv-targets').querySelectorAll('button').forEach(function (choice) {
            choice.setAttribute('aria-pressed', String(choice === button));
          });
          render();
        });
        $('.lv-targets').appendChild(button);
      });
    } else {
      $('.lv-targets').hidden = true;
    }
    function state(kind, status) {
      work.dataset.state = kind;
      $('.lv-status-line span').textContent = status;
    }
    function clearPreview() {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = '';
    }
    function stop(silent) {
      generation++;
      if (request) { request.abort(); request = null; }
      if (timer) { clearTimeout(timer); timer = null; }
      if (stream) { stream.getTracks().forEach(function (track) { track.stop(); }); stream = null; }
      video.srcObject = null; video.hidden = true;
      image.hidden = true; image.removeAttribute('src');
      $('.lv-stage').classList.remove('has-media');
      $('.lv-stamp').textContent = '等待真实画面';
      $('.lv-stage-foot span:last-child').textContent = '识别仅供辅助观察';
      clearPreview(); previous.clear(); current = null; source = ''; spokenText = '';
      overlay.replaceChildren(); cameraButton.disabled = false; stopButton.disabled = true;
      window.speechSynthesis && window.speechSynthesis.cancel();
      state('idle', silent ? '等待输入 · 摄像头只在主动打开后工作' : '已停止识别，摄像头已释放。');
      render();
    }
    function validObjects(data) {
      if (!data || !Array.isArray(data.objects) || !Number.isFinite(data.width) || data.width <= 0 ||
          !Number.isFinite(data.height) || data.height <= 0 ||
          typeof data.image !== 'string' || !data.image.startsWith('data:image/')) throw new Error('识别服务返回的数据不完整。');
      return data.objects.filter(function (object) {
        return object && Array.isArray(object.xyxy) && object.xyxy.length === 4 &&
          object.xyxy.every(function (number) { return Number.isFinite(number); }) &&
          Number.isFinite(object.confidence) && typeof object.name === 'string';
      });
    }
    function render() {
      var objects = current ? current.objects : [];
      var relevant = config.page === 'indoor' ? objects.filter(function (object) { return object.name === target; }) : objects;
      var names = { bottle: '瓶／杯', chair: '椅子', door: '门' };
      var list = $('.lv-results');
      list.replaceChildren(); overlay.replaceChildren();
      if (!current) {
        $('.lv-panel h2').textContent = work.dataset.state === 'error' ? '这次没有识别成功' : '等待一张真实画面';
        $('.lv-summary').textContent = work.dataset.state === 'error' ? spokenText : '识别结果会在这里出现。没有输入时，不显示检测框或置信度。';
        $('.lv-summary').classList.toggle('lv-error', work.dataset.state === 'error');
        $('.lv-speak').hidden = true;
        return;
      }
      if (config.page === 'indoor') {
        spokenText = relevant.length ? '检测到' + relevant.length + '个' + names[target] + '，位于' +
          Array.from(new Set(relevant.map(function (object) { return object.side || '画面中'; }))).join('、') + '。' :
          '当前画面未检出' + names[target] + '，可以换个角度重试。';
        $('.lv-panel h2').textContent = relevant.length ? '找到了' + names[target] : '还没找到' + names[target];
      } else {
        var first = relevant.find(function (object) { return object.confirmed && object.level === '危险'; }) ||
          relevant.find(function (object) { return object.confirmed; });
        spokenText = first ? (first.level === '危险' ? '危险提示，' : '画面提示，') +
          (first.direction || first.side || '前方') + '有' + (first.label || first.name) + '。请结合现场判断。' :
          relevant.length ? '本帧检出' + relevant.length + '项，摄像头结果还在等待连续两帧确认。' :
          '本帧未检出目标，仍需持续观察。';
        $('.lv-panel h2').textContent = first ? (first.label || first.name) + ' · ' + (first.direction || first.side || '画面中') :
          relevant.length ? '等待连续确认' : '本帧没有检出目标';
      }
      $('.lv-summary').classList.remove('lv-error');
      $('.lv-summary').textContent = spokenText + (source === 'live' ? ' 摄像头采样帧。' : ' 照片单帧结果。');
      $('.lv-speak').hidden = false;
      relevant.forEach(function (object, index) {
        var label = object.label || names[object.name] || object.name;
        var level = config.page === 'env' ? object.level || '提示' : '';
        var row = make('li');
        var badge = make('span', 'lv-level', level || '目标'); badge.dataset.level = level;
        row.append(badge, make('b', '', label), make('small', '', (object.direction || object.side || '画面中') + ' · ' + Math.round(object.confidence * 100) + '%'));
        if (config.page === 'env' && source === 'live' && !object.confirmed) row.appendChild(make('small', '', '待连续确认'));
        list.appendChild(row);
        if (index >= 6) return;
        var box = make('div', 'lv-box');
        box.dataset.level = level;
        box.style.left = Math.max(0, object.xyxy[0] / current.width * 100) + '%';
        box.style.top = Math.max(0, object.xyxy[1] / current.height * 100) + '%';
        box.style.width = Math.min(100, Math.max(0, (object.xyxy[2] - object.xyxy[0]) / current.width * 100)) + '%';
        box.style.height = Math.min(100, Math.max(0, (object.xyxy[3] - object.xyxy[1]) / current.height * 100)) + '%';
        box.appendChild(make('span', '', label + ' · ' + (object.direction || object.side || '画面中')));
        overlay.appendChild(box);
      });
      $('.lv-stage-foot span:last-child').textContent = relevant.length > 6 ?
        '画面突出前 6 项 · 完整结果见右侧' : '识别仅供辅助观察';
    }
    async function detect(blob, id, live) {
      var controller = new AbortController(); request = controller;
      var timeout = setTimeout(function () { controller.abort(); }, 30000);
      try {
        var response = await fetch(config.endpoint, { method: 'POST', body: blob, signal: controller.signal });
        var data = await response.json().catch(function () { return {}; });
        if (!response.ok) throw new Error(data.error || '识别服务不可用，请确认本机模型服务已经启动。');
        data.objects = validObjects(data);
        if (id !== generation) return;
        if (config.page === 'env') {
          data.objects.forEach(function (object) { object.confirmed = !live || previous.has(object.name + '|' + object.direction); });
          previous = live ? new Set(data.objects.map(function (object) { return object.name + '|' + object.direction; })) : new Set();
        }
        current = data; source = live ? 'live' : 'photo';
        if (!live) { image.src = data.image; image.hidden = false; clearPreview(); }
        $('.lv-stamp').textContent = live ? '实时采样 · 模型结果' : '上传照片 · 模型结果';
        state(live ? 'live' : 'result', live ? '摄像头已连接 · 正在识别最新采样帧' : '照片识别完成 · ' + data.objects.length + ' 项模型检出');
        render();
      } finally { clearTimeout(timeout); if (request === controller) request = null; }
    }
    async function upload(file) {
      if (!file) return;
      stop(true);
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
        spokenText = '请选择 12 MB 以内的 JPG、PNG 或 WebP 照片。'; state('error', spokenText); render(); return;
      }
      var id = generation;
      previewUrl = URL.createObjectURL(file); image.src = previewUrl; image.hidden = false;
      $('.lv-stage').classList.add('has-media');
      $('.lv-stamp').textContent = '上传照片 · 正在识别';
      stopButton.disabled = false; state('loading', '正在识别照片…'); render();
      try { await detect(file, id, false); }
      catch (error) { if (id === generation) { spokenText = message(error, '识别失败。'); state('error', spokenText); render(); } }
    }
    async function camera() {
      stop(true);
      var id = generation;
      state('loading', '等待摄像头权限…');
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('摄像头需要 localhost 或 HTTPS。');
        var media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 960 } }, audio: false });
        if (id !== generation) { media.getTracks().forEach(function (track) { track.stop(); }); return; }
        stream = media; video.srcObject = media; await video.play();
        video.hidden = false; image.hidden = true; $('.lv-stage').classList.add('has-media');
        $('.lv-stamp').textContent = '实时摄像头 · 本机识别';
        cameraButton.disabled = true; stopButton.disabled = false;
        var canvas = document.createElement('canvas');
        async function tick() {
          if (id !== generation || !stream) return;
          try {
            if (video.videoWidth && video.videoHeight) {
              canvas.width = video.videoWidth; canvas.height = video.videoHeight;
              canvas.getContext('2d').drawImage(video, 0, 0);
              var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', 0.8); });
              if (blob && id === generation) await detect(blob, id, true);
            }
            if (id === generation) timer = setTimeout(tick, config.interval);
          } catch (error) {
            if (id === generation) { stop(true); spokenText = message(error, '摄像头识别失败。'); state('error', spokenText); render(); }
          }
        }
        state('live', '摄像头已连接 · 正在等待首帧识别');
        tick();
      } catch (error) {
        if (id === generation) { stop(true); spokenText = error.name === 'NotAllowedError' ? '未获得摄像头权限，可以改用照片。' : message(error, '未能打开摄像头。'); state('error', spokenText); render(); }
      }
    }
    cameraButton.addEventListener('click', camera);
    stopButton.addEventListener('click', function () { stop(false); });
    fileInput.addEventListener('change', function () { var file = fileInput.files && fileInput.files[0]; fileInput.value = ''; upload(file); });
    $('.lv-speak').addEventListener('click', function () { if (!speech(spokenText)) state('error', '当前浏览器不支持语音，请阅读文字结果。'); });
    state('idle', '等待输入 · 摄像头只在主动打开后工作'); render();
    return stop;
  }
  var stopOutdoor = setup(configs[0]);
  var stopIndoor = setup(configs[1]);
  document.addEventListener('click', function (event) {
    if (event.target.closest('[data-goto]')) { stopOutdoor(true); stopIndoor(true); }
  }, true);
  document.addEventListener('visibilitychange', function () { if (document.hidden) { stopOutdoor(true); stopIndoor(true); } });
  window.addEventListener('pagehide', function () { stopOutdoor(true); stopIndoor(true); });
  var footer = document.querySelector('.site-footer .footer-in > span:nth-child(2)');
  if (footer) footer.textContent = '出行、环境感知、室内寻物与问答已接入现有服务；首页工作台预览仍为标注的演示内容。';
})();
