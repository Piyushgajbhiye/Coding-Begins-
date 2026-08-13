document.addEventListener('DOMContentLoaded', function () {
  // Helpers
  function $(id) { return document.getElementById(id); }
  function wait(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
  function scene(id) {
    // Toggle scene visibility and expose it to AT via aria-hidden
    document.querySelectorAll('.scene').forEach(function (el) { el.classList.remove('active'); el.setAttribute('aria-hidden', 'true'); });
    const el = $(id);
    if (el) { el.classList.add('active'); el.setAttribute('aria-hidden', 'false'); }
  }

  // Ensure all buttons behave as explicit buttons (prevent accidental form submit behavior)
  document.querySelectorAll('button').forEach(function (b) { if (!b.hasAttribute('type')) b.type = 'button'; });

  // Prelude fallback (inline onclick exists too)
  const openPreludeBtn = $('openPrelude');
  if (openPreludeBtn) {
    openPreludeBtn.addEventListener('click', function () {
      const p = $('prelude'); if (p) p.classList.add('out');
    });
  }

  // Music selection
  var musicGain = null;
  var musicMode = 'piano';
  // Enhance music-option buttons: act as a radio group with keyboard navigation
  var musicOptions = Array.prototype.slice.call(document.querySelectorAll('.music-option'));
  musicOptions.forEach(function (button, idx) {
    button.setAttribute('role', 'radio');
    var selected = button.classList.contains('selected');
    button.setAttribute('aria-checked', selected ? 'true' : 'false');
    button.tabIndex = selected ? 0 : -1;
    button.addEventListener('click', function () {
      musicMode = button.dataset.music || 'piano';
      musicOptions.forEach(function (item) {
        var isSelected = item === button;
        item.classList.toggle('selected', isSelected);
        item.setAttribute('aria-checked', isSelected ? 'true' : 'false');
        item.tabIndex = isSelected ? 0 : -1;
      });
    });
    button.addEventListener('keydown', function (ev) {
      var key = ev.key;
      var currentIndex = musicOptions.indexOf(button);
      if (key === 'ArrowRight' || key === 'ArrowDown') {
        ev.preventDefault();
        var next = musicOptions[(currentIndex + 1) % musicOptions.length]; next.focus(); next.click();
      } else if (key === 'ArrowLeft' || key === 'ArrowUp') {
        ev.preventDefault();
        var prev = musicOptions[(currentIndex - 1 + musicOptions.length) % musicOptions.length]; prev.focus(); prev.click();
      } else if (key === 'Home') { ev.preventDefault(); musicOptions[0].focus(); musicOptions[0].click(); }
      else if (key === 'End') { ev.preventDefault(); musicOptions[musicOptions.length - 1].focus(); musicOptions[musicOptions.length - 1].click(); }
      else if (key === ' ' || key === 'Enter') { ev.preventDefault(); button.click(); }
    });
  });

  // --- Audio controls wiring ---
  var audioPlayPause = $('audioPlayPause');
  var audioVolume = $('audioVolume');
  var audioTrackLabel = $('audioTrackLabel');

  function getCurrentAudio(){
    // Return the audio element that corresponds to the currently-selected music mode.
    if(musicMode==='piano') return $('pianoAudio');
    if(musicMode==='song') return $('songAudio');
    if(musicMode==='song2') return $('song2Audio');
    // Fallback: if none, return any active audio
    if (window.activeAudio && !window.activeAudio.error) return window.activeAudio;
    return null;
  }

  function updateTrackLabel(){
    if(!audioTrackLabel) return;
    if(musicMode==='piano') audioTrackLabel.textContent='Moonlit piano';
    else if(musicMode==='song') audioTrackLabel.textContent='Our song';
    else if(musicMode==='song2') audioTrackLabel.textContent='Another song';
    else audioTrackLabel.textContent='Silent';
  }

  function updatePlayButton(){
    if(!audioPlayPause) return;
    // Show 'Pause' if any track is currently playing, otherwise 'Play'.
    var anyPlaying = false;
    [$('pianoAudio'), $('songAudio'), $('song2Audio')].forEach(function(el){ if(el && !el.paused && !el.error) anyPlaying = true; });
    if(anyPlaying){ audioPlayPause.textContent='Pause'; audioPlayPause.setAttribute('aria-pressed','true'); }
    else { audioPlayPause.textContent='Play'; audioPlayPause.setAttribute('aria-pressed','false'); }
  }

  if(audioPlayPause){
    audioPlayPause.addEventListener('click', function(){
      // Toggle play/pause for the active track. If no track active, start the selected one.
      var a = getCurrentAudio();
      if(!a) return;
      try {
        // If any other audio is playing, pause it first.
        [$('pianoAudio'), $('songAudio'), $('song2Audio')].forEach(function(el){ if(el && el !== a && !el.paused) { el.pause(); } });
        if(a.paused){
          a.play().then(function(){ window.activeAudio = a; updatePlayButton(); }).catch(function(){ updatePlayButton(); });
        } else {
          a.pause(); if(window.activeAudio === a) window.activeAudio = null; updatePlayButton();
        }
      } catch (e) { updatePlayButton(); }
    });
  }

  if(audioVolume){
    audioVolume.addEventListener('input', function(){
      var v = Number(audioVolume.value)/100;
      var pa = $('pianoAudio'), sa = $('songAudio'), s2 = $('song2Audio');
      if(pa) pa.volume = v;
      if(sa) sa.volume = v;
      if(s2) s2.volume = v;
      // if synth is active, set musicGain if available
      try{ if(window && typeof musicGain!=='undefined' && musicGain && musicGain.gain) musicGain.gain.value = Math.max(0.0001, v * 0.06); }catch(e){}
    });
  }

  // Track audio element events to keep UI in sync and detect load errors.
  ['pianoAudio','songAudio','song2Audio'].forEach(function(id){
    var el = $(id);
    var btn = document.querySelector('.music-option[data-music="' + (id==='pianoAudio' ? 'piano' : id==='songAudio' ? 'song' : 'song2') + '"]');
    if(!el) {
      if(btn) btn.disabled = true;
      return;
    }
    el.addEventListener('play', function(){ window.activeAudio = el; updatePlayButton(); });
    el.addEventListener('pause', function(){ if(window.activeAudio === el) window.activeAudio = null; updatePlayButton(); });
    el.addEventListener('ended', function(){ if(window.activeAudio === el) window.activeAudio = null; updatePlayButton(); });
    el.addEventListener('error', function(){ el.error = true; if(btn) { btn.style.opacity = 0.45; btn.disabled = true; } updatePlayButton(); });
    // If audio is unusable due to missing file, hide/disable the option
    setTimeout(function(){ if(el.error){ if(btn) { btn.style.opacity = 0.45; btn.disabled = true; } } }, 800);
  });

  // Keep controls in sync when musicMode changes — pause whichever track(s) aren't selected, and pick up playback on the new one if something was already playing.
  document.querySelectorAll('.music-option').forEach(function(btn){ btn.addEventListener('click', function(){
    var all = [$('pianoAudio'), $('songAudio'), $('song2Audio')];
    var a = getCurrentAudio();
    var wasPlaying = all.some(function(el){ return el && !el.paused; });
    all.forEach(function(el){ if(el && el !== a && !el.paused) el.pause(); });
    if(wasPlaying && a && a.paused){ try{ a.currentTime = 0; a.play().then(()=>updatePlayButton()).catch(()=>{}); }catch(e){} }
    updateTrackLabel(); updatePlayButton();
  }); });

  // initialize control UI
  updateTrackLabel();
  // set initial volume to slider value
  if(audioVolume){ var v0 = Number(audioVolume.value)/100; [$('pianoAudio'),$('songAudio'),$('song2Audio')].forEach(function(el){ if(el) el.volume=v0; }); try{ if(window && typeof musicGain!=='undefined' && musicGain && musicGain.gain) musicGain.gain.value = Math.max(0.0001, v0 * 0.06); }catch(e){} }
  updatePlayButton();

  function fadeAudio(audio, to, ms) {
    try {
      var from = audio.volume;
      var start = performance.now();
      function step(t) {
        var p = Math.min(1, (t - start) / ms);
        audio.volume = from + (to - from) * p;
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    } catch (e) { /* ignore */ }
  }

  function startAmbience() {
    if (musicMode === 'silent') return;
    if (musicMode === 'song') {
      var audio = $('songAudio');
      if (audio) {
        audio.volume = 0;
        audio.play().then(function () { fadeAudio(audio, .55, 1800); }).catch(function () { });
      }
      return;
    }
    if (musicMode === 'song2') {
      var audio2 = $('song2Audio');
      if (audio2) {
        audio2.volume = 0;
        audio2.play().then(function () { window.activeAudio = audio2; fadeAudio(audio2, .55, 1800); updatePlayButton(); }).catch(function () { updatePlayButton(); });
      }
      return;
    }

    if (musicMode === 'piano') {
      var pa = $('pianoAudio');
      if (pa) {
        pa.volume = 0;
        pa.play().then(function () { window.activeAudio = pa; fadeAudio(pa, .6, 1800); updatePlayButton(); }).catch(function () { updatePlayButton(); });
        return;
      }
    }

    // fallback synth ambience
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      var ctx = new Ctx();
      musicGain = ctx.createGain();
      musicGain.gain.value = .038;
      musicGain.connect(ctx.destination);
      var chord = [261.63, 329.63, 392, 523.25];
      function play() {
        var o = ctx.createOscillator();
        var g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = chord[Math.floor(Math.random() * chord.length)];
        g.gain.setValueAtTime(.0001, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(.75, ctx.currentTime + .16);
        g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + 3.5);
        o.connect(g).connect(musicGain);
        o.start();
        o.stop(ctx.currentTime + 3.7);
      }
      play();
      setInterval(play, 4200);
    } catch (e) { /* ignore */ }
  }

  // Sky stars
  function populateSky() {
    var starsEl = $('stars');
    if (!starsEl) return;
    var count = window.innerWidth < 600 ? 190 : 260;
    for (var i = 0; i < count; i++) {
      var s = document.createElement('i');
      s.className = 'star';
      s.style.left = (Math.random() * 100) + '%';
      s.style.top = (Math.random() * 100) + '%';
      var roll = Math.random();
      var z = roll > .94 ? (2.4 + Math.random() * 1.6) : roll > .8 ? (1.6 + Math.random()) : (.8 + Math.random() * .9);
      s.style.width = z + 'px'; s.style.height = z + 'px';
      s.style.setProperty('--speed', (1.5 + Math.random() * 3.5) + 's');
      s.style.animationDelay = (Math.random() * 4) + 's';
      if (roll > .965) s.style.boxShadow = '0 0 6px 1.5px #ffe9c0, 0 0 12px 3px #ffe9c088';
      else if (roll > .9) s.style.boxShadow = '0 0 4px 1px #cfe0ff, 0 0 8px 2px #cfe0ff55';
      starsEl.appendChild(s);
    }
  }
  populateSky();

  function launchShootingStars() {
    var s1 = $('shootingStar'), s2 = $('shootingStar2');
    if (s1) { s1.classList.remove('go'); void s1.offsetWidth; s1.classList.add('go'); }
    if (s2) { setTimeout(function () { s2.classList.remove('go'); void s2.offsetWidth; s2.classList.add('go'); }, 260); }
  }

  // Main flow
  var beginBtn = $('begin');
  if (beginBtn) beginBtn.addEventListener('click', async function () {
    var welcome = $('welcome'); if (welcome) welcome.classList.add('out');
    var stage = $('stage'); if (stage) stage.classList.add('show');
    startAmbience();
    await wait(700);
    var moon = $('moon'); if (moon) moon.classList.add('rise');
    await wait(2100);
    launchShootingStars();
    await wait(950);
    runStory();
  });

  async function runStory() {
    scene('storyScene');
    var text = $('storyText');
    var lines = ['Hey, Stargurl… ♥', 'Tonight…', 'The stars have something to tell you…', 'Some people wish upon stars…', 'I was lucky enough to fall in love with mine.'];
    for (var li = 0; li < lines.length; li++) {
      var line = lines[li];
      if (!text) continue;
      text.classList.remove('fade');
      text.textContent = line;
      await wait(line.length > 35 ? 4100 : 2600);
      text.classList.add('fade');
      await wait(800);
    }
    scene('storyScene');
    var moon = $('moon'); if (moon) moon.classList.add('celebrate');
    launchShootingStars();
    await wait(1650);
    scene('birthdayScene');
    await wait(4800);
    startMemories();
  }

  var memories = [
    { x: 18, y: 68, title: 'The day my universe changed', caption: 'The moment I knew life had become a little more beautiful. ♥' },
    { x: 35, y: 35, title: 'A memory I keep replaying', caption: 'One of those ordinary moments that became extraordinary because you were there.' },
    { x: 52, y: 59, title: 'My favourite kind of happy', caption: 'You, smiling — and suddenly nothing else in the world seems important.' },
    { x: 70, y: 28, title: 'Another little piece of us', caption: 'Every chapter with you is one I want to read slowly.' },
    { x: 84, y: 64, title: 'Still choosing you', caption: 'In every sky, in every season, in all the little ways that matter.' }
  ];

  var opened = 0, current = null;

  function startMemories() {
    scene('memoriesScene');
    var holder = $('memoryStars');
    var svg = $('constellation');
    if (!holder || !svg) return;
    holder.innerHTML = '';
    svg.innerHTML = '';
    for (var i = 0; i < memories.length; i++) {
      (function (m, idx) {
        var b = document.createElement('button');
        b.className = 'memory-star';
        b.style.left = m.x + '%';
        b.style.top = m.y + '%';
        b.setAttribute('aria-label', 'Open memory ' + (idx + 1));
        b.addEventListener('click', function () { openMemory(idx, b); });
        holder.appendChild(b);
        if (idx) {
          var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          p.setAttribute('d', 'M ' + (memories[idx - 1].x * 10) + ' ' + (memories[idx - 1].y * 6) + ' L ' + (m.x * 10) + ' ' + (m.y * 6));
          p.dataset.index = idx;
          svg.appendChild(p);
        }
      })(memories[i], i);
    }
    setTimeout(function () {
      var intro = $('memoryIntro'); if (intro) intro.style.opacity = 0;
      var stars = holder.querySelectorAll('.memory-star');
      stars.forEach(function (s, i) { setTimeout(function () { s.style.opacity = 1; }, i * 250); });
    }, 2600);
  }

  // Auto-load a photo from assets/photos/<basename>.<ext> — tries each extension so any common format works.
  function loadFirstExisting(img, basePath, exts, onSuccess, onFail) {
    var i = 0;
    function tryNext() {
      if (i >= exts.length) { if (onFail) onFail(); return; }
      var src = basePath + '.' + exts[i++];
      img.onerror = tryNext;
      img.onload = function () { img.onerror = null; if (onSuccess) onSuccess(); };
      img.src = src;
    }
    tryNext();
  }
  var PHOTO_EXTS = ['jpg', 'jpeg', 'png', 'webp'];

  function openMemory(index, star) {
    if (star.classList.contains('seen')) return;
    current = { index: index, star: star };
    var m = memories[index];
    var num = $('memoryNumber'); if (num) num.textContent = 'memory ' + String(index + 1).padStart(2, '0');
    var title = $('memoryTitle'); if (title) title.textContent = m.title;
    var cap = $('memoryCaption'); if (cap) cap.textContent = m.caption;
    var memScene = $('memoriesScene'); if (memScene) memScene.classList.add('follow');
    star.classList.add('fly');

    // Try to auto-load a real photo for this memory (assets/photos/memory-1.jpg etc.)
    var photoImg = $('memoryPhoto'), placeholder = $('photoPlaceholder');
    if (photoImg && placeholder) {
      loadFirstExisting(photoImg, 'assets/photos/memory-' + (index + 1), PHOTO_EXTS,
        function () { photoImg.hidden = false; try { photoImg.alt = 'Memory photo for memory ' + (index + 1); } catch(e){} placeholder.classList.add('has-photo'); },
        function () { photoImg.hidden = true; try { photoImg.alt = ''; } catch(e){} placeholder.classList.remove('has-photo'); }
      );
    }

    // small GIF
    try {
      // Map specific GIFs for small corner and distinct left/right side GIFs per memory
      var memoryGifsSmall = [
        'assets/gifs/kiss.gif',       // memory 1
        'assets/gifs/cutee.gif',      // memory 2
        'assets/gifs/dudulaugh.gif',  // memory 3
        'assets/gifs/dance.gif',      // memory 4
        'assets/gifs/together.gif'    // memory 5
      ];
      var memoryGifsLeft = [
        'assets/gifs/kiss.gif',
        'assets/gifs/cutee.gif',
        'assets/gifs/dudulaugh.gif',
        'assets/gifs/dance.gif',
        'assets/gifs/together.gif'
      ];

      // Use the same GIF on both sides of a memory modal for visual consistency.
      // pickRight intentionally mirrors pickLeft to ensure both side images match.
      var pickSmall = memoryGifsSmall[index] || memoryGifsSmall[Math.floor(Math.random() * memoryGifsSmall.length)];
      var pickLeft = memoryGifsLeft[index] || memoryGifsLeft[Math.floor(Math.random() * memoryGifsLeft.length)];
      var pickRight = pickLeft;

      var gifEl = $('memoryGif');
      if (gifEl) { gifEl.src = pickSmall; gifEl.style.opacity = 0; setTimeout(function () { gifEl.style.opacity = 1; }, 120); }
      // set distinct larger side GIFs
      var sideL = $('memorySideGifLeft');
      var sideR = $('memorySideGifRight');
      if (sideL) { sideL.src = pickLeft; sideL.classList.add('left'); sideL.style.opacity = 1; }
      if (sideR) { sideR.src = pickRight; sideR.classList.add('right'); sideR.style.opacity = 1; }
    } catch (e) { /* ignore */ }

    setTimeout(function () {
      var f = $('flash'); if (f) f.classList.add('flash');
      var modal = $('memoryModal');
      if (modal) {
        modal.classList.add('open');
        modal.setAttribute('aria-hidden', 'false');
        modal.setAttribute('aria-modal', 'true');
      }
      // move focus to the modal close control for keyboard users
      setTimeout(function () { var closeBtn = $('closeMemory'); if (closeBtn) closeBtn.focus(); }, 260);
    }, 760);
    setTimeout(function () { var f = $('flash'); if (f) f.classList.remove('flash'); }, 1320);
  }

  function closeMemory() {
    if (!current) return;
    var index = current.index, star = current.star;
    var memScene = $('memoriesScene'); if (memScene) memScene.classList.remove('follow');
    if (star) { star.classList.remove('fly'); star.classList.add('seen'); }
    opened++;
    if (index > 0) {
      var p = document.querySelector('[data-index="' + index + '"]'); if (p) p.classList.add('draw');
    }
    var gifEl = $('memoryGif'); if (gifEl) { gifEl.style.opacity = 0; setTimeout(function () { gifEl.src = ''; }, 300); }
    var photoImg = $('memoryPhoto'), placeholder = $('photoPlaceholder');
    if (photoImg) { photoImg.hidden = true; photoImg.onerror = null; photoImg.onload = null; photoImg.src = ''; }
    if (placeholder) placeholder.classList.remove('has-photo');
    var sideL = $('memorySideGifLeft'); if (sideL) { sideL.style.opacity = 0; setTimeout(function () { sideL.src = ''; }, 300); }
    var sideR = $('memorySideGifRight'); if (sideR) { sideR.style.opacity = 0; setTimeout(function () { sideR.src = ''; }, 300); }
    var modal = $('memoryModal'); if (modal) { modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); modal.setAttribute('aria-modal', 'false'); }
    // return focus to the originating star button
    try { if (star && typeof star.focus === 'function') star.focus(); } catch (e) {}
    current = null;
    if (opened === memories.length) { setTimeout(function () { var hc = $('heartConstellation'); if (hc) hc.classList.add('show'); var cl = $('continueLetter'); if (cl) cl.classList.add('show'); }, 850); }
  }

  var closeMemoryBtn = $('closeMemory'); if (closeMemoryBtn) closeMemoryBtn.addEventListener('click', closeMemory);
  var backToStarsBtn = $('backToStars'); if (backToStarsBtn) backToStarsBtn.addEventListener('click', closeMemory);

  // Letter flow
  var letter = "Dear Stargurl,\n\nI wish I could put every reason I love you into this letter. But somehow, even a sky full of stars would not feel like enough.\n\nThank you for the laughter, the softness, the little moments that became my favourite memories simply because you were in them.\n\nI hope this year brings you everything gentle, beautiful, and true — the way you deserve. And I hope I get to be there for as much of it as I can.\n\nAlways in your corner,\nPiyush ♥";

  var continueLetterBtn = $('continueLetter');
  if (continueLetterBtn) continueLetterBtn.addEventListener('click', async function () {
    scene('letterScene');
    var target = $('letterBody'); if (target) target.textContent = '';
    var cursor = $('cursor'); if (cursor) cursor.style.display = 'inline';
    for (var i = 0; i < letter.length; i++) {
      var targetEl = $('letterBody'); if (targetEl) targetEl.textContent += letter[i];
      await wait(letter[i] === '\n' ? 80 : 17);
    }
    if (cursor) cursor.style.display = 'none';
    var ln = $('letterNext'); if (ln) ln.classList.add('show');
  });

  var letterNextBtn = $('letterNext'); if (letterNextBtn) letterNextBtn.addEventListener('click', function () { scene('cakeScene'); });

  var candles = document.querySelectorAll('.candle');
  var blownCount = 0;
  var totalCandles = candles.length;
  candles.forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (btn.classList.contains('out') || btn.classList.contains('blowing')) return;
      btn.classList.add('blowing');
      var bear = $('blowBear');
      if (bear) {
        var cakeEl = $('cake');
        var btnRect = btn.getBoundingClientRect();
        var cakeRect = cakeEl.getBoundingClientRect();
        var bx = (btnRect.left - cakeRect.left + btnRect.width / 2) + (cakeRect.width < 260 ? 34 : 46);
        bear.style.left = bx + 'px';
        bear.classList.add('show', 'blow');
      }
      setTimeout(async function () {
        btn.classList.add('out');
        btn.classList.remove('blowing');
        if (bear) bear.classList.remove('blow');
        setTimeout(function () { if (bear) bear.classList.remove('show'); }, 250);
        blownCount++;
        if (blownCount === 1) { var wh = $('wishHint'); if (wh) wh.textContent = 'One candle for every wish I have for you.'; }
        if (blownCount === totalCandles) {
          var wishTitle = $('wishTitle'); if (wishTitle) wishTitle.textContent = 'Happy Birthday, my Stargurl.';
          var birthdayWish = $('birthdayWish'); if (birthdayWish) birthdayWish.classList.add('show');
          for (var k = 0; k < 65; k++) {
            var p = document.createElement('i'); p.className = 'piece'; p.style.left = (Math.random() * 100) + '%'; p.style.setProperty('--x', (Math.random() - .5) * 40 + 'vw'); p.style.setProperty('--color', ['#f8d57d', '#f7a9bd', '#fff3c9'][k % 3]);
            var conf = $('confetti'); if (conf) conf.appendChild(p);
            setTimeout(function (el) { return function () { el.remove(); }; }(p), 3200);
          }
          await wait(1500);
          var last = $('lastSurprise'); if (last) last.classList.add('show');
        }
      }, 620);
    });
  });

  var lastSurpriseBtn = $('lastSurprise');
  if (lastSurpriseBtn) lastSurpriseBtn.addEventListener('click', function () {
    scene('videoScene');
    var video = $('video');
    if (video) {
      video.addEventListener('loadeddata', function () { var vp = $('videoPlaceholder'); if (vp) vp.hidden = true; video.hidden = false; }, { once: true });
      video.load();
      // Attempt to play immediately (will succeed if user gesture allows it). If blocked, show a clear play button.
      video.play().then(function(){
        // playing
        var vbtn = $('videoPlayPause'); if(vbtn){ vbtn.textContent='Pause'; vbtn.setAttribute('aria-pressed','true'); vbtn.hidden=false; }
      }).catch(function(){
        // show play button so user can explicitly start playback
        var vbtn = $('videoPlayPause'); if(vbtn){ vbtn.textContent='Play'; vbtn.setAttribute('aria-pressed','false'); vbtn.hidden=false; }
      });
    }
    if (musicGain) try { musicGain.gain.exponentialRampToValueAtTime(.0001, musicGain.context.currentTime + 2); } catch (e) { }
    var songAudio = $('songAudio'); if (songAudio && !songAudio.paused) fadeAudio(songAudio, 0, 2000);
    var song2Audio = $('song2Audio'); if (song2Audio && !song2Audio.paused) fadeAudio(song2Audio, 0, 2000);
    var finale = $('finaleAudio'); if (finale) { finale.volume = 0; finale.play().then(function () { fadeAudio(finale, .6, 2200); }).catch(function () { }); }
  });

  var finishBtn = $('finish');
  if (finishBtn) finishBtn.addEventListener('click', async function () {
    scene('endingScene'); await wait(900);
    var ending = $('endingScene'); if (ending) ending.classList.add('show-first');
    await wait(2800); if (ending) ending.classList.add('show-second');
    await wait(3200); if (ending) ending.classList.add('show-forever');
    await wait(6500);
    if (musicGain) try { musicGain.gain.exponentialRampToValueAtTime(.0001, musicGain.context.currentTime + 2); } catch (e) { }
    var songAudio = $('songAudio'); if (songAudio && !songAudio.paused) fadeAudio(songAudio, 0, 2000);
    var song2Audio = $('song2Audio'); if (song2Audio && !song2Audio.paused) fadeAudio(song2Audio, 0, 2000);
    var finale = $('finaleAudio'); if (finale && !finale.paused) fadeAudio(finale, 0, 2500);
    var stage = $('stage'); if (stage) stage.classList.add('final-black');
  });

  // Video play/pause button wiring
  (function(){
    var video = $('video');
    var vbtn = $('videoPlayPause');
    if(!vbtn) return;
    vbtn.hidden = true;
    function updateVideoButton(){ if(!video) return; if(video.paused) { vbtn.textContent='Play'; vbtn.setAttribute('aria-pressed','false'); } else { vbtn.textContent='Pause'; vbtn.setAttribute('aria-pressed','true'); } vbtn.hidden = false; }
    vbtn.addEventListener('click', function(){ if(!video) return; if(video.paused){ video.play().then(updateVideoButton).catch(updateVideoButton); } else { video.pause(); updateVideoButton(); } });
    if(video){ video.addEventListener('play', updateVideoButton); video.addEventListener('pause', updateVideoButton); video.addEventListener('loadeddata', updateVideoButton); }
  })();

  // Close memory modal with Escape key for keyboard users
  document.addEventListener('keydown', function(ev){ if (ev.key === 'Escape') { var modal = $('memoryModal'); if (modal && modal.classList.contains('open')) { closeMemory(); } } });

});
