-- Test Users is removed. Strip any access still attached to old pilot accounts before the app
-- stops checking the flag. The columns stay because older database functions still read them.
update public.profiles
set plan = 'free', premium_until = null, same_credits_unlimited = false
where is_test_user is true and (plan = 'premium' or same_credits_unlimited is true);

update public.profiles set is_test_user = false where is_test_user is true;

create or replace function public.is_premium_now(_user_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select plan = 'premium' and (premium_until is null or premium_until > now())
    from public.profiles where id = _user_id), false)
$$;
