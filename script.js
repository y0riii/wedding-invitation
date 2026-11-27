(() => {
  const stage = document.getElementById('stage');
  const scene = document.getElementById('scene');
  const openBtn = document.getElementById('openBtn');
  const $ = (sel) => stage.querySelector(sel);
  const $$ = (sel) => [...stage.querySelectorAll(sel)];

  const el = {
    card: $('.card'),
    back: $('.env-back'),
    backShade: $('.env-back__shade'),
    pocket: $('.env-pocket'),
    hint: $('.env-hint'),
    names: $('.env-names'),
    glare: $('.scene__glare'),
    flap: $('.env-flap'),
    flapTip: $('.flap-seg--tip'),
    flapLights: $$('.flap-seg .flap-face__light'),
    flapShades: $$('.flap-seg .flap-face__shade'),
    flapShadow: $('.env-flap-shadow'),
    bow: $('.bow'),
    bandTop: $('.band--top'),
    bandBottom: $('.band--bottom'),
    reveals: $$('[data-reveal]'),
  };

  const ease = {
    inOut: 'cubic-bezier(.65, 0, .35, 1)',
    out: 'cubic-bezier(.22, 1, .36, 1)',
    in: 'cubic-bezier(.55, 0, .9, .45)',
    flap: 'cubic-bezier(.42, .05, .58, .95)',
    soft: 'cubic-bezier(.4, .05, .2, 1)',
  };

  // Global tempo: 1 = default speed, lower = faster.
  const TEMPO = 1;
  const T = (ms) => ms * TEMPO;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let opened = false;

  const play = (node, keyframes, opts) =>
    node.animate(keyframes, {
      fill: 'forwards',
      easing: 'linear',
      ...opts,
      duration: T(opts.duration),
      delay: T(opts.delay || 0),
    });

  /* ---------------------------------------------------------------- */
  /* 3D bow (canvas)                                                   */
  /* ---------------------------------------------------------------- */
  const bow = window.Fiocchetto.mount({
    stage,
    canvas: $('.bow__canvas'),
    shadow: $('.bow__shadow'),
    bands: [
      { el: el.bandTop, canvas: el.bandTop.querySelector('canvas'), knotAtBottom: true },
      { el: el.bandBottom, canvas: el.bandBottom.querySelector('canvas'), knotAtBottom: false },
    ],
  });
  bow.layout();
  bow.draw(0);

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (stage.classList.contains('is-open')) return;
      bow.layout();
      bow.draw(bowClock ? bowClock.currentTime / TEMPO : 0);
    }, 120);
  });

  /* ---------------------------------------------------------------- */
  /* Idle parallax: the envelope tilts with the pointer / phone        */
  /* ---------------------------------------------------------------- */
  const tilt = { x: 0, y: 0, tx: 0, ty: 0, raf: 0 };
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  const sceneTransform = (x, y, s) =>
    'rotateX(' + (-y * 4).toFixed(3) + 'deg) rotateY(' + (x * 5).toFixed(3) + 'deg) scale(' + s + ')';

  function tiltLoop() {
    tilt.x += (tilt.tx - tilt.x) * 0.07;
    tilt.y += (tilt.ty - tilt.y) * 0.07;
    scene.style.transform = sceneTransform(tilt.x, tilt.y, 1.04);
    el.glare.style.setProperty('--gx', (50 + tilt.x * 35).toFixed(2) + '%');
    el.glare.style.setProperty('--gy', (30 + tilt.y * 30).toFixed(2) + '%');
    tilt.raf = requestAnimationFrame(tiltLoop);
  }

  function onPointer(e) {
    if (e.pointerType === 'touch') return;
    const r = stage.getBoundingClientRect();
    tilt.tx = clamp(((e.clientX - r.left) / r.width) * 2 - 1);
    tilt.ty = clamp(((e.clientY - r.top) / r.height) * 2 - 1);
  }

  function onOrientation(e) {
    if (e.gamma == null || e.beta == null) return;
    tilt.tx = clamp(e.gamma / 25);
    tilt.ty = clamp((e.beta - 45) / 25);
  }

  function stopTilt() {
    cancelAnimationFrame(tilt.raf);
    window.removeEventListener('pointermove', onPointer);
    window.removeEventListener('deviceorientation', onOrientation);
  }

  if (!reducedMotion) {
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('deviceorientation', onOrientation, { passive: true });
    tilt.raf = requestAnimationFrame(tiltLoop);
  }

  /* ---------------------------------------------------------------- */
  /* Opening sequence                                                  */
  /* ---------------------------------------------------------------- */
  let bowClock = null;
  let bowRaf = 0;

  function finish() {
    cancelAnimationFrame(bowRaf);
    stage.classList.add('is-open');
    stage.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    scene.style.transform = '';
    stage.scrollTop = 0;
    stage.focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent('invitation:opened'));
  }

  function open() {
    if (opened) return;
    opened = true;
    openBtn.disabled = true;
    stopTilt();
    // Fired inside the tap so audio can be unlocked on iOS
    document.dispatchEvent(new CustomEvent('invitation:open'));

    if (reducedMotion) {
      finish();
      return;
    }

    const H = stage.clientHeight;
    const px = (v) => v.toFixed(2) + 'px';
    const anims = [];
    const shadowOf = (y, b, a) => 'drop-shadow(0 ' + px(y) + ' ' + px(b) + ' rgba(70,50,40,' + a + '))';

    // Camera: settle the idle tilt, lean in while the flap opens, then flatten as the card fills the screen.
    const flat = sceneTransform(0, 0, 1.04);
    const lean = 'rotateX(5deg) rotateY(0deg) scale(1.07)';
    anims.push(play(scene, [{ transform: sceneTransform(tilt.x, tilt.y, 1.04) }, { transform: flat }], { duration: 400, easing: ease.out }));
    anims.push(play(scene, [{ transform: flat }, { transform: lean }], { duration: 1150, delay: 1350, easing: ease.inOut }));
    anims.push(play(scene, [{ transform: lean }, { transform: 'rotateX(0deg) rotateY(0deg) scale(1)' }], { duration: 800, delay: 2850, easing: ease.inOut }));
    anims.push(play(el.glare, [{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: ease.out }));

    // The tap hint fades immediately; the names leave while the flap opens.
    anims.push(play(el.hint, [{ opacity: getComputedStyle(el.hint).opacity }, { opacity: 0 }], { duration: 200 }));
    el.hint.style.animation = 'none';
    anims.push(play(el.names, [{ opacity: 1 }, { opacity: 0 }], { duration: 450, delay: 2000 }));

    // 1) A hand pulls the right tail: its loop slides through the knot, the other loop follows,
    //    and the knot lets go (0 – 1.1s). The canvas follows this clock so it can be paused/scrubbed.
    el.bow.style.animation = 'none';
    bowClock = play(el.bow, [{ opacity: 1 }, { opacity: 1 }], { duration: bow.duration });
    anims.push(bowClock);
    const tick = () => {
      bow.draw(Math.min(bow.duration, (bowClock.currentTime || 0) / TEMPO));
      bowRaf = requestAnimationFrame(tick);
    };
    bowRaf = requestAnimationFrame(tick);

    // 2) Released band lifts off the envelope, then both halves slide away, blurring (0.82 – 1.6s)
    const bandRest = shadowOf(H * 0.0035, H * 0.0045, .22) + ' blur(0px)';
    const bandLift = shadowOf(H * 0.016, H * 0.016, .24) + ' blur(.6px)';
    const bandGone = shadowOf(H * 0.03, H * 0.03, 0) + ' blur(12px)';
    [[el.bandTop, -1, 820, 700], [el.bandBottom, 1, 860, 740]].forEach(([node, dir, delay, duration]) => {
      anims.push(play(node, [
        { transform: 'translateY(0px) scale(1)', opacity: 1, filter: bandRest, easing: ease.out },
        { transform: 'translateY(' + px(dir * H * 0.02) + ') scale(1.025)', opacity: 1, filter: bandLift, offset: .26, easing: ease.in },
        { transform: 'translateY(' + px(dir * H * 0.85) + ') scale(1.05)', opacity: 0, filter: bandGone },
      ], { duration, delay }));
    });

    // 3) The flap peels open: its tip lifts first so the paper curls (1.45 – 2.7s)
    anims.push(play(el.flapShadow, [
      { opacity: 1, transform: 'translateY(0) scaleY(1)' },
      { opacity: .9, transform: 'translateY(' + px(H * 0.035) + ') scaleY(.75)', offset: .55 },
      { opacity: 0, transform: 'translateY(' + px(H * 0.025) + ') scaleY(.3)' },
    ], { duration: 650, delay: 1500, easing: ease.soft }));

    anims.push(play(el.flapTip, [
      { transform: 'rotateX(0deg)' },
      { transform: 'rotateX(16deg)', offset: .14 },
      { transform: 'rotateX(30deg)', offset: .36 },
      { transform: 'rotateX(14deg)', offset: .6 },
      { transform: 'rotateX(0deg)' },
    ], { duration: 1200, delay: 1450, easing: ease.soft }));

    anims.push(play(el.flap, [
      { transform: 'rotateX(0deg)' },
      { transform: 'rotateX(180deg)' },
    ], { duration: 1150, delay: 1560, easing: ease.flap }));

    el.flapLights.forEach((node) => anims.push(play(node, [
      { opacity: 0 }, { opacity: 1, offset: .45 }, { opacity: 0 },
    ], { duration: 550, delay: 1480, easing: ease.inOut })));
    el.flapShades.forEach((node, i) => anims.push(play(node, [{ opacity: 0 }, { opacity: 1 }], {
      duration: 600, delay: 1560 - i * 60, easing: ease.in,
    })));
    anims.push(play(el.backShade, [{ opacity: 1 }, { opacity: .4 }], { duration: 700, delay: 1750, easing: ease.out }));

    // 4) The card is drawn up and tilts toward the viewer as it leaves the envelope (2.3 – 2.95s)
    const inside = 'translateY(' + px(H * 0.18) + ') rotateX(0deg) scale(.84)';
    const pulled = 'translateY(' + px(-H * 0.05) + ') rotateX(-10deg) scale(.86)';
    const cardRadius = getComputedStyle(el.card).borderRadius;
    const lifted = '0 ' + px(H * 0.035) + ' ' + px(H * 0.06) + ' rgba(90,65,45,.3)';
    anims.push(play(el.card, [
      { transform: inside, boxShadow: '0 ' + px(H * 0.01) + ' ' + px(H * 0.03) + ' rgba(90,65,45,.22)' },
      { transform: pulled, boxShadow: lifted },
    ], { duration: 650, delay: 2300, easing: ease.soft }));

    // 5) The envelope falls back and away while the card comes forward to fill the screen (2.8 – 3.7s)
    const fall = [
      { transform: 'translateY(0px) rotateX(0deg) scale(1)', opacity: 1 },
      { transform: 'translateY(' + px(H * 0.55) + ') rotateX(24deg) scale(.94)', opacity: 1, offset: .7 },
      { transform: 'translateY(' + px(H * 0.85) + ') rotateX(32deg) scale(.92)', opacity: 0 },
    ];
    anims.push(play(el.pocket, fall, { duration: 800, delay: 2800, easing: ease.in }));
    anims.push(play(el.back, fall, { duration: 800, delay: 2800, easing: ease.in }));
    anims.push(play(el.card, [
      { transform: pulled, borderRadius: cardRadius, boxShadow: lifted },
      { transform: 'translateY(0px) rotateX(0deg) scale(1)', borderRadius: '0px', boxShadow: '0 0 0 rgba(90,65,45,0)' },
    ], { duration: 800, delay: 2880, easing: ease.inOut }));

    // 6) Invitation text fades in, softly staggered (3.55s →)
    el.reveals.forEach((node, i) => {
      anims.push(play(node, [
        { opacity: 0, transform: 'translateY(10px)', filter: 'blur(4px)' },
        { opacity: 1, transform: 'translateY(0)', filter: 'blur(0px)' },
      ], { duration: 700, delay: 3550 + i * 80, easing: ease.out }));
    });

    Promise.all(anims.map((a) => a.finished)).then(finish).catch(() => {});
  }

  openBtn.addEventListener('click', open);
})();
