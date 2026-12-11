-- Weekly share of emails in the top top_pct by similarity to a given email.
create or replace function item_freq(item_id bigint, top_pct float default 0.05)
returns table (week date, share float, n int, n_match int, threshold float)
language sql stable
set search_path = public, extensions
as $$
  with src as (select embedding, dataset_id from items where id = item_id),
  s as (
    select i.id, date_trunc('week', i.sent_at at time zone 'UTC')::date as wk,
           (-(i.embedding <#> src.embedding))::float8 as sim
    from items i, src
    where i.dataset_id = src.dataset_id and i.sent_at is not null
  ),
  th as (
    select percentile_cont(1 - top_pct) within group (order by s.sim) as t from s
  )
  select s.wk,
         (count(*) filter (where s.sim >= th.t))::float8 / count(*),
         count(*)::int,
         (count(*) filter (where s.sim >= th.t))::int,
         th.t::float8
  from s cross join th
  group by s.wk, th.t
  order by s.wk
$$;
grant execute on function item_freq(bigint, float) to anon, authenticated;
