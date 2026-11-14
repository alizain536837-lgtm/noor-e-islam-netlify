// UI strings for English (LTR), Urdu (RTL) and Arabic (RTL).
// Religious source texts themselves always come from their verified
// sources; this dictionary only covers interface labels.

export type Lang = "en" | "ur" | "ar";

const en = {
  home: "Home", quran: "Quran", prayer: "Prayer", duas: "Duas", more: "More",
  qibla: "Qibla", tasbeeh: "Tasbeeh", hadith: "Hadith", names: "99 Names",
  calendar: "Calendar", ramadan: "Ramadan", zakat: "Zakat Calculator",
  media: "Media", stories: "Stories", bookmarks: "Bookmarks",
  settings: "Settings", admin: "Admin Panel",
  greeting: "Assalamu Alaikum",
  nextPrayer: "Next prayer", inTime: "in",
  dailyAyah: "Ayah of the Day", dailyHadith: "Hadith of the Day", dailyDua: "Dua of the Day",
  quickAccess: "Quick Access", prayerTimes: "Prayer Times",
  loading: "Loading…", errorLoad: "This content could not be loaded. Please check your connection and try again.",
  retry: "Retry", today: "Today",
  fajr: "Fajr", sunrise: "Sunrise", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha",
  readQuran: "Read Quran", continueReading: "Continue reading",
  source: "Source",
  offlineBanner: "You are offline — showing content saved on this device.",
  offlineSaved: "Saved on this device",
};

export type Strings = typeof en;

const ur: Strings = {
  home: "ہوم", quran: "قرآن", prayer: "نماز", duas: "دعائیں", more: "مزید",
  qibla: "قبلہ", tasbeeh: "تسبیح", hadith: "حدیث", names: "اسماء الحسنیٰ",
  calendar: "کیلنڈر", ramadan: "رمضان", zakat: "زکاۃ کیلکولیٹر",
  media: "میڈیا", stories: "کہانیاں", bookmarks: "بک مارکس",
  settings: "ترتیبات", admin: "ایڈمن پینل",
  greeting: "السلام علیکم",
  nextPrayer: "اگلی نماز", inTime: "میں",
  dailyAyah: "آج کی آیت", dailyHadith: "آج کی حدیث", dailyDua: "آج کی دعا",
  quickAccess: "فوری رسائی", prayerTimes: "نماز کے اوقات",
  loading: "لوڈ ہو رہا ہے…", errorLoad: "یہ مواد لوڈ نہیں ہو سکا۔ براہ کرم اپنا کنکشن چیک کر کے دوبارہ کوشش کریں۔",
  retry: "دوبارہ کوشش کریں", today: "آج",
  fajr: "فجر", sunrise: "طلوع آفتاب", dhuhr: "ظہر", asr: "عصر", maghrib: "مغرب", isha: "عشاء",
  readQuran: "قرآن پڑھیں", continueReading: "پڑھنا جاری رکھیں",
  source: "ماخذ",
  offlineBanner: "آپ آف لائن ہیں — اس آلے پر محفوظ شدہ مواد دکھایا جا رہا ہے۔",
  offlineSaved: "اس آلے پر محفوظ ہے",
};

const ar: Strings = {
  home: "الرئيسية", quran: "القرآن", prayer: "الصلاة", duas: "الأدعية", more: "المزيد",
  qibla: "القبلة", tasbeeh: "التسبيح", hadith: "الحديث", names: "الأسماء الحسنى",
  calendar: "التقويم", ramadan: "رمضان", zakat: "حاسبة الزكاة",
  media: "الوسائط", stories: "القصص", bookmarks: "المحفوظات",
  settings: "الإعدادات", admin: "لوحة الإدارة",
  greeting: "السلام عليكم",
  nextPrayer: "الصلاة القادمة", inTime: "بعد",
  dailyAyah: "آية اليوم", dailyHadith: "حديث اليوم", dailyDua: "دعاء اليوم",
  quickAccess: "وصول سريع", prayerTimes: "مواقيت الصلاة",
  loading: "جارٍ التحميل…", errorLoad: "تعذّر تحميل هذا المحتوى. يرجى التحقق من الاتصال والمحاولة مرة أخرى.",
  retry: "إعادة المحاولة", today: "اليوم",
  fajr: "الفجر", sunrise: "الشروق", dhuhr: "الظهر", asr: "العصر", maghrib: "المغرب", isha: "العشاء",
  readQuran: "اقرأ القرآن", continueReading: "متابعة القراءة",
  source: "المصدر",
  offlineBanner: "أنت غير متصل — يتم عرض المحتوى المحفوظ على هذا الجهاز.",
  offlineSaved: "محفوظ على هذا الجهاز",
};

export const STRINGS: Record<Lang, Strings> = { en, ur, ar };
export const RTL_LANGS: Lang[] = ["ur", "ar"];
