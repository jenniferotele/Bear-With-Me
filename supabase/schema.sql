-- Bear With Me - fresh Supabase project schema
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  first_name text,
  birthdate date,
  gender text,
  seeking text[] not null default '{}',
  age_min integer not null default 18,
  age_max integer not null default 25,
  status text not null default 'undergrad',
  grad_month integer,
  grad_year integer,
  major text,
  show_major boolean not null default false,
  modes text[] not null default '{date}',
  friend_seeking text[] not null default '{}',
  friend_age_min integer not null default 18,
  friend_age_max integer not null default 30,
  seek_classes text[] not null default '{}',
  friend_classes text[] not null default '{}',
  bio text,
  note text,
  instagram text,
  snapchat text,
  phone text,
  paused boolean not null default false,
  terms_version text,
  review text not null default 'pending',
  review_reason text,
  review_submitted_at timestamptz,
  held boolean not null default false,
  banned boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.answers (
  user_id uuid references auth.users(id) on delete cascade,
  qid text not null,
  answer integer,
  acceptable integer[] not null default '{}',
  weight integer not null default 1,
  dealbreaker boolean not null default false,
  friend_dealbreaker boolean not null default false,
  note text,
  updated_at timestamptz not null default now(),
  constraint answers_user_qid unique (user_id, qid)
);

create table if not exists public.questions (
  id text primary key,
  option_count integer not null,
  shareable boolean not null default false,
  dating boolean not null default true,
  friendly boolean not null default false,
  category text
);

create table if not exists public.likes (
  liker uuid references auth.users(id) on delete cascade,
  target uuid references auth.users(id) on delete cascade,
  mode text check (mode in ('date','friends')),
  liked boolean not null default true,
  note text,
  updated_at timestamptz not null default now(),
  primary key (liker, target, mode)
);

create table if not exists public.passes (
  passer uuid references auth.users(id) on delete cascade,
  target uuid references auth.users(id) on delete cascade,
  mode text check (mode in ('date','friends')),
  primary key (passer, target, mode)
);

create table if not exists public.blocks (
  blocker uuid references auth.users(id) on delete cascade,
  blocked uuid references auth.users(id) on delete cascade,
  reason text,
  category text,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

create table if not exists public.reports (
  id bigint generated always as identity primary key,
  reporter uuid references auth.users(id) on delete cascade,
  reported uuid references auth.users(id) on delete cascade,
  category text,
  details text,
  status text not null default 'open',
  urgent boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.moderators (user_id uuid primary key references auth.users(id) on delete cascade);
create table if not exists public.admins (user_id uuid primary key references auth.users(id) on delete cascade);
create table if not exists public.banned_emails (email text primary key);

create table if not exists public.deleted_accounts (
  id bigint generated always as identity primary key,
  deleted_on date not null default (now() at time zone 'America/Chicago')::date
);

create table if not exists public.activity (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_seen date not null,
  seen_at timestamptz not null default now()
);

create table if not exists public.blocked_terms (
  term text primary key,
  active boolean not null default true
);

insert into public.blocked_terms(term) values
  ('buy'),('cash'),('onlyfans'),('telegram'),('whatsapp'),('discord'),('venmo'),('paypal')
on conflict(term) do nothing;

create table if not exists public.daily_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('likes','reports')),
  day date not null,
  count integer not null default 0,
  primary key (user_id, kind, day)
);

create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  mutual_matches boolean not null default true,
  profile_review boolean not null default true,
  report_updates boolean not null default true,
  weekly_summary boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.notification_outbox (
  id bigint generated always as identity primary key,
  recipient uuid references auth.users(id) on delete cascade,
  recipient_email text,
  category text not null,
  subject text not null,
  body text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts integer not null default 0,
  last_error text
);

alter table public.answers drop constraint if exists answers_pkey;
alter table public.answers drop constraint if exists answers_user_qid;
alter table public.answers add constraint answers_user_qid unique (user_id, qid);

alter table public.profiles enable row level security;
alter table public.answers enable row level security;
alter table public.questions enable row level security;
alter table public.likes enable row level security;
alter table public.passes enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.activity enable row level security;
alter table public.blocked_terms enable row level security;
alter table public.daily_limits enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_outbox enable row level security;

