// Reference data shipped with the app.
//
// The duas below are the well-known published texts from Hisnul Muslim
// (Fortress of the Muslim) with their hadith references — reproduced as
// reference content, editable only by additions through the Admin panel.
// Quranic verses quoted inside duas are cited to the Quran itself.
// Urdu meanings of the 99 Names are the standard published glosses.

export interface RefDua {
  id: string;
  category: string;
  title: string;
  arabic: string;
  urdu: string;
  english: string;
  reference: string;
  repeat: number;
}

export const DUA_CATEGORIES = [
  "Morning Azkar",
  "Evening Azkar",
  "Sleeping Duas",
  "Waking Up Duas",
  "Food Duas",
  "Travel Duas",
  "Protection Duas",
  "Masjid Duas",
  "Daily Life Duas",
] as const;

export const BUILTIN_DUAS: RefDua[] = [
  {
    id: "morning-kursi",
    category: "Morning Azkar",
    title: "Ayat al-Kursi",
    arabic:
      "اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَّهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِّنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ",
    urdu:
      "اللہ، اس کے سوا کوئی معبود نہیں، زندہ ہے، سب کو قائم رکھنے والا ہے۔ اسے نہ اونگھ آتی ہے نہ نیند۔ آسمانوں اور زمین میں جو کچھ ہے سب اسی کا ہے۔ کون ہے جو اس کے حضور اس کی اجازت کے بغیر سفارش کر سکے؟ وہ جانتا ہے جو ان کے سامنے ہے اور جو ان کے پیچھے ہے، اور وہ اس کے علم میں سے کسی چیز کا احاطہ نہیں کر سکتے مگر جتنا وہ چاہے۔ اس کی کرسی آسمانوں اور زمین کو گھیرے ہوئے ہے، اور ان کی حفاظت اسے تھکاتی نہیں، اور وہ بلند و عظیم ہے۔",
    english:
      "Allah — there is no god but He, the Ever-Living, the Sustainer of all. Neither drowsiness nor sleep overtakes Him. To Him belongs whatever is in the heavens and the earth. Who can intercede with Him except by His permission? He knows what is before them and what is behind them, and they encompass nothing of His knowledge except what He wills. His Kursi extends over the heavens and the earth, and preserving them does not tire Him. And He is the Most High, the Most Great.",
    reference: "Quran 2:255 — recited in the morning, it is a protection until evening (An-Nasa'i, Al-Hakim)",
    repeat: 1,
  },
  {
    id: "morning-asbahna",
    category: "Morning Azkar",
    title: "Entering the morning",
    arabic:
      "أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ",
    urdu:
      "ہم نے صبح کی اور ساری بادشاہت نے اللہ کے لیے صبح کی، اور سب تعریف اللہ کے لیے ہے۔ اللہ کے سوا کوئی معبود نہیں، وہ اکیلا ہے، اس کا کوئی شریک نہیں، اسی کی بادشاہت ہے اور اسی کے لیے تعریف ہے اور وہ ہر چیز پر قادر ہے۔ اے میرے رب! میں تجھ سے اس دن کی بھلائی مانگتا ہوں اور اس کے بعد کی بھلائی، اور میں اس دن کے شر اور اس کے بعد کے شر سے تیری پناہ چاہتا ہوں۔ اے میرے رب! میں سستی اور بڑھاپے کی برائی سے تیری پناہ چاہتا ہوں۔ اے میرے رب! میں آگ کے عذاب اور قبر کے عذاب سے تیری پناہ چاہتا ہوں۔",
    english:
      "We have entered the morning and the whole kingdom has entered the morning for Allah. All praise is for Allah. There is no god but Allah alone, with no partner. His is the dominion and His is the praise, and He has power over all things. My Lord, I ask You for the good of this day and the good that follows it, and I seek refuge in You from the evil of this day and the evil that follows it. My Lord, I seek refuge in You from laziness and the evils of old age. My Lord, I seek refuge in You from the punishment of the Fire and the punishment of the grave.",
    reference: "Sahih Muslim 2723",
    repeat: 1,
  },
  {
    id: "morning-sayyid-istighfar",
    category: "Morning Azkar",
    title: "Sayyidul Istighfar (best prayer for forgiveness)",
    arabic:
      "اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ",
    urdu:
      "اے اللہ! تو ہی میرا رب ہے، تیرے سوا کوئی معبود نہیں۔ تو نے مجھے پیدا کیا اور میں تیرا بندہ ہوں، اور میں اپنی استطاعت بھر تیرے عہد اور وعدے پر قائم ہوں۔ میں اپنے کیے کے شر سے تیری پناہ چاہتا ہوں۔ میں تیرے سامنے تیری نعمت کا اقرار کرتا ہوں جو مجھ پر ہے، اور اپنے گناہ کا اقرار کرتا ہوں، پس مجھے بخش دے، کیونکہ تیرے سوا کوئی گناہوں کو بخشنے والا نہیں۔",
    english:
      "O Allah, You are my Lord, there is no god but You. You created me and I am Your servant, and I keep Your covenant and promise as much as I am able. I seek refuge in You from the evil of what I have done. I acknowledge Your blessing upon me, and I acknowledge my sin, so forgive me — for no one forgives sins except You.",
    reference: "Sahih al-Bukhari 6306",
    repeat: 1,
  },
  {
    id: "morning-radeetu",
    category: "Morning Azkar",
    title: "Contentment with Islam",
    arabic:
      "رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا",
    urdu:
      "میں اللہ کو رب مان کر، اسلام کو دین مان کر، اور محمد ﷺ کو نبی مان کر راضی ہوں۔",
    english:
      "I am pleased with Allah as my Lord, with Islam as my religion, and with Muhammad ﷺ as my Prophet.",
    reference: "Sunan Abu Dawud 1529, Jami` at-Tirmidhi 2623 — recite three times",
    repeat: 3,
  },
  {
    id: "evening-amsayna",
    category: "Evening Azkar",
    title: "Entering the evening",
    arabic:
      "أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ",
    urdu:
      "ہم نے شام کی اور ساری بادشاہت نے اللہ کے لیے شام کی، اور سب تعریف اللہ کے لیے ہے۔ اللہ کے سوا کوئی معبود نہیں، وہ اکیلا ہے، اس کا کوئی شریک نہیں، اسی کی بادشاہت ہے اور اسی کے لیے تعریف ہے اور وہ ہر چیز پر قادر ہے۔ اے میرے رب! میں تجھ سے اس رات کی بھلائی مانگتا ہوں اور اس کے بعد کی بھلائی، اور میں اس رات کے شر اور اس کے بعد کے شر سے تیری پناہ چاہتا ہوں۔ اے میرے رب! میں سستی اور بڑھاپے کی برائی سے تیری پناہ چاہتا ہوں۔ اے میرے رب! میں آگ کے عذاب اور قبر کے عذاب سے تیری پناہ چاہتا ہوں۔",
    english:
      "We have entered the evening and the whole kingdom has entered the evening for Allah. All praise is for Allah. There is no god but Allah alone, with no partner. His is the dominion and His is the praise, and He has power over all things. My Lord, I ask You for the good of this night and the good that follows it, and I seek refuge in You from the evil of this night and the evil that follows it. My Lord, I seek refuge in You from laziness and the evils of old age. My Lord, I seek refuge in You from the punishment of the Fire and the punishment of the grave.",
    reference: "Sahih Muslim 2723",
    repeat: 1,
  },
  {
    id: "evening-bismillah-harm",
    category: "Evening Azkar",
    title: "Protection from all harm",
    arabic:
      "بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ",
    urdu:
      "اللہ کے نام سے (شروع کرتا ہوں) جس کے نام کے ساتھ زمین و آسمان میں کوئی چیز نقصان نہیں پہنچا سکتی، اور وہ سننے والا، جاننے والا ہے۔",
    english:
      "In the Name of Allah, with whose Name nothing on earth or in the heaven can cause harm, and He is the All-Hearing, the All-Knowing.",
    reference: "Sunan Abu Dawud 5088, Jami` at-Tirmidhi 3388 — recite three times morning and evening",
    repeat: 3,
  },
  {
    id: "sleeping-bismika",
    category: "Sleeping Duas",
    title: "Before sleeping",
    arabic: "بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا",
    urdu: "اے اللہ! تیرے نام کے ساتھ میں مرتا ہوں اور جیتا ہوں۔",
    english: "In Your name, O Allah, I die and I live.",
    reference: "Sahih al-Bukhari 6324",
    repeat: 1,
  },
  {
    id: "sleeping-qini",
    category: "Sleeping Duas",
    title: "Protection from punishment",
    arabic: "اللَّهُمَّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ عِبَادَكَ",
    urdu: "اے اللہ! مجھے اپنے عذاب سے بچا جس دن تو اپنے بندوں کو اٹھائے گا۔",
    english:
      "O Allah, protect me from Your punishment on the Day You resurrect Your servants.",
    reference: "Sunan Abu Dawud 5045, Jami` at-Tirmidhi 3398 — recite three times",
    repeat: 3,
  },
  {
    id: "waking-alhamdu",
    category: "Waking Up Duas",
    title: "Upon waking up",
    arabic:
      "الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ",
    urdu:
      "سب تعریف اللہ کے لیے ہے جس نے ہمیں مارنے کے بعد زندہ کیا، اور اسی کی طرف اٹھ کر جانا ہے۔",
    english:
      "All praise is for Allah who gave us life after causing us to die, and to Him is the resurrection.",
    reference: "Sahih al-Bukhari 6312",
    repeat: 1,
  },
  {
    id: "food-before",
    category: "Food Duas",
    title: "Before eating",
    arabic: "بِسْمِ اللَّهِ وَعَلَى بَرَكَةِ اللَّهِ",
    urdu: "اللہ کے نام سے اور اللہ کی برکت کے ساتھ۔",
    english: "In the name of Allah and with the blessing of Allah.",
    reference: "Sunan Abu Dawud 3767, Jami` at-Tirmidhi 1858 (say 'Bismillah'; if forgotten, say 'Bismillahi fi awwalihi wa aakhirihi')",
    repeat: 1,
  },
  {
    id: "food-after",
    category: "Food Duas",
    title: "After eating",
    arabic:
      "الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنَا وَسَقَانَا وَجَعَلَنَا مُسْلِمِينَ",
    urdu:
      "سب تعریف اللہ کے لیے ہے جس نے ہمیں کھلایا، پلایا اور ہمیں مسلمان بنایا۔",
    english:
      "All praise is for Allah who fed us, gave us drink, and made us Muslims.",
    reference: "Sunan Abu Dawud 3850, Jami` at-Tirmidhi 3457",
    repeat: 1,
  },
  {
    id: "travel-safar",
    category: "Travel Duas",
    title: "Setting out on a journey",
    arabic:
      "سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ، وَإِنَّا إِلَى رَبِّنَا لَمُنْقَلِبُونَ، اللَّهُمَّ إِنَّا نَسْأَلُكَ فِي سَفَرِنَا هَذَا الْبِرَّ وَالتَّقْوَى، وَمِنَ الْعَمَلِ مَا تَرْضَى",
    urdu:
      "پاک ہے وہ ذات جس نے اس (سواری) کو ہمارے تابع کر دیا، حالانکہ ہم اسے قابو میں لانے والے نہ تھے، اور بے شک ہم اپنے رب کی طرف لوٹنے والے ہیں۔ اے اللہ! ہم اس سفر میں تجھ سے نیکی اور تقویٰ مانگتے ہیں اور وہ عمل جو تجھے پسند ہو۔",
    english:
      "Glory be to Him who has subjected this to us, and we could never have it by our own efforts. And indeed, to our Lord we shall return. O Allah, we ask You on this journey for righteousness and piety, and for deeds that please You.",
    reference: "Quran 43:13-14; Sahih Muslim 1342",
    repeat: 1,
  },
  {
    id: "protection-kalimat",
    category: "Protection Duas",
    title: "Perfect words of Allah",
    arabic: "أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ",
    urdu: "میں اللہ کے کامل کلمات کی پناہ چاہتا ہوں ہر اس چیز کے شر سے جو اس نے پیدا کی۔",
    english:
      "I seek refuge in the perfect words of Allah from the evil of what He has created.",
    reference: "Sahih Muslim 2708 — recite three times in the evening",
    repeat: 3,
  },
  {
    id: "protection-quls",
    category: "Protection Duas",
    title: "Al-Mu'awwidhat (the three Quls)",
    arabic:
      "قُلْ هُوَ اللَّهُ أَحَدٌ… قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ… قُلْ أَعُوذُ بِرَبِّ النَّاسِ…",
    urdu:
      "سورۃ الاخلاص، سورۃ الفلق اور سورۃ الناس پڑھیں — یہ ہر چیز سے کفایت کرتی ہیں۔",
    english:
      "Recite Surah Al-Ikhlas, Surah Al-Falaq and Surah An-Nas — they suffice as protection from everything.",
    reference: "Sunan Abu Dawud 5082, Jami` at-Tirmidhi 3575 — three times morning and evening. Full Arabic text is in the Quran section of this app (Surahs 112-114).",
    repeat: 3,
  },
  {
    id: "masjid-enter",
    category: "Masjid Duas",
    title: "Entering the masjid",
    arabic: "اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ",
    urdu: "اے اللہ! میرے لیے اپنی رحمت کے دروازے کھول دے۔",
    english: "O Allah, open for me the doors of Your mercy.",
    reference: "Sahih Muslim 713",
    repeat: 1,
  },
  {
    id: "masjid-leave",
    category: "Masjid Duas",
    title: "Leaving the masjid",
    arabic: "اللَّهُمَّ إِنِّي أَسْأَلُكَ مِنْ فَضْلِكَ",
    urdu: "اے اللہ! میں تجھ سے تیرا فضل مانگتا ہوں۔",
    english: "O Allah, I ask You of Your bounty.",
    reference: "Sahih Muslim 713",
    repeat: 1,
  },
  {
    id: "daily-leaving-home",
    category: "Daily Life Duas",
    title: "Leaving the home",
    arabic:
      "بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ",
    urdu:
      "اللہ کے نام سے، میں نے اللہ پر بھروسا کیا، اور گناہ سے بچنے کی طاقت اور نیکی کی توفیق اللہ ہی سے ہے۔",
    english:
      "In the name of Allah, I place my trust in Allah, and there is no power and no strength except with Allah.",
    reference: "Sunan Abu Dawud 5095, Jami` at-Tirmidhi 3426",
    repeat: 1,
  },
  {
    id: "daily-entering-home",
    category: "Daily Life Duas",
    title: "Entering the home",
    arabic:
      "بِسْمِ اللَّهِ وَلَجْنَا، وَبِسْمِ اللَّهِ خَرَجْنَا، وَعَلَى رَبِّنَا تَوَكَّلْنَا",
    urdu:
      "اللہ کے نام سے ہم داخل ہوئے اور اللہ کے نام سے ہم نکلے، اور اپنے رب پر ہم نے بھروسا کیا۔",
    english:
      "In the name of Allah we enter, and in the name of Allah we leave, and upon our Lord we place our trust.",
    reference: "Sunan Abu Dawud 5096 — then greet those in the home with salam",
    repeat: 1,
  },
];

