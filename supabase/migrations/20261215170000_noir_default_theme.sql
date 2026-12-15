-- Noir. becomes the free default theme; Ember. (the old default) is PremiumThing. only.
alter table public.profiles alter column theme set default 'noir';
-- Ember. was the default for everyone, so it cannot be told apart from a deliberate pick: reset it.
update public.profiles set theme = 'noir' where theme = 'ember';
