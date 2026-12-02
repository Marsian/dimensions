/**
 * Dimensions 的浏览器侧实现。
 *
 * 开启后指针变成十字准星，四条臂各自延伸到最近的元素边界，臂端与整体
 * 尺寸标在图上。不点选、不写输入框。
 *
 * 交互照 mrflix/dimensions（MIT）移植；边界判据改为 DOM：
 * 原版读屏幕截图的灰度变化，DSH 的浏览器标签是 Electron <webview>，
 * 插件拿不到位图，所以改用 document.elementsFromPoint 判断元素身份变化。
 */
window.__ModuleLoader__.load({
  id: 'dsh-browser-element-dimensions',
  factory() {
    const NS = 'browserElementDimensions';
    const WEBVIEW_SELECTOR = 'webview[data-sidebar-browser-frame="webview"]';
    const BUTTON_FLAG = 'data-dsh-dimensions';
    const STYLE_ID = 'dsh-browser-element-dimensions-style';

    const zh = {
      'button.label': 'Dimensions',
      'button.title': 'Dimensions：十字准星四臂自动吸附最近边界并显示像素距离',
      'button.cancel': '关闭 Dimensions（Esc）',
      'hint': '移动鼠标测量 · Esc 关闭',
      'status.noPage': '请先在当前浏览器标签打开一个网页',
      'status.on': 'Dimensions 已开启，移动鼠标测量，Esc 关闭',
      'status.off': 'Dimensions 已关闭',
      'status.failed': 'Dimensions 启动失败：{reason}',
    };
    const en = {
      'button.label': 'Dimensions',
      'button.title': 'Dimensions: the crosshair arms snap to the nearest boundary and show pixel gaps',
      'button.cancel': 'Turn Dimensions off (Esc)',
      'hint': 'Move the pointer to measure · Esc to close',
      'status.noPage': 'Open a page in this browser tab first',
      'status.on': 'Dimensions on — move the pointer, Esc to close',
      'status.off': 'Dimensions off',
      'status.failed': 'Could not start Dimensions: {reason}',
    };

    const CROSSHAIR_ICON = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><image href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAABGdBTUEAALGPC/xhBQAAAPhJREFUOBGVUzsOwjAMTdJKqFAWzsTazj0Bp2OoOlcMHIitIAYSnis7ipIoUixZTZ79XP+iVSTOOTOO4y+C1bIsjdbaxnhyR4AOOkCnYaCPm/jeJc4A2gz4BfaAnthG5w1KeCJJAE5zw181e7+BUYCsmCxaARqusyoQsvM8IWYbVEhE/DtNGRhjXojqQgLq1tbaS8mG0Z73Js7zfAM5nn2DfbiXbPRDmcIT5zcBgRz5XLIphcxpW2Tmng+s5wb3HuQD+QuPMlih2SWJicH9I7wWvaJLlVB/Qdh5MsaqAKGzrKvHUFvVa8wFoCW5QqmxByj1h97Cmiv3D0BrhSXBivCpAAAAAElFTkSuQmCC" width="16" height="16" style="image-rendering:-webkit-optimize-contrast"/></svg>';
    const CANCEL_ICON = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><image href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAABGdBTUEAALGPC/xhBQAAAPxJREFUOBGVU8EOgjAMZUAkCF78JvXmRS98gV+HH6AhHvwgb6AcdL5iO8m2LFlDw/ba13VtpxJLtNbp7jy+LTi5HotMKfWxcWePACV0D2227Qs/3fC+dJwB5B5wBHaDVmyjdQ8l3BEnAKfZ41TF3gMwCuCV1ItGgCnfMyoQsjM8IXoLFEhE/EtFGeCOD50k+P6CAiictA7Z0NrVVMTLYXEC1e59hnloQzY6Trpwx3ogYCZLXodsyPs3NNJzwwdec4FrA/ICtkp4lEEH9Q6JTZztn8LLUSTaRAk49CYmnrQxKsDcWcbVYLhb1Gv0BaAh2UCpsAWU6kNvofNd9wtDc4UzG7RxiAAAAABJRU5ErkJggg==" width="16" height="16" style="image-rendering:-webkit-optimize-contrast"/></svg>';

    const PICKER_TEMPLATE = String.raw`(() => {
  try {
    var HOST_ID = '__dsh_dimensions_host__';
    var STYLE_ID = '__dsh_dimensions_style__';

    try { if (window.__DSH_DIM_PAGE_CLEANUP__) window.__DSH_DIM_PAGE_CLEANUP__(); } catch (e) {}
    var stale = document.getElementById(HOST_ID);
    if (stale) stale.remove();

    if (!document.getElementById(STYLE_ID)) {
      var st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent = [
        '.__dsh_dim_noCursor{position:fixed;left:0;top:0;width:100%;height:100%;',
        '  z-index:2147483647;cursor:none;}',
        '.__dsh_dim_box{position:fixed;width:0;height:0;z-index:2147483646;pointer-events:none;}',
        '.__dsh_dim_tip{position:absolute;left:5px;bottom:4px;padding:0 5px;color:#fff;',
        '  text-align:center;white-space:nowrap;font:12px/20px sans-serif;direction:ltr;',
        '  border-radius:3px;background:hsla(205,100%,10%,.55);box-sizing:border-box;}',
        '.__dsh_dim_tip.__dsh_dim_left{left:auto;right:5px;}',
        '.__dsh_dim_tip.__dsh_dim_bottom{bottom:auto;top:5px;}',
        '.__dsh_dim_axis{position:absolute;background:hsla(205,100%,50%,.55);}',
        '.__dsh_dim_axis:before,.__dsh_dim_axis:after{content:"";position:absolute;background:inherit;}',
        '.__dsh_dim_x{height:1px;}',
        '.__dsh_dim_x:before,.__dsh_dim_x:after{left:0;height:5px;top:-2px;width:1px;}',
        '.__dsh_dim_x:after{left:100%;}',
        '.__dsh_dim_y{width:1px;}',
        '.__dsh_dim_y:before,.__dsh_dim_y:after{left:-2px;height:1px;top:0;width:5px;}',
        '.__dsh_dim_y:after{top:100%;}',
        '.__dsh_dim_alt .__dsh_dim_axis{background:hsla(50,100%,50%,.55);}',
        '.__dsh_dim_alt .__dsh_dim_tip{background:hsla(50,100%,10%,.55);}',
        '.__dsh_dim_hud{position:fixed;left:50%;top:12px;transform:translateX(-50%);',
        '  z-index:2147483647;pointer-events:none;background:hsla(205,100%,10%,.75);color:#fff;',
        '  padding:3px 12px;border-radius:999px;font:12px/20px sans-serif;white-space:nowrap;',
        '  opacity:1;transition:opacity .5s ease;}',
        '.__dsh_dim_hud.__dsh_dim_hud_gone{opacity:0;}'
      ].join('');
      document.head.appendChild(st);
    }

    var HINT = __HINT__;
    // 跟随视口，避免 4K 横屏（>4000 CSS px）时静默截断
    function maxScan() { return Math.max(window.innerWidth, window.innerHeight) + 1; }

    // 全屏层：隐藏系统光标（原版 .fn-noCursor 的做法）
    var noCursor = document.createElement('div');
    noCursor.className = '__dsh_dim_noCursor';
    noCursor.id = HOST_ID;
    document.documentElement.appendChild(noCursor);

    var hud = document.createElement('div');
    hud.className = '__dsh_dim_hud';
    hud.textContent = HINT;
    document.documentElement.appendChild(hud);
    // 提示条留 4 秒后淡出——它是操作说明，不是常驻信息；一直挂着挡视线。
    var hudTimer = window.setTimeout(function () {
      hud.classList.add('__dsh_dim_hud_gone');
      window.setTimeout(function () { if (hud.parentNode) hud.remove(); }, 600);
    }, 4000);

    var layer = document.createElement('div');
    layer.className = '__dsh_dim_box';
    noCursor.appendChild(layer);

    var xAxis = document.createElement('div');
    xAxis.className = '__dsh_dim_axis __dsh_dim_x';
    var yAxis = document.createElement('div');
    yAxis.className = '__dsh_dim_axis __dsh_dim_y';
    var tip = document.createElement('div');
    tip.className = '__dsh_dim_tip';
    layer.appendChild(xAxis);
    layer.appendChild(yAxis);
    layer.appendChild(tip);

    var raf = 0;
    var lastX = -1, lastY = -1;

    // 自己的光标覆盖层铺满视口（cursor:none 需要它），elementsFromPoint 的
    // 第一个永远是它自己 —— 必须跳过，否则四臂会一路扫到视口边界。
    function topAt(x, y) {
      var list = document.elementsFromPoint(x, y);
      for (var i = 0; i < list.length; i++) {
        var el = list[i];
        if (!el) continue;
        if (el === noCursor) continue;
        if (el.id === HOST_ID) continue;
        if (noCursor.contains && noCursor.contains(el)) continue;
        return el;
      }
      return null;
    }

    // 沿祖先链找第一个不透明背景：绝大多数容器的 background-color 是
    // rgba(0,0,0,0)，只看自身会让 altColor 永远判不出来（而它存在的理由
    // 恰恰是深蓝底上蓝线看不清）。
    // 从 <img> 或元素自身的背景图采样一个像素。原版是看截图，天然知道底色；
    // DOM 侧拿不到渲染结果，但同源图片可以画进 1x1 canvas 读色——登录页那种
    // 整块背景图就是靠这条拿到颜色的。跨域图片会抛 SecurityError，返回 null
    // 交给祖先链继续找。
    var __colorCanvas = null;
    function colorCanvas() {
      if (!__colorCanvas) {
        __colorCanvas = document.createElement('canvas');
        __colorCanvas.width = 1;
        __colorCanvas.height = 1;
      }
      return __colorCanvas;
    }

    function sampleImageAt(img, px, py) {
      if (!img || !img.complete || !img.naturalWidth || !img.naturalHeight) return null;
      try {
        var canvas = colorCanvas();
        var ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, 1, 1);
        ctx.drawImage(img, px, py, 1, 1, 0, 0, 1, 1);
        var d = ctx.getImageData(0, 0, 1, 1).data;
        if (d[3] < 100) return null;   // 透明像素不算底色
        return { r: d[0], g: d[1], b: d[2] };
      } catch (e) {
        return null;   // 跨域污染
      }
    }

    function imageColorOf(node, x, y) {
      // 1) 元素自己就是 <img>
      if (node.tagName === 'IMG') {
        var r0 = node.getBoundingClientRect();
        var px0 = Math.round((x - r0.left) * (node.naturalWidth / Math.max(1, r0.width)));
        var py0 = Math.round((y - r0.top) * (node.naturalHeight / Math.max(1, r0.height)));
        var c0 = sampleImageAt(
          node,
          Math.min(node.naturalWidth - 1, Math.max(0, px0)),
          Math.min(node.naturalHeight - 1, Math.max(0, py0)),
        );
        if (c0) return c0;
      }
      // 2) 节点里的 <img>（登录页这种：容器 + 背景图 img）
      var img = node.querySelector && node.querySelector('img');
      if (img) {
        var c1 = sampleImageAt(img, Math.floor(img.naturalWidth / 2), Math.floor(img.naturalHeight / 2));
        if (c1) return c1;
      }
      // 3) CSS background-image（url 形式）—— 建一个临时 img 取色
      var bgImage = '';
      try { bgImage = getComputedStyle(node).backgroundImage; } catch (e) { bgImage = ''; }
      var m = bgImage && bgImage.match(/url\(["']?([^"')]+)["']?\)/);
      if (m) {
        if (!node.__dshDimBgImg) {
          var probe = new Image();
          probe.crossOrigin = 'anonymous';
          probe.src = m[1];
          node.__dshDimBgImg = probe;
        }
        var ready = node.__dshDimBgImg;
        if (ready.complete && ready.naturalWidth) {
          return sampleImageAt(ready, Math.floor(ready.naturalWidth / 2), Math.floor(ready.naturalHeight / 2));
        }
      }
      return null;
    }

    function effectiveBackground(el, x, y) {
      var node = el;
      var guard = 0;
      while (node && node !== document.documentElement && guard++ < 40) {
        var bg = '';
        try { bg = getComputedStyle(node).backgroundColor; } catch (e) { bg = ''; }
        var m = bg.match(/rgba?\(([^)]+)\)/);
        if (m) {
          var parts = m[1].split(',').map(function (v) { return parseFloat(v); });
          var alpha = parts.length > 3 ? parts[3] : 1;
          if (alpha > 0.4) {
            return { r: parts[0], g: parts[1], b: parts[2] };
          }
        }
        // 纯色透明时试试图片：登录页那种整块背景图就靠这条
        var fromImage = imageColorOf(node, x, y);
        if (fromImage) return fromImage;
        node = node.parentElement;
      }
      return null;
    }

    // 照原版：把背景色和线色都转 HSL，按 colorThreshold = [0.2, 0.5, 0.2]
    // 逐分量比。早先用「b>150 && r<90」的 RGB 硬阈值，深蓝 rgb(30,58,138) 的
    // b=138 直接漏判——那正是这个特性最该生效的底色。
    function rgbToHsl(r, g, b) {
      r /= 255; g /= 255; b /= 255;
      var max = Math.max(r, g, b), min = Math.min(r, g, b);
      var h = 0, s = 0, l = (max + min) / 2;
      if (max !== min) {
        var d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h /= 6;
      }
      return [h, s, l];
    }

    // 线色 hsla(205,100%,50%,.55) → h≈0.569 s=1 l=0.5
    var LINE_HSL = [205 / 360, 1, 0.5];
    var COLOR_THRESHOLD = [0.2, 0.5, 0.2];

    function isBlueBackdrop(el, x, y) {
      if (!el) return false;
      var c = effectiveBackground(el, x, y);
      if (!c) return false;
      var bg = rgbToHsl(c.r, c.g, c.b);
      return Math.abs(bg[0] - LINE_HSL[0]) <= COLOR_THRESHOLD[0]
        && Math.abs(bg[1] - LINE_HSL[1]) <= COLOR_THRESHOLD[1]
        && Math.abs(bg[2] - LINE_HSL[2]) <= COLOR_THRESHOLD[2];
    }

    function scanEdge(x, y, dx, dy, baseEl) {
      var el0 = baseEl || topAt(x, y);
      if (!el0) return 0;
      function at(d) {
        var px = x + dx * d, py = y + dy * d;
        if (px < 0 || py < 0 || px >= window.innerWidth || py >= window.innerHeight) return null;
        return topAt(px, py);
      }
      // 逐 1px 前进：原版就是这么做的。早先用「4px 粗扫 + 二分」是为了省
      // hit-test，但会整段跳过 1-3px 的窄带（hr、1px 分割线、细边框）——
      // 射线上有一段别的元素、之后又回到同一元素时，粗扫的两个采样点都在
      // 原元素上，于是直接扫到视口边缘。实测：光标 x=100，105 处 1px 分隔线，
      // 应得 104，旧实现返回 1299。
      var lo = 0;
      for (var d = 1; d <= maxScan(); d++) {
        if (at(d) !== el0) return d - 1;
        lo = d;
      }
      return lo;
    }

    function render(x, y) {
      var left = scanEdge(x, y, -1, 0);
      var right = scanEdge(x, y, 1, 0);
      var up = scanEdge(x, y, 0, -1);
      var down = scanEdge(x, y, 0, 1);

      // 空白/细盒兜底：四臂之和过小说明光标落在细盒子（内联 span、1px 边框、
      // 图标 path）上，读数会随鼠标抖 1-3px。上溯一层父块重测，给出稳定边界。
      // 对应原版 measureDistances 里 area <= 6 时走的第二遍。
      if (left + right + up + down <= 6) {
        var probe = topAt(x, y);
        var base = probe && probe.parentElement && probe.parentElement !== document.body
          ? probe.parentElement
          : null;
        if (base) {
          left = scanEdge(x, y, -1, 0, base);
          right = scanEdge(x, y, 1, 0, base);
          up = scanEdge(x, y, 0, -1, base);
          down = scanEdge(x, y, 0, 1, base);
        }
      }

      var w = left + right;
      var h = up + down;

      layer.style.left = x + 'px';
      layer.style.top = y + 'px';

      xAxis.style.left = (-left) + 'px';
      xAxis.style.width = w + 'px';
      xAxis.style.top = '0px';

      yAxis.style.top = (-up) + 'px';
      yAxis.style.height = h + 'px';
      yAxis.style.left = '0px';

      // 原版 +1：鼠标正下方那个像素也属于测量范围
      tip.textContent = (w + 1) + ' x ' + (h + 1) + ' px';

      // 原版的避让逻辑：只处理「贴近顶部」和「贴近右边」两种
      tip.classList.toggle('__dsh_dim_bottom', y < 26);
      tip.classList.toggle('__dsh_dim_left', x > window.innerWidth - 110);

      // 原版的 altColor：底色和线色太接近时换成黄色，否则浅色/蓝色页面上
      // 蓝色半透明的线几乎看不见。原版比的是 hsl 三个分量，这里用等效的
      // RGB 距离阈值。
      noCursor.classList.toggle('__dsh_dim_alt', isBlueBackdrop(topAt(x, y), x, y));
    }

    function onMove(e) {
      lastX = e.clientX;
      lastY = e.clientY;
      if (raf) return;
      raf = window.requestAnimationFrame(function () {
        raf = 0;
        render(lastX, lastY);
      });
    }

    function blockPage(e) { e.stopPropagation(); e.stopImmediatePropagation(); }
    var blockers = ['mousedown', 'mouseup', 'dblclick', 'contextmenu'];
    blockers.forEach(function (n) { window.addEventListener(n, blockPage, true); });

    function onKey(e) {
      if (e.key !== 'Escape') return;
      e.preventDefault(); e.stopPropagation();
      cleanup();
    }

    function cleanup() {
      if (hudTimer) window.clearTimeout(hudTimer);
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', onMove, true);
      window.removeEventListener('touchmove', onTouch, true);
      window.removeEventListener('keydown', onKey, true);
      blockers.forEach(function (n) { window.removeEventListener(n, blockPage, true); });
      noCursor.remove();
      hud.remove();
      window.__DSH_DIM_PAGE_CLEANUP__ = null;
      window.__DSH_DIM_PAGE_ACTIVE__ = false;
    }
    window.__DSH_DIM_PAGE_CLEANUP__ = cleanup;
    window.__DSH_DIM_PAGE_ACTIVE__ = true;

    function onTouch(e) {
      var t = e.touches && e.touches[0];
      if (!t) return;
      onMove({ clientX: t.clientX, clientY: t.clientY });
    }
    window.addEventListener('mousemove', onMove, true);
    window.addEventListener('touchmove', onTouch, true);
    window.addEventListener('keydown', onKey, true);

    render(window.innerWidth / 2, window.innerHeight / 2);
    return 'dimensions-on';
  } catch (err) {
    var box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:50%;top:60px;transform:translateX(-50%);z-index:2147483647;'
      + 'background:#7f1d1d;color:#fff;padding:10px 18px;border-radius:8px;font:13px/1.5 sans-serif;';
    box.textContent = 'Dimensions failed: ' + (err && err.message ? err.message : String(err));
    document.documentElement.appendChild(box);
    setTimeout(function () { box.remove(); }, 8000);
    throw err;
  }
})()
`;

    function pickerScript(hint) {
      return PICKER_TEMPLATE.replace('__HINT__', () => JSON.stringify(String(hint || '')));
    }

    function browserForms() {
      const forms = [];
      for (const input of document.querySelectorAll('form input')) {
        const placeholder = input.getAttribute('placeholder') || '';
        if (!/http\(s\)/i.test(placeholder)) continue;
        const form = input.closest('form');
        if (form && !forms.includes(form)) forms.push(form);
      }
      return forms;
    }

    function webviewForForm(form) {
      const root = form.parentElement;
      if (!root) return null;
      const frames = Array.prototype.slice.call(root.querySelectorAll(WEBVIEW_SELECTOR));
      return frames.find((frame) => typeof frame.executeJavaScript === 'function') || frames[0] || null;
    }

    function ensureStyle() {
      const existing = document.getElementById(STYLE_ID);
      if (existing) return existing;
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = [
        '.dsh-browser-element-dimensions{display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;',
        'width:28px;height:28px;padding:0;margin:0;border:0;border-radius:var(--dsw-radius-sm);',
        'color:var(--dsw-alias-label-secondary);background:transparent;cursor:pointer;}',
        '@media (hover:hover){.dsh-browser-element-dimensions:hover{color:var(--dsw-alias-label-primary);',
        'background:var(--dsw-alias-interactive-bg-hover);}}',
        '.dsh-browser-element-dimensions[data-active="true"]{color:var(--dsw-alias-accent);}',
        '.dsh-browser-element-dimensions svg{display:block;}',
      ].join('');
      document.head.appendChild(style);
      return style;
    }

    // 只需 locale：Dimensions 不写输入框、不读会话，也不用 slots 注册 UI
    //（按钮是 DOM 注入到工具栏的）。
    return {
      inject: ['locale'],
      apply(ctx) {
        const priorDispose = window.__DSH_DIMENSIONS_DISPOSE__;
        if (typeof priorDispose === 'function') {
          try {
            priorDispose();
          } catch (error) {}
        }
        const t = (key, params) => {
          try {
            return ctx.locale.bind(NS)(key, params);
          } catch (error) {
            return key;
          }
        };
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'browser-element-dimensions: locale');
        let current = null;
        const buttons = new Set();

        const setPicking = (button, picking) => {
          button.dataset.active = picking ? 'true' : 'false';
          button.innerHTML = picking ? CANCEL_ICON : CROSSHAIR_ICON;
          button.title = picking ? t('button.cancel') : t('button.title');
          button.setAttribute('aria-label', picking ? t('button.cancel') : t('button.label'));
        };

        const flash = (button, text) => {
          button.title = text;
          window.setTimeout(() => {
            if (button.isConnected && !(current && current.button === button)) button.title = t('button.title');
          }, 3000);
        };

        const pick = async (button) => {
          if (current) {
            if (current.button === button) {
              current.controller.abort();
              return;
            }
            current.controller.abort();
          }
          const form = button.closest('form');
          if (!form) return;
          // Dimensions 不写输入框，也不推 composer 气泡（那个气泡插件撤不掉，
          // 会一直留在输入框上方）。提示只走按钮 title + 控制台。
          const notify = (level, text) => {
            flash(button, text);
            console[level === 'error' ? 'error' : 'info']('[dimensions]', text);
          };
          const webview = webviewForForm(form);
          if (!webview) {
            notify('error', t('status.noPage'));
            return;
          }

          // 开关语义：已开启时再点一次是关闭，清掉页面里的测量层即可。
          if (button.dataset.active === 'true') {
            try {
              await webview.executeJavaScript(
                'try{window.__DSH_DIM_PAGE_CLEANUP__&&window.__DSH_DIM_PAGE_CLEANUP__();}catch(e){};true'
              );
            } catch (error) {
              console.warn('[dimensions] cleanup failed:', error);
            }
            setPicking(button, false);
            notify('info', t('status.off'));
            return;
          }
          // 不要求 input：Dimensions 只在页面上画测量层，不写输入框。
          // 之前照搬 picker 的 input 必需检查，一旦 session 定位失败就静默不动。
          const controller = new AbortController();
          current = { button, controller };
          setPicking(button, true);
          try {
            // Dimensions 是持续模式：注入后一直测量，不需要等待一个「选择结果」，
            // 也不写输入框。Esc 或再次点击关闭。
            await webview.executeJavaScript(
              'try{window.__DSH_DIM_PAGE_CLEANUP__&&window.__DSH_DIM_PAGE_CLEANUP__();}catch(e){};true'
            );
            await webview.executeJavaScript(pickerScript(t('hint')) + ';true');
            notify('info', t('status.on'));
          } catch (error) {
            if (error && error.message === 'timeout') notify('error', t('status.timeout'));
            else notify('error', t('status.failed', { reason: String((error && error.message) || error) }));
          } finally {
            if (current && current.controller === controller) current = null;
            // 不复位按钮：注入成功时它要停在「已开启」态，再次点击才表示关闭。
            // 只在失败时回到未激活，避免一直亮着却什么也没发生。
            if (button.isConnected && button.dataset.active !== 'true') setPicking(button, false);
          }
        };

        const createButton = () => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'dsh-browser-element-dimensions';
          button.setAttribute(BUTTON_FLAG, '');
          button.innerHTML = CROSSHAIR_ICON;
          button.title = t('button.title');
          button.setAttribute('aria-label', t('button.label'));
          button.addEventListener('click', () => { void pick(button); });
          buttons.add(button);
          return button;
        };

        // 挂载方式：直接 append 到工具栏 form 末尾。
        // 早先版本把按钮 insertAdjacentElement 到「在系统浏览器中打开」后面，
        // 和元素选择器（picker）抢同一个锚点 —— 两边的 MutationObserver
        // 每轮都把对方挤走，结果是按钮闪烁、甚至其中一个从工具栏消失。
        // 追加到末尾不依赖任何锚点，两者互不干扰。
        const sync = () => {
          const seen = new Set();
          for (const form of browserForms()) {
            let button = form.querySelector('button[' + BUTTON_FLAG + ']');
            if (!button) {
              button = createButton();
              form.appendChild(button);
            } else if (button.parentElement !== form || form.lastElementChild !== button) {
              form.appendChild(button);
            }
            if (button.dataset.active !== 'true') {
              button.title = t('button.title');
              button.setAttribute('aria-label', t('button.label'));
            }
            seen.add(button);
          }
          for (const button of buttons) {
            if (seen.has(button)) continue;
            if (current && current.button === button) current.controller.abort();
            button.remove();
            buttons.delete(button);
          }
        };

        // 宿主侧 Esc：不依赖 webview 里的焦点，按一下就关掉所有正在测量的标签，
        // 同时把按钮图标复位。之前只在页面里监听 keydown，用户必须先点一下页面
        // 才能触发，而且关掉后按钮仍亮着。
        const onHostKey = (event) => {
          if (event.key !== 'Escape') return;
          for (const button of buttons) {
            if (button.dataset.active !== 'true') continue;
            const form = button.closest('form');
            const webview = form ? webviewForForm(form) : null;
            if (webview) {
              try {
                void webview.executeJavaScript(
                  'try{window.__DSH_DIM_PAGE_CLEANUP__&&window.__DSH_DIM_PAGE_CLEANUP__();}catch(e){};true'
                );
              } catch (error) {}
            }
            setPicking(button, false);
          }
        };

        ctx.effect(() => {
          const styleNode = ensureStyle();
          let frame = 0;
          let disposed = false;
          const schedule = () => {
            if (disposed || frame) return;
            frame = window.requestAnimationFrame(() => {
              frame = 0;
              if (!disposed) sync();
            });
          };
          const observer = new MutationObserver(schedule);
          observer.observe(document.body, { childList: true, subtree: true });
          window.addEventListener('resize', schedule);
          window.addEventListener('keydown', onHostKey, true);
          const offLocale = ctx.locale.subscribe(schedule);
          const cleanup = () => {
            if (disposed) return;
            disposed = true;
            observer.disconnect();
            window.removeEventListener('resize', schedule);
            window.removeEventListener('keydown', onHostKey, true);
            offLocale();
            if (frame) window.cancelAnimationFrame(frame);
            if (current) current.controller.abort();
            current = null;
            for (const button of buttons) button.remove();
            buttons.clear();
            if (styleNode.parentNode) styleNode.remove();
            if (window.__DSH_DIMENSIONS_DISPOSE__ === cleanup) delete window.__DSH_DIMENSIONS_DISPOSE__;
          };
          window.__DSH_DIMENSIONS_DISPOSE__ = cleanup;
          sync();
          return cleanup;
        }, 'browser-element-dimensions: browser toolbar');
      },
    };
  },
});
