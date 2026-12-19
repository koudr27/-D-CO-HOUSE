import 'dotenv/config';
import pkg from 'pg';
import crypto from 'crypto';
const { Pool } = pkg;

const connectionString = process.env.DATABASE_URL || 'postgresql://neondb_owner:npg_CRtMz75BUFiy@ep-aged-pine-bju6dflt-pooler.c-3.eu-west-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

const pool = new Pool({ connectionString });

async function setupDatabase() {
  const client = await pool.connect();
  try {
    console.log('Starting Neon database setup...');

    await client.query('BEGIN');

    // Enable pgcrypto
    await client.query('CREATE EXTENSION IF NOT EXISTS "pgcrypto";');

    // 1. Categories
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.categories (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        slug TEXT UNIQUE NOT NULL,
        name_ar TEXT NOT NULL,
        name_fr TEXT NOT NULL,
        description_ar TEXT DEFAULT '',
        description_fr TEXT DEFAULT '',
        image_url TEXT DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // 2. Products
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.products (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
        slug TEXT UNIQUE NOT NULL,
        name_ar TEXT NOT NULL,
        name_fr TEXT NOT NULL,
        description_ar TEXT NOT NULL,
        description_fr TEXT NOT NULL,
        price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
        is_demo_price BOOLEAN NOT NULL DEFAULT false,
        stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
        image_url TEXT NOT NULL,
        is_published BOOLEAN NOT NULL DEFAULT true,
        is_featured BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // 3. Delivery Rates
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.delivery_rates (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        wilaya_code INTEGER UNIQUE NOT NULL CHECK (wilaya_code BETWEEN 1 AND 58),
        wilaya_name_fr TEXT NOT NULL,
        wilaya_name_ar TEXT NOT NULL,
        home_price NUMERIC(10,2) CHECK (home_price >= 0),
        office_price NUMERIC(10,2) CHECK (office_price >= 0),
        is_active BOOLEAN NOT NULL DEFAULT true,
        needs_review BOOLEAN NOT NULL DEFAULT false,
        review_note TEXT,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // 4. Store Settings
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.store_settings (
        id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        store_name TEXT NOT NULL DEFAULT 'Deco House',
        phone TEXT NOT NULL DEFAULT '0660131093',
        whatsapp_number TEXT NOT NULL DEFAULT '+213660131093',
        instagram_url TEXT NOT NULL DEFAULT 'https://www.instagram.com/deco_house_16/',
        facebook_url TEXT DEFAULT '',
        tiktok_url TEXT DEFAULT '',
        support_email TEXT DEFAULT 'yt742628@gmail.com',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // 5. Admins
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.admins (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        full_name TEXT DEFAULT 'Admin',
        role TEXT NOT NULL DEFAULT 'admin',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // 6. Orders
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.orders (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_number TEXT UNIQUE NOT NULL,
        idempotency_key TEXT UNIQUE,
        customer_first_name TEXT NOT NULL,
        customer_last_name TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        wilaya_code INTEGER NOT NULL REFERENCES public.delivery_rates(wilaya_code),
        wilaya_name TEXT NOT NULL,
        commune TEXT NOT NULL,
        delivery_method TEXT NOT NULL CHECK (delivery_method IN ('home', 'office')),
        address TEXT,
        subtotal NUMERIC(12,2) NOT NULL CHECK (subtotal >= 0),
        delivery_fee NUMERIC(10,2) NOT NULL CHECK (delivery_fee >= 0),
        total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
        status TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Confirmed', 'Preparing', 'Shipped', 'Delivered', 'Cancelled')),
        payment_method TEXT NOT NULL DEFAULT 'COD',
        whatsapp_status TEXT NOT NULL DEFAULT 'pending' CHECK (whatsapp_status IN ('pending', 'sent', 'failed', 'skipped_unconfigured')),
        whatsapp_error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // 7. Order Items
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.order_items (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
        product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
        product_name_ar TEXT NOT NULL,
        product_name_fr TEXT NOT NULL,
        unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        line_total NUMERIC(12,2) NOT NULL CHECK (line_total >= 0)
      );
    `);

    // 8. Notification Logs
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.notification_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE,
        order_number TEXT NOT NULL,
        channel TEXT NOT NULL DEFAULT 'whatsapp',
        recipient TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('sent', 'failed', 'skipped_unconfigured')),
        error_message TEXT,
        provider_response JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    console.log('Tables created successfully.');

    // Seed Store Settings
    await client.query(`
      INSERT INTO public.store_settings (id, store_name, phone, whatsapp_number, instagram_url, support_email)
      VALUES (1, 'Deco House', '0660131093', '+213660131093', 'https://www.instagram.com/deco_house_16/', 'yt742628@gmail.com')
      ON CONFLICT (id) DO NOTHING;
    `);

    // Seed Default Admin (password: Admin123! hashed with sha256 or similar for simplicity, or we can use crypto hash)
    const defaultPasswordHash = crypto.createHash('sha256').update('Admin123!').digest('hex');
    await client.query(`
      INSERT INTO public.admins (email, password_hash, full_name, role)
      VALUES ('yt742628@gmail.com', $1, 'Deco House Admin', 'admin')
      ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash;
    `, [defaultPasswordHash]);

    // Seed Categories
    const categories = [
      ['gold-serving-trays', 'صواني التقديم والديكور الذهبية', 'Plateaux dorés de service et déco', 'صواني مرآة ذهبية أنيقة لتقديم الضيافة وتزيين الطاولات.', 'Plateaux miroir dorés élégants pour le service et la décoration de table.', '/assets/aistudio/01-gold-decorative-tray_4d638210.jpg', 1],
      ['multi-tier-display-stands', 'حوامل العرض متعددة الطبقات', 'Présentoirs à étages', 'حوامل عرض ذهبية متعددة الطبقات للعطور، الحلويات والمناسبات.', 'Présentoirs dorés multi-niveaux pour parfums, pâtisseries et réceptions.', '/assets/aistudio/02-two-tier-gold-stand_0d2c4038.jpg', 2],
      ['jewelry-organizers', 'علب المجوهرات والإكسسوارات', 'Boîtes à bijoux et accessoires', 'علب مخملية ومنظمات أنيقة لحفظ المجوهرات والإكسسوارات.', 'Coffrets en velours et organiseurs raffinés pour vos bijoux.', '/assets/aistudio/03-pink-jewelry-box_79c549cb.jpg', 3],
      ['vanity-mirrors', 'مرايا الزينة', 'Miroirs de table et beauté', 'مرايا طاولة دائرية بإطار ذهبي تضيف لمسة فاخرة لطاولة التزيين.', 'Miroirs de table rotatifs à cadre doré pour coiffeuse et intérieur.', '/assets/aistudio/04-gold-tabletop-mirror_ee7f6f9d.jpg', 4],
      ['candle-holders', 'حوامل الشموع', 'Bougeoirs et photophores', 'حوامل شموع معدنية ذهبية لإضاءة دافئة وأجواء راقية.', 'Bougeoirs dorés élancés pour une ambiance chaleureuse et raffinée.', '/assets/aistudio/05-gold-candle-holders_61d04a2b.jpg', 5],
      ['vases-artificial-flowers', 'المزهريات والورود الاصطناعية', 'Vases et fleurs artificielles', 'مزهريات سيراميك مع تنسيقات ورود ناعمة تمنح منزلك حيوية دائمة.', 'Vases en céramique et compositions florales artificielles durables.', '/assets/aistudio/06-ceramic-vase-flowers_d5e6a7bc.jpg', 6],
    ];

    for (const cat of categories) {
      await client.query(`
        INSERT INTO public.categories (slug, name_ar, name_fr, description_ar, description_fr, image_url, sort_order, is_active)
        VALUES ($1, $2, $3, $4, $5, $6, $7, true)
        ON CONFLICT (slug) DO NOTHING;
      `, cat);
    }

    // Seed Products
    const products = [
      ['gold-serving-trays', 'gold-decorative-mirror-tray', 'صينية ديكور وتقديم ذهبية بقاعدة مرآة', 'Plateau décoratif doré à fond miroir', 'صينية دائرية بإطار معدني ذهبي مزخرف بحلقات متداخلة وقاعدة مرآة عاكسة مع أرجل كروية ثابتة، مثالية لتقديم الضيافة أو تنسيق العطور والشموع على طاولة الصالون.', 'Plateau rond en métal doré ajouré à motif d’anneaux avec base miroir et pieds sphériques stables. Idéal pour le service ou la mise en valeur de bougies et parfums.', 3200, 12, '/assets/aistudio/01-gold-decorative-tray_4d638210.jpg', true, true],
      ['multi-tier-display-stands', 'two-tier-gold-display-stand', 'حامل عرض ذهبي بطبقتين مع مقبض علوي', 'Présentoir doré à deux étages avec anneau', 'حامل عرض فاخر بطبقتين بقاعدة مرآة وإطار ذهبي مزخرف، مزود بمقبض دائري علوي لسهولة الحمل والتنقل. مناسب لتنظيم العطور ومستحضرات التجميل أو ضيافة الحلويات.', 'Présentoir élégant à deux niveaux en métal doré et plateaux miroir, doté d’un anneau de transport supérieur. Parfait pour les parfums, cosmétiques ou douceurs.', 4500, 8, '/assets/aistudio/02-two-tier-gold-stand_0d2c4038.jpg', true, true],
      ['jewelry-organizers', 'velvet-pink-jewelry-box-mirror', 'علبة مجوهرات مخملية وردية بمرآة داخلية', 'Boîte à bijoux en velours rose avec miroir', 'علبة مجوهرات أنيقة مكسوة بالمخمل الوردي الناعم مع قفل ذهبي ومرآة داخلية، مقسمة من الداخل لترتيب الخواتم والأقراط والساعات بعناية.', 'Coffret à bijoux habillé de velours rose doux avec fermoir doré, miroir intégré et compartiments modulés pour bagues, boucles d’oreilles et bracelets.', 2800, 15, '/assets/aistudio/03-pink-jewelry-box_79c549cb.jpg', true, true],
      ['vanity-mirrors', 'gold-round-tabletop-vanity-mirror', 'مرآة زينة ذهبية دائرية للطاولة', 'Miroir de table rond doré orientable', 'مرآة طاولة دائرية قابلة للإمالة بإطار معدني ذهبي لامع وقاعدة دائرية متينة، تضيف لمسة راقية لغرفة النوم أو طاولة التزيين.', 'Miroir de table rond orientable avec finition dorée brillante et socle circulaire lourd pour une stabilité optimale sur votre coiffeuse.', 3600, 10, '/assets/aistudio/04-gold-tabletop-mirror_ee7f6f9d.jpg', true, true],
      ['candle-holders', 'pair-gold-metal-candle-holders', 'طقم حوامل شموع ذهبية طويلة (قطعتان)', 'Duo de bougeoirs élancés en métal doré', 'طقم مكون من حاملي شموع بارتفاعين متدرجين بلون ذهبي دافئ وتصميم انسيابي عصري، مثالي لطاولات الطعام وزوايا الصالون.', 'Ensemble de deux bougeoirs de hauteurs graduées en métal doré brillant au design élancé, parfaits pour illuminer une table de réception ou un salon.', 3900, 9, '/assets/aistudio/05-gold-candle-holders_61d04a2b.jpg', true, false],
      ['vases-artificial-flowers', 'fluted-ceramic-vase-roses', 'مزهرية سيراميك بيضاء مع باقة ورود اصطناعية', 'Vase en céramique cannelée avec bouquet de roses', 'مزهرية سيراميك بيضاء بتفاصيل مضلعة ولمسة ذهبية حول العنق مع باقة ورود اصطناعية بدرجات العاجي والوردي الهادئ، جاهزة لتزيين المداخل والطاولات.', 'Vase en céramique blanche cannelée orné d’un anneau doré au col, accompagné d’un bouquet de roses artificielles ivoire et rose poudré.', 3400, 14, '/assets/aistudio/06-ceramic-vase-flowers_d5e6a7bc.jpg', true, false],
    ];

    for (const p of products) {
      const catSlug = p[0];
      const resCat = await client.query('SELECT id FROM public.categories WHERE slug = $1', [catSlug]);
      if (resCat.rows.length > 0) {
        const catId = resCat.rows[0].id;
        await client.query(`
          INSERT INTO public.products (category_id, slug, name_ar, name_fr, description_ar, description_fr, price, is_demo_price, stock_quantity, image_url, is_published, is_featured)
          VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8, $9, $10, $11)
          ON CONFLICT (slug) DO NOTHING;
        `, [catId, p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], p[9], p[10]]);
      }
    }

    // Seed Delivery Rates (58 wilayas)
    const wilayas = [
      [1, 'Adrar', 'أدرار', 1100, 600],
      [2, 'Chlef', 'الشلف', 700, 450],
      [3, 'Laghouat', 'الأغواط', 900, 500],
      [4, 'Oum El Bouaghi', 'أم البواقي', 700, 400],
      [5, 'Batna', 'باتنة', 650, 400],
      [6, 'Béjaïa', 'بجاية', 650, 400],
      [7, 'Biskra', 'بسكرة', 800, 500],
      [8, 'Béchar', 'بشار', 1100, 600],
      [9, 'Blida', 'البليدة', 600, 400],
      [10, 'Bouira', 'البويرة', 650, 400],
      [11, 'Tamanrasset', 'تمنراست', 1400, 800],
      [12, 'Tébessa', 'تبسة', 800, 500],
      [13, 'Tlemcen', 'تلمسان', 800, 500],
      [14, 'Tiaret', 'تيارت', 800, 500],
      [15, 'Tizi Ouzou', 'تيزي وزو', 700, 450],
      [16, 'Alger', 'الجزائر', 500, 400],
      [17, 'Djelfa', 'الجلفة', 900, 500],
      [18, 'Jijel', 'جيجل', 650, 400],
      [19, 'Sétif', 'سطيف', 500, 350],
      [20, 'Saïda', 'سعيدة', null, null],
      [21, 'Skikda', 'سكيكدة', 650, 400],
      [22, 'Sidi Bel Abbès', 'سيدي بلعباس', 800, 400],
      [23, 'Annaba', 'عنابة', 700, 400],
      [24, 'Guelma', 'قالمة', 700, 400],
      [25, 'Constantine', 'قسنطينة', 600, 400],
      [26, 'Médéa', 'المدية', 700, 400],
      [27, 'Mostaganem', 'مستغانم', 700, 400],
      [28, "M'Sila", 'المسيلة', 700, 450],
      [29, 'Mascara', 'معسكر', 700, 400],
      [30, 'Ouargla', 'ورقلة', 950, 500],
      [31, 'Oran', 'وهران', 700, 400],
      [32, 'El Bayadh', 'البيض', 1000, 500],
      [33, 'Illizi', 'إليزي', 1300, 800],
      [34, 'Bordj Bou Arréridj', 'برج بوعريريج', 600, 400],
      [35, 'Boumerdès', 'بومرداس', 700, 400],
      [36, 'El Tarf', 'الطارف', 700, 450],
      [37, 'Tindouf', 'تندوف', 1300, 700],
      [38, 'Tissemsilt', 'تيسمسيلت', 800, 450],
      [39, 'El Oued', 'الوادي', 900, 500],
      [40, 'Khenchela', 'خنشلة', 700, 500],
      [41, 'Souk Ahras', 'سوق أهراس', 800, 500],
      [42, 'Tipaza', 'تيبازة', 700, 400],
      [43, 'Mila', 'ميلة', 600, 400],
      [44, 'Aïn Defla', 'عين الدفلى', 700, 400],
      [45, 'Naâma', 'النعامة', 1000, 550],
      [46, 'Aïn Témouchent', 'عين تموشنت', 800, 450],
      [47, 'Ghardaïa', 'غرداية', 950, 500],
      [48, 'Relizane', 'غليزان', 700, 400],
      [49, 'Timimoun', 'تيميمون', 1300, 600],
      [50, 'Bordj Badji Mokhtar', 'برج باجي مختار', null, null],
      [51, 'Ouled Djellal', 'أولاد جلال', 900, 600],
      [52, 'Béni Abbès', 'بني عباس', 1300, null],
      [53, 'In Salah', 'عين صالح', 1300, 800],
      [54, 'In Guezzam', 'عين قزام', null, null],
      [55, 'Touggourt', 'تقرت', 900, 600],
      [56, 'Djanet', 'جانت', null, null],
      [57, "El M'Ghair", 'المغير', 900, null],
      [58, 'El Meniaa', 'المنيعة', 1000, 600],
    ];

    for (const w of wilayas) {
      await client.query(`
        INSERT INTO public.delivery_rates (wilaya_code, wilaya_name_fr, wilaya_name_ar, home_price, office_price, is_active)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (wilaya_code) DO NOTHING;
      `, [w[0], w[1], w[2], w[3], w[4], w[3] !== null]);
    }

    await client.query('COMMIT');
    console.log('Neon database schema and seed completed successfully!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Database setup failed:', err);
  } finally {
    client.release();
    await pool.end();
  }
}

setupDatabase();