// Standard published Urdu glosses of the 99 Names, keyed by number (1-99).
export const NAME_URDU_MEANINGS: Record<number, string> = {
  1: "نہایت رحم کرنے والا",
  2: "بڑا مہربان",
  3: "بادشاہ، مالک",
  4: "پاکیزہ، مقدس",
  5: "سلامتی دینے والا",
  6: "ایمان و امن عطا کرنے والا",
  7: "نگہبان و محافظ",
  8: "زبردست، غالب",
  9: "زبردستی اصلاح کرنے والا",
  10: "بڑائی والا",
  11: "پیدا کرنے والا",
  12: "وجود بخشنے والا",
  13: "صورت بنانے والا",
  14: "بہت بخشنے والا",
  15: "سب پر غالب",
  16: "بے پناہ عطا کرنے والا",
  17: "روزی دینے والا",
  18: "فیصلے کھولنے والا، فتح دینے والا",
  19: "سب کچھ جاننے والا",
  20: "روزی تنگ کرنے والا",
  21: "روزی کشادہ کرنے والا",
  22: "پست کرنے والا",
  23: "بلند کرنے والا",
  24: "عزت دینے والا",
  25: "ذلت دینے والا",
  26: "سب سننے والا",
  27: "سب دیکھنے والا",
  28: "فیصلہ کرنے والا حاکم",
  29: "انصاف کرنے والا",
  30: "نرمی کرنے والا، باریک بین",
  31: "ہر بات سے باخبر",
  32: "بردبار",
  33: "بڑی عظمت والا",
  34: "بہت معاف کرنے والا",
  35: "قدر دان، شکر قبول کرنے والا",
  36: "سب سے بلند",
  37: "سب سے بڑا",
  38: "حفاظت کرنے والا",
  39: "طاقت و روزی پہنچانے والا",
  40: "حساب لینے والا",
  41: "عظمت و جلال والا",
  42: "بزرگی و کرم والا",
  43: "نگرانی کرنے والا",
  44: "دعائیں قبول کرنے والا",
  45: "وسعت والا",
  46: "حکمت والا",
  47: "محبت کرنے والا",
  48: "بزرگی و عزت والا",
  49: "مردوں کو زندہ کرنے والا، رسول بھیجنے والا",
  50: "ہر جگہ حاضر و گواہ",
  51: "سچا، حق",
  52: "کارساز، وکیل",
  53: "طاقتور",
  54: "مضبوط و مستحکم",
  55: "مددگار و کارساز",
  56: "تعریف کے لائق",
  57: "ہر چیز گننے والا",
  58: "پہلی بار پیدا کرنے والا",
  59: "دوبارہ زندہ کرنے والا",
  60: "زندگی دینے والا",
  61: "موت دینے والا",
  62: "ہمیشہ زندہ",
  63: "سب کو قائم رکھنے والا",
  64: "ہر چیز کو پانے والا",
  65: "بزرگی والا",
  66: "اکیلا، یکتا",
  67: "اکیلا، منفرد",
  68: "بے نیاز، سب کے سہارے کا مرکز",
  69: "قدرت رکھنے والا",
  70: "کامل قدرت والا",
  71: "آگے کرنے والا",
  72: "پیچھے کرنے والا",
  73: "سب سے پہلا",
  74: "سب سے آخری",
  75: "ظاہر",
  76: "پوشیدہ",
  77: "حاکم و مالک",
  78: "سب سے بلند و برتر",
  79: "نیکی کرنے والا، احسان کرنے والا",
  80: "توبہ قبول کرنے والا",
  81: "بدلہ لینے والا",
  82: "درگزر کرنے والا",
  83: "بڑا شفیق و مہربان",
  84: "مملکت کا مالک",
  85: "جلال و کرم والا",
  86: "انصاف کرنے والا",
  87: "جمع کرنے والا",
  88: "بے نیاز",
  89: "بے نیاز کر دینے والا",
  90: "نقصان سے روکنے والا",
  91: "نقصان پہنچانے والا (عدل کے ساتھ)",
  92: "نفع دینے والا",
  93: "نور، روشنی",
  94: "ہدایت دینے والا",
  95: "بے مثال پیدا کرنے والا",
  96: "ہمیشہ باقی رہنے والا",
  97: "سب کا وارث",
  98: "سیدھا راستہ دکھانے والا",
  99: "صبر کرنے والا",
};

