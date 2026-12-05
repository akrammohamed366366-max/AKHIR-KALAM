import { saveCategoryDoc, saveProductDoc } from '../firebase/db';
import { FirestoreCategoryDoc, FirestoreProductDoc } from '../types';

export const HANDMADE_CATEGORIES_SEED: FirestoreCategoryDoc[] = [
  {
    id: 'cat_handmade_bags',
    name: 'شنط وحقائب يدوية',
    sortOrder: 1,
    active: true,
  },
  {
    id: 'cat_handmade_decor',
    name: 'ديكور ومكرمية',
    sortOrder: 2,
    active: true,
  },
  {
    id: 'cat_handmade_pottery',
    name: 'فخار وخزف يدوي',
    sortOrder: 3,
    active: true,
  },
  {
    id: 'cat_handmade_textiles',
    name: 'تطريز ومنسوجات',
    sortOrder: 4,
    active: true,
  },
];

export const HANDMADE_PRODUCTS_SEED: Array<
  Omit<FirestoreProductDoc, 'updatedAt'>
> = [
  {
    id: 'prod_handmade_crochet_bag',
    name: 'حقيبة كروشيه صيفية من خيط الرافيا الطبيعي',
    categoryId: 'cat_handmade_bags',
    description:
      'حقيبة يد مصنوعة بالكامل يدويًا من خيوط الرافيا الطبيعية بمقابض مضفرة متينة وبطانة قطنية داخلية، مناسبة للاستخدام اليومي والخروجات الصيفية.',
    images: ['./src/assets/images/crochet_raffia_bag_1795869016162.jpg'],
    variants: [
      {
        id: 'v_crochet_beige_m',
        size: 'وسط',
        color: 'بيج',
        price: 420,
        stock: 12,
        sku: 'HM-BAG-01',
      },
      {
        id: 'v_crochet_beige_l',
        size: 'كبير',
        color: 'بيج',
        price: 490,
        stock: 8,
        sku: 'HM-BAG-02',
      },
    ],
    active: true,
    featured: true,
  },
  {
    id: 'prod_handmade_leather_bag',
    name: 'حقيبة كتف جلد طبيعي مخيطة يدويًا',
    categoryId: 'cat_handmade_bags',
    description:
      'حقيبة كروس من الجلد البقري الطبيعي المدبوغ نباتيًا، مخيطة بغرز يدوية متينة مع إبزيم نحاسي عتيق وحزام قابل للتعديل.',
    images: ['./src/assets/images/handmade_leather_bag_1795869016771.jpg'],
    variants: [
      {
        id: 'v_leather_brown',
        size: 'مقاس موحد',
        color: 'بني',
        price: 890,
        stock: 6,
        sku: 'HM-LTH-01',
      },
      {
        id: 'v_leather_navy',
        size: 'مقاس موحد',
        color: 'كحلي',
        price: 890,
        stock: 4,
        sku: 'HM-LTH-02',
      },
    ],
    active: true,
    featured: true,
  },
  {
    id: 'prod_handmade_macrame',
    name: 'معلقة مكرمية حائط بخيط القطن الطبيعي',
    categoryId: 'cat_handmade_decor',
    description:
      'قطعة ديكور حائطية محبوكة يدويًا بعقد المكرمية الكلاسيكية من خيوط القطن المصري 100% معلقة على فرع خشب طبيعي معالج.',
    images: ['./src/assets/images/macrame_wall_hanging_1795869016990.jpg'],
    variants: [
      {
        id: 'v_macrame_60',
        size: '60 سم',
        color: 'كريمي',
        price: 340,
        stock: 10,
        sku: 'HM-MAC-60',
      },
      {
        id: 'v_macrame_90',
        size: '90 سم',
        color: 'كريمي',
        price: 480,
        stock: 5,
        sku: 'HM-MAC-90',
      },
    ],
    active: true,
    featured: true,
  },
  {
    id: 'prod_handmade_ceramic_mugs',
    name: 'طقم أكواب خزف مزجّج يدويًا (قطعتين)',
    categoryId: 'cat_handmade_pottery',
    description:
      'كوبان مشكّلان على عجلة الفخار ومزجّجان يدويًا بألوان ترابية دافئة، آمنان للمشروبات الساخنة والاستخدام اليومي.',
    images: ['./src/assets/images/ceramic_mug_set_1795869017870.jpg'],
    variants: [
      {
        id: 'v_mugs_olive',
        size: '250 مل',
        color: 'زيتوني',
        price: 290,
        stock: 14,
        sku: 'HM-MUG-01',
      },
      {
        id: 'v_mugs_cream',
        size: '250 مل',
        color: 'كريمي',
        price: 290,
        stock: 11,
        sku: 'HM-MUG-02',
      },
    ],
    active: true,
    featured: true,
  },
  {
    id: 'prod_handmade_terracotta_vase',
    name: 'مزهرية فخار طوبي محززة يدويًا',
    categoryId: 'cat_handmade_pottery',
    description:
      'فازة مصنوعة من طين الفخار الطبيعي ومخبوزة بدرجة حرارة عالية بملمس محزز يدويًا يبرز الطابع التراثي الأصيل.',
    images: ['./src/assets/images/terracotta_ceramic_vase_1795869018551.jpg'],
    variants: [
      {
        id: 'v_vase_terracotta',
        size: 'ارتفاع 24 سم',
        color: 'طوبي',
        price: 360,
        stock: 9,
        sku: 'HM-VAS-01',
      },
    ],
    active: true,
    featured: false,
  },
  {
    id: 'prod_handmade_linen_shawl',
    name: 'شال كتان طبيعي مطرز يدويًا',
    categoryId: 'cat_handmade_textiles',
    description:
      'شال من الكتان الطبيعي الخالص مزين بتطريز يدوي هندسي بخيوط القطن الزيتونية والطوبية، خفيف وناعم ومناسب لجميع الفصول.',
    images: ['./src/assets/images/embroidered_linen_shawl_1795869017866.jpg'],
    variants: [
      {
        id: 'v_shawl_beige',
        size: '200×70 سم',
        color: 'بيج',
        price: 540,
        stock: 7,
        sku: 'HM-SHL-01',
      },
      {
        id: 'v_shawl_olive',
        size: '200×70 سم',
        color: 'زيتوني',
        price: 540,
        stock: 5,
        sku: 'HM-SHL-02',
      },
    ],
    active: true,
    featured: true,
  },
];

export async function seedHandmadeCatalog(): Promise<{
  categoriesCount: number;
  productsCount: number;
}> {
  await Promise.all(
    HANDMADE_CATEGORIES_SEED.map((cat) =>
      saveCategoryDoc(cat.id, {
        name: cat.name,
        sortOrder: cat.sortOrder,
        active: cat.active,
      })
    )
  );

  await Promise.all(
    HANDMADE_PRODUCTS_SEED.map((prod) =>
      saveProductDoc(prod.id, {
        name: prod.name,
        categoryId: prod.categoryId,
        description: prod.description ?? '',
        images: prod.images,
        variants: prod.variants,
        active: prod.active,
        featured: prod.featured,
      })
    )
  );

  return {
    categoriesCount: HANDMADE_CATEGORIES_SEED.length,
    productsCount: HANDMADE_PRODUCTS_SEED.length,
  };
}
