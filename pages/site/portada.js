(() => {
  'use strict';

  // Módulo 96994 de R6: únicamente polígonos, shader, máscaras y estela.
  const effects = e=>{"use strict";let t={landscape:{width:1672,height:941,polygons:[[[134,548],[150,524],[205,508],[208,499],[257,494],[306,492],[366,499],[358,509],[410,524],[442,547],[432,566],[370,581],[225,585],[157,569]],[[712,560],[740,540],[790,528],[852,518],[915,518],[984,529],[1034,547],[1059,571],[1046,594],[1004,614],[937,628],[847,628],[777,614],[732,589]],[[1303,581],[1501,471],[1653,482],[1509,629]]]},portrait:{width:941,height:1672,polygons:[[[0,680],[25,632],[84,607],[162,591],[248,593],[332,611],[388,650],[410,700],[390,740],[327,767],[224,781],[112,772],[34,745],[0,717]],[[594,851],[626,822],[699,800],[783,792],[871,799],[941,817],[941,935],[874,956],[777,962],[687,944],[621,914],[594,885]],[[135,1089],[294,1069],[740,1439],[407,1460]]]}};e.s(["createPortalTrail",0,function(e){let t=[],a=0,r=-1/0,n=0;function o(r){if(a=0,r-n>=32){for(let e of t=t.filter(e=>r-e.born<1e3)){let t=Math.min(1,(r-e.born)/1e3);e.alpha=1-t*t*(3-2*t)}e(t),n=r}t.length&&(a=requestAnimationFrame(o))}return{clear:function(){cancelAnimationFrame(a),a=0,r=-1/0,e(t=[])},move(i,l,c){let s=performance.now(),d={x:i,y:l,alpha:1,born:s};if(!c){cancelAnimationFrame(a),a=0,e(t=[d]);return}t.length&&s-r<66.66666666666667?t[t.length-1]=d:(t.push(d),r=s,t.length>16&&t.shift()),a||(e(t),n=s,a=requestAnimationFrame(o))}}},"portalColorShader",0,function(e){let{width:a,height:r,polygons:n}=t[e?"portrait":"landscape"],o=n.map((e,t)=>`
    float portalZone${t}(vec2 p) {
      vec2 v[${e.length}] = vec2[](${e.map(([e,t])=>`vec2(${e.toFixed(1)},${t.toFixed(1)})`).join(",")});
      float d = 1e10; float s = 1.0;
      for (int i=0, j=${e.length-1}; i<${e.length}; j=i, i++) {
        vec2 e=v[j]-v[i]; vec2 w=p-v[i];
        vec2 b=w-e*clamp(dot(w,e)/dot(e,e),0.0,1.0);
        d=min(d,dot(b,b));
        bvec3 c=bvec3(p.y>=v[i].y,p.y<v[j].y,e.x*w.y>e.y*w.x);
        if (all(c)||all(not(c))) s=-s;
      }
      return 1.0-smoothstep(0.0,1.5,s*sqrt(d));
    }`).join("\n");return{declarations:`varying vec2 vPortalUv;
      uniform vec3 portalTrail[16];
      uniform int portalTrailCount;
      uniform vec2 portalViewport;
      uniform float portalDpr;
      uniform float portalRadius;
      ${o}`,output:`vec2 portalPoint=vPortalUv*vec2(${a.toFixed(1)},${r.toFixed(1)});
      float zone=max(portalZone0(portalPoint),max(portalZone1(portalPoint),portalZone2(portalPoint)));
      vec2 screenPoint=vec2(gl_FragCoord.x/portalDpr,portalViewport.y-gl_FragCoord.y/portalDpr);
      float reveal=0.0;
      for (int i=0; i<16; i++) {
        if (i>=portalTrailCount) break;
        reveal=max(reveal,portalTrail[i].z*(1.0-smoothstep(portalRadius*.35,portalRadius,distance(screenPoint,portalTrail[i].xy))));
      }
      float gray=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));
      gl_FragColor.rgb=mix(vec3(gray),gl_FragColor.rgb,max(zone,reveal));`}},"portalMask",0,function(e){let{width:a,height:r,polygons:n}=t[e?"portrait":"landscape"],o=`<svg xmlns="http://www.w3.org/2000/svg" width="${a}" height="${r}" viewBox="0 0 ${a} ${r}">${n.map(e=>`<polygon fill="white" points="${e.map(e=>e.join(",")).join(" ")}"/>`).join("")}</svg>`;return`url("data:image/svg+xml,${encodeURIComponent(o)}")`},"portalTrailLimit",0,16])};

  // Los dos módulos R6 exportan constantes en ternas nombre, 0, valor.
  // El resto de la aplicación anterior no se carga en esta portada.
  function readModule(factory, imports) {
    const result = {};
    factory({
      i(id) { return imports[id]; },
      s(entries) {
        for (let i = 0; i < entries.length; i += 3) result[entries[i]] = entries[i + 2];
      }
    });
    return result;
  }

  const root = document.querySelector('.portal');
  const motion = root.querySelector('.motion');
  const envite = root.querySelector('.envite');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fx = readModule(effects, {});
  let paused = reduced.matches;
  let scene = null;
  let radius = 100;

  const trail = fx.createPortalTrail(points => {
    root.dataset.reveal = points.length ? 'on' : 'off';
    if (root.dataset.renderer === 'three') {
      scene?.setTrail(points);
      root.style.removeProperty('--reveal-trail');
    } else if (points.length) {
      root.style.setProperty('--reveal-trail', points.map(({x, y, alpha}) =>
        `radial-gradient(circle ${radius}px at ${x}px ${y}px, rgba(255,255,255,${alpha.toFixed(3)}) 35%, transparent 100%)`
      ).join(','));
    } else {
      root.style.removeProperty('--reveal-trail');
    }
  });

  function pause(value) {
    paused = value;
    trail.clear();
    scene?.setPaused(paused);
    root.dataset.motion = paused ? 'paused' : 'running';
    motion.title = paused ? 'Reanudar animación' : 'Pausar animación';
    motion.setAttribute('aria-label', motion.title);
    motion.setAttribute('aria-pressed', String(paused));
    motion.firstElementChild.className = paused ? 'playIcon' : 'pauseIcon';
  }

  root.addEventListener('pointermove', event => {
    if (paused || !fine.matches || event.pointerType === 'touch') return;
    const rect = root.getBoundingClientRect();
    radius = Math.max(70, Math.min(120, .14 * Math.min(rect.width, rect.height)));
    trail.move(event.clientX - rect.left, event.clientY - rect.top, true);
  });
  for (const event of ['pointerleave', 'pointercancel']) root.addEventListener(event, trail.clear);
  for (const event of ['blur', 'resize', 'pagehide']) window.addEventListener(event, trail.clear);
  document.addEventListener('visibilitychange', trail.clear);
  fine.addEventListener('change', trail.clear);
  reduced.addEventListener('change', () => pause(reduced.matches));
  motion.addEventListener('click', () => pause(!paused));
  motion.hidden = false;
  pause(paused);

  // Coordenadas internas de los tres dorsos en las dos texturas del Teide.
  // Los recortes respetan el solape del abanico y dejan intactos los cantos.
  function paintBacks(ctx, portrait) {
    const cards = portrait ? [
      [[46,654, 127,621, 138,632, 138,744, 156,744, 141,751], [46,654, 127,621, 141,751], '#183e50'],
      [[153,614, 249,614, 249,623, 154,724, 163,734, 153,734], [153,614, 249,614, 153,734], '#953023'],
      [[180,720, 278,621, 358,653, 261,752], [278,621, 358,653, 180,720], '#183e50']
    ] : [
      [[198,525, 244,506, 250,512, 250,577, 258,577, 252,580], [198,525, 244,506, 252,580], '#183e50'],
      [[260,503, 316,503, 316,508, 261,565, 266,570, 260,570], [260,503, 316,503, 260,570], '#953023'],
      [[275,564, 332,505, 379,525, 324,581], [332,505, 379,525, 275,564], '#183e50']
    ];
    function polygon(points, color) {
      ctx.beginPath();
      ctx.moveTo(points[0], points[1]);
      for (let i=2; i<points.length; i+=2) ctx.lineTo(points[i], points[i+1]);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
    for (const [outline, [x,y,ux,uy,vx,vy], ground] of cards) {
      ctx.save();
      polygon(outline, ground);
      ctx.clip();
      ctx.transform(ux-x, uy-y, (vx-x)/1.42, (vy-y)/1.42, x, y);
      ctx.strokeStyle = 'rgba(255,201,101,.36)';
      ctx.lineWidth = .018;
      ctx.beginPath();
      for (let h=.18; h<.9; h+=.16) {
        ctx.moveTo(.2, h*1.42);
        ctx.lineTo(.8, h*1.42);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,243,196,.58)';
      ctx.lineWidth = .035;
      ctx.beginPath();
      ctx.moveTo(.26,.24*1.42); ctx.lineTo(.74,.76*1.42);
      ctx.moveTo(.74,.24*1.42); ctx.lineTo(.26,.76*1.42);
      ctx.stroke();

      // _PintaderaGuiaPainter, mismo contorno y seis calados (1 + 2 + 3).
      ctx.translate(.5,.71);
      ctx.scale(.48,.48);
      polygon([0,-1, -.92,.62, .92,.62], '#fff0bd');
      for (let row=0; row<3; row++) {
        for (let col=0; col<=row; col++) {
          const cx = (col - row/2)*.48, cy = -.36 + row*.36;
          polygon([cx,cy-.16, cx-.16,cy+.16, cx+.16,cy+.16], '#09262d');
        }
      }
      ctx.restore();
    }
  }

  // El mismo trazado sirve para el mapa WebGL y el fondo de reserva.
  function dressTexture(image, portrait) {
    const map = document.createElement('canvas');
    map.width = image.naturalWidth;
    map.height = image.naturalHeight;
    const ctx = map.getContext('2d');
    if (!ctx) return image;
    ctx.drawImage(image, 0, 0);
    paintBacks(ctx, portrait);
    return map;
  }

  const orientation = matchMedia('(max-aspect-ratio: 4/5)');
  const backs = document.createElement('canvas');
  backs.className = 'card-backs';
  backs.setAttribute('aria-hidden', 'true');
  root.querySelector('.backdropColor').append(backs);
  function paintFallback() {
    const portrait = orientation.matches;
    backs.width = portrait ? 941 : 1672;
    backs.height = portrait ? 1672 : 941;
    const ctx = backs.getContext('2d');
    if (ctx) paintBacks(ctx, portrait);
  }
  paintFallback();
  orientation.addEventListener('change', paintFallback);

  function fallback(status) {
    root.dataset.renderer = 'fallback';
    root.dataset.sceneStatus = status;
    trail.clear();
  }

  try {
    const chunk = globalThis.TURBOPACK?.find(entry => entry[1] === 3687);
    if (!chunk) return fallback('missing-module');
    if (!window.WebGL2RenderingContext || !window.ResizeObserver) return fallback('unsupported');
    // El lienzo del abanico ya tiene contexto 2D y precede al de la escena.
    const canvas = root.querySelector('canvas.canvas');
    if (!canvas) return fallback('missing-canvas');
    root.dataset.sceneStatus = 'loading';
    const {createPortalScene} = readModule(chunk[2], {96994: fx});
    scene = createPortalScene(canvas, root, {
      desktop: '/images/portal-atlantico-teide-v1.webp',
      mobile: '/images/portal-caldera-teide-v1.webp',
      paused, dressTexture,
      ready: () => {
        root.dataset.sceneStatus = 'ready';
        trail.clear();
      },
      failed: () => fallback('texture-or-context')
    });
    const highlight = () => scene.setActive(envite.matches(':hover,:focus-visible') ? 0 : -1);
    for (const event of ['pointerenter', 'pointerleave', 'focus', 'blur']) {
      envite.addEventListener(event, highlight);
    }
  } catch {
    fallback('initialization');
  }
})();