create policy "own profile" on public.profiles for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own answers" on public.answers for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "questions readable" on public.questions for select using (true);
create policy "own likes" on public.likes for all using (liker = auth.uid() or target = auth.uid()) with check (liker = auth.uid());
create policy "own passes" on public.passes for all using (passer = auth.uid()) with check (passer = auth.uid());
create policy "own blocks" on public.blocks for all using (blocker = auth.uid()) with check (blocker = auth.uid());
create policy "own reports" on public.reports for all using (reporter = auth.uid()) with check (reporter = auth.uid());
create policy "own activity" on public.activity for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own daily limits" on public.daily_limits for select using (user_id = auth.uid());
create policy "own notification preferences" on public.notification_preferences
  for all using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "own notification outbox" on public.notification_outbox
  for select using (recipient=auth.uid());

insert into storage.buckets (id, name, public) values ('photos','photos',false), ('media','media',false)
on conflict (id) do nothing;

create or replace function public.terms_version() returns text language sql stable as $$ select '2027-01'::text $$;

create or replace function public.is_moderator() returns boolean language sql security definer stable
set search_path = public, auth as $$ select exists (select 1 from public.moderators where user_id = auth.uid()) $$;
create or replace function public.is_admin() returns boolean language sql security definer stable
set search_path = public, auth as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

create or replace function public.me_status()
returns jsonb language plpgsql security definer set search_path = public, auth
as $$ declare p public.profiles%rowtype; begin
  select * into p from public.profiles where user_id = auth.uid();
  return jsonb_build_object(
    'terms', p.terms_version = public.terms_version(),
    'removed', coalesce(p.banned,false),
    'held', coalesce(p.held,false),
    'moderator', public.is_moderator(),
    'admin', public.is_admin(),
    'review', coalesce(p.review,'pending'),
    'review_reason', coalesce(p.review_reason,'')
  );
end $$;

create or replace function public.accept_terms(p_version text)
returns void language sql security definer set search_path = public
as $$ update public.profiles set terms_version = p_version, updated_at = now() where user_id = auth.uid(); $$;

create or replace function public.touch()
returns void language sql security definer set search_path = public
as $$ insert into public.activity(user_id,last_seen) values(auth.uid(),(now() at time zone 'America/Chicago')::date)
on conflict(user_id) do update set last_seen=excluded.last_seen,seen_at=now(); $$;

create or replace function public.notification_settings()
returns jsonb language sql security definer set search_path = public
as $$ select jsonb_build_object(
  'mutual_matches',coalesce((select mutual_matches from public.notification_preferences where user_id=auth.uid()),true),
  'profile_review',coalesce((select profile_review from public.notification_preferences where user_id=auth.uid()),true),
  'report_updates',coalesce((select report_updates from public.notification_preferences where user_id=auth.uid()),true),
  'weekly_summary',coalesce((select weekly_summary from public.notification_preferences where user_id=auth.uid()),false)
) $$;

create or replace function public.save_notification_settings(p jsonb)
returns void language sql security definer set search_path = public
as $$ insert into public.notification_preferences(user_id,mutual_matches,profile_review,report_updates,weekly_summary)
values(auth.uid(),coalesce((p->>'mutual_matches')::boolean,true),coalesce((p->>'profile_review')::boolean,true),
  coalesce((p->>'report_updates')::boolean,true),coalesce((p->>'weekly_summary')::boolean,false))
on conflict(user_id) do update set mutual_matches=excluded.mutual_matches,profile_review=excluded.profile_review,
  report_updates=excluded.report_updates,weekly_summary=excluded.weekly_summary,updated_at=now(); $$;

