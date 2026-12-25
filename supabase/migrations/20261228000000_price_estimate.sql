-- "What is my home worth?": a price range from homes listed on Brix4, or nothing when there are too few.
-- Needs 20261227000000 first. Apply before deploying the code that uses it.
--
-- Uses only homes anyone can already find on brix4.com. It looks at similar homes in the locality; with fewer than
-- five there, in the whole city; with fewer than five there too, it returns no row.
--   * To sell: middle half of prices per sq ft for that type, times the area.
--   * To rent: middle half of monthly rents for that type and BHK.

create function public.portal_price_estimate(
  p_kind text,
  p_city text,
  p_type text,
  p_locality text default null,
  p_bhk int default null,
  p_area numeric default null
)
returns table (scope text, homes bigint, low numeric, middle numeric, high numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with comparable as (
    select
      case when p_kind = 'sale' then p.price / nullif(p.area_sqft, 0) * p_area else p.price end as value,
      coalesce(lower(btrim(p.locality)) = lower(btrim(p_locality)), false) as near
    from public.properties p
    join public.organizations o on o.id = p.org_id
    where p.is_public and p.status = 'available'
      and coalesce(o.subscription_status, 'trial') not in ('suspended', 'cancelled')
      and p.listing_kind = p_kind
      and p.property_type = p_type
      and p.property_type in ('apartment', 'villa', 'independent_house', 'plot')
      and lower(btrim(p.city)) = lower(btrim(p_city))
      and p.price > 0
      and case when p_kind = 'sale' then p.area_sqft > 0 and p_area > 0
        else p_bhk is not null and case when p_bhk >= 4 then p.bedrooms >= 4 else p.bedrooms = p_bhk end end
  ),
  levels as (
    select 1 as rank, 'locality' as scope, value from comparable where near
    union all
    select 2, 'city', value from comparable
  )
  select l.scope, count(*),
    round(percentile_cont(0.25) within group (order by l.value)::numeric),
    round(percentile_cont(0.5) within group (order by l.value)::numeric),
    round(percentile_cont(0.75) within group (order by l.value)::numeric)
  from levels l
  group by l.rank, l.scope
  having count(*) >= 5
  order by l.rank
  limit 1;
$$;

revoke all on function public.portal_price_estimate(text, text, text, text, int, numeric) from public;
grant execute on function public.portal_price_estimate(text, text, text, text, int, numeric) to anon, authenticated;
