-- Raleigh restroom list cleanup, December 2026.
-- Safe to run more than once. Nothing is deleted: "hidden" rows can come back by
-- clearing hidden_at. Rows that already have ratings are never hidden.
-- Matches on name plus rough position, so it works on any copy of the database.

begin;

-- 1. Same place listed twice. Keep one, carry over what the other knew.
update thrones k set amenities = k.amenities || '{"genderNeutral": true}'::jsonb
  where k.name = 'Player''s Retreat' and round(k.lat::numeric, 4) = 35.7857;
update thrones set hidden_at = now()
  where hidden_at is null and name = 'Player''s Retreat' and round(lat::numeric, 4) = 35.7862
  and not exists (select 1 from ratings r where r.throne_id = thrones.id);
update thrones set hidden_at = now()
  where hidden_at is null and name = 'the third place'
  and not exists (select 1 from ratings r where r.throne_id = thrones.id);

-- 2. Gone, or pinned in the wrong place.
--    Cary Towne Center was torn down in 2022. Rite Aid closed every store in 2025.
--    The LGBT Center moved to 128 E Cabarrus St in December 2025, and all three
--    pins are old addresses. B.good was at North Hills, miles from its pin.
update thrones set hidden_at = now()
  where hidden_at is null and source is not null
  and name in ('Cary Town Center', 'Rite Aid Pharmacy', 'B.good North Hills',
    'LGBT Center of Raleigh', 'LGBT+ Center of Raleigh', 'The LGBT Center of Raleigh')
  and not exists (select 1 from ratings r where r.throne_id = thrones.id);

-- 3. Names people can recognize.
update thrones t set name = f.good, category = coalesce(f.cat::throne_category, t.category)
from (values
  ('120 E Martin St, Raleigh, NC 27601, USA', '120 E Martin St', null),
  ('2010 Clark Ave, Raleigh, NC 27605, USA', '2010 Clark Ave', null),
  ('1911 Building', '1911 Building (NC State)', null),
  ('Brooks Hall', 'Brooks Hall (NC State)', null),
  ('SAS Hall, NCSU', 'SAS Hall (NC State)', null),
  ('Talley Student Union', 'Talley Student Union (NC State)', null),
  ('NC State Student Health Services', 'Student Health Center (NC State)', null),
  ('DH Hill Library, NCSU', 'D.H. Hill Jr. Library (NC State)', 'library'),
  ('James B Hunt Jr. Centennial Campus Library', 'James B. Hunt Jr. Library (NC State)', 'library'),
  ('Bell dining hall (WPU)', 'Bell Dining Hall (William Peace University)', null),
  ('Brueggers Bagels', 'Bruegger''s Bagels', null),
  ('Café de los muertos', 'Café de los Muertos', 'cafe'),
  ('Chick-Fil-A', 'Chick-fil-A', 'restaurant'),
  ('Cup a Joe (Mission Valley)', 'Cup A Joe (Mission Valley)', 'cafe'),
  ('Gringo  A Go Go', 'Gringo A Go Go', 'restaurant'),
  ('HQ Raleigh NC', 'HQ Raleigh', null),
  ('Neptunes Parlour', 'Neptune''s Parlour', null),
  ('NC Museum of Natural Sciences - Nature Exploration Center (NEC)', 'Museum of Natural Sciences (Nature Exploration Center)', null),
  ('NC Museum of Natural Sciences'' Nature Research Center', 'Museum of Natural Sciences (Nature Research Center)', null),
  ('Trophy brewing and pizza', 'Trophy Brewing & Pizza', 'restaurant'),
  ('Virgils Tacos', 'Virgil''s Tacos', 'restaurant'),
  ('Walgreen''s', 'Walgreens', 'retail'),
  ('Raleigh Union Station', 'Raleigh Union Station', 'transit'),
  ('Walnut Creek Wetland Center', 'Walnut Creek Wetland Center', 'park'),
  ('Mordecai Historic Park', 'Mordecai Historic Park', 'park')
) as f(bad, good, cat)
where t.name = f.bad and t.source is not null;

-- 4. Four pins that only said "Public restroom", named for the park they stand in.
update thrones t set name = f.good, category = 'park'
from (values
  (35.7793, -78.6632, 'Pullen Park restroom'),
  (35.7934, -78.6481, 'Fletcher Park restroom'),
  (35.7706, -78.6549, 'Dix Park restroom (Big Field)'),
  (35.7669, -78.6543, 'Dix Park restroom (south side)')
) as f(lat, lng, good)
where t.name = 'Public restroom' and t.source is not null
  and abs(t.lat - f.lat) < 0.0005 and abs(t.lng - f.lng) < 0.0005;

commit;

select count(*) filter (where hidden_at is null) as showing,
       count(*) filter (where hidden_at is not null) as hidden,
       count(*) filter (where hidden_at is null and name = 'Public restroom') as unnamed
from thrones;