create or replace function public.save_profile(p jsonb)
returns void language plpgsql security definer set search_path = public
as $$ begin
  insert into public.profiles (
    user_id, first_name, birthdate, gender, seeking, age_min, age_max, status, grad_month, grad_year,
    major, show_major, modes, friend_seeking, friend_age_min, friend_age_max, seek_classes, friend_classes,
    bio, note, instagram, snapchat, phone, paused
  ) values (
    auth.uid(), p->>'first_name', nullif(p->>'birthdate','')::date, p->>'gender',
    coalesce(array(select jsonb_array_elements_text(coalesce(p->'seeking','[]'::jsonb))), '{}'),
    coalesce((p->>'age_min')::int,18), coalesce((p->>'age_max')::int,25), coalesce(p->>'status','undergrad'),
    nullif(p->>'grad_month','')::int, nullif(p->>'grad_year','')::int, p->>'major',
    coalesce((p->>'show_major')::boolean,false),
    coalesce(array(select jsonb_array_elements_text(coalesce(p->'modes','[\"date\"]'::jsonb))), '{date}'),
    coalesce(array(select jsonb_array_elements_text(coalesce(p->'friend_seeking','[]'::jsonb))), '{}'),
    coalesce((p->>'friend_age_min')::int,18), coalesce((p->>'friend_age_max')::int,30),
    coalesce(array(select jsonb_array_elements_text(coalesce(p->'seek_classes','[]'::jsonb))), '{}'),
    coalesce(array(select jsonb_array_elements_text(coalesce(p->'friend_classes','[]'::jsonb))), '{}'),
    p->>'bio', p->>'note', p->>'instagram', p->>'snapchat', p->>'phone', coalesce((p->>'paused')::boolean,false)
  )
  on conflict(user_id) do update set
    first_name=excluded.first_name,birthdate=excluded.birthdate,gender=excluded.gender,seeking=excluded.seeking,
    age_min=excluded.age_min,age_max=excluded.age_max,status=excluded.status,grad_month=excluded.grad_month,
    grad_year=excluded.grad_year,major=excluded.major,show_major=excluded.show_major,modes=excluded.modes,
    friend_seeking=excluded.friend_seeking,friend_age_min=excluded.friend_age_min,friend_age_max=excluded.friend_age_max,
    seek_classes=excluded.seek_classes,friend_classes=excluded.friend_classes,bio=excluded.bio,note=excluded.note,
    instagram=excluded.instagram,snapchat=excluded.snapchat,phone=excluded.phone,paused=excluded.paused,
    review='pending', review_submitted_at=now(), updated_at=now();
end $$;

create or replace function public.save_answers(a jsonb)
returns void language plpgsql security definer set search_path = public
as $$ declare k text; v jsonb; begin
  delete from public.answers where user_id=auth.uid();
  for k,v in select * from jsonb_each(a) loop
    insert into public.answers(user_id,qid,answer,acceptable,weight,dealbreaker,friend_dealbreaker,note)
    values(auth.uid(),k,(v->>'answer')::int,
      coalesce(array(select jsonb_array_elements_text(coalesce(v->'acceptable','[]'::jsonb)))::int[], '{}'),
      coalesce((v->>'weight')::int,1),coalesce((v->>'dealbreaker')::boolean,false),
      coalesce((v->>'friend_dealbreaker')::boolean,false),v->>'note');
  end loop;
end $$;

create or replace function public.set_like(target uuid, liked boolean, p_mode text)
returns void language plpgsql security definer set search_path = public
as $$ declare used integer; today date:= (now() at time zone 'America/Chicago')::date; begin
  if liked then
    select coalesce(count,0) into used from public.daily_limits
      where user_id=auth.uid() and kind='likes' and day=today;
    if used >= 30 then raise exception 'You have reached the daily limit of 30 interested taps'; end if;
  end if;
  insert into public.likes(liker,target,mode,liked) values(auth.uid(),target,p_mode,liked)
  on conflict(liker,target,mode) do update set liked=excluded.liked,updated_at=now();
  if liked then
    insert into public.daily_limits(user_id,kind,day,count) values(auth.uid(),'likes',today,used+1)
    on conflict(user_id,kind,day) do update set count=public.daily_limits.count+1;
  end if;
end $$;

create or replace function public.enqueue_mutual_match()
returns trigger language plpgsql security definer set search_path = public, auth
as $$ declare recipient uuid; other_name text; preference boolean := true; begin
  if new.liked is distinct from true then return new; end if;
  if not exists(select 1 from public.likes l
    where l.liker=new.target and l.target=new.liker and l.mode=new.mode and l.liked=true)
  then return new; end if;
  for recipient in select x from (values(new.liker),(new.target)) v(x) loop
    select coalesce(mutual_matches,true) into preference
      from public.notification_preferences where user_id=recipient;
    if preference and not exists(select 1 from public.notification_outbox o
      where o.recipient=recipient and o.category='mutual_match'
        and o.created_at >= now()-interval '1 day') then
      select first_name into other_name from public.profiles
        where user_id=(case when recipient=new.liker then new.target else new.liker end);
      insert into public.notification_outbox(recipient,recipient_email,category,subject,body)
      select recipient,u.email,'mutual_match','You have a new match on Bear With Me',
        format('You and %s are interested in each other on Bear With Me. Sign in to view your match.',coalesce(other_name,'someone'))
      from auth.users u where u.id=recipient;
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists enqueue_mutual_match on public.likes;
create trigger enqueue_mutual_match after insert or update on public.likes
  for each row execute function public.enqueue_mutual_match();

create or replace function public.set_note(target uuid, note text, p_mode text)
returns void language sql security definer set search_path = public
as $$ update public.likes set note=$2 where liker=auth.uid() and likes.target=$1 and mode=$3; $$;

