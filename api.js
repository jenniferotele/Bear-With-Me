/* Two back ends with the same methods: Supabase (real) and an in-memory demo. */
(function () {
  const cfg = window.BWM_CONFIG || {};
  const isSchoolEmail = e => /^[^@\s]+@(alumni\.)?baylor\.edu$/i.test(e);
  const ageOf = d => { const b = new Date(d + 'T00:00:00'), n = new Date();
    let a = n.getFullYear() - b.getFullYear();
    if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
    return a; };

  const MIN_SCORE = 60;
  const TERMS_VERSION = '2027-02'; // keep in step with terms_version() in schema.sql
  const CLASSES = ['freshman', 'sophomore', 'junior', 'senior', 'grad', 'alumni'];
  // Same rules as the database: the school year rolls over on August 1.
  const schoolYear = (d = new Date()) => d.getFullYear() + (d.getMonth() >= 7 ? 1 : 0);
  const classOf = (p, today) => p.status !== 'undergrad' ? p.status
    : ['senior', 'junior', 'sophomore', 'freshman'][Math.max(0, Math.min(3, p.grad_year + (p.grad_month > 8 ? 1 : 0) - schoolYear(today)))];
  const gradOverdue = (p, today = new Date()) => p.status !== 'alumni' && today >= new Date(p.grad_year, p.grad_month, 1);
  const gradYearFor = yearsAfterThisOne => schoolYear() + yearsAfterThisOne;

  async function real() {
    if (!window.supabase) await new Promise((ok, fail) => document.head.append(Object.assign(document.createElement('script'),
      { src: 'vendor/supabase.js', onload: ok, onerror: () => fail(new Error('Could not load the app')) })));
    const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
    const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
    const uid = async () => (await sb.auth.getSession()).data.session?.user.id;
    const bucket = () => sb.storage.from('photos');
    const photoUrls = async id => {
      const { data } = await bucket().createSignedUrls([0, 1, 2].map(i => `${id}/${i}.jpg`), 3600);
      return [0, 1, 2].map(i => data?.[i]?.signedUrl || null);
    };
    const MEDIA = ['video0', 'video1', 'video2', 'voice'];
    const media = () => sb.storage.from('media');
    const mediaUrls = async id => {
      const { data } = await media().createSignedUrls(MEDIA.map(k => `${id}/${k}`), 3600);
      return Object.fromEntries(MEDIA.map((k, i) => [k, data?.[i]?.signedUrl || null]));
    };
    return {
      demo: false,
      sendCode: async email => must(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })),
      verify: async (email, token) => must(await sb.auth.verifyOtp({ email, token, type: 'email' })),
      signOut: async () => { await sb.auth.signOut(); },
      async load() {
        const id = await uid();
        if (!id) return null;
        const email = (await sb.auth.getSession()).data.session.user.email;
        const status = must(await sb.rpc('me_status'));
        if (!status.removed) await sb.rpc('touch'); // counts today's visit; a failure here is harmless
        if (status.removed) return { email, status, profile: null, answers: {}, photos: [null, null, null], media: {} };
        const profile = must(await sb.from('profiles').select('*').eq('user_id', id).maybeSingle());
        const rows = must(await sb.from('answers').select('*').eq('user_id', id));
        const answers = Object.fromEntries(rows.map(r => [r.qid,
          { answer: r.answer, acceptable: r.acceptable, weight: r.weight, dealbreaker: r.dealbreaker, friend_dealbreaker: r.friend_dealbreaker, note: r.note }]));
        return { email, status, profile, answers, photos: await photoUrls(id), media: await mediaUrls(id) };
      },
      saveProfile: async p => must(await sb.rpc('save_profile', { p })),
      saveAnswers: async a => must(await sb.rpc('save_answers', { a })),
      async savePhoto(slot, blob) {
        must(await bucket().upload(`${await uid()}/${slot}.jpg`, blob, { upsert: true, contentType: 'image/jpeg' }));
      },
      // Supabase may send one code to the new address and one to the current address.
      changeEmail: async email => must(await sb.auth.updateUser({ email })),
      confirmEmail: async (email, token) => must(await sb.auth.verifyOtp({ email, token, type: 'email_change' })),
      async saveMedia(key, blob) {
        must(await media().upload(`${await uid()}/${key}`, blob, { upsert: true, contentType: blob.type }));
      },
      removeMedia: async key => must(await media().remove([`${await uid()}/${key}`])),
      note: async (target, text, mode) => must(await sb.rpc('set_note', { target, note: text, p_mode: mode })),
      async matches(mode) {
        const list = must(await sb.rpc('get_matches', { p_mode: mode }));
        await Promise.all(list.map(async m => { m.photos = await photoUrls(m.id); m.media = await mediaUrls(m.id); }));
        return list;
      },
      like: async (target, liked, mode) => must(await sb.rpc('set_like', { target, liked, p_mode: mode })),
      block: async (target, reason, category) => must(await sb.rpc('block_user', { target, reason, category })),
      acceptTerms: async () => must(await sb.rpc('accept_terms', { p_version: TERMS_VERSION })),
      exportData: async () => must(await sb.rpc('export_my_data')),
      notificationSettings: async () => must(await sb.rpc('notification_settings')),
      saveNotificationSettings: async p => must(await sb.rpc('save_notification_settings', { p })),
      communitySize: async mode => must(await sb.rpc('community_size', { p_mode: mode })),
      async modQueue(open) {
        const rows = must(await sb.rpc('mod_queue', { p_open: open }));
        await Promise.all(rows.map(async r => { r.photos = await photoUrls(r.reported_id); r.media = await mediaUrls(r.reported_id); }));
        return rows;
      },
      async modReviews() {
        const rows = must(await sb.rpc('mod_reviews'));
        await Promise.all(rows.map(async r => { r.photos = await photoUrls(r.id); r.media = await mediaUrls(r.id); }));
        return rows;
      },
      review: async (target, approve, seen, reason) => must(await sb.rpc('mod_review', { target, approve, seen, reason })),
      status: async () => must(await sb.rpc('me_status')),
      stats: async (p_days = 30) => must(await sb.rpc('admin_stats', { p_days })),
      modAction: async (report, action) => must(await sb.rpc('mod_action', { report, action })),
      onSignedOut: fn => sb.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') setTimeout(fn, 0); }),
      pass: async (target, mode) => must(await sb.rpc('set_pass', { target, p_mode: mode })),
      restore: async target => must(await sb.rpc('restore_passes', { target: target || null })),
      hidden: async () => must(await sb.rpc('hidden_people')),
      unblock: async target => must(await sb.rpc('unblock', { target })),
      async deleteAccount() {
        const id = await uid();
        must(await bucket().remove([0, 1, 2].map(i => `${id}/${i}.jpg`)));
        must(await media().remove(MEDIA.map(k => `${id}/${k}`)));
        must(await sb.rpc('delete_account'));
        await sb.auth.signOut();
      },
    };
  }

  function demo() {
    const DEMO_KEY = 'bear-with-me-demo-state';
    let reports = null, waiting = null;
    let savedDemo = null;
    try { savedDemo = JSON.parse(localStorage.getItem(DEMO_KEY)); } catch { /* private mode or stale demo data */ }
    let me = savedDemo?.me || null;
    let signedIn = !!savedDemo?.signedIn;
    let notificationPrefs = savedDemo?.notificationPrefs || {
      mutual_matches: true, profile_review: true, report_updates: true, weekly_summary: false
    };
    const liked = new Set(), blocked = new Set(), passed = new Set(), notes = {};
    const persist = () => {
      try { localStorage.setItem(DEMO_KEY, JSON.stringify({ me, signedIn, liked: [...liked], blocked: [...blocked], passed: [...passed], notes, notificationPrefs })); }
      catch { /* the app remains usable if browser storage is unavailable */ }
    };
    if (savedDemo) {
      savedDemo.liked?.forEach(k => liked.add(k));
      savedDemo.blocked?.forEach(k => blocked.add(k));
      savedDemo.passed?.forEach(k => passed.add(k));
      Object.assign(notes, savedDemo.notes || {});
    }
    const fresh = () => ({ profile: null, answers: {}, photos: [null, null, null], media: {} });
    // Abstract scenes stand in for photos, so no demo "person" has a face.
    const art = (hue, i) => 'data:image/svg+xml,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop stop-color="hsl(${hue},60%,82%)"/><stop offset="1" stop-color="hsl(${hue + 45},55%,62%)"/></linearGradient></defs><rect width="400" height="500" fill="url(#g)"/><circle cx="${[290, 110, 200][i]}" cy="${[130, 150, 120][i]}" r="${[52, 40, 66][i]}" fill="#fff4e6" opacity=".85"/><path d="M0 ${360 - i * 25}Q110 ${270 + i * 30} 220 ${350 - i * 10}T400 ${320 + i * 15}V500H0Z" fill="hsl(${hue + 70},38%,45%)"/><path d="M0 430Q140 ${350 + i * 25} 260 420T400 400V500H0Z" fill="hsl(${hue + 90},40%,27%)"/><text x="200" y="478" font-size="17" text-anchor="middle" font-family="sans-serif" fill="#fff" opacity=".85">Demo photo</text></svg>`);
    const people = [['Avery','woman'],['Jordan','man'],['Riley','woman'],['Caleb','man'],['Sam','nonbinary'],['Grace','woman'],['Micah','man'],['Harper','woman'],['Luke','man'],['Quinn','nonbinary']]
      .map(([name, gender], n) => {
        let s = n * 7919 + 17;
        const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
        const answers = Object.fromEntries(QUESTIONS.map(q => {
          const a = Math.floor(rnd() * rnd() * q.options.length);
          return [q.id, { answer: a, acceptable: [...new Set([a, 0])], weight: [1, 3, 3, 8][Math.floor(rnd() * 4)] }];
        }));
        return { id: 'demo' + n, first_name: name, gender, age: 19 + (n % 6), class: ['sophomore','junior','senior','junior','senior','sophomore','grad','freshman','alumni','senior'][n],
          major: ['Biology','Business','Nursing','Film','Engineering'][n % 5], bio: 'Made-up demo profile.', note: 'Sample text: I am happiest outdoors and always up for trying a new coffee spot.',
          explanations: [['u1', 'Sample explanation: it is easy to really talk that way.'], ['s1', 'Sample explanation: I like knowing everyone at the table.']]
            .map(([qid, note]) => ({ qid, note, answer: answers[qid].answer })),
          contact: { instagram: 'demo_' + name.toLowerCase() }, answers, photos: [0, 1, 2].map(i => art((n * 47 + 190) % 360, i)) };
      });
    const sat = (mine, theirs) => {
      let got = 0, all = 0;
      for (const [q, x] of Object.entries(mine)) {
        const y = theirs[q]; if (!y) continue;
        all += x.weight; if (x.acceptable.includes(y.answer)) got += x.weight;
      }
      return all ? got / all : 0.5;
    };
    // Same formula as the database: sqrt(yours * theirs) - 1/shared.
    const math = (mine, other) => {
      const theirs = Object.fromEntries(Object.entries(other).filter(([id]) => id in mine));
      const shared = Object.keys(theirs).length, y = sat(mine, theirs), t = sat(theirs, mine);
      return { yours: Math.round(100 * y), theirs: Math.round(100 * t), shared,
        score: shared ? Math.round(100 * Math.max(0, Math.sqrt(y * t) - 1 / shared)) : 0 };
    };
    return {
      demo: true,
      // Demo only: skip setup so the matches screen can be previewed right away.
      async sample() {
        signedIn = true;
        me = { email: 'demo_student1@baylor.edu', status: { terms: true, removed: false, held: false, moderator: true, admin: true, review: 'approved', review_reason: '' }, profile: { first_name: 'Taylor', birthdate: '2004-03-10', gender: 'woman', seeking: ['man', 'woman', 'nonbinary'],
            age_min: 18, age_max: 26, status: 'undergrad', grad_month: 5, grad_year: gradYearFor(1), seek_classes: [...CLASSES],
            major: 'Communications', show_major: false, modes: ['date', 'friends'], friend_seeking: ['man', 'woman', 'nonbinary'],
            friend_classes: [...CLASSES], friend_age_min: 18, friend_age_max: 30, bio: '', note: '', instagram: 'demo_taylor', snapchat: '', phone: '', paused: false },
          answers: Object.fromEntries(QUESTIONS.map(q => [q.id, { answer: 0, acceptable: [0, 1], weight: 3, dealbreaker: false, friend_dealbreaker: false }])),
          photos: [0, 1, 2].map(i => art(330, i)), media: {} };
        persist();
      },
      sendCode: async () => {},
      async acceptTerms() { me.status.terms = true; persist(); },
      exportData: async () => ({ exported_at: new Date().toISOString(), email: me.email, profile: me.profile, answers: me.answers, note: 'Demo data' }),
      notificationSettings: async () => structuredClone(notificationPrefs),
      saveNotificationSettings: async p => { notificationPrefs = { ...notificationPrefs, ...p }; persist(); },
      communitySize: async () => null,
      onSignedOut() {},
      async modReviews() {
        waiting ||= [people[2], people[4]].map(o => ({ id: o.id, name: o.first_name, age: o.age, bio: o.bio, note: o.note, explanations: [], photos: o.photos, media: {}, submitted_at: new Date().toISOString() }));
        return waiting;
      },
      async review(id) { waiting = waiting.filter(x => x.id !== id); },
      status: async () => me.status,
      // Made-up numbers so the dashboard can be previewed.
      async stats(p_days = 30) {
        const days = Math.max(7, Math.min(90, p_days));
        const daily = Array.from({ length: days }, (_, i) => {
          const d = new Date(); d.setDate(d.getDate() - (days - 1) + i);
          return { day: d.toLocaleDateString('en-CA'), signups: 3 + (i * 7) % 11, deleted: i % 9 === 4 ? 1 : 0, matches: (i * 5) % 7, active: 40 + i * 3 + (i * 13) % 17, reports: i % 12 === 6 ? 1 : 0 };
        });
        return { accounts: 212, unverified: 9, signups_ever: 221, deleted_ever: 9, profiles: 198, ready_date: 131, ready_friends: 104, paused: 6,
          active_today: 118, active_7: 164, active_30: 201, matches_ever: 87, reports_total: 3, reports_open: 1, reports_by_category: { inappropriate: 2, fake: 1 },
          held: 0, banned: 1, photo_bytes: 92e6, media_bytes: 310e6, files: 702, database_bytes: 41e6, daily };
      },
      // A made-up report, so the moderation screen can be previewed.
      async modQueue(open) {
        reports ||= [{ id: 1, category: 'inappropriate', details: 'Sample report: the profile text is rude.', status: 'open', urgent: false, created_at: new Date().toISOString(),
          reported_id: people[1].id, name: people[1].first_name, bio: people[1].bio, note: people[1].note, explanations: [], reporters: 1, photos: people[1].photos, media: {} }];
        return reports.filter(r => (r.status === 'open') === open);
      },
      async modAction(id, action) { reports.find(r => r.id === id).status = { dismiss: 'dismissed', hold: 'held', ban: 'banned', restore: 'dismissed' }[action]; },
      async verify(email, token) { if (!/^\d{6}$/.test(token)) throw new Error('Demo mode: type any 6 digits'); signedIn = true; me = me || { ...fresh(), status: { terms: false, removed: false, held: false, moderator: false, review: 'approved' } }; me.email = email; persist(); },
      async changeEmail(email) { this.pending = email; },
      async confirmEmail(email, token) { if (!/^\d{6}$/.test(token)) throw new Error('Demo mode: type any 6 digits'); me.email = this.pending; persist(); },
      signOut: async () => { signedIn = false; persist(); },
      load: async () => signedIn ? structuredClone(me) : null,
      async saveProfile(p) { if (ageOf(p.birthdate) < 18) throw new Error('You must be 18 or older'); me.profile = p; persist(); },
      saveAnswers: async a => { me.answers = structuredClone(a); persist(); },
      async savePhoto(slot, blob) {
        me.photos[slot] = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(blob); });
        persist();
      },
      async saveMedia(key, blob) {
        me.media[key] = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(blob); });
        persist();
      },
      async removeMedia(key) { delete me.media[key]; persist(); },
      async note(id, text, mode) { notes[mode + id] = text.trim(); persist(); },
      async matches(mode) {
        const p = me.profile, friends = mode === 'friends';
        // Only the questions that count for this mode.
        const a = Object.fromEntries(Object.entries(me.answers).filter(([id]) => QUESTIONS.some(q => q.id === id && countsFor(q, mode))));
        if (!p || p.paused || !p.modes.includes(mode) || me.photos.filter(Boolean).length < 3 || Object.keys(a).length < MIN_ANSWERS) return [];
        const want = friends ? { genders: p.friend_seeking, classes: p.friend_classes, min: p.friend_age_min, max: p.friend_age_max }
          : { genders: p.seeking, classes: p.seek_classes, min: p.age_min, max: p.age_max };
        const breaker = friends ? 'friend_dealbreaker' : 'dealbreaker';
        const myAge = ageOf(p.birthdate);
        if (gradOverdue(p)) return [];
        return people.filter(o => !blocked.has(o.id) && (!passed.has(mode + o.id) || liked.has(mode + o.id)) && want.genders.includes(o.gender) && want.classes.includes(o.class)
            && o.age >= want.min && o.age <= want.max && Math.abs(o.age - myAge) <= 15
            && Object.entries(a).every(([q, x]) => !x[breaker] || x.acceptable.includes(o.answers[q]?.answer)))
          .map(o => {
            const key = mode + o.id, mutual = liked.has(key) && Number(o.id.slice(4)) % 2 === 0;
            const fits = {};
            for (const q of QUESTIONS) {
              const x = a[q.id], y = o.answers[q.id];
              if (x && y && countsFor(q, mode)) (fits[q.cat] ||= []).push((x.acceptable.includes(y.answer) + y.acceptable.includes(x.answer)) / 2);
            }
            const strengths = Object.entries(fits).filter(([, v]) => v.length >= 3).map(([c, v]) => [c, v.reduce((n, f) => n + f, 0) / v.length])
              .filter(([, f]) => f >= 0.7).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([c]) => c);
            return { strengths, id: o.id, first_name: o.first_name, age: o.age, class: o.class, major: o.major, bio: o.bio,
              note: o.note, explanations: o.explanations.filter(x => countsFor(QUESTIONS.find(q => q.id === x.qid), mode)), media: {}, my_note: liked.has(key) ? notes[key] || '' : '',
              their_note: mutual ? (friends ? 'Sample note: we should get a study group going!' : 'Sample note: so glad we matched. Coffee this week?') : null,
              photos: o.photos, liked: liked.has(key), mutual, contact: mutual ? o.contact : null,
              ...math(a, o.answers),
              common: QUESTIONS.filter(q => SHAREABLE.includes(q.cat) && countsFor(q, mode) && a[q.id]?.answer === o.answers[q.id].answer).slice(0, 4).map(q => q.id) };
          }).filter(x => x.mutual || x.score >= MIN_SCORE).sort((x, y) => y.mutual - x.mutual || y.liked - x.liked || y.score - x.score).slice(0, 12);
      },
      like: async (id, on, mode) => { on ? liked.add(mode + id) : liked.delete(mode + id); persist(); },
      block: async id => { blocked.add(id); liked.delete('date' + id); liked.delete('friends' + id); persist(); },
      async pass(id, mode) { liked.delete(mode + id); passed.add(mode + id); persist(); },
      async restore(id) { if (!id) passed.clear(); else { passed.delete('date' + id); passed.delete('friends' + id); } persist(); },
      async hidden() {
        const name = id => people.find(o => o.id === id)?.first_name;
        return { blocked: [...blocked].map(id => ({ id, name: name(id) })),
          passed: [...passed].map(k => { const mode = k.startsWith('date') ? 'date' : 'friends', id = k.slice(mode.length); return { id, mode, name: name(id) }; })
            .filter(x => !blocked.has(x.id)) };
      },
      async unblock(id) { blocked.delete(id); persist(); },
      deleteAccount: async () => { me = null; signedIn = false; liked.clear(); blocked.clear(); passed.clear(); Object.keys(notes).forEach(k => delete notes[k]); persist(); },
    };
  }

  window.BWM = { MIN_SCORE, TERMS_VERSION, isSchoolEmail, ageOf, classOf, gradOverdue, CLASSES, connect: async () => (cfg.supabaseUrl && cfg.supabaseKey) ? real() : demo() };
})();
