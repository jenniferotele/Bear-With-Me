/* Quiz bank. After editing, run `node build-seed.js` and re-run the generated seed in Supabase. */
const CATEGORIES = [
  ['faith', 'Faith and spirituality'],
  ['goals', 'Relationship goals'],
  ['values', 'Values and views'],
  ['life', 'Daily life and habits'],
  ['comm', 'Communication and conflict'],
  ['family', 'Family and future'],
  ['money', 'Money and ambition'],
  ['social', 'Social life'],
  ['fun', 'Fun stuff'],
];
const Q = (id, cat, text, ...options) => ({ id, cat, text, options });
const QUESTIONS = [
  Q('f1','faith','How would you describe your faith?','Christian, central to my life','Christian, still growing or exploring','Another faith','Spiritual, not religious','Not religious'),
  Q('f2','faith','How often do you attend church or religious services?','Weekly or more','A few times a month','Occasionally','Rarely or never'),
  Q('f3','faith','Should a partner share your beliefs?','Yes, it is essential','Preferably','It does not matter to me'),
  Q('f4','faith','Praying or doing devotionals together sounds...','Essential','Nice sometimes','Not for me'),
  Q('f5','faith','Physical intimacy before marriage?','Waiting until marriage','Some boundaries','Open with the right person','Prefer to discuss in person'),

  Q('g1','goals','What are you looking for right now?','Dating toward marriage','A serious relationship','Casual dating, see what happens','New friends first'),
  Q('g2','goals','When would you like to be married?','Within 2 years','In 3 to 5 years','Someday, no timeline','Not sure I want to'),
  Q('g3','goals','How much time together each week feels right?','Nearly every day','3 or 4 days','1 or 2 days'),
  Q('g4','goals','Long distance after graduation?','I would make it work','Only for a while','No'),
  Q('g5','goals','Public affection?','Love it','A little is fine','Keep it private'),
  Q('g6','goals','Who plans and pays for dates?','Whoever asks','Take turns','Split it','I prefer traditional roles'),

  Q('v1','values','Your politics lean...','Conservative','Moderate','Liberal','Not very political'),
  Q('v2','values','Dating someone with different politics?','No problem','Depends on the issue','Hard for me'),
  Q('v3','values','What matters most in a partner?','Kindness','Faith','Drive','Humor'),
  Q('v4','values','How do you give back?','Volunteer regularly','Now and then','Not much right now'),
  Q('v5','values','Honesty: a small white lie to spare feelings is...','Fine','Sometimes okay','Never okay'),

  Q('l1','life','Do you drink alcohol?','Never','Rarely','Socially (21+)','Often (21+)'),
  Q('l2','life','Do you smoke or vape?','No','Occasionally','Yes'),
  Q('l3','life','Cannabis or other recreational drugs?','Never','Occasionally','Regularly'),
  Q('l4','life','You are most alive...','Early morning','Afternoon','Late at night'),
  Q('l5','life','How often do you exercise?','Almost daily','A few times a week','Rarely'),
  Q('l6','life','Your room or apartment right now is...','Spotless','Lived-in but tidy','Creative chaos'),
  Q('l7','life','Pets?','Love them, want them','Like other people\'s','Not a pet person or allergic'),

  Q('c1','comm','When upset, you usually...','Talk it out right away','Cool off, then talk','Keep it to myself'),
  Q('c2','comm','How often should partners text during the day?','Constantly','A few check-ins','Mostly save it for in person'),
  Q('c3','comm','You feel most loved through...','Words','Quality time','Acts of service','Gifts','Physical touch'),
  Q('c4','comm','Close friendships with people your partner could be attracted to?','Totally fine','Fine with boundaries','Uncomfortable'),
  Q('c5','comm','After an argument you need...','Reassurance','Space','A plan to fix it','A laugh'),
  Q('c6','comm','Therapy or counseling is...','Healthy for anyone','Useful in a crisis','Not for me'),

  Q('h1','family','Do you want children?','Yes','Maybe','No'),
  Q('h2','family','How close are you with your family?','Very close','Fairly close','Independent'),
  Q('h3','family','Where do you picture living?','Big city','Suburbs','Small town or country','Wherever life leads'),
  Q('h4','family','Staying in Texas after school?','Definitely','Open to it','Planning to leave'),
  Q('h5','family','At home, responsibilities should be...','Split evenly','Based on strengths and schedules','Fairly traditional'),

  Q('m1','money','With money, you are a...','Saver','Balanced','Spender'),
  Q('m2','money','How ambitious is your career plan?','Very, it is a top priority','Balanced with life','Still figuring it out'),
  Q('m3','money','Debt makes you...','Very anxious','Cautious','Relaxed if there is a plan'),
  Q('m4','money','If a partner got a great job across the country...','I would move','We would weigh it together','My career comes first'),
  Q('m5','money','How hard do you study?','Library is my home','Steady','Deadline sprinter','Already graduated'),

  Q('s1','social','Ideal Friday night?','Big event or party','Small group hangout','One-on-one date','Recharging alone'),
  Q('s2','social','You are more...','Extroverted','In between','Introverted'),
  Q('s3','social','Greek life?','Involved and love it','Neutral','Not my scene'),
  Q('s4','social','Game day?','Never miss it','Go for the vibes','Skip it'),
  Q('s5','social','Should partners share friend groups?','Mostly','Some overlap','Keep them separate'),

  Q('u1','fun','Dream date?','Coffee and a long walk','Dinner somewhere nice','Outdoor adventure','Concert or show'),
  Q('u2','fun','Pick a trip.','Mountains','Beach','European cities','Road trip'),
  Q('u3','fun','Music you play most?','Country','Pop or hip-hop','Worship','Indie or rock','A bit of everything'),
  Q('u4','fun','Your humor is...','Dry','Goofy','Sarcastic','Wholesome'),
  Q('u5','fun','Free Saturday?','Lake or trail','Farmers market and brunch','Games or movies','Catch up on work'),
  Q('u6','fun','Food adventurousness?','I will try anything','Somewhat','I have my favorites'),
];
/* The friend quiz. It shares no questions with the dating quiz, so answers and deal breakers stay separate. */
const FRIEND_CATEGORIES = [
  ['fr_want', 'What you want'],
  ['fr_time', 'Hanging out'],
  ['fr_habits', 'Habits and lifestyle'],
  ['fr_trust', 'Trust and support'],
  ['fr_values', 'Faith and values'],
  ['fr_school', 'School and goals'],
  ['fr_fun', 'Just for fun'],
];
QUESTIONS.push(
  Q('p1','fr_want','What are you hoping to find?','A few close friends','A bigger group','Activity buddies','Study partners'),
  Q('p2','fr_want','How often would you like to hang out?','Several times a week','About weekly','Now and then'),
  Q('p6','fr_want','Are you looking for a roommate or study buddy?','Study buddy','Roommate','Just people to hang out with'),
  Q('p7','fr_want','A good friend is above all...','Loyal','Honest','Fun','A good listener'),
  Q('w5','fr_want','Should your friends all know each other?','Yes, one big group','Some overlap is nice','I like separate circles'),
  Q('w6','fr_want','Making friends, you are usually...','The one who reaches out','Happy either way','Waiting to be invited'),

  Q('p3','fr_time','Favorite way to spend time with friends?','Food or coffee','Sports or outdoors','Games or movies','Studying together','Church or service'),
  Q('p5','fr_time','Making plans, you are...','The planner','Happy to join','Spontaneous'),
  Q('t3','fr_time','Your ideal weekend with friends?','Big night out','Small get-together','A day trip','A quiet night in'),
  Q('t4','fr_time','Your social battery...','Never runs out','Needs a recharge now and then','Runs out quickly'),
  Q('t5','fr_time','Game days are for...','Being in the stands','A watch party','Doing something else'),
  Q('t6','fr_time','Group chats are...','Where I live','Fine in moderation','Muted'),
  Q('t7','fr_time','If someone cancels last minute, you are...','Totally fine','Fine with a heads-up','Annoyed'),

  Q('b1','fr_habits','Drinking when you hang out?','I do not drink','Sometimes (21+)','Often part of it (21+)'),
  Q('b2','fr_habits','Smoking or vaping around you?','Not okay','Outside is fine','I do not mind'),
  Q('b3','fr_habits','Your sleep schedule?','Early bird','Somewhere in between','Night owl'),
  Q('b4','fr_habits','In a shared space you are...','Very tidy','Reasonably tidy','Relaxed about mess'),
  Q('b5','fr_habits','Exercise with friends?','Yes, gym or running partner','Casual walks or games','Not my thing'),
  Q('b6','fr_habits','Guests at your place?','Open door','With notice','Rarely'),
  Q('b7','fr_habits','Splitting costs, you prefer...','Split evenly','Pay for what you had','Take turns treating'),

  Q('p4','fr_trust','When a friend is struggling, you...','Show up in person','Check in by text','Give space until asked'),
  Q('r2','fr_trust','If a friend upsets you, you...','Say so right away','Wait, then talk','Let it go'),
  Q('r3','fr_trust','You want friends who...','Tell you hard truths','Are gentle about it','Mostly cheer you on'),
  Q('r4','fr_trust','Keeping in touch over summer?','Calls and visits','Texts and memes','We pick up in August'),
  Q('r5','fr_trust','Talking about personal things?','I open up fast','Once I trust you','I keep it light'),
  Q('r6','fr_trust','Gossip is...','Never for me','Harmless sometimes','Part of the fun'),

  Q('e1','fr_values','Where are you with faith?','Christian','Another faith','Spiritual or exploring','Not religious'),
  Q('e2','fr_values','Faith in your friendships?','I want to share it','Nice but not needed','I would rather keep it separate'),
  Q('e3','fr_values','Friends with different politics?','No problem','Fine if we stay respectful','Hard for me'),
  Q('e4','fr_values','Volunteering together?','Sign me up','Occasionally','Probably not'),
  Q('e5','fr_values','Friends from very different backgrounds?','I actively want that','Happy either way','I feel closest to similar people'),
  Q('e6','fr_values','Church or worship with friends?','Weekly','Sometimes','Not for me'),

  Q('k1','fr_school','Studying, you prefer...','Silent library session','Coffee shop and chatting','Alone, then meet up'),
  Q('k2','fr_school','How much do grades drive your week?','A lot','A healthy amount','Not much'),
  Q('k3','fr_school','Campus involvement?','Clubs and leadership','Greek life','A team or club sport','Low key'),
  Q('k4','fr_school','Career talk with friends?','Love it','Sometimes','Please no'),
  Q('k5','fr_school','Staying near Waco on breaks?','Usually here','Depends','Usually gone'),
  Q('k6','fr_school','Trying a new club or event together?','Always','If a friend asks','Rarely'),

  Q('z1','fr_fun','Pick a friend trip.','Camping','Beach','A big city','Road trip'),
  Q('z2','fr_fun','Shared playlist?','Country','Pop or hip-hop','Worship','Indie or rock','A bit of everything'),
  Q('z3','fr_fun','Movie night pick?','Comedy','Horror','Romance','Action','Documentary'),
  Q('z4','fr_fun','Your humor is...','Dry','Goofy','Sarcastic','Wholesome'),
  Q('z5','fr_fun','Late night food run?','Every time','Sometimes','I will be asleep'),
  Q('z6','fr_fun','Competitive at game night?','Extremely','A little','Just here for snacks'),
  Q('z7','fr_fun','Food adventurousness?','I will try anything','Somewhat','I have favorites'),
);
const DATING_CATEGORIES = CATEGORIES.slice();
CATEGORIES.push(...FRIEND_CATEGORIES);
for (const q of QUESTIONS) { q.friendly = q.cat.startsWith('fr_'); q.dating = !q.friendly; }
const countsFor = (q, mode) => mode === 'friends' ? q.friendly : q.dating;
const answeredFor = (answers, mode) => QUESTIONS.filter(q => countsFor(q, mode) && answers[q.id]).length;
/* Only answers from these categories are ever shown to matches as "in common". */
const SHAREABLE = ['social', 'fun', 'fr_time', 'fr_fun'];
const MIN_ANSWERS = 30;
if (typeof module !== 'undefined') module.exports = { CATEGORIES, QUESTIONS, SHAREABLE, MIN_ANSWERS, countsFor, answeredFor, DATING_CATEGORIES, FRIEND_CATEGORIES };