create or replace function public.set_pass(target uuid, p_mode text)
returns void language sql security definer set search_path = public
as $$ insert into public.passes(passer,target,mode) values(auth.uid(),target,p_mode)
on conflict(passer,target,mode) do nothing; $$;

create or replace function public.restore_passes(target uuid default null)
returns void language sql security definer set search_path = public
as $$ begin
  if target is null then delete from public.passes where passer=auth.uid();
  else delete from public.passes where passer=auth.uid() and passes.target=restore_passes.target;
  end if;
end $$;

create or replace function public.block_user(target uuid, reason text, category text)
returns void language plpgsql security definer set search_path = public
as $$ declare used integer; today date:= (now() at time zone 'America/Chicago')::date; distinct_reporters integer; begin
  insert into public.blocks(blocker,blocked,reason,category) values(auth.uid(),target,reason,category)
  on conflict(blocker,blocked) do update set reason=excluded.reason,category=excluded.category;
  if category is not null then
    select coalesce(count,0) into used from public.daily_limits
      where user_id=auth.uid() and kind='reports' and day=today;
    if used >= 20 then raise exception 'You have reached the daily limit of 20 reports'; end if;
    insert into public.reports(reporter,reported,category,details) values(auth.uid(),target,category,reason);
    insert into public.daily_limits(user_id,kind,day,count) values(auth.uid(),'reports',today,used+1)
      on conflict(user_id,kind,day) do update set count=public.daily_limits.count+1;
    select count(distinct reporter) into distinct_reporters from public.reports
      where reported=target and status='open';
    if distinct_reporters >= 3 then
      update public.profiles set held=true where user_id=target;
    end if;
  end if;
  delete from public.likes where (liker=auth.uid() and likes.target=target) or (liker=target and likes.target=auth.uid());
end $$;

create or replace function public.unblock(target uuid) returns void language sql security definer set search_path = public
as $$ delete from public.blocks where blocker=auth.uid() and blocked=target; $$;

create or replace function public.hidden_people()
returns jsonb language plpgsql security definer set search_path = public
as $$ begin
  return jsonb_build_object(
    'passed',(select coalesce(jsonb_agg(jsonb_build_object('id',p.target,'mode',p.mode,'name',q.first_name)), '[]'::jsonb) from public.passes p join public.profiles q on q.user_id=p.target where p.passer=auth.uid()),
    'blocked',(select coalesce(jsonb_agg(jsonb_build_object('id',b.blocked,'name',q.first_name)), '[]'::jsonb) from public.blocks b join public.profiles q on q.user_id=b.blocked where b.blocker=auth.uid())
  );
end $$;

create or replace function public.export_my_data()
returns jsonb language sql security definer set search_path = public
as $$ select jsonb_build_object(
  'exported_at',now(),'email',(select email from auth.users where id=auth.uid()),
  'profile',(select to_jsonb(p) from public.profiles p where p.user_id=auth.uid()),
  'answers',(select coalesce(jsonb_object_agg(qid,jsonb_build_object('answer',answer,'acceptable',acceptable,'weight',weight,'dealbreaker',dealbreaker,'friend_dealbreaker',friend_dealbreaker,'note',note)),'{}'::jsonb) from public.answers where user_id=auth.uid())
) $$;

create or replace function public.review_required()
returns boolean language sql immutable as $$ select true $$;

create or replace function public.community_size(p_mode text)
returns integer language sql security definer set search_path = public
as $$ select count(*)::int from public.profiles p
  where p.user_id <> auth.uid()
    and coalesce(p.paused,false)=false
    and coalesce(p.held,false)=false
    and coalesce(p.banned,false)=false
    and p_mode=any(p.modes)
    and p.review <> 'rejected'
$$;