export interface PresetCity {
  city: string;
  country: string;
  latitude: number;
  longitude: number;
}

export const PRESET_CITIES: PresetCity[] = [
  { city: "Lahore", country: "Pakistan", latitude: 31.5497, longitude: 74.3436 },
  { city: "Karachi", country: "Pakistan", latitude: 24.8608, longitude: 67.0011 },
  { city: "Islamabad", country: "Pakistan", latitude: 33.7294, longitude: 73.0931 },
  { city: "Rawalpindi", country: "Pakistan", latitude: 33.5651, longitude: 73.0169 },
  { city: "Faisalabad", country: "Pakistan", latitude: 31.4504, longitude: 73.135 },
  { city: "Multan", country: "Pakistan", latitude: 30.1575, longitude: 71.5249 },
  { city: "Peshawar", country: "Pakistan", latitude: 34.0151, longitude: 71.5249 },
  { city: "Quetta", country: "Pakistan", latitude: 30.1798, longitude: 66.975 },
  { city: "Hyderabad", country: "Pakistan", latitude: 25.396, longitude: 68.3578 },
  { city: "Sialkot", country: "Pakistan", latitude: 32.4945, longitude: 74.5229 },
  { city: "Gujranwala", country: "Pakistan", latitude: 32.1877, longitude: 74.1945 },
  { city: "Makkah", country: "Saudi Arabia", latitude: 21.3891, longitude: 39.8579 },
  { city: "Madinah", country: "Saudi Arabia", latitude: 24.5247, longitude: 39.5692 },
  { city: "Dubai", country: "United Arab Emirates", latitude: 25.2048, longitude: 55.2708 },
  { city: "Abu Dhabi", country: "United Arab Emirates", latitude: 24.4539, longitude: 54.3773 },
  { city: "Doha", country: "Qatar", latitude: 25.2854, longitude: 51.531 },
  { city: "Riyadh", country: "Saudi Arabia", latitude: 24.7136, longitude: 46.6753 },
  { city: "Kuala Lumpur", country: "Malaysia", latitude: 3.139, longitude: 101.6869 },
  { city: "Istanbul", country: "Turkey", latitude: 41.0082, longitude: 28.9784 },
  { city: "London", country: "United Kingdom", latitude: 51.5074, longitude: -0.1278 },
  { city: "New York", country: "United States", latitude: 40.7128, longitude: -74.006 },
  { city: "Toronto", country: "Canada", latitude: 43.6532, longitude: -79.3832 },
  { city: "Delhi", country: "India", latitude: 28.6139, longitude: 77.209 },
  { city: "Dhaka", country: "Bangladesh", latitude: 23.8103, longitude: 90.4125 },
];

