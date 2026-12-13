-- Deco House Initial Seed Data
-- Run after 001_initial_schema.sql in Supabase SQL Editor

-- 1. Store Settings
insert into public.store_settings (id, store_name, phone, whatsapp_number, instagram_url, support_email)
values (1, 'Deco House', '0660131093', '+213660131093', 'https://www.instagram.com/deco_house_16/', 'yt742628@gmail.com')
on conflict (id) do nothing;

-- 2. Categories
insert into public.categories (slug, name_ar, name_fr, description_ar, description_fr, image_url, sort_order, is_active) values
  ('gold-serving-trays', 'صواني التقديم والديكور الذهبية', 'Plateaux dorés de service et déco', 'صواني مرآة ذهبية أنيقة لتقديم الضيافة وتزيين الطاولات.', 'Plateaux miroir dorés élégants pour le service et la décoration de table.', '/assets/aistudio/01-gold-decorative-tray_4d638210.jpg', 1, true),
  ('multi-tier-display-stands', 'حوامل العرض متعددة الطبقات', 'Présentoirs à étages', 'حوامل عرض ذهبية متعددة الطبقات للعطور، الحلويات والمناسبات.', 'Présentoirs dorés multi-niveaux pour parfums, pâtisseries et réceptions.', '/assets/aistudio/02-two-tier-gold-stand_0d2c4038.jpg', 2, true),
  ('jewelry-organizers', 'علب المجوهرات والإكسسوارات', 'Boîtes à bijoux et accessoires', 'علب مخملية ومنظمات أنيقة لحفظ المجوهرات والإكسسوارات.', 'Coffrets en velours et organiseurs raffinés pour vos bijoux.', '/assets/aistudio/03-pink-jewelry-box_79c549cb.jpg', 3, true),
  ('vanity-mirrors', 'مرايا الزينة', 'Miroirs de table et beauté', 'مرايا طاولة دائرية بإطار ذهبي تضيف لمسة فاخرة لطاولة التزيين.', 'Miroirs de table rotatifs à cadre doré pour coiffeuse et intérieur.', '/assets/aistudio/04-gold-tabletop-mirror_ee7f6f9d.jpg', 4, true),
  ('candle-holders', 'حوامل الشموع', 'Bougeoirs et photophores', 'حوامل شموع معدنية ذهبية لإضاءة دافئة وأجواء راقية.', 'Bougeoirs dorés élancés pour une ambiance chaleureuse et raffinée.', '/assets/aistudio/05-gold-candle-holders_61d04a2b.jpg', 5, true),
  ('vases-artificial-flowers', 'المزهريات والورود الاصطناعية', 'Vases et fleurs artificielles', 'مزهريات سيراميك مع تنسيقات ورود ناعمة تمنح منزلك حيوية دائمة.', 'Vases en céramique et compositions florales artificielles durables.', '/assets/aistudio/06-ceramic-vase-flowers_d5e6a7bc.jpg', 6, true)
on conflict (slug) do nothing;