create or replace function public.get_matches(p_mode text)
returns jsonb language plpgsql security definer set search_path = public
as $$ declare me public.profiles%rowtype; min_answers integer:=30; result jsonb:='[]'::jsonb; begin
  select * into me from public.profiles where user_id=auth.uid();
  if me.paused or me.user_id is null or coalesce(me.review,'approved') <> 'approved' then return result; end if;
  if (select count(*) from storage.objects
      where bucket_id='photos' and (storage.foldername(name))[1]=auth.uid()::text) < 3 then return result; end if;
  if (select count(*) from public.answers where user_id=auth.uid()
      and ((p_mode='friends' and exists(select 1 from public.questions q where q.id=answers.qid and q.friendly))
           or (p_mode='date' and exists(select 1 from public.questions q where q.id=answers.qid and q.dating)))) < min_answers
  then return result; end if;

  with eligible as (
    select p.*
    from public.profiles p
    where p.user_id <> auth.uid()
      and p_mode=any(p.modes)
      and coalesce(p.paused,false)=false and coalesce(p.held,false)=false and coalesce(p.banned,false)=false
      and p.review='approved'
      and (select count(*) from storage.objects
           where bucket_id='photos' and (storage.foldername(name))[1]=p.user_id::text) >= 3
      and (select count(*) from public.answers a where a.user_id=p.user_id
           and ((p_mode='friends' and exists(select 1 from public.questions q where q.id=a.qid and q.friendly))
                or (p_mode='date' and exists(select 1 from public.questions q where q.id=a.qid and q.dating)))) >= min_answers
      and not exists(select 1 from public.blocks b
                     where (b.blocker=auth.uid() and b.blocked=p.user_id)
                        or (b.blocker=p.user_id and b.blocked=auth.uid()))
      and not exists(select 1 from public.passes s
                     where s.passer=auth.uid() and s.target=p.user_id and s.mode=p_mode)
  ),
  scores as (
    select p.*,
      (select count(*)::int from public.answers a join public.answers b on b.user_id=p.user_id and b.qid=a.qid
       where a.user_id=auth.uid()
         and exists(select 1 from public.questions q where q.id=a.qid and ((p_mode='friends' and q.friendly) or (p_mode='date' and q.dating)))) as shared,
      exists(select 1 from public.likes l where l.liker=auth.uid() and l.target=p.user_id and l.mode=p_mode and l.liked) as liked,
      exists(select 1 from public.likes l1 join public.likes l2 on l2.liker=l1.target and l2.target=l1.liker and l2.mode=l1.mode
             where l1.liker=auth.uid() and l1.target=p.user_id and l1.mode=p_mode and l1.liked and l2.liked) as mutual,
      (select case when sum(ma.weight)=0 then 0 else round(100.0*coalesce(sum(case when oa.answer=any(ma.acceptable) then ma.weight else 0 end),0)/sum(ma.weight)) end
       from public.answers ma join public.answers oa on oa.user_id=p.user_id and oa.qid=ma.qid
       join public.questions q on q.id=ma.qid
       where ma.user_id=auth.uid() and ((p_mode='friends' and q.friendly) or (p_mode='date' and q.dating)))::int as yours,
      (select case when sum(oa.weight)=0 then 0 else round(100.0*coalesce(sum(case when ma.answer=any(oa.acceptable) then oa.weight else 0 end),0)/sum(oa.weight)) end
       from public.answers ma join public.answers oa on oa.user_id=p.user_id and oa.qid=ma.qid
       join public.questions q on q.id=oa.qid
       where ma.user_id=auth.uid() and ((p_mode='friends' and q.friendly) or (p_mode='date' and q.dating)))::int as theirs
    from eligible p
  )
  select coalesce(jsonb_agg(row_to_json(x) order by x.mutual desc,x.liked desc,x.score desc), '[]'::jsonb)
  into result
  from (
    select s.user_id as id,s.first_name,
      extract(year from age(s.birthdate))::int as age,
      case s.status when 'undergrad' then
        case when s.grad_year >= extract(year from now())::int+3 then 'freshman'
             when s.grad_year = extract(year from now())::int+2 then 'sophomore'
             when s.grad_year = extract(year from now())::int+1 then 'junior'
             else 'senior' end
      else s.status end as class,
      case when s.show_major then s.major else null end as major,
      s.bio,s.note,
      coalesce(
        (select jsonb_agg(jsonb_build_object('qid',a.qid,'answer',a.answer,'note',a.note))
         from public.answers a join public.questions q on q.id=a.qid
         where a.user_id=s.user_id and a.note is not null and a.note <> ''
           and ((p_mode='friends' and q.friendly) or (p_mode='date' and q.dating))
           and q.shareable),
        '[]'::jsonb) as explanations,
      s.shared,
      s.liked,s.mutual,
      case when s.mutual then jsonb_build_object('instagram',s.instagram,'snapchat',s.snapchat,'phone',s.phone) else null end as contact,
      s.yours,s.theirs,
      case when s.shared>0
        then round(greatest(0.0,100.0*sqrt((greatest(s.yours,0)::numeric/100)*(greatest(s.theirs,0)::numeric/100))-100.0/s.shared)
        else 0 end::int as score,
      coalesce((select jsonb_agg(q.cat)
        from public.answers ma join public.questions q on q.id=ma.qid
        where ma.user_id=auth.uid()
          and ((p_mode='friends' and q.friendly) or (p_mode='date' and q.dating))
        limit 3),'[]'::jsonb) as strengths,
      '[]'::text[] as common
    from scores s
    where
      ((p_mode='friends'
        and s.gender=any(me.friend_seeking)
        and extract(year from age(s.birthdate)) >= me.friend_age_min
        and extract(year from age(s.birthdate)) <= me.friend_age_max
        and s.status=any(me.friend_classes))
       or
       (p_mode='date'
        and s.gender=any(me.seeking)
        and extract(year from age(s.birthdate)) >= me.age_min
        and extract(year from age(s.birthdate)) <= me.age_max
        and case s.status when 'undergrad' then
          case when s.grad_year >= extract(year from now())::int+3 then 'freshman'
               when s.grad_year = extract(year from now())::int+2 then 'sophomore'
               when s.grad_year = extract(year from now())::int+1 then 'junior'
               else 'senior' end
          else s.status end=any(me.seek_classes)))
      and not exists(select 1 from public.answers ma join public.answers oa
                     on oa.user_id=s.user_id and oa.qid=ma.qid
                     where ma.user_id=auth.uid()
                       and ((p_mode='friends' and ma.friend_dealbreaker) or (p_mode='date' and ma.dealbreaker))
                       and not (oa.answer=any(ma.acceptable)))
      and not exists(select 1 from public.answers oa join public.answers ma
                     on ma.user_id=auth.uid() and ma.qid=oa.qid
                     where oa.user_id=s.user_id
                       and ((p_mode='friends' and oa.friend_dealbreaker) or (p_mode='date' and oa.dealbreaker))
                       and not (ma.answer=any(oa.acceptable)))
      and ((p_mode='friends'
             and me.gender=any(s.friend_seeking)
             and extract(year from age(me.birthdate)) >= s.friend_age_min
             and extract(year from age(me.birthdate)) <= s.friend_age_max
             and me.status=any(s.friend_classes))
           or (p_mode='date'
             and me.gender=any(s.seeking)
             and extract(year from age(me.birthdate)) >= s.age_min
             and extract(year from age(me.birthdate)) <= s.age_max
             and me.status=any(s.seek_classes)))
      and (case when s.shared>0
               then round(greatest(0.0,100.0*sqrt((greatest(s.yours,0)::numeric/100)*(greatest(s.theirs,0)::numeric/100))-100.0/s.shared)
               else 0 end)>=60
    limit 12
  ) x;
  return result;
end $$;

create or replace function public.delete_account()
returns void language plpgsql security definer set search_path = public
as $$ begin
  insert into public.deleted_accounts default values;
  update public.profiles set banned=true,paused=true,held=true,bio=null,note=null,instagram=null,snapchat=null,phone=null,first_name='Deleted' where user_id=auth.uid();
  delete from public.answers where user_id=auth.uid();
  delete from public.likes where liker=auth.uid() or target=auth.uid();
  delete from public.passes where passer=auth.uid() or target=auth.uid();
  delete from public.blocks where blocker=auth.uid() or blocked=auth.uid();
  delete from public.activity where user_id=auth.uid();
end $$;

create or replace function public.mod_reviews()
returns jsonb language plpgsql security definer set search_path = public
as $$ begin
  if not public.is_moderator() then raise insufficient_privilege using message='Moderator access required'; end;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'id',p.user_id,'name',p.first_name,'age',extract(year from age(p.birthdate))::int,
    'bio',p.bio,'note',p.note,'submitted_at',p.review_submitted_at,'explanations','[]'::jsonb
  )) from public.profiles p where p.review='pending'), '[]'::jsonb);