// Aladhan calculation methods (id -> name).
export const CALC_METHODS: { id: number; name: string }[] = [
  { id: 1, name: "University of Islamic Sciences, Karachi" },
  { id: 3, name: "Muslim World League" },
  { id: 4, name: "Umm Al-Qura University, Makkah" },
  { id: 2, name: "Islamic Society of North America (ISNA)" },
  { id: 5, name: "Egyptian General Authority of Survey" },
  { id: 8, name: "Gulf Region" },
  { id: 9, name: "Kuwait" },
  { id: 10, name: "Qatar" },
  { id: 11, name: "Majlis Ugama Islam, Singapore" },
  { id: 12, name: "Union Organization Islamic de France" },
  { id: 13, name: "Diyanet, Turkey" },
  { id: 0, name: "Shia Ithna-Ansari (Jafari)" },
  { id: 7, name: "Institute of Geophysics, Tehran" },
  { id: 15, name: "Moonsighting Committee Worldwide" },
];

export const RECITERS: { id: string; name: string }[] = [
  { id: "ar.alafasy", name: "Mishary Rashid Alafasy" },
  { id: "ar.husary", name: "Mahmoud Khalil Al-Husary" },
  { id: "ar.minshawi", name: "Mohamed Siddiq Al-Minshawi" },
  { id: "ar.mahermuaiqly", name: "Maher Al-Muaiqly" },
];

