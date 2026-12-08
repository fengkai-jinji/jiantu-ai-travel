/* 由旧版 SpatialStage 移植的场景示意。真实检测仍只绘制在上传照片或摄像头画面上。 */
(function () {
  var T = window.THREE;
  if (!T) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('.lv-space').forEach(function (space) {
    var viewport = space.querySelector('.lv-space-viewport');
    var indoor = space.dataset.kind === 'indoor';
    var target = 'bottle', view = 0, ready = false, active = false, frame = 0;
    var renderer, scene, camera, world, marker, ring, aim, focus, resize;
    var pointer = { x: 0, y: 0 }, poses = [[6, 4.9, 7], [0, 3.3, 9], [4, 3.2, 5.2]];
    var clock = new T.Clock(), destination = new T.Vector3();

    function init() {
      if (ready) return;
      try { renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }); }
      catch (error) { return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
      renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
      renderer.outputColorSpace = T.SRGBColorSpace; renderer.setClearColor(0x000000, 0);
      renderer.domElement.setAttribute('aria-hidden', 'true'); viewport.appendChild(renderer.domElement);
      scene = new T.Scene(); world = new T.Group(); scene.add(world);
      camera = new T.PerspectiveCamera(36, 1, .1, 100);
      scene.add(new T.HemisphereLight(0xfff9e8, 0x70998a, 2.2));
      var sun = new T.DirectionalLight(0xfff3cf, 2.6);
      sun.position.set(-3, 8, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -5; sun.shadow.camera.right = 5; sun.shadow.camera.top = 5; sun.shadow.camera.bottom = -5;
      sun.shadow.normalBias = .04; sun.shadow.bias = -.0002; scene.add(sun);
      var materials = {};
      function material(color) { return materials[color] || (materials[color] = new T.MeshStandardMaterial({ color: color, roughness: .68, metalness: .04 })); }
      function mesh(geometry, color, x, y, z) {
        var object = new T.Mesh(geometry, material(color)); object.position.set(x, y, z);
        object.castShadow = true; object.receiveShadow = true; world.add(object); return object;
      }
      function box(x, y, z, w, h, d, color) { return mesh(new T.BoxGeometry(w, h, d), color, x, y, z); }
      function ball(x, y, z, r, color) { return mesh(new T.SphereGeometry(r, 24, 16), color, x, y, z); }
      function cylinder(x, y, z, r, h, color) { return mesh(new T.CylinderGeometry(r, r, h, 24), color, x, y, z); }
      var ground = box(0, -.14, 0, 5.2, .28, 4.1, 0xb7c8ae);
      box(0, -.37, 0, 5.4, .18, 4.3, 0xede8da).castShadow = false;
      if (!indoor) {
        box(0, .015, 0, 1.9, .04, 4, 0xe7e3d5);
        for (var z = -1.6; z < 2; z += .55) box(0, .042, z, 1.82, .006, .012, 0xc3c7b6);
        [-1.02, 1.02].forEach(function (x) { box(x, .04, 0, .06, .08, 4, 0xfaf4df); });
        [[-1.7, -1.3], [1.7, -1.3], [-1.7, .2], [1.7, .2]].forEach(function (point) {
          cylinder(point[0], .55, point[1], .08, 1.1, 0x8d8a61);
          ball(point[0], 1.37, point[1], .46, 0x557e61);
          ball(point[0] - .16, 1.61, point[1] - .08, .33, 0x9cb386);
        });
        box(0, 1.1, -2, 2.4, 2.2, .3, 0xc9d3bd);
        [-.8, 0, .8].forEach(function (x) { box(x, 1.2, -1.83, .49, 1.1, .03, 0xeff0df); });
        box(-1.65, .47, 1.2, .68, .12, .55, 0xb49b70);
        box(-1.65, .72, 1.42, .68, .46, .09, 0x55715d);
        [-1.88, -1.42].forEach(function (x) { box(x, .22, 1.2, .06, .4, .4, 0x55715d); });
        var puddle = mesh(new T.CircleGeometry(.4, 48), 0x99bebb, .25, .05, .75);
        puddle.rotation.x = -Math.PI / 2; puddle.scale.set(1.5, .7, 1);
        cylinder(-.23, .7, -.6, .14, .55, 0xc6a678); ball(-.23, 1.11, -.6, .14, 0xd7b78e);
        [-.32, -.14].forEach(function (x) { box(x, .29, -.6, .1, .45, .12, 0x315f50); });
        box(2, .34, 1.35, .65, .45, .98, 0xe4be75); box(2, .65, 1.35, .56, .24, .53, 0x547c70);
        [1.67, 2.33].forEach(function (x) { [1.05, 1.64].forEach(function (z) { cylinder(x, .19, z, .13, .08, 0x345849).rotation.z = Math.PI / 2; }); });
      } else {
        ground.material = material(0xc8b999);
        box(-2.45, 1.12, 0, .14, 2.5, 4.05, 0xcbd4bf);
        box(0, 1.12, -1.96, 5.04, 2.5, .14, 0xe6e4d6);
        box(-1.2, 1.48, -1.86, 1.45, 1.18, .05, 0x7d9f92);
        box(-1.2, 1.48, -1.8, .035, 1.24, .04, 0xf5f1df);
        box(-1.2, 1.48, -1.8, 1.5, .035, .04, 0xf5f1df);
        box(1.52, 1, -1.84, .9, 2, .08, 0xab9e7e);
        box(1.52, 1.02, -1.77, .72, 1.78, .04, 0xbeb297);
        ball(1.82, 1, -1.7, .035, 0x557462);
        box(-.4, .98, -.05, 2.1, .15, 1.24, 0xb99a6f);
        [-1.24, .44].forEach(function (x) { [-.5, .4].forEach(function (z) { box(x, .45, z, .09, .9, .09, 0x947e5d); }); });
        box(.45, .57, 1.05, .68, .11, .68, 0x577c65);
        box(.45, 1.02, 1.39, .68, .84, .1, 0x6d9377);
        [.19, .71].forEach(function (x) { [.8, 1.31].forEach(function (z) { box(x, .27, z, .07, .54, .07, 0x55735e); }); });
        cylinder(-.74, 1.18, -.1, .13, .25, 0xf9f0dc);
        mesh(new T.TorusGeometry(.1, .025, 8, 20), 0xf9f0dc, -.58, 1.2, -.1).rotation.y = Math.PI / 2;
        box(-.02, 1.075, -.27, .4, .035, .32, 0x3d725b);
        cylinder(-1.83, .24, .95, .24, .48, 0xb89e78);
        for (var i = 0; i < 5; i++) {
          var leaf = ball(-1.83 + Math.sin(i * 2) * .18, .65 + i * .13, .95 + Math.cos(i * 2) * .12, .2, 0x729268);
          leaf.scale.set(.55, 1.5, .55);
        }
      }
      focus = new T.Vector3(); aim = new T.Vector3(0, .65, 0); setFocus();
      ring = mesh(new T.TorusGeometry(indoor ? .42 : .5, .014, 8, 80), 0xc6a65f, focus.x, .08, focus.z);
      ring.rotation.x = -Math.PI / 2;
      marker = mesh(new T.OctahedronGeometry(.09), 0xd9b568, focus.x, indoor ? 1.9 : 1.7, focus.z);
      camera.position.set(6.8, 5.7, 8.3); camera.lookAt(aim);
      resize = new ResizeObserver(function () {
        var width = viewport.clientWidth, height = viewport.clientHeight;
        if (!width || !height) return;
        renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); draw();
      });
      resize.observe(viewport); ready = true; space.dataset.ready = 'true'; draw(); start();
    }
    function setFocus() {
      if (!focus) return;
      if (!indoor) focus.set(0, .5, 0);
      else if (target === 'door') focus.set(1.45, .9, -1.5);
      else if (target === 'chair') focus.set(.45, .6, 1);
      else focus.set(-.7, 1, -.1);
      if (ring) ring.position.set(focus.x, .08, focus.z);
      if (marker) marker.position.set(focus.x, indoor ? 1.9 : 1.7, focus.z);
    }
    function draw() {
      if (!ready || !viewport.clientWidth || !viewport.clientHeight) return;
      var time = clock.getElapsedTime(), pose = poses[view], blend = reduce.matches ? 1 : .055;
      var yaw = reduce.matches || view !== 0 ? 0 : Math.sin(time * .4) * .12;
      world.rotation.y += (pointer.x * .15 + yaw - world.rotation.y) * blend;
      destination.set(pose[0] + (reduce.matches ? 0 : pointer.x), pose[1] + (reduce.matches ? 0 : pointer.y), pose[2]);
      camera.position.lerp(destination, blend);
      aim.lerp(view === 2 ? focus : new T.Vector3(0, .65, 0), blend);
      camera.lookAt(aim);
      marker.position.y = (indoor ? 1.9 : 1.7) + (reduce.matches ? 0 : Math.sin(time * 1.4) * .06);
      marker.rotation.y = reduce.matches ? .3 : time * .4;
      renderer.render(scene, camera);
    }
    function tick() { draw(); if (active && !reduce.matches && !document.hidden) frame = requestAnimationFrame(tick); }
    function start() { cancelAnimationFrame(frame); if (ready && active && !document.hidden) tick(); }
    space.addEventListener('pointermove', function (event) {
      if (reduce.matches || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
      var rect = space.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width - .5) * .7;
      pointer.y = ((event.clientY - rect.top) / rect.height - .5) * .4;
    });
    space.addEventListener('pointerleave', function () { pointer.x = 0; pointer.y = 0; });
    space.addEventListener('jiantu:space-view', function (event) { view = event.detail; start(); });
    space.addEventListener('jiantu:space-target', function (event) { target = event.detail; setFocus(); start(); });
    reduce.addEventListener('change', start);
    document.addEventListener('visibilitychange', start);
    new IntersectionObserver(function (entries) {
      active = entries[0].isIntersecting && !space.hidden;
      if (active && !ready) init(); else start();
    }, { threshold: .05 }).observe(space);
  });
})();