end $$;

create or replace function public.mod_review(target uuid, approve boolean, seen timestamptz, reason text)
returns void language plpgsql security definer set search_path = public
as $$ begin
  if not public.is_moderator() then raise insufficient_privilege using message='Moderator access required'; end;
  update public.profiles set review=case when approve then 'approved' else 'rejected' end,
    review_reason=case when approve then null else reason end,
    review_submitted_at=case when approve then now() else seen end
    where user_id=target;
  if coalesce((select profile_review from public.notification_preferences where user_id=target),true) then
    insert into public.notification_outbox(recipient,recipient_email,category,subject,body)
    select target,u.email,'profile_review',
      case when approve then 'Your Bear With Me profile was approved' else 'Your Bear With Me profile needs changes' end,
      case when approve then 'Your photos and profile have been approved. You can now appear in eligible matches.'
           else format('A moderator needs changes to your profile. %s',coalesce(reason,'Open the app for details.')) end
    from auth.users u where u.id=target;
  end if;
end $$;

create or replace function public.mod_queue(p_open boolean)
returns jsonb language plpgsql security definer set search_path = public
as $$ begin
  if not public.is_moderator() then raise insufficient_privilege using message='Moderator access required'; end;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'id',r.id,'category',r.category,'details',r.details,'status',r.status,'urgent',r.urgent,
    'created_at',r.created_at,'reported_id',r.reported,
    'name',p.first_name,'bio',p.bio,'note',p.note,'explanations','[]'::jsonb,
    'reporters',(select count(distinct reporter) from public.reports r2 where r2.reported=r.reported)
  )) from public.reports r join public.profiles p on p.user_id=r.reported
    where (p_open and r.status='open') or (not p_open and r.status<> 'open')
  ), '[]'::jsonb);