export const HADITH_COLLECTIONS: { id: string; name: string; arabic: string }[] = [
  { id: "bukhari", name: "Sahih al-Bukhari", arabic: "صحيح البخاري" },
  { id: "muslim", name: "Sahih Muslim", arabic: "صحيح مسلم" },
  { id: "abudawud", name: "Sunan Abu Dawud", arabic: "سنن أبي داود" },
  { id: "tirmidhi", name: "Jami' at-Tirmidhi", arabic: "جامع الترمذي" },
  { id: "nasai", name: "Sunan an-Nasa'i", arabic: "سنن النسائي" },
  { id: "ibnmajah", name: "Sunan Ibn Majah", arabic: "سنن ابن ماجه" },
];

// Fixed Hijri dates of major Islamic occasions (month, day).
export const ISLAMIC_OCCASIONS: { name: string; month: number; day: number; note: string }[] = [
  { name: "Islamic New Year", month: 1, day: 1, note: "1 Muharram" },
  { name: "Day of Ashura", month: 1, day: 10, note: "10 Muharram — fasting recommended (Muslim 1162)" },
  { name: "Mawlid (Birth of the Prophet ﷺ)", month: 3, day: 12, note: "12 Rabi' al-Awwal" },
  { name: "Isra and Mi'raj", month: 7, day: 27, note: "27 Rajab" },
  { name: "Mid-Sha'ban (Laylat al-Bara'ah)", month: 8, day: 15, note: "15 Sha'ban" },
  { name: "First day of Ramadan", month: 9, day: 1, note: "1 Ramadan" },
  { name: "Laylatul Qadr (odd nights, esp. 27th)", month: 9, day: 27, note: "Last ten nights of Ramadan (Bukhari 2017)" },
  { name: "Eid ul-Fitr", month: 10, day: 1, note: "1 Shawwal" },
  { name: "Day of Arafah", month: 12, day: 9, note: "9 Dhul-Hijjah — fasting recommended (Muslim 1162)" },
  { name: "Eid ul-Adha", month: 12, day: 10, note: "10 Dhul-Hijjah" },
];

