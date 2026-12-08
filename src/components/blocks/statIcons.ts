import { Award, CalendarCheck, Clock, HeartHandshake, MapPin, Package, Sparkles, Star, TrendingUp, Trophy, Users, type LucideIcon } from 'lucide-react';
import { isYear } from './count';

// LT-765: the icon on a colour card ('cards', the stats' second look) comes from what its words say, in
// the sites' five languages (Hebrew, English, Arabic, Spanish, French); words that say none of these take
// one by their place. Words are matched as stems: inside a word for Hebrew and Arabic, whose prefixes join
// the word ("ללקוחות"), at a word's start for the Latin ones ("clientes", "satisfaits"). A stem ending in
// '$' is a whole word (Hebrew and Arabic: after its prefix letters), so "פרס" is not "פרסום".

export type StatIconKey = 'rating' | 'people' | 'booked' | 'orders' | 'made' | 'time' | 'growth' | 'love' | 'prize' | 'place' | 'years';

export const STAT_ICONS: Record<StatIconKey, LucideIcon> = {
  rating: Star,
  people: Users,
  booked: CalendarCheck,
  orders: Package,
  made: Sparkles,
  time: Clock,
  growth: TrendingUp,
  love: HeartHandshake,
  prize: Trophy,
  place: MapPin,
  years: Award,
};