end $$;

create or replace function public.mod_action(report bigint, action text)
returns void language plpgsql security definer set search_path = public
as $$ declare reported_id uuid; reporter_id uuid; begin
  if not public.is_moderator() then raise insufficient_privilege using message='Moderator access required'; end;
  select reported into reported_id from public.reports where id=report;
  update public.reports set status=case action when 'dismiss' then 'dismissed' when 'hold' then 'held'
    when 'ban' then 'banned' else 'dismissed' end where id=report;
  if action='hold' then update public.profiles set held=true where user_id=reported_id; end if;
  if action='ban' then
    update public.profiles set banned=true,held=true where user_id=reported_id;
    insert into public.banned_emails(select lower(email) from auth.users where id=reported_id) on conflict do nothing;
  end if;
  if action='restore' then update public.profiles set held=false,banned=false where user_id=reported_id; end if;
  if action='dismiss' then update public.profiles set held=false where user_id=reported_id; end if;
  for reporter_id in select distinct r.reporter from public.reports r where r.id=report loop
    if coalesce((select report_updates from public.notification_preferences where user_id=reporter_id),true) then
      insert into public.notification_outbox(recipient,recipient_email,category,subject,body)
      select reporter_id,u.email,'report_update','Update on your Bear With Me report',
        format('A moderator marked report #%s as %s.',report,action)
      from auth.users u where u.id=reporter_id;
    end if;
  end loop;
end $$;

create or replace function public.admin_stats(p_days integer)
returns jsonb language plpgsql security definer set search_path = public
as $$ begin
  if not public.is_admin() then raise insufficient_privilege using message='Owner access required'; end;
  return jsonb_build_object(
    'accounts',(select count(*) from public.profiles where not banned),
    'unverified',(select count(*) from auth.users where confirmed_at is null),
    'signups_ever',(select count(*) from auth.users),
    'deleted_ever',(select count(*) from public.deleted_accounts),
    'profiles',(select count(*) from public.profiles),
    'ready_date',(select count(*) from public.profiles p where 'date'=any(p.modes) and not paused
      and (select count(*) from public.answers a join public.questions q on q.id=a.qid where a.user_id=p.user_id and q.dating)>=30),
    'ready_friends',(select count(*) from public.profiles p where 'friends'=any(p.modes) and not paused
      and (select count(*) from public.answers a join public.questions q on q.id=a.qid where a.user_id=p.user_id and q.friendly)>=30),
    'paused',(select count(*) from public.profiles where paused),
    'active_today',(select count(*) from public.activity where last_seen=(now() at time zone 'America/Chicago')::date),
    'active_7',(select count(*) from public.activity where last_seen >= (now() at time zone 'America/Chicago')::date-7),
    'active_30',(select count(*) from public.activity where last_seen >= (now() at time zone 'America/Chicago')::date-30),
    'matches_ever',(select count(*)/2 from public.likes l1 join public.likes l2
      on l1.liker=l2.target and l1.target=l2.liker and l1.mode=l2.mode
      where l1.liked and l2.liked),
    'reports_total',(select count(*) from public.reports),'reports_open',(select count(*) from public.reports where status='open'),
    'reports_by_category',(select coalesce(jsonb_object_agg(category,n),'{}'::jsonb) from (select category,count(*) n from public.reports group by category) r),
    'held',(select count(*) from public.profiles where held),'banned',(select count(*) from public.profiles where banned),
    'photo_bytes',(select coalesce(sum(coalesce((metadata->>'size')::bigint,0)),0) from storage.objects where bucket_id='photos'),
    'media_bytes',(select coalesce(sum(coalesce((metadata->>'size')::bigint,0)),0) from storage.objects where bucket_id='media'),
    'files',(select count(*) from storage.objects where bucket_id in ('photos','media')),
    'database_bytes',(select pg_total_relation_size('public.profiles')+pg_total_relation_size('public.answers')+pg_total_relation_size('public.likes')+pg_total_relation_size('public.reports')),
    'daily',(select coalesce(jsonb_agg(jsonb_build_object(
      'day',to_char(d,'YYYY-MM-DD'),
      'signups',(select count(*) from auth.users u where (u.created_at at time zone 'America/Chicago')::date=d),
      'deleted',(select count(*) from public.deleted_accounts x where x.deleted_on=d),
      'matches',(select count(*)/2 from public.likes l1 join public.likes l2
        on l1.liker=l2.target and l1.target=l2.liker and l1.mode=l2.mode
        where l1.liked and l2.liked and (greatest(l1.updated_at,l2.updated_at) at time zone 'America/Chicago')::date=d),
      'active',
      (select count(*) from public.activity where last_seen=d),'reports',
      (select count(*) from public.reports where created_at::date=d)
    ) order by d),'[]'::jsonb)
      from generate_series((now() at time zone 'America/Chicago')::date-greatest(p_days,1)+1,(now() at time zone 'America/Chicago')::date,interval '1 day') g(d))
  );
