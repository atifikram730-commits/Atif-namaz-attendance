# عاطف نماز حاضری — Firestore حفاظتی بنیاد

یہ فائلیں پہلے مرحلے کی حفاظتی تیاری ہیں۔ انہیں Firebase Console میں ابھی Publish نہ کریں؛ پہلے ایپ کے ڈیٹا کو اسی ساخت کے مطابق جوڑنا اور Rules کا Emulator/ٹیسٹ میں جائزہ لینا ضروری ہے۔

## کون سا ڈیٹابیس؟
Firebase Console میں موجود Cloud Firestore کا `(default)` database استعمال ہوگا۔ نیا database بنانے کی ضرورت نہیں۔ پہلے سے موجود root-level `children` collection اور اس کے test document کو اس مرحلے میں نہ مٹائیں؛ نئی ایپ کا مجوزہ ڈیٹا الگ `mosques/{mosqueId}/...` راستے میں ہوگا۔

## مجوزہ ڈیٹا کی ساخت

- `teacherProfiles/{uid}`: استاد کی نجی شناختی دستاویز، جس میں صرف `mosqueId`، تصدیق شدہ `phoneNumber` اور `createdAt` ہوں گے۔ اسے صرف موجودہ فعال استاد پڑھ سکتا ہے؛ سابق استاد کی منتقلی کے بعد رسائی بند ہو جاتی ہے۔
- `mosques/{mosqueId}`: مسجد کا نام، فون، اصل تخلیق کنندہ `ownerUid`، موجودہ ذمہ دار استاد `activeTeacherUid`، اور منتقلی کے دوران `pendingTeacherPhone`۔
- `mosques/{mosqueId}/children/{childId}`: بچے کا ریکارڈ اور `guardianPhones` کی فہرست (زیادہ سے زیادہ دو تصدیق شدہ والدین/سرپرست نمبر)۔
- `mosques/{mosqueId}/attendance/{recordId}`: `childId`، تاریخ، نماز اور حاضری۔
- `mosques/{mosqueId}/messages/{messageId}`: والدین کے پیغامات؛ والدین صرف اپنے منسلک بچے کے لیے `pending` پیغام بھیج سکیں گے۔

## استاد کے اکاؤنٹ کی مسجد سے وابستگی

مسجد بناتے وقت `mosques/{mosqueId}` اور `teacherProfiles/{uid}` ایک ہی Firestore batch/transaction میں لکھنا لازمی ہے۔ اس سے استاد اگلی بار اپنے UID کے ذریعے اپنی مسجد تلاش کر سکتا ہے۔ مسجد کی منتقلی قبول کرتے وقت بھی مسجد کا `activeTeacherUid` بدلنے اور نئے استاد کا `teacherProfiles/{uid}` بنانے کا عمل ایک ہی batch میں ہونا چاہیے۔ پروفائل اکیلا بنا کر کسی مسجد پر قبضہ نہیں کیا جا سکتا؛ Rules دونوں دستاویزات کو ایک ساتھ چیک کرتے ہیں۔

## استاد کی منتقلی

1. موجودہ استاد اپنے اکاؤنٹ سے نئے استاد کا تصدیق شدہ موبائل نمبر (E.164 فارمیٹ، مثلاً `+91...`) درج کرے گا اور `pendingTeacherPhone` محفوظ کرے گا۔
2. نیا استاد اسی موبائل نمبر پر فون OTP سے سائن اِن کرکے دعوت قبول کرے گا؛ کسی UID کو تلاش یا شیئر کرنے کی ضرورت نہیں ہوگی۔
3. قبول ہونے پر `activeTeacherUid` نئے استاد کی UID ہو جائے گی اور `pendingTeacherPhone` خالی ہو جائے گا۔
4. اس کے بعد پرانا استاد فعال استاد نہیں رہے گا، اس لیے اسے ترمیم کی اجازت نہیں ہوگی۔ مسجد کے پرانے ریکارڈ اسی مسجد کے اندر برقرار رہیں گے۔

## اہم حفاظتی نوٹس

- فون OTP کے لیے Firebase Authentication میں Phone provider فعال ہونا چاہیے؛ والدین کے نمبر E.164 فارمیٹ میں محفوظ ہوں، مثلاً `+91...`۔
- استاد اور والدین کے حقوق صرف اسکرین چھپانے سے محفوظ نہیں ہوتے؛ اصل پابندی Firestore Rules نافذ کرتے ہیں۔
- والدین کے پیغامات حاضری نہیں بدلتے؛ حاضری صرف موجودہ استاد بدل سکتا ہے۔
- یہ Rules ابھی ایپ کے موجودہ localStorage ڈیمو کو خودکار طور پر Firebase میں منتقل نہیں کرتے۔ موجودہ `atif_namaz_demo_v1` ڈیٹا کو الگ، محفوظ migration مرحلے میں سنبھالنا ہوگا۔
- کسی بھی صورت میں `allow read, write: if true` استعمال نہ کریں۔
- Rules کو Console میں Publish کرنے سے پہلے Firebase Emulator یا Rules Playground میں اجازت/ممانعت کے تمام حالات ٹیسٹ کریں۔
- یہ پہلا حفاظتی مسودہ ہے؛ حتمی انضمام سے پہلے rules tests، phone-number normalization، invitation expiry/withdrawal اور concurrent transfer حالات کی جانچ باقی ہے।