-- 3. Six Demo Products (clearly marked is_demo_price = true)
insert into public.products (category_id, slug, name_ar, name_fr, description_ar, description_fr, price, is_demo_price, stock_quantity, image_url, is_published, is_featured)
select c.id, v.slug, v.name_ar, v.name_fr, v.description_ar, v.description_fr, v.price, true, v.stock_quantity, v.image_url, true, v.is_featured
from (values
  ('gold-serving-trays', 'gold-decorative-mirror-tray', 'صينية ديكور وتقديم ذهبية بقاعدة مرآة', 'Plateau décoratif doré à fond miroir', 'صينية دائرية بإطار معدني ذهبي مزخرف بحلقات متداخلة وقاعدة مرآة عاكسة مع أرجل كروية ثابتة، مثالية لتقديم الضيافة أو تنسيق العطور والشموع على طاولة الصالون.', 'Plateau rond en métal doré ajouré à motif d’anneaux avec base miroir et pieds sphériques stables. Idéal pour le service ou la mise en valeur de bougies et parfums.', 3200, 12, '/assets/aistudio/01-gold-decorative-tray_4d638210.jpg', true),
  ('multi-tier-display-stands', 'two-tier-gold-display-stand', 'حامل عرض ذهبي بطبقتين مع مقبض علوي', 'Présentoir doré à deux étages avec anneau', 'حامل عرض فاخر بطبقتين بقاعدة مرآة وإطار ذهبي مزخرف، مزود بمقبض دائري علوي لسهولة الحمل والتنقل. مناسب لتنظيم العطور ومستحضرات التجميل أو ضيافة الحلويات.', 'Présentoir élégant à deux niveaux en métal doré et plateaux miroir, doté d’un anneau de transport supérieur. Parfait pour les parfums, cosmétiques ou douceurs.', 4500, 8, '/assets/aistudio/02-two-tier-gold-stand_0d2c4038.jpg', true),
  ('jewelry-organizers', 'velvet-pink-jewelry-box-mirror', 'علبة مجوهرات مخملية وردية بمرآة داخلية', 'Boîte à bijoux en velours rose avec miroir', 'علبة مجوهرات أنيقة مكسوة بالمخمل الوردي الناعم مع قفل ذهبي ومرآة داخلية، مقسمة من الداخل لترتيب الخواتم والأقراط والساعات بعناية.', 'Coffret à bijoux habillé de velours rose doux avec fermoir doré, miroir intégré et compartiments modulés pour bagues, boucles d’oreilles et bracelets.', 2800, 15, '/assets/aistudio/03-pink-jewelry-box_79c549cb.jpg', true),
  ('vanity-mirrors', 'gold-round-tabletop-vanity-mirror', 'مرآة زينة ذهبية دائرية للطاولة', 'Miroir de table rond doré orientable', 'مرآة طاولة دائرية قابلة للإمالة بإطار معدني ذهبي لامع وقاعدة دائرية متينة، تضيف لمسة راقية لغرفة النوم أو طاولة التزيين.', 'Miroir de table rond orientable avec finition dorée brillante et socle circulaire lourd pour une stabilité optimale sur votre coiffeuse.', 3600, 10, '/assets/aistudio/04-gold-tabletop-mirror_ee7f6f9d.jpg', true),
  ('candle-holders', 'pair-gold-metal-candle-holders', 'طقم حوامل شموع ذهبية طويلة (قطعتان)', 'Duo de bougeoirs élancés en métal doré', 'طقم مكون من حاملي شموع بارتفاعين متدرجين بلون ذهبي دافئ وتصميم انسيابي عصري، مثالي لطاولات الطعام وزوايا الصالون.', 'Ensemble de deux bougeoirs de hauteurs graduées en métal doré brillant au design élancé, parfaits pour illuminer une table de réception ou un salon.', 3900, 9, '/assets/aistudio/05-gold-candle-holders_61d04a2b.jpg', false),
  ('vases-artificial-flowers', 'fluted-ceramic-vase-roses', 'مزهرية سيراميك بيضاء مع باقة ورود اصطناعية', 'Vase en céramique cannelée avec bouquet de roses', 'مزهرية سيراميك بيضاء بتفاصيل مضلعة ولمسة ذهبية حول العنق مع باقة ورود اصطناعية بدرجات العاجي والوردي الهادئ، جاهزة لتزيين المداخل والطاولات.', 'Vase en céramique blanche cannelée orné d’un anneau doré au col, accompagné d’un bouquet de roses artificielles ivoire et rose poudré.', 3400, 14, '/assets/aistudio/06-ceramic-vase-flowers_d5e6a7bc.jpg', false)
) as v(cat_slug, slug, name_ar, name_fr, description_ar, description_fr, price, stock_quantity, image_url, is_featured)
join public.categories c on c.slug = v.cat_slug
on conflict (slug) do nothing;

