(async function () {
  const root = document.getElementById('app');
  // All user text goes in as text nodes, never as HTML.
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) k in el && k !== 'list' ? (el[k] = v) : el.setAttribute(k, v);
    }
    el.append(...kids.flat().filter(k => k != null && k !== false));
    return el;
  }
  let toastTimer;
  const toast = msg => { const t = document.getElementById('toast'); t.textContent = msg;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.textContent = '', 4500); };
  // Runs an action once at a time: the triggering button is disabled until it finishes.
  const guard = fn => async (...args) => {
    const ev = args[0], btn = ev?.submitter || (ev?.currentTarget?.tagName === 'BUTTON' ? ev.currentTarget : null);
    if (btn) { if (btn.disabled) return; btn.disabled = true; }
    try { await fn(...args); } catch (e) { toast(friendly_(e)); }
    finally { if (btn) btn.disabled = false; }
  };

  // Turns network and server errors into something a person can act on.
  function friendly_(e) {
    const m = e?.message || '';
    if (/failed to fetch|networkerror|load failed/i.test(m)) return 'No connection. Check your internet and try again.';
    if (/rate limit|too many requests|you can only request this/i.test(m)) return 'Too many tries. Wait a minute, then try again.';
    if (/token has expired|otp|invalid.*token/i.test(m)) return 'That code is wrong or has expired.';
    if (/permission denied|does not exist|schema cache/i.test(m)) return 'The app is not set up correctly. Please tell the people who run it.';
    return m || 'Something went wrong';
  }
  const cfg = window.BWM_CONFIG || {};
  const PAGES = window.BWM_PAGES(cfg);

  let api, state, tab = 'matches', draft = {}, dirty = false, formDirty = false;
  root.replaceChildren(h('div', { class: 'splash', role: 'status' }, h('span', { class: 'spinner' }), 'Loading Bear With Me'));
  const offline = h('div', { class: 'offline', role: 'alert', hidden: navigator.onLine }, 'You are offline. Changes will not save until you reconnect.');
  document.body.prepend(offline);
  addEventListener('online', () => { offline.hidden = true; if (dirty) flush().catch(e => toast(friendly_(e))); });
  addEventListener('offline', () => { offline.hidden = false; });

  function brand() {
    const el = h('span', { class: 'brand' });
    el.innerHTML = '<svg viewBox="0 0 30 28" aria-hidden="true"><path d="M1 27V11a9 9 0 0 1 18 0v16z" fill="#c8447c"/><path d="M11 27V15a9 9 0 0 1 18 0v12z" fill="#b9a0ee" opacity=".85"/></svg>';
    el.append('Bear With Me');
    return el;
  }
  const banner = () => api.demo && h('div', { class: 'demo' }, 'Demo preview. People are made up; changes stay in this browser and nothing is sent.');
  const footer = () => h('footer', { class: 'mute' },
    h('p', {}, 'Built by a student for Baylor students & alumni. A Baylor email is required to join. Not an official Baylor University app.'),
    h('p', { class: 'links' }, ['terms', 'privacy', 'safety', 'guidelines'].map(k =>
      h('button', { type: 'button', class: 'link', onclick: () => readPage(k) }, PAGES[k][0]))));
  const sections_ = list_ => h('div', { class: 'panel stack prose' }, list_.map(([heading, body]) => h('div', {}, h('h3', {}, heading), h('p', {}, body))));
  // Opens a policy over the current screen, so nothing typed is lost.
  function readPage(key) {
    const before = document.activeElement;
    const close = () => { sheet.remove(); before?.focus?.(); };
    const back = h('button', { type: 'button', class: 'ghost small', onclick: close }, 'Close');
    const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': PAGES[key][0], onkeydown: e => { if (e.key === 'Escape') close(); } },
      h('div', { class: 'wrap narrow stack' }, h('div', { class: 'actions' }, h('h2', {}, PAGES[key][0]), back), sections_(PAGES[key][1])));
    document.body.append(sheet); back.focus();
  }
  const show = (...nodes) => { Media.closeStudio(); formDirty = false; root.replaceChildren(...nodes.flat().filter(Boolean)); window.scrollTo(0, 0); };
  // Signed-in layout: top bar, page content, footer.
  const shell = (tabs, narrow, ...nodes) => show(banner(),
    h('header', { class: 'bar' }, h('div', { class: 'wrap' }, brand(), tabs ? nav() : h('span', { class: 'tag' }, 'Built by a student for Baylor students & alumni'))),
    h('main', { class: 'wrap' + (narrow ? ' narrow' : '') }, ...nodes), footer());
  const stepper = step => h('ol', { class: 'stepper' }, ['Profile', '3 photos', `Quiz: ${MIN_ANSWERS} answers minimum each`].map((t, i) =>
    h('li', { class: i < step ? 'done' : i === step ? 'on' : '' }, t)));
  const photoCount = () => state.photos.filter(Boolean).length;
  const answered = mode => answeredFor(draft, mode);
  const MODE_NAMES = { date: 'Romance', friends: 'Friends' };
  const myModes = () => state.profile?.modes || ['date'];
  const unlocked = () => myModes().some(m => answered(m) >= MIN_ANSWERS);
  let mode = 'date'; // which kind of match is on screen
  let quizMode = 'date'; // which quiz is open
  const pages = { date: 0, friends: 0 };

  async function refresh() {
    state = await api.load();
    if (!state) return signIn();
    if (state.status.removed) return removedScreen();
    if (!state.status.terms) return termsScreen();
    draft = structuredClone(state.answers); dirty = false;
    if (!state.profile) return intent ? profileScreen() : chooser();
    if (BWM.gradOverdue(state.profile)) return graduationCheck();
    if (photoCount() < 3) return photoScreen();
    if (!myModes().includes(mode)) mode = myModes()[0];
    quizMode = myModes().find(m => answered(m) < MIN_ANSWERS) || mode;
    if (!unlocked()) { tab = 'quiz'; mode = quizMode; }
    return render();
  }

  const hero = panel => h('div', { class: 'hero' }, h('div', { class: 'wrap' },
    h('div', { class: 'top' }, brand(), h('span', { class: 'tag' }, 'Built by a student for Baylor students & alumni')),
    h('div', { class: 'split' }, h('div', {}, panel),
      h('div', { class: 'arches', 'aria-hidden': 'true' }, h('i'), h('i'),
        h('div', { class: 'bubble a' }, h('b', {}, 'Ideal Friday night?'), 'Small group hangout'),
        h('div', { class: 'bubble b' }, h('b', {}, 'Dream date?'), 'Coffee and a long walk'),
        h('div', { class: 'bubble c' }, h('b', {}, 'You both said yes'), 'Now say hello')))));

  function signIn() {
    const email = h('input', { type: 'email', id: 'email', placeholder: 'first_last1@baylor.edu', autocomplete: 'email', required: true });
    const step = (t, d) => h('li', {}, h('h3', {}, t), h('p', { class: 'mute' }, d));
    show(banner(), hero([
      h('h1', {}, 'Matchmaking by the numbers.'),
      h('p', { class: 'lede' }, 'For romance or friendship in the Baylor community. A formula compares your answers and only introduces you when the score is high enough.'),
      h('p', { class: 'need' }, h('strong', {}, `You need at least ${MIN_ANSWERS} quiz answers before you can see matches.`), ` Choose romance, friends or both. Each has its own quiz and its own ${MIN_ANSWERS}-answer minimum. You will also add 3 photos.`),
      h('form', { class: 'signin', onsubmit: guard(async e => {
        e.preventDefault();
        const v = email.value.trim().toLowerCase();
        if (!BWM.isSchoolEmail(v)) throw new Error('Use your @baylor.edu or @alumni.baylor.edu email');
        await api.sendCode(v); codeScreen(v);
      }) },
        h('div', {}, h('label', { for: 'email' }, 'Your Baylor email'), email),
        h('button', { type: 'submit', class: 'wide' }, 'Email me a code'),
        api.demo && h('button', { type: 'button', class: 'link wide', onclick: guard(async () => { await api.sample(); tab = 'matches'; await refresh(); }) }, 'Preview the app, including the owner dashboard'),
        h('p', { class: 'mute' }, 'For students and alumni with a @baylor.edu or @alumni.baylor.edu address.'))]),
      h('section', { class: 'band wrap' }, h('h2', {}, 'How it works'),
        h('ol', { class: 'steps' },
          step('Verify your school email', 'We send a code to your Baylor inbox. No Baylor email, no account.'),
          step(`Answer at least ${MIN_ANSWERS} questions`, 'There is a romance quiz and a separate friend quiz. Matches stay locked until you reach the minimum.'),
          step('Get introduced', `Only people who score ${BWM.MIN_SCORE}% or higher, measured in both directions. Some weeks that may be nobody.`)),
        h('div', { class: 'promise' }, h('h2', {}, 'You stay in control'),
          h('ul', {},
            h('li', {}, 'Your last name and email are never shown to other users.'),
            h('li', {}, 'Your Instagram, Snapchat or number appears only after you both like each other.'),
            h('li', {}, 'Your photos are shown only to people you could match with.'),
            h('li', {}, 'Personal answers, such as faith or politics, are shown only if you choose to write an explanation for them.'),
            h('li', {}, 'You can block, report, pause or delete your account at any time.')))),
      footer());
  }

  function codeScreen(email) {
    const code = h('input', { id: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 10, required: true });
    show(banner(), hero(h('form', { class: 'signin', onsubmit: guard(async e => { e.preventDefault(); await api.verify(email, code.value.trim()); await refresh(); }) },
      h('h2', {}, 'Check your email'),
      h('p', { class: 'mute' }, api.demo ? 'Demo preview: type any 6 digits.' : `We sent a code to ${email}. Check junk or quarantine too.`),
      h('div', {}, h('label', { for: 'code' }, 'Code'), code),
      h('button', { type: 'submit', class: 'wide' }, 'Sign in'),
      resendButton(email),
      h('button', { type: 'button', class: 'link wide', onclick: signIn }, 'Use a different email'))), footer());
    code.focus();
  }

  function resendButton(email) {
    let left = 60;
    const b = h('button', { type: 'button', class: 'link wide', disabled: true, onclick: guard(async () => { await api.sendCode(email); toast('New code sent'); codeScreen(email); }) });
    const tick = () => {
      b.textContent = left > 0 ? `Send a new code in ${left}s` : 'Send a new code';
      if (left <= 0) { b.disabled = false; return; }
      left--; setTimeout(() => { if (b.isConnected) tick(); }, 1000);
    };
    tick();
    return b;
  }

  const signOut = guard(async () => { await api.signOut(); intent = null; tab = 'matches'; await refresh(); });

  function termsScreen() {
    const box = (label) => h('input', { type: 'checkbox', required: true });
    const link = k => h('button', { type: 'button', class: 'link inline', onclick: () => readPage(k) }, PAGES[k][0].toLowerCase());
    shell(false, true, h('form', { class: 'panel stack', onsubmit: guard(async e => { e.preventDefault(); await api.acceptTerms(); await refresh(); }) },
      h('h2', {}, 'Before you start'),
      h('p', { class: 'mute' }, 'This app holds personal things, so please read what you are agreeing to.'),
      h('p', {}, 'Read the ', link('terms'), ', ', link('privacy'), ' and ', link('guidelines'), '.'),
      h('label', { class: 'check' }, box(), 'I am 18 or older.'),
      h('label', { class: 'check' }, box(), 'I agree to the terms of use and community guidelines.'),
      h('label', { class: 'check' }, box(), 'I understand my answers may reveal things like faith, politics or who I am attracted to, and I agree to their use for matching.'),
      h('p', { class: 'mute' }, 'There are no background checks. A Baylor email is the only thing we verify.'),
      h('button', { type: 'submit', class: 'wide' }, 'Agree and continue'),
      h('button', { type: 'button', class: 'link wide', onclick: signOut }, 'Not now, sign out')));
  }

  function removedScreen() {
    shell(false, true, h('div', { class: 'panel stack' }, h('h2', {}, 'This account is not available'),
      h('p', {}, 'It has been removed by a moderator or can no longer use the app.'),
      h('p', { class: 'mute' }, cfg.supportEmail ? `If you think this is a mistake, email ${cfg.supportEmail}.` : 'If you think this is a mistake, contact the people who run the app.'),
      h('button', { type: 'button', class: 'ghost', onclick: signOut }, 'Sign out')));
  }

  const chip = (type, name, value, label, checked, onchange) =>
    h('label', { class: 'chip' }, h('input', { type, name, value: String(value), checked, onchange }), h('span', {}, label));

  // Text box with a live character count. Returns the textarea wrapped with its counter.
  function counted(props, value, onInput) {
    const count = h('span', { class: 'count' });
    const tick = () => { count.textContent = `${el.value.length}/${props.maxlength}`; };
    const el = h('textarea', { ...props, value: value || '', oninput: () => { tick(); onInput?.(el.value); } });
    tick();
    const box = h('div', {}, el, count);
    box.control = el;
    return box;
  }

  const CLASS_NAMES = { freshman: 'Freshman', sophomore: 'Sophomore', junior: 'Junior', senior: 'Senior', grad: 'Grad student', alumni: 'Alum' };
  const MONTHS = [[5, 'May'], [8, 'August'], [12, 'December']];
  const field = (id, label, el, hint) => { const c = el.control || el; c.id = id; c.name = id;
    return h('div', {}, h('label', { for: id }, label), el, hint && h('p', { class: 'mute hint' }, hint)); };
  const select = (opts, val) => h('select', { required: true }, h('option', { value: '' }, 'Choose...'),
    opts.map(([v, t]) => h('option', { value: v, selected: String(v) === String(val) }, t)));
  const group = (title, ...kids) => h('fieldset', { class: 'group' }, h('legend', {}, title), h('div', { class: 'stack' }, ...kids));
  const check = (name, label, on) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name, checked: !!on }), label);

  // Status and graduation date. Shows the class year this works out to.
  function schoolFields(p) {
    const now = new Date().getFullYear();
    const years = Array.from({ length: 90 }, (_, i) => now + 8 - i).map(y => [y, String(y)]);
    const status = select([['undergrad', 'Undergrad'], ['grad', 'Grad student'], ['alumni', 'Alum']], p.status);
    const month = select(MONTHS, p.grad_month), year = select(years, p.grad_year);
    const result = h('p', { class: 'mute', role: 'status' });
    const tick = () => { result.textContent = status.value === 'undergrad' && month.value && year.value
      ? `You will show as: ${CLASS_NAMES[BWM.classOf({ status: 'undergrad', grad_month: +month.value, grad_year: +year.value })]}. This updates by itself each school year.` : ''; };
    for (const el of [status, month, year]) el.addEventListener('change', tick);
    tick();
    return h('div', { class: 'stack' }, field('status', 'At Baylor I am', status),
      h('div', { class: 'grid2' }, field('grad_month', 'Graduation month', month), field('grad_year', 'Graduation year', year)), result);
  }
  const readSchool = d => ({ status: d.get('status'), grad_month: +d.get('grad_month'), grad_year: +d.get('grad_year') });
  function checkSchool(p) {
    if (p.status === 'alumni' && new Date(p.grad_year, p.grad_month - 1, 1) > new Date()) throw new Error('An alum needs a graduation date in the past');
    if (BWM.gradOverdue(p)) throw new Error('That graduation date has passed. Pick a later date, or choose Alum.');
  }

  function contactFields(p) {
    return h('div', { class: 'stack' },
      h('p', { class: 'mute' }, 'Add at least one. Shown only after you both like each other. A handle or number can reveal who you are, so share what you are comfortable with.'),
      field('instagram', 'Instagram', h('input', { maxlength: 31, value: p.instagram || '', placeholder: 'username', autocapitalize: 'none' })),
      field('snapchat', 'Snapchat', h('input', { maxlength: 16, value: p.snapchat || '', placeholder: 'username', autocapitalize: 'none' })),
      field('phone', 'Phone number', h('input', { type: 'tel', maxlength: 20, value: p.phone || '', placeholder: '254 555 0100' })));
  }
  function readContact(d) {
    const handle = k => d.get(k).trim().replace(/^@/, '');
    const c = { instagram: handle('instagram'), snapchat: handle('snapchat'), phone: d.get('phone').replace(/[\s().-]/g, '') };
    if (c.instagram && !/^[A-Za-z0-9._]{1,30}$/.test(c.instagram)) throw new Error('Check your Instagram username');
    if (c.snapchat && !/^[A-Za-z][A-Za-z0-9._-]{1,14}$/.test(c.snapchat)) throw new Error('Check your Snapchat username');
    if (c.phone && !/^\+?\d{10,15}$/.test(c.phone)) throw new Error('Enter a phone number with area code');
    if (!c.instagram && !c.snapchat && !c.phone) throw new Error('Add an Instagram, Snapchat or phone number');
    return c;
  }

  const EMAILISH = /[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.(edu|com|net|org)|baylor\.edu/i;
  const noEmail = (...texts) => { if (texts.some(t => EMAILISH.test(t || ''))) throw new Error('Please remove the email address. Emails cannot be shared here.'); };

  // With `full`, also asks for school and contact details (first-time setup).
  function profileForm(onSaved, buttonText, full) {
    const p = state.profile || {};
    const genders = [['woman', 'Woman'], ['man', 'Man'], ['nonbinary', 'Nonbinary']];
    const wanted = p.seek_classes || BWM.CLASSES;
    const chosen = p.modes || LOOKING[intent || 'date'];
    // Preferences for one mode. Switched off (and skipped by the form) when that mode is not selected.
    const prefs = (mode, title, keys, defaults) => {
      const set = group(title,
        h('div', { class: 'chips' }, genders.map(([v, t]) => chip('checkbox', keys.seeking, v, t,
          // Never pre-pick dating genders for someone who has not dated here before.
          (mode === 'date' && !chosen.includes('date') ? [] : p[keys.seeking] || defaults.seeking).includes(v)))),
        h('div', {}, h('span', { class: 'label' }, 'Class years'),
          h('div', { class: 'chips' }, BWM.CLASSES.map(c => chip('checkbox', keys.classes, c, CLASS_NAMES[c], (p[keys.classes] || BWM.CLASSES).includes(c))))),
        h('div', { class: 'grid2' },
          field(keys.min, 'Youngest age', h('input', { type: 'number', min: 18, max: 99, required: true, value: p[keys.min] || 18 })),
          field(keys.max, 'Oldest age', h('input', { type: 'number', min: 18, max: 99, required: true, value: p[keys.max] || defaults.max }))));
      set.hidden = set.disabled = !chosen.includes(mode);
      return set;
    };
    const dating = prefs('date', 'Who you want to meet for romance', { seeking: 'seeking', classes: 'seek_classes', min: 'age_min', max: 'age_max' }, { seeking: [], max: 25 });
    const friendly = prefs('friends', 'Who you want to be friends with', { seeking: 'friend_seeking', classes: 'friend_classes', min: 'friend_age_min', max: 'friend_age_max' },
      { seeking: ['man', 'woman', 'nonbinary'], max: 30 });
    const modeChip = (v, label) => chip('radio', 'looking', v, label, lookingValue(chosen) === v, () => {
      dating.hidden = dating.disabled = v === 'friends';
      friendly.hidden = friendly.disabled = v === 'date';
    });
    return h('form', { class: 'panel', oninput: () => { formDirty = true; }, onchange: () => { formDirty = true; }, onsubmit: guard(async e => {
      e.preventDefault();
      const d = new FormData(e.target);
      const np = { ...p, first_name: d.get('first_name').trim(), birthdate: d.get('birthdate'), gender: d.get('gender'),
        modes: LOOKING[d.get('looking')],
        // A switched-off mode keeps its earlier preferences.
        ...(d.get('looking') !== 'friends'
          ? { seeking: d.getAll('seeking'), seek_classes: d.getAll('seek_classes'), age_min: +d.get('age_min'), age_max: +d.get('age_max') }
          : { seeking: p.seeking?.length ? p.seeking : ['man', 'woman', 'nonbinary'], seek_classes: p.seek_classes || BWM.CLASSES, age_min: p.age_min || 18, age_max: p.age_max || 25 }),
        ...(d.get('looking') !== 'date'
          ? { friend_seeking: d.getAll('friend_seeking'), friend_classes: d.getAll('friend_classes'), friend_age_min: +d.get('friend_age_min'), friend_age_max: +d.get('friend_age_max') }
          : { friend_seeking: p.friend_seeking || ['man', 'woman', 'nonbinary'], friend_classes: p.friend_classes || BWM.CLASSES, friend_age_min: p.friend_age_min || 18, friend_age_max: p.friend_age_max || 30 }),
        major: d.get('major').trim(), show_major: d.has('show_major'), bio: d.get('bio').trim(), note: d.get('note').trim(),
        ...(full ? { ...readSchool(d), ...readContact(d), paused: false } : {}) };
      if (!/^[\p{L}'\u2019-]{1,30}$/u.test(np.first_name)) throw new Error('First name only, as one word. A hyphen is fine.');
      if (BWM.ageOf(np.birthdate) < 18) throw new Error('You must be 18 or older');
      if (!np.modes.length) throw new Error('Choose romance, friends or both');
      if (!np.seeking.length || !np.friend_seeking.length) throw new Error('Choose who you want to meet');
      if (!np.seek_classes.length || !np.friend_classes.length) throw new Error('Choose at least one class year');
      if (np.age_max < np.age_min || np.friend_age_max < np.friend_age_min) throw new Error('Check your age range');
      if (full) checkSchool(np);
      noEmail(np.major, np.bio, np.note);
      await api.saveProfile(np); state.profile = np; formDirty = false; await onSaved();
    }) },
      group('Match me for',
        h('div', { class: 'chips' }, modeChip('date', 'Romance'), modeChip('friends', 'Friends'), modeChip('both', 'Both')),
        h('p', { class: 'mute' }, 'Each has its own quiz, matches and likes. People only see you in the one you both chose.')),
      group('About you',
        h('div', { class: 'grid2' },
          field('first_name', 'First name only', h('input', { required: true, maxlength: 30, value: p.first_name || '' }), 'No last names.'),
          field('birthdate', 'Birthday', h('input', { type: 'date', required: true, value: p.birthdate || '' }), 'Only your age is shown.'),
          field('gender', 'I am a', select(genders, p.gender))),
        field('major', 'Major (optional)', h('input', { maxlength: 80, value: p.major || '' })),
        check('show_major', 'Show my major to matches. It can make you easier to identify.', p.show_major),
        field('bio', 'A little about you (optional)', counted({ rows: 3, maxlength: 600 }, p.bio))),
      full && group('School', schoolFields(p)),
      group('In your own words',
        field('note', 'Anything you want your matches to know (optional)', counted({ rows: 5, maxlength: 1000, placeholder: 'What you are hoping for, something your answers do not capture, a story you love telling...' }, p.note),
          'Leave out last names, emails and where you live.')),
      dating, friendly,
      full && group('How matches reach you', contactFields(p)),
      h('button', { type: 'submit', class: 'submit' }, buttonText));
  }

  const originals = []; // this session's uncropped files, so a crop can be adjusted again

  function photoPicker(redraw) {
    const crop = async (i, file) => {
      const blob = await Media.cropPhoto(file);
      if (!blob) return;
      toast('Uploading photo...');
      await api.savePhoto(i, blob); originals[i] = file;
      const fresh = await api.load(); state.photos = fresh.photos; state.status = fresh.status; toast('Photo saved'); redraw();
    };
    return h('div', { class: 'photos' }, state.photos.map((url, i) => h('div', {},
      h('label', { class: 'slot' },
        url ? h('img', { class: 'frame', src: url, alt: `Your photo ${i + 1}` }) : h('div', { class: 'frame' }, `Add photo ${i + 1}`),
        h('input', { type: 'file', accept: 'image/*', 'aria-label': `Choose photo ${i + 1}`, onchange: guard(async e => {
          const file = e.target.files[0]; e.target.value = '';
          if (file) await crop(i, file);
        }) })),
      h('button', { type: 'button', class: 'ghost small wide', 'aria-label': `Take photo ${i + 1} with your camera`, onclick: guard(async () => {
        const shot = await Media.studio('photo');
        if (shot) await crop(i, shot);
      }) }, 'Camera'),
      url && originals[i] && h('button', { type: 'button', class: 'link wide', onclick: guard(() => crop(i, originals[i])) }, 'Adjust crop'))));
  }

  function mediaPicker(redraw) {
    const save = async (key, file, kind) => {
      const blob = await Media.prepare(file, kind);
      toast('Uploading...');
      await api.saveMedia(key, blob);
      state.media = (await api.load()).media; toast(kind === 'video' ? 'Video saved' : 'Voice note saved'); redraw();
    };
    const remove = key => h('button', { type: 'button', class: 'link', onclick: guard(async () => {
      await api.removeMedia(key); delete state.media[key]; state.media = (await api.load()).media; redraw();
    }) }, 'Remove');
    const pick = (key, kind, label) => h('label', { class: 'filebtn' }, label,
      h('input', { type: 'file', accept: `${kind}/*`, onchange: guard(async e => {
        const file = e.target.files[0]; e.target.value = '';
        if (file) await save(key, file, kind);
      }) }));
    const capture = (key, kind, label) => h('button', { type: 'button', class: 'ghost small', onclick: guard(async () => {
      const blob = await Media.studio(kind);
      if (blob) await save(key, blob, kind);
    }) }, label);
    return h('div', { class: 'stack' },
      h('div', {}, h('h3', {}, 'Short videos'), h('p', { class: 'mute' }, 'Optional. Up to 3, each 30 seconds and 25 MB or less.')),
      h('div', { class: 'photos' }, [0, 1, 2].map(i => {
        const key = 'video' + i, url = state.media[key];
        return h('div', { class: 'vslot' },
          url ? h('video', { class: 'clip', src: url, controls: true, playsInline: true, preload: 'metadata' }) : [pick(key, 'video', `Upload video ${i + 1}`), capture(key, 'video', 'Record')],
          url && remove(key));
      })),
      h('div', {}, h('h3', {}, 'Voice note'), h('p', { class: 'mute' }, 'Optional. Up to 60 seconds. Let them hear how you sound.')),
      state.media.voice
        ? h('div', { class: 'row' }, h('audio', { src: state.media.voice, controls: true }), remove('voice'))
        : h('div', { class: 'row' }, capture('voice', 'audio', 'Record voice note'), pick('voice', 'audio', 'Upload audio')));
  }

  function photoScreen() {
    shell(false, true, stepper(1), h('div', { class: 'stack' },
      h('div', { class: 'panel stack' }, h('h2', {}, 'Add three photos'),
        h('p', { class: 'mute' }, 'Tap a frame to upload a photo, or use your camera. Then drag and zoom it to fit. A clear face, something you love doing and a full-length shot work well.'),
        photoPicker(photoScreen)),
      h('div', { class: 'panel' }, mediaPicker(photoScreen)),
      h('p', { class: 'need light' }, `Next is your quiz. Answer at least ${MIN_ANSWERS} questions to unlock matches.`),
      h('button', { class: 'wide', disabled: photoCount() < 3, onclick: () => { tab = unlocked() ? 'matches' : 'quiz'; render(); } },
        photoCount() < 3 ? `Add ${3 - photoCount()} more photo${photoCount() === 2 ? '' : 's'} to continue` : 'Continue to the quiz')));
  }

  const LOOKING = { date: ['date'], friends: ['friends'], both: ['date', 'friends'] };
  const lookingValue = modes => modes.length > 1 ? 'both' : modes[0];
  let intent = null; // chosen before the profile exists

  // First thing after signing in: what the person wants to be matched for.
  function chooser() {
    const option = (value, title, detail) => h('button', { type: 'button', class: 'choice', onclick: () => { intent = value; profileScreen(); } },
      h('strong', {}, title), h('span', {}, detail));
    shell(false, true, h('div', { class: 'stack' }, h('h2', {}, 'What do you want to be matched for?'),
      h('p', { class: 'mute' }, 'Romance and friendship have separate quizzes and separate matches. You can change this later.'),
      option('date', 'Romance', 'Take the romance quiz and receive romantic matches.'),
      option('friends', 'Friends', 'Take the friend quiz and meet new people.'),
      option('both', 'Both', 'Take both quizzes. Your answers stay separate.')));
  }

  function profileScreen() {
    shell(false, true, stepper(0), h('div', { class: 'stack' }, h('h2', {}, 'Set up your profile'), profileForm(async () => photoScreen(), 'Save and add photos', true)));
  }

  const ICONS = {
    matches: 'M12 21s-7.5-4.6-9.3-9.2C1.4 8.4 3.5 5 7 5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.5 0 5.6 3.4 4.3 6.8C19.5 16.400 12 21 12 21z',
    quiz: 'M8 4h8M7 4H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-1M8 11l2 2 4-4M8 17h8',
    profile: 'M12 12a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4zM4 21c.8-4 4-6 8-6s7.2 2 8 6',
    settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.800v4.400M9 14.800v4.400',
  };
  function icon(name) {
    const el = h('span', { class: 'icon', 'aria-hidden': 'true' });
    el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[name]}"/></svg>`;
    return el;
  }
  const nav = () => h('nav', { class: 'tabs', 'aria-label': 'Main' },
    [['matches', 'Matches'], ['quiz', 'Quiz'], ['profile', 'Profile'], ['settings', 'Settings']].map(([id, label]) =>
      h('button', { type: 'button', 'aria-current': tab === id ? 'page' : false, onclick: guard(async () => {
        if (tab === 'quiz') await flush();
        if (formDirty && !await ask({ title: 'Leave without saving?', text: 'Your profile changes have not been saved.', yes: 'Leave' })) return;
        tab = id; await render();
      }) }, icon(id), h('span', {}, label))));

  // In-page confirmation, so nothing destructive happens on a single tap.
  function ask({ title, text, yes, body }) {
    return new Promise(resolve => {
      const before = document.activeElement;
      const close = v => { overlay.remove(); before?.focus?.(); resolve(v); };
      const ok = h('button', { type: 'button', onclick: () => close(true) }, yes);
      const no = h('button', { type: 'button', class: 'ghost', onclick: () => close(false) }, 'Cancel');
      const overlay = h('div', { class: 'overlay', onkeydown: e => {
        if (e.key === 'Escape') close(false);
        if (e.key === 'Tab') { const f = [...overlay.querySelectorAll('button,textarea,input,select')]; const i = f.indexOf(document.activeElement);
          e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
      } }, h('div', { class: 'crop', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('h3', {}, title), text && h('p', { class: 'mute' }, text), body, h('div', { class: 'row end' }, no, ok)));
      document.body.append(overlay); no.focus();
    });
  }

  const render = guard(async () => {
    if (tab === 'quiz') return quiz();
    if (tab === 'profile') return profileTab();
    if (tab === 'settings') return settingsTab();
    return matches();
  });

  // Quiz autosave. Saves run one at a time so a slow one can never overwrite a newer one.
  const INCOMPLETE = 'Each deal breaker needs at least one answer you would accept';
  let saveTimer, saveChain = Promise.resolve(), saving = 0, saveText = 'Your answers save automatically';
  const incomplete = () => Object.values(draft).some(a => (a.dealbreaker || a.friend_dealbreaker) && !a.acceptable.length);
  function status(text) { saveText = text; const el = document.getElementById('savestate'); if (el) el.textContent = text; }
  function changed() {
    dirty = true; clearTimeout(saveTimer);
    if (incomplete()) return status('Not saved yet: fix the highlighted deal breaker');
    status('Saving...');
    saveTimer = setTimeout(() => flush().catch(e => toast(e.message)), 700);
  }
  function flush() {
    clearTimeout(saveTimer);
    if (!dirty) return saveChain;
    if (Object.values(draft).some(a => EMAILISH.test(a.note || ''))) return Promise.reject(new Error('Please remove the email address from your explanation'));
    if (incomplete()) return Promise.reject(new Error(INCOMPLETE));
    const snapshot = structuredClone(draft);
    dirty = false; saving++;
    saveChain = saveChain.catch(() => {}).then(() => api.saveAnswers(snapshot)).then(
      () => { saving--; state.answers = snapshot; if (!dirty && !saving) status('All changes saved'); },
      e => { saving--; dirty = true; status('Not saved. Check your connection, then continue to retry.'); throw e; });
    return saveChain;
  }

  function question(q, updateProgress) {
    const box = h('div', { class: 'q' });
    const draw = focus => {
      const a = draft[q.id];
      const warn = h('p', { class: 'warn', role: 'alert' }, 'Pick at least one answer you would accept, or turn off deal breaker.');
      const touch = () => { warn.hidden = !((draft[q.id]?.dealbreaker || draft[q.id]?.friend_dealbreaker) && !draft[q.id].acceptable.length); changed(); updateProgress(); };
      box.replaceChildren(h('h3', {}, q.text),
        h('div', { class: 'chips', role: 'group', 'aria-label': 'My answer' }, q.options.map((o, i) => chip('radio', q.id, i, o, a?.answer === i, () => {
          draft[q.id] = a ? { ...a, answer: i } : { answer: i, acceptable: [i], weight: 1, dealbreaker: false };
          touch(); draw(i);
        }))));
      if (focus != null) box.querySelectorAll('input[type=radio]')[focus].focus({ preventScroll: true });
      if (!a) return;
      box.append(h('div', { class: 'more' },
        h('div', {}, h('span', { class: 'label' }, 'Answers I would accept from a match'),
          h('div', { class: 'chips' }, q.options.map((o, i) => {
            const c = chip('checkbox', q.id + 'ok', i, o, a.acceptable.includes(i), e => {
              a.acceptable = e.target.checked ? [...a.acceptable, i] : a.acceptable.filter(x => x !== i); touch();
            });
            c.classList.add('accept'); return c;
          }))),
        h('div', {}, h('span', { class: 'label' }, 'How much it matters'),
          h('div', { class: 'seg', role: 'group', 'aria-label': 'How much it matters' }, [[0, 'Not at all'], [1, 'A little'], [3, 'A lot'], [8, 'Hugely']].map(([v, t]) =>
            chip('radio', q.id + 'w', v, t, a.weight === v, () => { a.weight = v; touch(); })))),
        h('div', { class: 'actions' },
          h('div', {}, myModes().filter(m => countsFor(q, m)).map(m => {
            const key = m === 'friends' ? 'friend_dealbreaker' : 'dealbreaker';
            const label = 'This is a deal breaker';
            return h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!a[key], onchange: e => { a[key] = e.target.checked; touch(); } }), label);
          })),
          h('button', { type: 'button', class: 'link', onclick: () => { delete draft[q.id]; touch(); draw(); } }, 'Clear answer')),
        warn, explain(a, touch)));
      warn.hidden = !((a.dealbreaker || a.friend_dealbreaker) && !a.acceptable.length);
    };
    draw();
    return box;
  }

  function explain(a, touch) {
    const area = () => {
      const box = counted({ rows: 3, maxlength: 300, 'aria-label': 'Explain your answer', placeholder: 'Add some context in your own words' }, a.note, v => { a.note = v; touch(); });
      return h('div', {}, h('span', { class: 'label' }, 'Your explanation'),
        h('p', { class: 'mute' }, 'If you write one, your matches will see this question, your answer and your note.'), box);
    };
    if (a.note) return area();
    const wrap = h('div', {}, h('button', { type: 'button', class: 'link', onclick: () => { const el = area(); wrap.replaceWith(el); el.querySelector('textarea').focus(); } }, 'Explain your answer (optional)'));
    return wrap;
  }

  function quiz() {
    // Only the questions that matter for what this person is here for.
    if (!myModes().includes(quizMode)) quizMode = myModes()[0];
    const quizName = quizMode === 'friends' ? 'Friend quiz' : 'Romance quiz';
    const relevant = q => countsFor(q, quizMode);
    let page = pages[quizMode];
    const inCat = id => QUESTIONS.filter(q => q.cat === id && relevant(q));
    const categories = CATEGORIES.filter(([id]) => inCat(id).length);
    const total = QUESTIONS.filter(relevant).length;
    const done_ = () => QUESTIONS.filter(q => relevant(q) && draft[q.id]).length;
    page = Math.min(page, categories.length - 1);
    const ready = () => answered(quizMode) >= MIN_ANSWERS;
    const [cat, title] = categories[page];
    const doneIn = id => inCat(id).filter(q => draft[q.id]).length;
    const bar = h('i'), count = h('p', {}), breakers = h('p', { class: 'mute' });
    const items = [], options = [], gates = [];
    const update = () => {
      const got = done_();
      bar.style.width = `${100 * (ready() ? got / total : got / MIN_ANSWERS)}%`;
      count.textContent = ready() ? `${got} of ${total} answered` : `${got} of ${MIN_ANSWERS} required answers`;
      if (quizSwitch) myModes().forEach((m, i) => { quizSwitch.children[i].textContent = quizLabel(m); });
      for (const b of gates) { b.disabled = !ready(); b.textContent = b.disabled ? `Matches unlock at ${MIN_ANSWERS} (${got} so far)` : b.dataset.label; }
      const n = QUESTIONS.filter(q => relevant(q) && (draft[q.id]?.dealbreaker || draft[q.id]?.friend_dealbreaker)).length;
      const state_ = ready() ? 'Matches unlocked.' : `${MIN_ANSWERS - got} more to unlock matches.`;
      breakers.textContent = `${state_} ${n} deal breaker${n === 1 ? '' : 's'}.`;
      categories.forEach(([id, t], i) => {
        const d = inCat(id).filter(q => draft[q.id]).length, size = inCat(id).length;
        items[i].tally.textContent = d === size ? '\u2713' : `${d}/${size}`;
        items[i].el.classList.toggle('full', d === size);
        options[i].textContent = `${i + 1}. ${t} (${d}/${size})`;
      });
    };
    const to = n => guard(async () => { await flush(); pages[quizMode] = n; await render(); });
    const done = guard(async () => {
      await flush();
      if (!ready()) throw new Error(`Answer at least ${MIN_ANSWERS} questions first`);
      mode = quizMode; tab = 'matches'; await render();
    });
    const gate = (b, label) => { b.dataset.label = label; gates.push(b); return b; };
    categories.forEach(([, t], i) => {
      const tally = h('span', { class: 'tally' });
      items[i] = { tally, el: h('button', { type: 'button', 'aria-current': i === page ? 'step' : false, onclick: to(i) }, h('span', {}, t), tally) };
      options[i] = h('option', { value: i, selected: i === page }, t);
    });
    const side = h('aside', { class: 'side' },
      h('div', { class: 'summary' }, count, h('div', { class: 'progress' }, bar), breakers),
      h('nav', { class: 'sections', 'aria-label': 'Quiz sections' }, items.map(x => x.el)),
      h('select', { class: 'jump', 'aria-label': 'Jump to a section', onchange: e => to(+e.target.value)() }, options));
    const first = !unlocked(), last = page === categories.length - 1;
    const quizLabel = m => `${m === 'friends' ? 'Friend' : 'Romance'} quiz (${answered(m) >= MIN_ANSWERS ? 'ready' : `${answered(m)}/${MIN_ANSWERS}`})`;
    const quizSwitch = myModes().length > 1 && h('div', { class: 'modes', role: 'group', 'aria-label': 'Which quiz' }, myModes().map(m =>
      h('button', { type: 'button', 'aria-pressed': String(m === quizMode), onclick: guard(async () => { await flush(); quizMode = m; await render(); }) },
        quizLabel(m))));
    shell(true, false, first && stepper(2), quizSwitch, h('div', { class: 'quiz' }, side,
      h('div', {},
        h('p', { class: 'mute' }, quizName),
        h('h2', {}, title),
        h('p', { class: 'mute' }, 'Deal breakers hide anyone whose answer you would not accept, so use them sparingly.'),
        h('button', { type: 'button', class: 'link', onclick: guard(async () => {
          const find = () => inCat(categories[pages[quizMode]][0]).find(q => !draft[q.id]);
          if (!find()) {
            const next = categories.map((c, i) => i).map(i => (i + page + 1) % categories.length).find(i => inCat(categories[i][0]).some(q => !draft[q.id]));
            if (next == null) return toast('You have answered every question in this quiz');
            await flush(); pages[quizMode] = next; await render();
          } else pages[quizMode] = page;
          const q = find(), el = [...document.querySelectorAll('.q')].find(x => x.querySelector('h3').textContent === q.text);
          el.scrollIntoView({ block: 'center' }); el.querySelector('input').focus({ preventScroll: true });
        }) }, 'Go to the next unanswered question'),
        h('div', { class: 'qlist' }, inCat(cat).map(q => question(q, update))),
        h('div', { class: 'dock' },
          h('p', { class: 'mute', id: 'savestate', role: 'status' }, saveText),
          h('div', { class: 'foot' },
            page > 0 && h('button', { class: 'ghost', onclick: to(page - 1) }, 'Back'),
            !last && gate(h('button', { class: 'ghost', onclick: done }), 'See matches'),
            last ? gate(h('button', { onclick: done }), 'See my matches') : h('button', { onclick: to(page + 1) }, 'Next section'))))));
    update();
  }

  const question_ = id => QUESTIONS.find(x => x.id === id);

  // Everything a person shows about themselves. Used for match cards and for your own preview.
  function profileView(m) {
    const srcs = m.photos.filter(Boolean);
    const main = srcs.length ? h('img', { class: 'main', src: srcs[0], alt: `${m.first_name}, photo 1` }) : h('div', { class: 'main nophoto' }, 'Photos being checked');
    const thumbs = h('div', { class: 'thumbs' }, srcs.map((src, i) => h('button', { type: 'button', 'aria-label': `Show photo ${i + 1}`, 'aria-pressed': String(i === 0), onclick: e => {
      main.src = src; main.alt = `${m.first_name}, photo ${i + 1}`;
      [...thumbs.children].forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    } }, h('img', { src, alt: '' }))));
    const ring = m.score != null && h('div', { class: 'ring', role: 'img', 'aria-label': `${m.score}% match` }, h('span', {}, `${m.score}%`));
    if (ring) ring.style.setProperty('--p', m.score);
    const clips = [0, 1, 2].map(i => m.media?.['video' + i]).filter(Boolean);
    const explained = (m.explanations || []).filter(x => question_(x.qid));
    const section = (title, ...kids) => h('div', {}, h('span', { class: 'label' }, title), ...kids);
    return [main, thumbs, h('div', { class: 'info' },
      h('div', { class: 'head' }, h('div', {}, h('h3', {}, `${m.first_name}, ${m.age}`),
        h('p', { class: 'mute' }, [CLASS_NAMES[m.class], m.major].filter(Boolean).join(', '))), ring),
      m.bio && h('p', { class: 'text' }, m.bio),
      m.media?.voice && section('Voice note', h('audio', { src: m.media.voice, controls: true, preload: 'none' })),
      m.note && section('In their own words', h('p', { class: 'text' }, m.note)),
      clips.length > 0 && section('Videos', h('div', { class: 'clips' }, clips.map(src => h('video', { class: 'clip', src, controls: true, playsInline: true, preload: 'metadata' })))),
      explained.length > 0 && h('details', {}, h('summary', {}, `Explained answers (${explained.length})`),
        explained.map(x => h('div', { class: 'explained' }, h('p', { class: 'mute' }, question_(x.qid).text),
          h('p', {}, h('strong', {}, question_(x.qid).options[x.answer])), h('p', { class: 'text' }, x.note)))))];
  }

  const sectionName = id => (CATEGORIES.find(c => c[0] === id) || [])[1];
  const fitWord = n => n >= 90 ? 'Exceptional fit' : n >= 80 ? 'Strong fit' : n >= 70 ? 'Good fit' : n >= BWM.MIN_SCORE ? 'Fair fit' : 'Now below the minimum';

  // One entry in the curated list. Opens the full profile.
  function summaryCard(m) {
    const ring = h('div', { class: 'ring', role: 'img', 'aria-label': `${m.score}% compatible` }, h('span', {}, `${m.score}%`));
    ring.style.setProperty('--p', m.score);
    return h('button', { type: 'button', class: 'summary-card' + (m.mutual ? ' mutual' : ''), onclick: () => matchPage(m) },
      m.photos.find(Boolean) ? h('img', { src: m.photos.find(Boolean), alt: '' }) : h('span', { class: 'nophoto' }, 'Photos being checked'),
      h('span', { class: 'summary-body' },
        h('span', { class: 'head' }, h('span', {}, h('strong', {}, `${m.first_name}, ${m.age}`),
          h('span', { class: 'mute block' }, [CLASS_NAMES[m.class], m.major].filter(Boolean).join(', '))), ring),
        h('span', { class: 'fit' }, fitWord(m.score), m.isNew && h('span', { class: 'new' }, 'New')),
        h('span', { class: 'mute block' }, `Based on ${m.shared} shared answers`),
        m.strengths.length > 0 && h('span', { class: 'mute block' }, `Strongest on ${m.strengths.map(x => sectionName(x).toLowerCase()).join(', ')}`),
        (m.mutual || m.liked) && h('span', { class: 'status' + (m.mutual ? ' on' : '') }, m.mutual ? 'You are both interested' : 'You said you are interested')));
  }

  function matchPage(m) {
    const current = mode, name = m.first_name;
    fresh_.delete(current + m.id);
    const view = profileView(m), info = view[2];
    const common = m.common.map(id => question_(id)?.options[state.answers[id]?.answer]).filter(Boolean);
    // Re-read the list after a change and stay on this person if they are still there.
    const reopen = async () => { const next = (await api.matches(current)).find(x => x.id === m.id); next ? matchPage(next) : await matches(); };
    let note = null;
    if (m.liked) {
      const box = counted({ rows: 3, maxlength: 500, 'aria-label': `Note for ${name}`, placeholder: `Say something to ${name}` }, m.my_note);
      note = h('div', { class: 'notebox' }, h('span', { class: 'label' }, `Your note to ${name}`),
        h('p', { class: 'mute' }, m.mutual ? 'They can see this now.' : 'They will see it only if they are interested too.'), box,
        h('button', { type: 'button', class: 'ghost', onclick: guard(async () => { noEmail(box.control.value); await api.note(m.id, box.control.value, current); toast('Note saved'); await reopen(); }) }, 'Save note'));
    }
    const blockPerson = guard(async () => {
      const category = select([['harassment', 'Harassment or threats'], ['fake', 'Fake profile or not them'], ['inappropriate', 'Inappropriate photos or text'],
        ['underage', 'Seems under 18'], ['safety', 'I am worried about safety'], ['other', 'Something else']]);
      category.required = false; category.options[0].textContent = 'No report, just block'; category.setAttribute('aria-label', 'Report reason');
      const reason = h('textarea', { rows: 3, maxlength: 1000, 'aria-label': 'Report details', placeholder: 'What happened? (optional)' });
      if (!await ask({ title: `Block ${name}?`, text: 'You will no longer see each other. They are not told. If anyone is in danger, call 911.', yes: 'Block', body: h('div', { class: 'stack' }, category, reason) })) return;
      await api.block(m.id, reason.value, category.value || null); toast(category.value ? 'Reported and blocked' : 'Blocked'); await matches();
    });
    const row = (label, value) => h('div', { class: 'calc-row' }, h('span', {}, label), h('strong', {}, value));
    info.append(...[
      h('div', { class: 'calc' }, h('span', { class: 'label' }, 'How this score is calculated'),
        row('They meet what you asked for', `${m.yours}%`), row('You meet what they asked for', `${m.theirs}%`),
        row('Answers you both gave', String(m.shared)),
        row(`\u221A(${m.yours}% \u00D7 ${m.theirs}%) minus 1/${m.shared}`, `${m.score}%`),
        h('p', { class: 'mute' }, 'This measures how well your answers line up. It is not a prediction of how things will go.')),
      m.strengths.length > 0 && h('div', {}, h('span', { class: 'label' }, 'Why you fit'),
        h('ul', { class: 'why' }, m.strengths.map(x => h('li', {}, `Strong match on ${sectionName(x).toLowerCase()}`)))),
      common.length > 0 && h('div', {}, h('span', { class: 'label' }, 'You both picked'), h('div', { class: 'tags' }, common.map(t => h('span', {}, t)))),
      m.mutual && h('div', { class: 'yay' }, h('strong', {}, current === 'friends' ? 'You are both interested. Reach out:' : 'It is a match. Reach out:'),
        [['instagram', 'Instagram'], ['snapchat', 'Snapchat'], ['phone', 'Phone']].filter(([k]) => m.contact[k]).map(([k, label]) => h('p', {}, `${label}: ${m.contact[k]}`)),
        m.their_note && h('p', { class: 'text' }, `${name} wrote: ${m.their_note}`)),
      note,
      h('div', { class: 'actions decide' },
        m.liked
          ? h('button', { type: 'button', class: 'ghost wide', onclick: guard(async () => { await api.like(m.id, false, current); await reopen(); }) }, 'Withdraw interest')
          : [h('button', { type: 'button', class: 'ghost', onclick: guard(async () => { await api.pass(m.id, current); toast(`${name} set aside. You can restore this in Settings.`); await matches(); }) }, 'Not for me'),
             h('button', { type: 'button', onclick: guard(async () => { await api.like(m.id, true, current); toast('Saved. If they are interested too, you will both see contact info.'); await reopen(); }) }, 'I am interested')]),
      h('button', { type: 'button', class: 'link', onclick: blockPerson }, 'Block or report')].filter(Boolean));
    shell(true, false, h('button', { type: 'button', class: 'link back', onclick: guard(matches) }, 'Back to your matches'),
      h('article', { class: 'match solo detail' + (m.mutual ? ' mutual' : '') }, view));
  }

  // Dating / Friends switch. Each side has its own matches, likes and notes.
  const modeSwitch = () => myModes().length > 1
    ? h('div', { class: 'modes', role: 'group', 'aria-label': 'Match type' }, ['date', 'friends'].map(m =>
        h('button', { type: 'button', 'aria-pressed': String(m === mode), onclick: guard(async () => { mode = m; await matches(); }) }, MODE_NAMES[m])))
    : h('p', { class: 'mute' }, mode === 'date' ? 'Looking for friends too? ' : 'Open to romance too? ',
        h('button', { type: 'button', class: 'link', onclick: () => { tab = 'profile'; render(); } }, 'Turn it on in your profile'));
  let shown = 0;

  async function matches() {
    if (!myModes().includes(mode)) mode = myModes()[0];
    const current = mode, request = ++shown;
    const heading = () => [h('h2', {}, `Your ${current === 'friends' ? 'friend ' : ''}matches, ${state.profile.first_name}`), modeSwitch()];
    if (answered(current) < MIN_ANSWERS) {
      const bar = h('i'); bar.style.width = `${100 * answered(current) / MIN_ANSWERS}%`;
      return shell(true, true, ...heading(), h('div', { class: 'panel empty stack' }, h('h3', {}, `${MODE_NAMES[current]} matches are locked`),
        h('p', {}, `Answer at least ${MIN_ANSWERS} questions in the ${current === 'friends' ? 'friend' : 'romance'} quiz. You have ${answered(current)}.`),
        h('div', { class: 'progress' }, bar),
        h('button', { type: 'button', onclick: () => { quizMode = current; tab = 'quiz'; render(); } }, `Take the ${current === 'friends' ? 'friend' : 'romance'} quiz`)));
    }
    shell(true, false, ...heading(), h('div', { class: 'cards', role: 'status', 'aria-label': 'Finding your matches' },
      [0, 1, 2].map(() => h('div', { class: 'skeleton' }))));
    let list;
    try { list = await api.matches(current); }
    catch (e) {
      return shell(true, false, ...heading(), h('div', { class: 'panel empty stack' }, h('p', {}, 'Your matches could not load. Check your connection.'),
        h('button', { type: 'button', onclick: guard(matches) }, 'Try again')));
    }
    const size = await api.communitySize(current).catch(() => null);
    state.status = await api.status().catch(() => state.status);
    if (tab !== 'matches' || request !== shown) return; // the person has moved on
    markNew(list, current);
    const breakers = QUESTIONS.filter(q => countsFor(q, current) && state.answers[q.id]?.[current === 'friends' ? 'friend_dealbreaker' : 'dealbreaker']).length;
    const why = state.profile.paused
      ? [h('p', {}, 'Your profile is paused, so there are no new introductions.'), h('button', { type: 'button', onclick: privacyPage }, 'Open privacy settings')]
      : [h('h3', {}, 'No introductions right now'),
        h('p', {}, `Nobody currently passes your filters with a score of ${BWM.MIN_SCORE}% or higher. That can change as people join or update their answers.`),
        h('p', { class: 'mute' }, `You have ${breakers} deal breaker${breakers === 1 ? '' : 's'}. Deal breakers, age range and class years all narrow the pool.`),
        h('div', { class: 'row center' }, h('button', { type: 'button', class: 'ghost', onclick: () => { quizMode = current; tab = 'quiz'; render(); } }, 'Review my answers'),
          h('button', { type: 'button', class: 'ghost', onclick: () => { tab = 'profile'; render(); } }, 'Change preferences'))];
    const mutual = list.filter(m => m.mutual), rest = list.filter(m => !m.mutual);
    const grid = people => h('div', { class: 'cards' }, people.map(summaryCard));
    shell(true, false, h('div', { 'data-list': current }, ...heading(),
      h('p', { class: 'mute' }, `${list.length ? `${list.length} ${list.length === 1 ? 'match' : 'matches'}` : 'No matches'} as of ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Worked out from everyone's current answers. `,
        h('button', { type: 'button', class: 'link', onclick: guard(matches) }, 'Recalculate')),
      size && h('p', { class: 'mute' }, `About ${size} people are ready to be matched.`),
      h('p', { class: 'mute' }, 'Meet in a public place the first time and tell a friend where you will be.'),
      reviewNotice(),
      state.status.held && h('div', { class: 'notice', role: 'alert' }, `Your profile is hidden while a moderator looks into a report.${cfg.supportEmail ? ` Questions: ${cfg.supportEmail}.` : ''}`),
      mutual.length > 0 && h('section', {}, h('h3', { class: 'group-title' }, 'You are both interested'), grid(mutual)),
      rest.length > 0 && h('section', {}, h('h3', { class: 'group-title' }, 'Your introductions'), grid(rest)),
      !list.length && h('div', { class: 'panel empty stack' }, why)));
  }

  // Tells people where their own uploads stand.
  function reviewNotice() {
    const { review, review_reason: why } = state.status;
    if (review === 'rejected') return h('div', { class: 'notice', role: 'alert' }, `Your profile was not approved${why ? `: ${why}` : ''}. Change your photos, videos or voice note to send it again.`);
    if (review === 'pending') return h('div', { class: 'notice' }, 'A moderator is checking your photos. Others will see you once they are approved.');
    return null;
  }

  // Marks people who were not in the list last time, remembered on this device only.
  const fresh_ = new Set();
  function markNew(list, forMode) {
    const key = `bwm-seen:${state.email}:${forMode}`;
    let seen = null;
    try { seen = JSON.parse(localStorage.getItem(key)); } catch { /* storage unavailable */ }
    for (const m of list) { if (seen && !seen.includes(m.id)) fresh_.add(forMode + m.id); m.isNew = fresh_.has(forMode + m.id); }
    try { localStorage.setItem(key, JSON.stringify([...new Set([...(seen || []), ...list.map(m => m.id)])])); } catch { /* storage unavailable */ }
  }

  function preview() {
    const p = state.profile;
    const explanations = Object.entries(state.answers).filter(([, a]) => a.note).map(([qid, a]) => ({ qid, answer: a.answer, note: a.note }));
    shell(true, true, h('div', { class: 'stack' },
      h('button', { type: 'button', class: 'ghost', onclick: profileTab }, 'Back to editing'),
      h('p', { class: 'mute' }, 'This is what a match sees. Your contact info appears only after a mutual like.'),
      h('article', { class: 'match solo' }, profileView({ ...p, major: p.show_major ? p.major : '', class: BWM.classOf(p), age: BWM.ageOf(p.birthdate), photos: state.photos, media: state.media, explanations }))));
  }

  function profileTab() {
    shell(true, true, h('div', { class: 'stack' },
      reviewNotice(),
      h('div', { class: 'actions' }, h('h2', {}, 'Your profile'), h('button', { type: 'button', class: 'ghost', onclick: preview }, 'Preview')),
      h('div', { class: 'panel stack' }, h('h3', {}, 'Photos'), photoPicker(profileTab)),
      h('div', { class: 'panel' }, mediaPicker(profileTab)),
      profileForm(async () => toast('Profile saved'), 'Save profile')));
  }

  const saveSettings = async changes => { const np = { ...state.profile, ...changes }; await api.saveProfile(np); state.profile = np; };
  const settingsForm = (title, button, onSubmit, ...kids) => h('form', { class: 'panel', onsubmit: guard(async e => { e.preventDefault(); await onSubmit(new FormData(e.target)); }) },
    group(title, ...kids), h('button', { type: 'submit', class: 'submit' }, button));

  function emailPanel() {
    const current = state.email || '';
    const suggested = current.endsWith('@baylor.edu') ? current.replace('@baylor.edu', '@alumni.baylor.edu') : '';
    const box = h('div', { class: 'panel' });
    const codeInput = () => h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 10 });
    const ask = () => {
      const email = h('input', { type: 'email', required: true, value: suggested });
      box.replaceChildren(h('form', { onsubmit: guard(async e => {
        e.preventDefault();
        const v = email.value.trim().toLowerCase();
        if (!BWM.isSchoolEmail(v)) throw new Error('Use a @baylor.edu or @alumni.baylor.edu email');
        if (v === current) throw new Error('That is already your sign-in email');
        await api.changeEmail(v); confirm_(v);
      }) }, group('Sign-in email',
        h('p', { class: 'mute' }, `You sign in with ${current}. Only you can see this.`),
        h('p', { class: 'mute' }, 'Graduating? Switch to your alumni address while you can still open your student inbox.'),
        field('new_email', 'New Baylor email', email)),
        h('button', { type: 'submit', class: 'submit' }, 'Send codes')));
    };
    const confirm_ = next => {
      const fresh = codeInput(), old = codeInput();
      let newDone = false, oldDone = false;
      box.replaceChildren(h('form', { onsubmit: guard(async e => {
        e.preventDefault();
        if (!fresh.value.trim()) throw new Error('Enter the code sent to your new address');
        if (!newDone) { await api.confirmEmail(next, fresh.value.trim()); newDone = true; }
        if (!oldDone && old.value.trim()) { await api.confirmEmail(current, old.value.trim()); oldDone = true; }
        state.email = (await api.load()).email;
        if (state.email !== next) throw new Error('Also enter the code sent to your current address');
        toast('Sign-in email updated'); settingsTab();
      }) }, group('Check your inbox',
        h('p', { class: 'mute' }, api.demo ? 'Demo preview: type any 6 digits.' : 'Enter the code from each inbox that received one.'),
        field('code_new', `Code sent to ${next}`, fresh), field('code_old', `Code sent to ${current}`, old)),
        h('div', { class: 'actions' }, h('button', { type: 'submit' }, 'Confirm'), h('button', { type: 'button', class: 'link', onclick: ask }, 'Cancel'))));
    };
    ask();
    return box;
  }

  const page_ = (title, ...nodes) => shell(true, true, h('div', { class: 'stack' },
    h('button', { type: 'button', class: 'link back', onclick: () => settingsTab() }, 'Back to settings'), h('h2', {}, title), ...nodes));
  const item = (title, value, onclick) => h('button', { type: 'button', class: 'item', onclick },
    h('span', {}, h('strong', {}, title), value && h('span', { class: 'mute block' }, value)), h('span', { class: 'chev', 'aria-hidden': 'true' }));
  const list = (title, ...items) => h('section', {}, h('h3', { class: 'group-title' }, title), h('div', { class: 'list' }, ...items));
  const toProfile = () => { tab = 'profile'; render(); };

  function settingsTab() {
    const p = state.profile;
    const school = p.status === 'undergrad' ? CLASS_NAMES[BWM.classOf(p)] : CLASS_NAMES[p.status];
    const contacts = [['instagram', 'Instagram'], ['snapchat', 'Snapchat'], ['phone', 'Phone']].filter(([k]) => p[k]).map(x => x[1]).join(', ');
    shell(true, true, h('div', { class: 'stack' }, h('h2', {}, 'Settings'),
      list('Account',
        item('Sign-in email', state.email, () => page_('Sign-in email', emailPanel())),
        item('School and graduation', `${school}, ${p.grad_year}`, schoolPage),
        item('Contact info', contacts, contactPage),
        item('Download my data', 'A copy of what you have entered', guard(download))),
      list('Matching',
        item('Match me for', { date: 'Romance', friends: 'Friends', both: 'Romance and friends' }[lookingValue(p.modes)], toProfile),
        item('Match preferences', 'Gender, class years and age', toProfile),
        item('Quiz and deal breakers', 'Review or change your answers', () => { tab = 'quiz'; render(); })),
      list('Privacy and safety',
        item('Privacy', p.paused ? 'Profile paused' : 'Profile visible to eligible matches', privacyPage),
        item('Email notifications', 'Choose which updates you receive', notificationPage),
        item('Set aside and blocked', 'Restore or unblock people', guard(hiddenPage)),
        item('Safety tips', 'Before you meet', () => policyPage('safety'))),
      state.status.admin && list('Owner', item('Dashboard', 'Sign-ups, activity, reports and storage', guard(dashboardPage))),
      state.status.moderator && list('Moderation', item('Approve profiles', 'Check new photos before anyone sees them', guard(approvalPage)),
        item('Reports', 'Review reported profiles', () => moderationPage(true))),
      list('About',
        item('Community guidelines', 'What we expect from everyone', () => policyPage('guidelines')),
        item('Terms of use', '', () => policyPage('terms')),
        item('Privacy notice', 'What is stored and who sees it', () => policyPage('privacy')),
        item('Help', 'Contact and common questions', helpPage)),
      h('div', { class: 'list' },
        h('button', { type: 'button', class: 'item', onclick: signOut }, h('strong', {}, 'Sign out')),
        h('button', { type: 'button', class: 'item danger', onclick: guard(async () => {
          if (!await ask({ title: 'Delete your account?', text: 'This permanently removes your profile, photos, videos, answers and matches. It cannot be undone.', yes: 'Delete my account' })) return;
          await api.deleteAccount(); toast('Account deleted'); await refresh();
        }) }, h('strong', {}, 'Delete account'))),
      api.demo && h('button', { type: 'button', class: 'link', onclick: graduationCheck }, 'Demo only: preview the graduation check')));
  }

  function schoolPage() {
    page_('School and graduation', settingsForm('Your status', 'Save school details', async d => {
      const changes = readSchool(d); checkSchool({ ...state.profile, ...changes }); await saveSettings(changes); toast('School details saved');
    }, schoolFields(state.profile)));
  }
  function contactPage() {
    page_('Contact info', settingsForm('How matches reach you', 'Save contact details',
      async d => { await saveSettings(readContact(d)); toast('Contact details saved'); }, contactFields(state.profile)));
  }
  function privacyPage() {
    const p = state.profile;
    const toggle = (key, title, detail) => h('label', { class: 'item toggle' },
      h('span', {}, h('strong', {}, title), h('span', { class: 'mute block' }, detail)),
      h('input', { type: 'checkbox', role: 'switch', checked: !!p[key], onchange: async e => {
        const box = e.target; box.disabled = true;
        try { await saveSettings({ [key]: box.checked }); toast('Saved'); }
        catch (err) { box.checked = !box.checked; toast(err.message); }
        box.disabled = false;
      } }));
    page_('Privacy', h('div', { class: 'list' },
      toggle('paused', 'Pause my profile', 'Hides you from new matches. Existing mutual matches stay.'),
      toggle('show_major', 'Show my major', 'Off by default, because it can make you easier to identify.')),
      h('p', { class: 'mute' }, 'Your last name and email are never shown to other users. Contact info appears only when you are both interested.'));
  }
  async function notificationPage() {
    const prefs = await api.notificationSettings();
    const toggle = (key, title, detail) => h('label', { class: 'item toggle' },
      h('span', {}, h('strong', {}, title), h('span', { class: 'mute block' }, detail)),
      h('input', { type: 'checkbox', role: 'switch', checked: !!prefs[key], onchange: async e => {
        prefs[key] = e.target.checked;
        e.target.disabled = true;
        try {
          await api.saveNotificationSettings(prefs);
          toast('Email preference saved');
        } catch (err) {
          prefs[key] = !e.target.checked;
          e.target.checked = prefs[key];
          toast(err.message);
        }
        e.target.disabled = false;
      } }));
    page_('Email notifications', h('div', { class: 'stack' },
      h('p', { class: 'mute' }, `Messages are sent to ${state.email || 'your sign-in email'}. You can change these preferences at any time.`),
      h('div', { class: 'list' },
        toggle('mutual_matches', 'Mutual matches', 'Email each person when both of you choose to connect.'),
        toggle('profile_review', 'Profile review updates', 'Notify me when photos or media are approved or need changes.'),
        toggle('report_updates', 'Report updates', 'Notify me about moderator decisions on reports I submitted.'),
        toggle('weekly_summary', 'Weekly community summary', 'Send a short non-urgent summary once per week.')),
      api.demo
        ? h('p', { class: 'notice' }, 'Preview only: no email will be sent.')
        : h('p', { class: 'mute' }, 'Email delivery also depends on the SMTP provider and notification worker described in the launch guide.')));
  }
  async function hiddenPage() {
    const data = await api.hidden();
    const rows = (people, label, action, empty) => people.length
      ? h('div', { class: 'list' }, people.map(x => h('div', { class: 'item' },
          h('span', {}, h('strong', {}, x.name), x.mode && h('span', { class: 'mute block' }, x.mode === 'friends' ? 'Friend matches' : 'Romantic matches')),
          h('button', { type: 'button', class: 'ghost small', onclick: guard(async () => { await action(x.id); toast('Done'); await hiddenPage(); }) }, label))))
      : h('p', { class: 'panel mute' }, empty);
    page_('Set aside and blocked',
      h('h3', { class: 'group-title' }, 'Set aside'), rows(data.passed, 'Restore', id => api.restore(id), 'People you mark "Not for me" appear here.'),
      h('h3', { class: 'group-title' }, 'Blocked'), rows(data.blocked, 'Unblock', id => api.unblock(id), 'You have not blocked anyone.'));
  }
  const article = (title, sections) => page_(title, sections_(sections));
  const policyPage = key => article(...PAGES[key]);

  async function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(await api.exportData(), null, 2)], { type: 'application/json' }));
    const a = h('a', { href: url, download: 'bear-with-me-data.json' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('Your data was saved to your downloads');
  }

  async function approvalPage() {
    const rows = await api.modReviews();
    const decide = async (r, approve, reason) => { await api.review(r.id, approve, r.submitted_at, reason); toast(approve ? 'Approved' : 'Sent back'); await approvalPage(); };
    const card = r => h('article', { class: 'panel stack report' },
      h('h3', {}, `${r.name}, ${r.age}`),
      h('div', { class: 'strip' }, r.photos.filter(Boolean).map((src, i) => h('img', { src, alt: `Photo ${i + 1} waiting for approval` }))),
      [0, 1, 2].map(i => r.media['video' + i]).filter(Boolean).map(src => h('video', { class: 'clip', src, controls: true, preload: 'metadata' })),
      r.media.voice && h('audio', { src: r.media.voice, controls: true, preload: 'none' }),
      [r.bio, r.note, ...r.explanations].filter(Boolean).map(t => h('p', { class: 'text' }, t)),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'small', onclick: guard(() => decide(r, true)) }, 'Approve'),
        h('button', { type: 'button', class: 'ghost small', onclick: guard(async () => {
          const reason = h('textarea', { rows: 3, maxlength: 300, 'aria-label': 'What needs to change', placeholder: 'For example: the first photo does not show your face' });
          if (!await ask({ title: `Send ${r.name}'s profile back?`, text: 'They will see your note and can upload something else.', yes: 'Send back', body: reason })) return;
          await decide(r, false, reason.value);
        }) }, 'Send back')));
    page_('Approve profiles',
      h('p', { class: 'mute' }, 'Play every video and voice note before approving. To ban someone, send their profile back here and ask an owner to add their email to the banned list.'),
      rows.length ? h('div', { class: 'stack' }, rows.map(card)) : h('p', { class: 'panel mute' }, 'Nothing is waiting.'));
  }

  const size_ = b => b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`;
  const shortDay = d => new Date(d + 'T00:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' });
  const tiles = items => h('div', { class: 'tiles' }, items.map(([label, value, note]) =>
    h('div', { class: 'tile' }, h('span', { class: 'mute' }, label), h('strong', {}, value.toLocaleString()), note && h('span', { class: 'mute' }, note))));

  // One series per chart, so the title names it and no legend is needed.
  function barChart(title, daily, key) {
    const max = Math.max(1, ...daily.map(d => d[key]));
    const total = daily.reduce((n, d) => n + d[key], 0);
    const readout = h('p', { class: 'mute', role: 'status' });
    const detail = h('div', { class: 'chart-detail', hidden: true });
    const chart = h('div', { class: 'panel chart' });
    const tooltip = h('div', { class: 'chart-tooltip', role: 'tooltip', hidden: true });
    const latest = daily[daily.length - 1];
    let selected = latest;
    const say = d => {
      selected = d;
      readout.textContent = `${shortDay(d.day)}: ${d[key].toLocaleString()} ${title.toLowerCase()}`;
      detail.hidden = false;
      const index = daily.indexOf(d);
      const previous = index > 0 ? daily[index - 1][key] : null;
      const change = previous == null ? null : d[key] - previous;
      detail.replaceChildren(
        h('strong', {}, shortDay(d.day)),
        h('span', {}, `${d[key].toLocaleString()} ${title.toLowerCase()}`),
        h('span', { class: 'mute' }, change == null ? 'First day in this view' : `${change >= 0 ? '+' : ''}${change.toLocaleString()} from the previous day`),
        h('span', { class: 'mute' }, `${total ? Math.round(100 * d[key] / total) : 0}% of the period total`)
      );
    };
    const showTooltip = (d, el) => {
      tooltip.replaceChildren(
        h('strong', {}, shortDay(d.day)),
        h('span', {}, `${d[key].toLocaleString()} ${title.toLowerCase()}`)
      );
      const rect = el.getBoundingClientRect();
      tooltip.style.left = `${Math.max(6, Math.min(chart.clientWidth - 150, rect.left - chart.getBoundingClientRect().left - 64))}px`;
      tooltip.hidden = false;
    };
    say(latest);
    const bars = h('div', { class: 'bars', role: 'img',
      'aria-label': `${title}: ${total} over ${daily.length} days, highest ${max}. Click a bar for a detailed view.`,
      onpointerleave: () => { tooltip.hidden = true; } },
      daily.map(d => {
        const i = h('i'); i.style.height = `${Math.max(d[key] ? 4 : 1, 100 * d[key] / max)}%`;
        const bar = h('span', {
          'aria-label': `${shortDay(d.day)}: ${d[key]} ${title.toLowerCase()}`,
          tabindex: '0',
          onpointerenter: () => showTooltip(d, bar),
          onpointerleave: () => { tooltip.hidden = true; },
          onfocus: () => showTooltip(d, bar),
          onblur: () => { tooltip.hidden = true; },
          onclick: () => { say(d); chart.classList.add('chart-expanded'); bar.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); },
          onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); say(d); chart.classList.add('chart-expanded'); } }
        }, i);
        return bar;
      }));
    const expand = h('button', { type: 'button', class: 'chart-expand ghost small',
      onclick: () => chart.classList.toggle('chart-expanded') }, 'Zoom chart');
    chart.replaceChildren(
      h('div', { class: 'chart-heading' }, h('h3', {}, title), expand),
      readout,
      h('div', { class: 'plot' }, h('span', { class: 'peak mute' }, String(max)), tooltip, bars),
      detail,
      h('div', { class: 'axis mute' }, h('span', {}, shortDay(daily[0].day)), h('span', {}, shortDay(latest.day)))
    );
    say(selected);
    return chart;
  }

  function meter(label, used, limit) {
    const bar = h('i'); bar.style.width = `${Math.min(100, 100 * used / limit)}%`;
    const pct = Math.round(100 * used / limit);
    return h('div', {}, h('div', { class: 'calc-row' }, h('span', {}, label), h('strong', {}, `${size_(used)} of ${size_(limit)} (${pct}%)`)),
      h('div', { class: 'progress' }, bar), pct >= 80 && h('p', { class: 'warn' }, 'Nearly full. Upgrade your plan or remove files soon.'));
  }

  function downloadCsv(daily) {
    const keys = ['day', 'signups', 'deleted', 'active', 'matches', 'reports'];
    const url = URL.createObjectURL(new Blob([[keys.join(','), ...daily.map(d => keys.map(k => d[k]).join(','))].join('\n')], { type: 'text/csv' }));
    const a = h('a', { href: url, download: 'bear-with-me-daily.csv' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function dashboardPage() {
    let s = await api.stats(30);
    let period = 30;
    const row = (label, value, detail) => h('div', { class: 'metric-row' },
      h('span', { class: 'metric-name' }, label),
      h('span', { class: 'metric-value' }, String(value)),
      detail && h('span', { class: 'metric-detail' }, detail));
    const head = ['Day', 'New', 'Deleted', 'Active', 'Matches', 'Reports'];
    const total = (key, data) => data.reduce((n, d) => n + (Number(d[key]) || 0), 0);
    const trend = (key, data) => {
      if (data.length < 14) return null;
      const recent = total(key, data.slice(-7)), previous = total(key, data.slice(-14, -7));
      if (!previous) return recent ? 'New activity this period' : 'No change';
      const pct = Math.round((recent - previous) / previous * 100);
      return `${pct >= 0 ? '+' : ''}${pct}% vs prior 7 days`;
    };
    const kpi = (title, value, detail, tone = '') => h('article', { class: 'kpi ' + tone },
      h('span', { class: 'kpi-label' }, title),
      h('strong', {}, value.toLocaleString()),
      h('span', { class: 'kpi-detail' }, detail || ''));

    const content = () => {
      const daily = s.daily.slice(-period);
      const fileUsed = s.photo_bytes + s.media_bytes;
      const fileLimit = (cfg.fileLimitGB || 1) * 1e9;
      const dbLimit = (cfg.databaseLimitGB || 0.5) * 1e9;
      const filePct = Math.round(100 * fileUsed / fileLimit);
      const dbPct = Math.round(100 * s.database_bytes / dbLimit);
      const openReports = s.reports_open || 0;
      const health = openReports >= 10 ? 'Review queue needs attention' : openReports > 0 ? 'Moderation queue is open' : 'No open reports';
      const healthTone = openReports >= 10 ? 'danger' : openReports > 0 ? 'warning' : 'good';
      const tableRows = [...daily].reverse().map(d => h('tr', {},
        [shortDay(d.day), d.signups, d.deleted, d.active, d.matches, d.reports].map(v => h('td', {}, String(v)))));
      const table = h('table', {},
        h('thead', {}, h('tr', {}, head.map(t => h('th', {}, t)))),
        h('tbody', {}, tableRows));
      return h('div', { class: 'dashboard-page stack' },
        h('button', { type: 'button', class: 'link back', onclick: () => settingsTab() }, 'Back to settings'),
        h('div', { class: 'dashboard-heading' },
          h('div', {},
            h('p', { class: 'eyebrow' }, 'Owner tools'),
            h('h2', {}, 'Community overview'),
            h('p', { class: 'mute' }, `Central time · Updated ${new Date().toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`)),
          h('div', { class: 'dashboard-actions' },
            h('div', { class: 'period-switch', role: 'group', 'aria-label': 'Reporting period' },
              [[7,'7 days'],[30,'30 days'],[90,'90 days']].map(([n,label]) => h('button', { type: 'button', 'aria-pressed': String(period === n), onclick: guard(async () => {
                period = n;
                s = await api.stats(n);
                refreshContent();
              }) }, label))),
            h('button', { type: 'button', class: 'ghost small', onclick: guard(dashboardPage) }, 'Refresh'),
            h('button', { type: 'button', class: 'ghost small', onclick: () => downloadCsv(s.daily) }, 'Export CSV'))),
        api.demo && h('p', { class: 'demo-banner' }, 'Preview data only. Connect Supabase to display real operational metrics.'),
        h('section', { class: 'health-banner ' + healthTone },
          h('span', { class: 'health-dot', 'aria-hidden': 'true' }),
          h('div', {}, h('strong', {}, health), h('p', {}, openReports ? `${openReports} open report${openReports === 1 ? ' is' : 's are'} waiting for moderator review.` : 'The safety team has no open reports right now.')),
          openReports > 0 && h('button', { type: 'button', class: 'ghost small', onclick: () => moderationPage(true) }, 'Review reports')),
        h('section', { class: 'kpi-grid', 'aria-label': 'Key metrics' },
          kpi('Accounts active', s.accounts, `${s.active_today} active today`, 'violet'),
          kpi('New sign-ups', total('signups', daily), trend('signups', daily), 'rose'),
          kpi('Active people', s.active_30, trend('active', daily), 'blue'),
          kpi('Mutual matches', s.matches_ever, trend('matches', daily), 'green')),
        h('div', { class: 'charts' },
          barChart('Sign-ups', daily, 'signups'),
          barChart('Daily active people', daily, 'active')),
        h('div', { class: 'dashboard-grid' },
          h('section', { class: 'panel dashboard-panel' },
            h('div', { class: 'panel-heading' }, h('h3', {}, 'Community readiness'), h('span', { class: 'badge neutral' }, `${s.ready_date + s.ready_friends} profiles`)),
            row('Romance-ready', s.ready_date, '3 photos + 30 answers'),
            row('Friend-ready', s.ready_friends, '3 photos + 30 answers'),
            row('Paused profiles', s.paused, 'Hidden from introductions'),
            row('Hidden profiles', s.held, 'Moderator hold')),
          h('section', { class: 'panel dashboard-panel' },
            h('div', { class: 'panel-heading' }, h('h3', {}, 'Safety & moderation'), h('span', { class: 'badge ' + (openReports ? 'urgent' : 'neutral') }, `${openReports} open`)),
            row('Open reports', openReports, 'Awaiting action'),
            row('All reports', s.reports_total, 'Since launch'),
            row('Banned accounts', s.banned, 'Sign-in blocked'),
            ...Object.entries(s.reports_by_category || {}).map(([k,n]) => row(CATEGORY_NAMES[k] || k, n, 'Report category')))),
        h('div', { class: 'dashboard-grid' },
          h('section', { class: 'panel dashboard-panel' },
            h('div', { class: 'panel-heading' }, h('h3', {}, 'Storage'), h('span', { class: 'badge neutral' }, size_(fileUsed + s.database_bytes))),
            meter('Photos, videos and voice', fileUsed, fileLimit),
            meter('Database', s.database_bytes, dbLimit),
            h('p', { class: 'mute dashboard-note' }, `${s.files} files across ${s.profiles} profiles. File and database usage refresh on each dashboard load.`)),
          h('section', { class: 'panel dashboard-panel' },
            h('div', { class: 'panel-heading' }, h('h3', {}, 'Retention'), h('span', { class: 'badge neutral' }, '30-day view')),
            row('Deleted accounts', s.deleted_ever, 'Anonymous deletion records'),
            row('Ever signed up', s.signups_ever, 'All-time accounts'),
            row('Active today', s.active_today, 'Central time'),
            row('Active in 7 days', s.active_7, 'Rolling 7-day window'),
            row('Active in 30 days', s.active_30, 'Rolling 30-day window'))),
        h('details', { class: 'panel dashboard-table-panel', open: true },
          h('summary', {}, `Daily report · ${daily.length} days`),
          h('div', { class: 'tablewrap' }, table)));
    };
    let dashboardRoot;
    const refreshContent = () => { dashboardRoot.replaceChildren(content()); };
    dashboardRoot = h('div', { class: 'dashboard-root' });
    shell(true, false, dashboardRoot);
    refreshContent();
  }

  const CATEGORY_NAMES = { harassment: 'Harassment or threats', fake: 'Fake profile', inappropriate: 'Inappropriate content', underage: 'May be under 18', safety: 'Safety concern', other: 'Something else' };
  async function moderationPage(open) {
    const rows = await api.modQueue(open);
    const act = (r, action, label, text) => h('button', { type: 'button', class: action === 'ban' ? 'small' : 'ghost small', onclick: guard(async () => {
      if (text && !await ask({ title: `${label}: ${r.name}?`, text, yes: label })) return;
      await api.modAction(r.id, action); toast('Done'); await moderationPage(open);
    }) }, label);
    const card = r => h('article', { class: 'panel stack report' },
      h('div', { class: 'actions' }, h('h3', {}, r.name), h('span', { class: 'badge' + (r.urgent ? ' urgent' : '') }, CATEGORY_NAMES[r.category])),
      h('p', { class: 'mute' }, `Reported ${new Date(r.created_at).toLocaleDateString()}. ${r.reporters} ${r.reporters === 1 ? 'person has' : 'people have'} reported this account.${open ? '' : ` Outcome: ${r.status}.`}`),
      r.details && h('p', { class: 'quote text' }, r.details),
      h('div', { class: 'strip' }, r.photos.filter(Boolean).map((src, i) => h('img', { src, alt: `Reported photo ${i + 1}` }))),
      [0, 1, 2].map(i => r.media['video' + i]).filter(Boolean).map(src => h('video', { class: 'clip', src, controls: true, preload: 'none' })),
      r.media.voice && h('audio', { src: r.media.voice, controls: true, preload: 'none' }),
      [r.bio, r.note, ...r.explanations].filter(Boolean).map(t => h('p', { class: 'text' }, t)),
      h('div', { class: 'row' }, open
        ? [act(r, 'dismiss', 'Dismiss'), act(r, 'hold', 'Hide profile', 'They disappear from everyone until restored.'), act(r, 'ban', 'Ban', 'This removes their access and blocks signing up again.')]
        : (r.status === 'held' || r.status === 'banned') && act(r, 'restore', 'Restore', 'Their access and profile come back.')));
    page_('Reports',
      h('div', { class: 'modes' }, [[true, 'Open'], [false, 'Resolved']].map(([v, t]) =>
        h('button', { type: 'button', 'aria-pressed': String(v === open), onclick: guard(() => moderationPage(v)) }, t))),
      rows.length ? h('div', { class: 'stack' }, rows.map(card)) : h('p', { class: 'panel mute' }, open ? 'No open reports.' : 'Nothing resolved yet.'));
  }
  const helpPage = () => {
    const support = window.BWM_CONFIG?.supportEmail;
    article('Help', [
      ['Why do I have no matches?', `Matches need 3 photos and ${MIN_ANSWERS} answers in that quiz. Strict deal breakers, age or class preferences also narrow the list.`],
      ['How is the score worked out?', 'For each of you, we take the share of your preferences the other meets, weighted: a little counts 1, a lot 3, hugely 8. The score is the square root of the two multiplied together, minus 1 divided by the number of answers you share.'],
      ['Why did a match disappear?', `Lists are recalculated from current answers. Someone leaves if a score drops below ${BWM.MIN_SCORE}%, a deal breaker or preference no longer fits, or they pause or leave. Mutual matches stay until one of you withdraws.`],
      ['Contact us', support ? `Email ${support}.` : 'A contact address has not been added yet.']]);
  };

  // Shown when a student's graduation month has passed. They stay hidden from matching until they answer.
  function graduationCheck() {
    const box = h('div', { class: 'panel stack' });
    const p = state.profile;
    const dates = (title, status, done) => {
      const year = new Date().getFullYear();
      box.replaceChildren(h('form', { class: 'stack', onsubmit: guard(async e => {
        e.preventDefault();
        const d = new FormData(e.target);
        const changes = { status, grad_month: +d.get('grad_month'), grad_year: +d.get('grad_year') };
        checkSchool(changes); await saveSettings(changes); done();
      }) }, h('h2', {}, title),
        h('div', { class: 'grid2' }, field('grad_month', 'Month', select(MONTHS)),
          field('grad_year', 'Year', select(Array.from({ length: 8 }, (_, i) => [year + i, String(year + i)])))),
        h('div', { class: 'actions' }, h('button', { type: 'submit' }, 'Save'), h('button', { type: 'button', class: 'link', onclick: ask }, 'Back'))));
    };
    const toMatches = msg => () => { toast(msg); tab = unlocked() ? 'matches' : 'quiz'; render(); };
    const choice = (label, fn) => h('button', { type: 'button', class: 'ghost wide', onclick: fn }, label);
    const ask = () => box.replaceChildren(h('h2', {}, `Have you graduated, ${p.first_name}?`),
      h('p', { class: 'mute' }, 'Your graduation date has arrived. You are hidden from new matches until you answer.'),
      choice('Yes, I am an alum now', guard(async () => {
        const past = !BWM.gradOverdue(p);
        await saveSettings({ status: 'alumni', ...(past ? { grad_month: 5, grad_year: new Date().getFullYear() - 1 } : {}) });
        tab = 'settings'; settingsTab(); toast('You are now listed as an alum. Update your sign-in email below.');
      })),
      choice('Yes, and I am starting grad school at Baylor', () => dates('When will you finish grad school?', 'grad', toMatches('Updated to grad student'))),
      choice('Not yet', () => dates('When do you expect to graduate?', p.status === 'grad' ? 'grad' : 'undergrad', toMatches('Graduation date updated'))));
    ask();
    shell(false, true, box);
  }

  // Coming back to the app recalculates, so new people and changed answers show up.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && tab === 'matches' && root.querySelector('[data-list]')) guard(matches)();
  });
  window.addEventListener('beforeunload', e => { if ((dirty || saving || formDirty) && !api.demo) e.preventDefault(); });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // If the server cannot be reached at startup, say so and offer to try again.
  async function start() {
    try {
      if (cfg.supabaseUrl && !/^https:\/\/[^/]+\.supabase\.co(?:\/)?$/i.test(cfg.supabaseUrl) && !/^https:\/\/[^/]+$/i.test(cfg.supabaseUrl))
        throw new Error('Set supabaseUrl to the HTTPS URL shown by Supabase');
      if (cfg.supabaseKey) {
        try {
          if (cfg.supabaseKey.includes('.')) {
            const payload = JSON.parse(atob(cfg.supabaseKey.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
            if (payload.role === 'service_role') throw new Error('Never put the service-role key in this browser app');
          }
        } catch (e) {
          if (/service-role/i.test(e.message)) throw e;
        }
      }
      if (!api) { api = await BWM.connect(); api.onSignedOut(() => { if (state) { state = null; dirty = false; toast('You have been signed out'); signIn(); } }); }
      await refresh();
    } catch (e) {
      show(h('main', { class: 'wrap narrow' }, h('div', { class: 'panel stack failed' }, brand(), h('h2', {}, 'We could not load the app'),
        h('p', {}, friendly_(e)),
        h('button', { type: 'button', onclick: guard(start) }, 'Try again'),
        api && h('button', { type: 'button', class: 'link', onclick: guard(async () => { await api.signOut(); await start(); }) }, 'Sign out'))));
    }
  }
  await start();
})();