export const TASBEEH_PRESETS: { arabic: string; transliteration: string }[] = [
  { arabic: "سُبْحَانَ اللَّهِ", transliteration: "SubhanAllah" },
  { arabic: "الْحَمْدُ لِلَّهِ", transliteration: "Alhamdulillah" },
  { arabic: "اللَّهُ أَكْبَرُ", transliteration: "Allahu Akbar" },
  { arabic: "أَسْتَغْفِرُ اللَّهَ", transliteration: "Astaghfirullah" },
  {
    arabic: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ",
    transliteration: "Durood Sharif (Allahumma salli 'ala Muhammad)",
  },
  { arabic: "لَا إِلَٰهَ إِلَّا اللَّهُ", transliteration: "La ilaha illallah" },
];

// Built-in content categories (kept in step with the client lists in
// views/Media.tsx); the admin can add more from the Categories manager,
// and those are merged in by getConstants.
export const ARTICLE_CATEGORIES = [
  "Stories of Prophets",
  "Islamic History",
  "Stories for Children",
  "Stories of Sahaba",
  "Islamic Lessons",
  "Articles",
] as const;

export const VIDEO_CATEGORIES = [
  "Quran Recitation",
  "Islamic Lectures",
  "Educational Videos",
  "Islamic Stories",
  "Nasheeds",
] as const;