-- 4. Delivery Rates from attached DHD Livraison Express table
insert into public.delivery_rates (wilaya_code, wilaya_name_fr, wilaya_name_ar, home_price, office_price, is_active, needs_review, review_note) values
  (1, 'Adrar', 'أدرار', 1100, 600, true, false, null),
  (2, 'Chlef', 'الشلف', 700, 450, true, false, null),
  (3, 'Laghouat', 'الأغواط', 900, 500, true, false, null),
  (4, 'Oum El Bouaghi', 'أم البواقي', 700, 400, true, false, null),
  (5, 'Batna', 'باتنة', 650, 400, true, false, null),
  (6, 'Béjaïa', 'بجاية', 650, 400, true, false, null),
  (7, 'Biskra', 'بسكرة', 800, 500, true, false, null),
  (8, 'Béchar', 'بشار', 1100, 600, true, false, null),
  (9, 'Blida', 'البليدة', 600, 400, true, false, null),
  (10, 'Bouira', 'البويرة', 650, 400, true, false, null),
  (11, 'Tamanrasset', 'تمنراست', 1400, 800, true, false, null),
  (12, 'Tébessa', 'تبسة', 800, 500, true, false, null),
  (13, 'Tlemcen', 'تلمسان', 800, 500, true, false, null),
  (14, 'Tiaret', 'تيارت', 800, 500, true, false, null),
  (15, 'Tizi Ouzou', 'تيزي وزو', 700, 450, true, false, null),
  (16, 'Alger', 'الجزائر', 500, 400, true, false, null),
  (17, 'Djelfa', 'الجلفة', 900, 500, true, false, null),
  (18, 'Jijel', 'جيجل', 650, 400, true, false, null),
  (19, 'Sétif', 'سطيف', 500, 350, true, false, null),
  (20, 'Saïda', 'سعيدة', null, null, false, true, 'غير موجودة في صورة جدول DHD المرفقة'),
  (21, 'Skikda', 'سكيكدة', 650, 400, true, false, null),
  (22, 'Sidi Bel Abbès', 'سيدي بلعباس', 800, 400, true, false, null),
  (23, 'Annaba', 'عنابة', 700, 400, true, false, null),
  (24, 'Guelma', 'قالمة', 700, 400, true, false, null),
  (25, 'Constantine', 'قسنطينة', 600, 400, true, false, null),
  (26, 'Médéa', 'المدية', 700, 400, true, false, null),
  (27, 'Mostaganem', 'مستغانم', 700, 400, true, false, null),
  (28, 'M''Sila', 'المسيلة', 700, 450, true, false, null),
  (29, 'Mascara', 'معسكر', 700, 400, true, false, null),
  (30, 'Ouargla', 'ورقلة', 950, 500, true, false, null),
  (31, 'Oran', 'وهران', 700, 400, true, true, 'سعر المكتب يبدأ بـ 400 في الصورة مع علامة جزئية على آخر صفرين'),
  (32, 'El Bayadh', 'البيض', 1000, 500, true, false, null),
  (33, 'Illizi', 'إليزي', 1300, 800, true, false, null),
  (34, 'Bordj Bou Arréridj', 'برج بوعريريج', 600, 400, true, false, null),
  (35, 'Boumerdès', 'بومرداس', 700, 400, true, false, null),
  (36, 'El Tarf', 'الطارف', 700, 450, true, false, null),
  (37, 'Tindouf', 'تندوف', 1300, 700, true, false, null),
  (38, 'Tissemsilt', 'تيسمسيلت', 800, 450, true, false, null),
  (39, 'El Oued', 'الوادي', 900, 500, true, false, null),
  (40, 'Khenchela', 'خنشلة', 700, 500, true, false, null),
  (41, 'Souk Ahras', 'سوق أهراس', 800, 500, true, false, null),
  (42, 'Tipaza', 'تيبازة', 700, 400, true, false, null),
  (43, 'Mila', 'ميلة', 600, 400, true, false, null),
  (44, 'Aïn Defla', 'عين الدفلى', 700, 400, true, false, null),
  (45, 'Naâma', 'النعامة', 1000, 550, true, false, null),
  (46, 'Aïn Témouchent', 'عين تموشنت', 800, 450, true, false, null),
  (47, 'Ghardaïa', 'غرداية', 950, 500, true, false, null),
  (48, 'Relizane', 'غليزان', 700, 400, true, false, null),
  (49, 'Timimoun', 'تيميمون', 1300, 600, true, false, null),
  (50, 'Bordj Badji Mokhtar', 'برج باجي مختار', null, null, false, true, 'غير موجودة في صورة جدول DHD المرفقة'),
  (51, 'Ouled Djellal', 'أولاد جلال', 900, 600, true, false, null),
  (52, 'Béni Abbès', 'بني عباس', 1300, null, true, true, 'التوصيل إلى المكتب يحمل علامة (—) في جدول DHD'),
  (53, 'In Salah', 'عين صالح', 1300, 800, true, false, null),
  (54, 'In Guezzam', 'عين قزام', null, null, false, true, 'غير موجودة في صورة جدول DHD المرفقة'),
  (55, 'Touggourt', 'تقرت', 900, 600, true, false, null),
  (56, 'Djanet', 'جانت', null, null, false, true, 'غير موجودة في صورة جدول DHD المرفقة'),
  (57, 'El M''Ghair', 'المغير', 900, null, true, true, 'التوصيل إلى المكتب يحمل علامة (—) في جدول DHD'),
  (58, 'El Meniaa', 'المنيعة', 1000, 600, true, false, null)
on conflict (wilaya_code) do nothing;