/** Words in one form: lower case, no accents nor Hebrew and Arabic marks, Arabic letters unified. */
export const normalizeLabel = (text: string): string =>
  (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');

/**
 * What each says; the first that matches wins: a rating before whose it is ("customer rating"), people
 * before "a year" ("לקוחות בשנה" is about customers), years last. Latin stems, then Hebrew and Arabic ones.
 */
const WORDS: [StatIconKey, string[], string[]][] = [
  ['rating',
    ['rating', 'rated', 'star$', 'stars$', 'review', 'score', 'google', 'valorac', 'estrella', 'resena', 'opinion', 'puntuac', 'calificac', 'evaluac', 'note', 'etoile', 'avis$', 'evaluation'],
    ['דירוג', 'כוכב', 'ביקורת', 'ביקורות', 'המלצות', 'ציון', 'חוות דעת', 'גוגל',
      'تقييم', 'نجوم', 'نجمه', 'مراجع', 'اراء', 'جوجل']],
  ['people',
    ['customer', 'client', 'people', 'person', 'student', 'member', 'famil', 'visitor', 'guest', 'patient', 'pacient', 'follower', 'subscriber', 'user', 'kid', 'child', 'couple', 'bride', 'alumn', 'estudiant', 'miembro', 'socio', 'visitante', 'huesped', 'seguidor', 'nino', 'pareja', 'eleve', 'etudiant', 'membre', 'visiteur', 'invite', 'abonne', 'enfant'],
    ['לקוח', 'מטופל', 'תלמיד', 'סטודנט', 'משפח', 'אנשים', 'מבקרים', 'אורחים', 'עוקבים', 'משתתפ', 'ילדים', 'זוגות', 'כלות', 'מנויים', 'מתאמנ', 'בוגרים',
      'عميل', 'عملاء', 'زبون', 'زبائن', 'مريض', 'مرضي', 'طالب', 'طلاب', 'عائله', 'عائلات', 'ضيف', 'ضيوف', 'متابع', 'اشخاص', 'مشارك', 'اطفال', 'مشترك', 'متدرب', 'زوار', 'زائر']],
  ['booked',
    ['appointment', 'booking', 'booked', 'reservation', 'session', 'meeting', 'consult', 'class$', 'classes$', 'lesson', 'workshop', 'visit$', 'visits$', 'cita', 'reserva', 'sesion', 'clase', 'leccion', 'taller', 'rendez', 'seance', 'cours$', 'atelier'],
    ['תורים', 'פגישות', 'פגישה', 'שיעורים', 'שיעור', 'סדנאות', 'סדנה', 'אימונים', 'אימון', 'ייעוץ', 'הרצאות',
      'موعد', 'مواعيد', 'حجز', 'حجوزات', 'جلسه', 'جلسات', 'درس$', 'دروس', 'ورشه', 'ورش$', 'تدريب', 'استشار', 'حصص']],
  ['orders',
    ['order', 'product', 'item', 'deliver', 'shipment', 'shipped', 'sold$', 'package', 'parcel', 'pedido', 'producto', 'articulo', 'envio', 'entrega', 'vendid', 'commande', 'produit', 'article', 'livraison', 'colis', 'vendu'],
    ['הזמנות', 'הזמנה', 'מוצר', 'פריט', 'משלוח', 'חבילות', 'נמכר', 'מארז',
      'طلب$', 'طلبات', 'منتج', 'قطعه', 'توصيل', 'شحن']],
  ['made',
    ['project', 'work', 'design', 'creation', 'cake', 'cupcake', 'dish', 'meal', 'treatment', 'haircut', 'cut$', 'cuts$', 'piece', 'event', 'wedding', 'photo', 'tattoo', 'manicure', 'nail', 'recipe', 'flavo', 'dessert', 'proyecto', 'trabajo', 'diseno', 'creacion', 'pastel', 'tarta', 'plato', 'tratamiento', 'corte', 'pieza', 'evento', 'boda', 'foto', 'tatuaje', 'receta', 'sabor', 'projet', 'realisation', 'gateau', 'plat$', 'plats$', 'soin', 'coupe', 'evenement', 'mariage', 'tatouage', 'ongle', 'recette', 'saveur'],
    ['עוגות', 'עוגה', 'פרויקט', 'עבודות', 'עבודה', 'עיצוב', 'יצירות', 'טיפול', 'תספור', 'מנות', 'אירוע', 'חתונות', 'צילומ', 'קעקוע', 'ציפורנ', 'מתכונ', 'טעמים', 'כלים', 'קינוח', 'מאפים', 'מאפה',
      'مشروع', 'مشاريع', 'اعمال', 'تصميم', 'كعك', 'كيك', 'حلويات', 'طبق', 'اطباق', 'وجبه', 'علاج', 'قصه', 'مناسبات', 'اعراس', 'صور$', 'وشم', 'اظافر', 'وصفه', 'نكهه']],
  ['time',
    ['hour', 'minute', 'time', 'fast', 'quick', 'open', 'response', 'reply', 'wait', 'availab', 'day', 'hora', 'minuto', 'tiempo', 'rapid', 'abierto', 'respuesta', 'disponib', 'dia$', 'dias$', 'heure', 'temps', 'ouvert', 'reponse', 'jour'],
    ['שעות', 'שעה', 'דקות', 'דקה', 'זמינ', 'מהיר', 'פתוח', 'מענה', 'תגובה', 'ימים',
      'ساعه', 'ساعات', 'دقيقه', 'دقائق', 'متاح', 'سريع', 'مفتوح', 'استجابه', 'ايام']],
  ['growth',
    ['growth', 'grow', 'increase', 'boost', 'improve', 'sales$', 'revenue', 'profit', 'saving', 'crecimiento', 'aumento', 'mejora', 'venta', 'ingreso', 'ahorro', 'croissance', 'hausse', 'augmentation', 'amelioration', 'vente', 'economie'],
    ['צמיחה', 'גידול', 'עלייה', 'שיפור', 'מכירות', 'הכנסות', 'רווח', 'חיסכון',
      'نمو$', 'زياده', 'تحسن', 'تحسين', 'مبيعات', 'ارباح', 'توفير']],
  ['love',
    ['satisf', 'happy', 'love', 'recommend', 'smile', 'trust', 'loyal', 'return', 'feliz', 'felic', 'encant', 'recomiend', 'recomend', 'confian', 'sonrisa', 'fiel$', 'fieles$', 'heureux', 'ravi$', 'ravis$', 'recommand', 'confiance', 'sourire', 'fidele', 'content'],
    ['מרוצ', 'שביעות', 'אהב', 'ממליצ', 'חיוכ', 'אמון', 'נאמנ', 'חוזרים', 'מאושר',
      'رضا', 'راض', 'سعيد', 'سعداء', 'ثقه', 'يوصي', 'توصي', 'ابتسام', 'وفاء']],
  ['prize',
    ['award', 'prize', 'winner', 'certif', 'medal', 'trophy', 'premio', 'galardon', 'medalla', 'prix$', 'recompense', 'laureat', 'medaille', 'trophee'],
    ['פרס$', 'פרסים', 'זכייה', 'זוכה', 'זוכים', 'הסמכ', 'תעודות', 'מדלי', 'גביע', 'אלופ',
      'جائزه', 'جوائز', 'شهاده', 'شهادات', 'ميداليه', 'بطوله', 'فائز']],
  ['place',
    ['branch', 'location', 'city', 'cities', 'store', 'shop', 'countr', 'neighbo', 'sucursal', 'ciudad', 'tienda', 'pais$', 'paises$', 'succursale', 'ville', 'boutique', 'magasin', 'pays$', 'quartier'],
    ['סניפ', 'ערים', 'עיר$', 'מיקומ', 'חנויות', 'מדינות', 'שכונות', 'יישובים',
      'فرع$', 'فروع', 'مدينه', 'مدن$', 'متجر', 'متاجر', 'احياء', 'دول$']],
  ['years',
    ['year', 'experience', 'experiencia', 'since', 'establish', 'founded', 'decade', 'anniversar', 'ano$', 'anos$', 'desde', 'fundad', 'trayectoria', 'annee', 'ans$', 'depuis', 'fonde', 'anniversaire'],
    ['שנים', 'שנות', 'שנה$', 'ותק', 'ניסיון', 'נסיון', 'מאז', 'נוסד', 'הוקם', 'עשור',
      'سنه$', 'سنوات', 'عام$', 'اعوام', 'خبره', 'منذ', 'تاسس']],
];

/** Hebrew and Arabic letters that join the front of a word ("ו", "ב", "ל", "ה" and so on; "و", "ب", "ال"). */
const JOINED = '(?:[ובכלמשה]{0,3}|[وفبلك]{0,2}(?:ال)?)';
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MATCHERS: [StatIconKey, RegExp][] = WORDS.map(([key, latin, other]) => {
  const stem = (w: string, joined: boolean) => {
    const whole = w.endsWith('$');
    const word = escape(whole ? w.slice(0, -1) : w);
    if (!joined) return `(?:^|[^\\p{L}])${word}${whole ? '(?!\\p{L})' : ''}`;
    return whole ? `(?:^|[^\\p{L}])${JOINED}${word}(?!\\p{L})` : word;
  };
  return [key, new RegExp([...latin.map((w) => stem(w, false)), ...other.map((w) => stem(w, true))].join('|'), 'u')];
});

/**
 * The icon a figure's words call for, or null. A percentage of happy customers is about their
 * satisfaction, a clock stands for "24/7", the award for a year ("מאז 1998").
 */
export const statIconKey = (label: string, value = ''): StatIconKey | null => {
  const text = normalizeLabel(`${label} ${value}`);
  const said = MATCHERS.filter(([, re]) => re.test(text)).map(([key]) => key);
  if (/%/.test(value) && said.includes('love')) return 'love';
  if (said.length) return said[0];
  if (/24\s*[/\\]\s*7/.test(value)) return 'time';
  const year = /(\d{4})\s*$/.exec((value || '').trim());
  if (year && isYear(4, Number(year[1]), '', '', '')) return 'years';
  return null;
};

/** By place, for words that say none of the above. */
const BY_PLACE: StatIconKey[] = ['made', 'growth', 'years', 'love', 'prize', 'rating'];

/** Each card's icon: its words', else one by its place; never the same one twice in a section. */
export const statIconKeys = (rows: { label: string; value: string }[]): StatIconKey[] => {
  const used = new Set<StatIconKey>();
  const keys: (StatIconKey | null)[] = rows.map((r) => {
    const key = statIconKey(r.label, r.value);
    if (!key || used.has(key)) return null;
    used.add(key);
    return key;
  });
  return keys.map((key, i) => {
    if (key) return key;
    const free = [BY_PLACE[i % BY_PLACE.length], ...BY_PLACE].find((k) => !used.has(k)) ?? BY_PLACE[i % BY_PLACE.length];
    used.add(free);
    return free;
  });
};
