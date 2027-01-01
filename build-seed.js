const { QUESTIONS, SHAREABLE } = require('./questions.js');
const rows = QUESTIONS.map(q => `('${q.id}',${q.options.length},${SHAREABLE.includes(q.cat)},${q.dating},${q.friendly},'${q.cat}')`);
require('fs').writeFileSync(__dirname + '/supabase/seed_questions.sql',
  'insert into public.questions (id, option_count, shareable, dating, friendly, category) values\n' + rows.join(',\n') +
  '\non conflict (id) do update set option_count = excluded.option_count, shareable = excluded.shareable, dating = excluded.dating, friendly = excluded.friendly, category = excluded.category;\n');
