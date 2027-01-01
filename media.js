/* Photo cropper, media checks, and the in-app camera and recorder. */
(function () {
  const OUT_W = 900, OUT_H = 1200; // every photo frame in the app is 3:4

  // Lets the person drag and zoom a photo inside the exact frame others will see.
  function cropPhoto(file) {
    return createImageBitmap(file, { imageOrientation: 'from-image' })
      .catch(() => { throw new Error('That photo could not be read. Try a JPG or PNG.'); })
      .then(img => new Promise(resolve => {
        const canvas = Object.assign(document.createElement('canvas'), { width: OUT_W, height: OUT_H, tabIndex: 0 });
        canvas.setAttribute('aria-label', 'Photo position. Drag, or use the arrow keys.');
        const ctx = canvas.getContext('2d');
        const cover = Math.max(OUT_W / img.width, OUT_H / img.height);
        const whole = Math.min(OUT_W / img.width, OUT_H / img.height);
        let scale = cover, x = 0, y = 0;
        const limit = (v, size, frame) => { const m = Math.abs(size * scale - frame) / 2; return Math.max(-m, Math.min(m, v)); };
        const draw = () => {
          x = limit(x, img.width, OUT_W); y = limit(y, img.height, OUT_H);
          ctx.fillStyle = '#24123a'; ctx.fillRect(0, 0, OUT_W, OUT_H);
          ctx.drawImage(img, (OUT_W - img.width * scale) / 2 + x, (OUT_H - img.height * scale) / 2 + y, img.width * scale, img.height * scale);
        };
        const overlay = document.createElement('div');
        overlay.className = 'overlay';
        overlay.innerHTML = '<div class="crop" role="dialog" aria-modal="true" aria-label="Position your photo"><h3>Position your photo</h3><p class="mute">Drag to move. What you see in the frame is exactly what matches see.</p><div class="stage"></div><label>Zoom<input type="range" min="0" max="100" step="1"></label><div class="row"><button type="button" class="ghost" data-a="whole">Show whole photo</button><button type="button" class="ghost" data-a="fill">Fill frame</button></div><div class="row end"><button type="button" class="link" data-a="cancel">Cancel</button><button type="button" data-a="save">Use this photo</button></div></div>';
        overlay.querySelector('.stage').append(canvas);
        const slider = overlay.querySelector('input');
        const max = cover * 4;
        const sync = () => { slider.value = Math.round(100 * Math.log(scale / whole) / Math.log(max / whole)); };
        const zoom = next => { const s = Math.max(whole, Math.min(max, next)); x *= s / scale; y *= s / scale; scale = s; draw(); sync(); };
        slider.oninput = () => zoom(whole * Math.pow(max / whole, slider.value / 100));
        const points = new Map();
        const spread = () => { const [a, b] = [...points.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
        canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); points.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
        canvas.onpointermove = e => {
          const last = points.get(e.pointerId); if (!last) return;
          const before = points.size === 2 ? spread() : 0;
          points.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (before) return zoom(scale * spread() / before);
          const k = OUT_W / canvas.clientWidth;
          x += (e.clientX - last.x) * k; y += (e.clientY - last.y) * k; draw();
        };
        canvas.onpointerup = canvas.onpointercancel = e => points.delete(e.pointerId);
        canvas.onwheel = e => { e.preventDefault(); zoom(scale * (e.deltaY < 0 ? 1.06 : 0.94)); };
        const close = blob => { overlay.remove(); resolve(blob); };
        overlay.onkeydown = e => {
          if (e.key === 'Escape') return close(null);
          if (e.target !== canvas) return;
          const move = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -30], ArrowDown: [0, 30] }[e.key];
          if (move) { e.preventDefault(); x += move[0]; y += move[1]; draw(); }
        };
        overlay.onclick = e => {
          const a = e.target.dataset.a;
          if (a === 'cancel') close(null);
          if (a === 'whole') { x = y = 0; zoom(whole); }
          if (a === 'fill') { x = y = 0; zoom(cover); }
          if (a === 'save') canvas.toBlob(close, 'image/jpeg', 0.86); // re-encoding drops location metadata
        };
        document.body.append(overlay);
        draw(); sync(); canvas.focus();
      }));
  }

  // Phone videos can carry GPS coordinates. Blank the metadata boxes in MP4/MOV/M4A files
  // without moving anything else, so the file still plays.
  async function stripLocation(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const name = i => String.fromCharCode(bytes[i], bytes[i + 1], bytes[i + 2], bytes[i + 3]);
    if (bytes.length < 12) return blob;
    if (!['ftyp', 'moov', 'mdat', 'wide', 'free'].includes(name(4))) return blob; // not an MP4-family file
    const walk = (start, end) => {
      for (let i = start; i + 8 <= end;) {
        let size = view.getUint32(i), head = 8;
        if (size === 1) { size = Number(view.getBigUint64(i + 8)); head = 16; }
        if (size === 0) size = end - i;
        if (size < head || i + size > end) return;
        const type = name(i + 4);
        if (['udta', 'meta', 'uuid'].includes(type)) {
          bytes.set([0x66, 0x72, 0x65, 0x65], i + 4); // rename to "free"
          bytes.fill(0, i + head, i + size);
        } else if (['moov', 'trak', 'mdia'].includes(type)) walk(i + head, i + size);
        i += size;
      }
    };
    walk(0, bytes.length);
    return new Blob([bytes], { type: blob.type });
  }

  const lengthOf = (blob, tag) => new Promise((resolve, reject) => {
    const el = document.createElement(tag), url = URL.createObjectURL(blob);
    const end = (fn, v) => { URL.revokeObjectURL(url); fn(v); };
    el.preload = 'metadata';
    el.onloadedmetadata = () => end(resolve, el.duration);
    el.onerror = () => end(reject, new Error('This browser cannot play that file. Try an MP4 video or an M4A or MP3 clip.'));
    el.src = url;
  });

  // Checks size and length, removes metadata, and returns the file ready to upload.
  async function prepare(file, kind) {
    const video = kind === 'video';
    const type = file.type.split(';')[0];
    if (!type.startsWith(video ? 'video/' : 'audio/')) throw new Error(video ? 'Choose a video file' : 'Choose an audio file');
    const mb = video ? 25 : 5, secs = video ? 30 : 60;
    if (file.size > mb * 1048576) throw new Error(`That file is over ${mb} MB. Trim it or record a shorter one.`);
    const d = await lengthOf(file, video ? 'video' : 'audio');
    if (Number.isFinite(d) && d > secs + 1) throw new Error(`Keep it to ${secs} seconds or less. This one is ${Math.round(d)} seconds.`);
    return stripLocation(new Blob([file], { type }));
  }

  const LIMIT = { video: 30, audio: 60 };
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, text ? { textContent: text } : {});
  const button = (label, cls, onclick) => Object.assign(el('button', cls, label), { type: 'button', onclick });
  const pickType = list => list.find(t => window.MediaRecorder?.isTypeSupported(t)) || '';
  let closeOpen = null; // closes whichever camera or recorder is on screen

  function problem(err, kind) {
    const device = kind === 'audio' ? 'microphone' : 'camera';
    if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError')
      return `The ${device} is blocked. Allow it in your browser's site settings, or upload a file instead.`;
    if (err?.name === 'NotFoundError') return `No ${device} was found. You can upload a file instead.`;
    if (err?.name === 'NotReadableError') return `Another app is using the ${device}. Close it and try again.`;
    return `The ${device} is not available here. You can upload a file instead.`;
  }

  // Takes a photo, or records a video or voice note, inside the app. Resolves to a file, or null if closed.
  function studio(kind) {
    closeOpen?.();
    return new Promise(resolve => {
      const title = { photo: 'Take a photo', video: 'Record a video', audio: 'Record a voice note' }[kind];
      const max = LIMIT[kind];
      let stream, recorder, audio, frame, ticking, result, url, facing = 'user', done = false, busy = false;

      const overlay = el('div', 'overlay'), box = el('div', 'crop studio');
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
      const view = el('div', 'viewfinder');
      const meter = el('canvas', 'levels'); meter.width = 600; meter.height = 96; meter.setAttribute('aria-hidden', 'true');
      const heard = el('p', 'mute heard'); heard.setAttribute('role', 'status');
      const time = el('p', 'timecode'); time.setAttribute('role', 'timer');
      const track = el('div', 'progress'), bar = el('i'); track.append(bar);
      const message = el('p', 'warn'); message.setAttribute('role', 'alert');
      const controls = el('div', 'row center');
      const cancel = button('Cancel', 'link', () => close(null));
      box.append(el('h3', '', title), view, meter, heard, time, track, message, controls, cancel);
      overlay.append(box);

      const setTime = used => {
        if (!max) return;
        const left = Math.max(0, max - used);
        time.textContent = `${clock(used)} of ${clock(max)}, ${Math.ceil(left)} seconds left`;
        bar.style.width = `${100 * used / max}%`;
        time.classList.toggle('ending', used > 0 && left <= 10);
      };

      function stopStream() {
        cancelAnimationFrame(frame); clearInterval(ticking);
        stream?.getTracks().forEach(t => t.stop()); stream = null;
        audio?.close().catch(() => {}); audio = null;
      }
      function close(value) {
        if (done) return;
        done = true; closeOpen = null;
        if (recorder) { recorder.onstop = null; if (recorder.state !== 'inactive') recorder.stop(); }
        stopStream(); if (url) URL.revokeObjectURL(url);
        document.removeEventListener('visibilitychange', hidden);
        overlay.remove(); resolve(value);
      }
      const hidden = () => { if (document.hidden && recorder?.state === 'recording') recorder.stop(); };
      document.addEventListener('visibilitychange', hidden);
      closeOpen = () => close(null);
      overlay.onkeydown = e => {
        if (e.key === 'Escape') return close(null);
        if (e.key !== 'Tab') return;
        const f = [...box.querySelectorAll('button:not(:disabled)')], i = f.indexOf(document.activeElement);
        e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus();
      };

      // Scrolling bars that rise with the sound coming in, so people can see they are being heard.
      function listen() {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx || !stream.getAudioTracks().length) return;
        audio = new Ctx(); audio.resume?.();
        const analyser = audio.createAnalyser(); analyser.fftSize = 1024;
        audio.createMediaStreamSource(stream).connect(analyser);
        const samples = new Uint8Array(analyser.fftSize), history = Array(60).fill(0), g = meter.getContext('2d');
        let lastSound = performance.now(), lastPush = 0;
        const draw = now => {
          frame = requestAnimationFrame(draw);
          if (now - lastPush < 60) return;
          lastPush = now;
          analyser.getByteTimeDomainData(samples);
          const level = Math.min(1, Math.sqrt(samples.reduce((n, v) => n + ((v - 128) / 128) ** 2, 0) / samples.length) * 4);
          history.push(level); history.shift();
          if (level > 0.04) lastSound = now;
          meter.dataset.level = level.toFixed(2);
          g.clearRect(0, 0, meter.width, meter.height);
          g.fillStyle = recorder?.state === 'recording' ? '#a8295f' : '#8a6fc4';
          history.forEach((v, i) => { const height = Math.max(4, v * meter.height); g.fillRect(i * 10 + 2, (meter.height - height) / 2, 6, height); });
          const silent = now - lastSound > 2500;
          const text = silent ? 'We cannot hear anything. Speak up or check your microphone.' : 'Your microphone is picking up sound.';
          if (heard.textContent !== text) { heard.textContent = text; heard.classList.toggle('silent', silent); }
        };
        frame = requestAnimationFrame(draw);
      }

      async function live() {
        stopStream(); result = null; recorder = null; busy = false;
        if (url) { URL.revokeObjectURL(url); url = null; }
        message.textContent = ''; view.replaceChildren(); controls.replaceChildren(); heard.textContent = '';
        meter.hidden = heard.hidden = kind === 'photo';
        time.hidden = track.hidden = kind === 'photo';
        view.hidden = kind === 'audio';
        setTime(0);
        try {
          if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
          const next = await navigator.mediaDevices.getUserMedia({
            video: kind === 'audio' ? false : { facingMode: facing, width: { ideal: kind === 'photo' ? 1440 : 720 }, height: { ideal: kind === 'photo' ? 1920 : 960 } },
            audio: kind !== 'photo' });
          if (done) return next.getTracks().forEach(t => t.stop());
          stream = next;
        } catch (e) {
          meter.hidden = heard.hidden = time.hidden = track.hidden = view.hidden = true;
          message.textContent = problem(e, kind);
          controls.append(button('Try again', 'ghost', live));
          return;
        }
        let preview;
        if (kind !== 'audio') {
          preview = el('video', facing === 'user' ? 'mirror' : '');
          Object.assign(preview, { muted: true, autoplay: true, playsInline: true, srcObject: stream });
          view.append(preview); preview.play().catch(() => {});
        }
        if (kind !== 'photo') listen();
        const flip = button('Switch camera', 'ghost', () => { facing = facing === 'user' ? 'environment' : 'user'; live(); });
        if (kind !== 'audio') navigator.mediaDevices.enumerateDevices().then(d => { if (d.filter(x => x.kind === 'videoinput').length > 1 && !busy) controls.prepend(flip); });

        if (kind === 'photo') {
          const snap = () => {
            if (!preview.videoWidth) { busy = false; message.textContent = 'The camera is still starting. Try again in a moment.'; return; }
            const c = el('canvas'); c.width = preview.videoWidth; c.height = preview.videoHeight;
            c.getContext('2d').drawImage(preview, 0, 0);
            c.toBlob(blob => close(blob), 'image/jpeg', 0.92);
          };
          const shoot = button('Take photo', '', () => { if (!busy) { busy = true; snap(); } });
          const timed = button('3 second timer', 'ghost', () => {
            if (busy) return; busy = true; shoot.disabled = timed.disabled = true;
            const count = el('span', 'countdown', '3'); view.append(count);
            let n = 3;
            ticking = setInterval(() => { if (--n) count.textContent = n; else { clearInterval(ticking); count.remove(); snap(); shoot.disabled = timed.disabled = false; } }, 1000);
          });
          controls.append(timed, shoot); shoot.focus();
          return;
        }
        const start = button('Start recording', 'record', () => {
          if (recorder) return;
          busy = true; flip.remove();
          const type = pickType(kind === 'video' ? ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'] : ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']);
          const parts = [];
          try { recorder = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 2000000, audioBitsPerSecond: 96000 }); }
          catch { message.textContent = 'This browser cannot record. You can upload a file instead.'; return; }
          recorder.ondataavailable = e => parts.push(e.data);
          recorder.onstop = () => review(new Blob(parts, { type: (recorder.mimeType || type).split(';')[0] }));
          recorder.start(500);
          const began = performance.now();
          ticking = setInterval(() => {
            const used = (performance.now() - began) / 1000;
            setTime(Math.min(max, used));
            if (used >= max && recorder.state === 'recording') recorder.stop();
          }, 200);
          const stop = button('Stop', 'record on', () => recorder.state === 'recording' && recorder.stop());
          controls.replaceChildren(stop); stop.focus();
        });
        controls.append(start); start.focus();
      }

      function review(blob) {
        if (done) return;
        const length = time.textContent.split(' of ')[0];
        stopStream(); result = blob; url = URL.createObjectURL(blob);
        meter.hidden = heard.hidden = track.hidden = true;
        time.classList.remove('ending'); time.textContent = `Recorded ${length}. Play it back before you save it.`;
        const player = el(kind === 'video' ? 'video' : 'audio');
        Object.assign(player, { controls: true, playsInline: true, src: url });
        view.hidden = false; view.classList.toggle('flat', kind === 'audio'); view.replaceChildren(player);
        const use = button(kind === 'video' ? 'Use this video' : 'Use this recording', '', () => close(result));
        controls.replaceChildren(button('Retake', 'ghost', () => { view.classList.remove('flat'); live(); }), use);
        use.focus();
      }

      document.body.append(overlay);
      cancel.focus();
      live();
    });
  }

  window.Media = { cropPhoto, prepare, studio, closeStudio: () => closeOpen?.(), stripLocation };
})();