end $$;

-- Private media; the app creates signed URLs for the owner and matching RPCs use those paths.
drop policy if exists "photos owner" on storage.objects;
create policy "photos owner" on storage.objects for all
  using (bucket_id='photos' and (storage.foldername(name))[1]=auth.uid()::text)
  with check (bucket_id='photos' and (storage.foldername(name))[1]=auth.uid()::text);

drop policy if exists "media owner" on storage.objects;
create policy "media owner" on storage.objects for all
  using (bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text)
  with check (bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text);

-- Runtime permissions for the browser app.
grant usage on schema public to anon, authenticated;
grant select on public.questions to anon, authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.answers to authenticated;
grant select, insert, update, delete on public.likes to authenticated;
grant select, insert, update, delete on public.passes to authenticated;
grant select, insert, update, delete on public.blocks to authenticated;
grant select, insert, update on public.reports to authenticated;
grant select, insert, update, delete on public.activity to authenticated;
grant select on public.daily_limits to authenticated;
grant select, insert, update, delete on public.notification_preferences to authenticated;
grant select on public.notification_outbox to authenticated;
grant execute on all functions in schema public to authenticated;

-- Match the app's privacy and age safeguards at the data boundary.
alter table public.profiles
  add constraint profiles_adult check (birthdate is null or birthdate <= (current_date - interval '18 years')::date),
  add constraint profiles_age_range check (age_min between 18 and 99 and age_max between 18 and 99 and age_max >= age_min),
  add constraint profiles_friend_age_range check (friend_age_min between 18 and 99 and friend_age_max between 18 and 99 and friend_age_max >= friend_age_min);

alter table public.answers
  add constraint answers_weight check (weight in (0,1,3,8)),
  add constraint answers_answer check (answer is null or answer >= 0);

create or replace function public.safe_profile_text()
returns trigger language plpgsql security definer set search_path = public
as $$ declare text_value text; blocked text; begin
  text_value := concat_ws(' ', coalesce(new.first_name,''), coalesce(new.major,''), coalesce(new.bio,''), coalesce(new.note,''), coalesce(new.instagram,''), coalesce(new.snapchat,''), coalesce(new.phone,''));
  if text_value ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|https?://|www\.' then
    raise exception 'Remove email addresses and links from your profile';
  end if;
  select term into blocked from public.blocked_terms
    where active and text_value ~* ('(^|[^a-z0-9])' || regexp_replace(term,'[^a-z0-9]','','g') || '([^a-z0-9]|$)')
    limit 1;
  if blocked is not null then raise exception 'Remove the unsupported term "%" from your profile', blocked; end if;
  return new;
end $$;
drop trigger if exists safe_profile_text on public.profiles;
create trigger safe_profile_text before insert or update on public.profiles
  for each row execute function public.safe_profile_text();

create or replace function public.safe_answer_text()
returns trigger language plpgsql security definer set search_path = public
as $$ begin
  if coalesce(new.note,'') ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|https?://|www\.' then
    raise exception 'Remove email addresses and links from your answer explanation';
  end if;
  return new;
end $$;
drop trigger if exists safe_answer_text on public.answers;
create trigger safe_answer_text before insert or update on public.answers
  for each row execute function public.safe_answer_text();
