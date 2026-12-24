# مقامی ریکارڈ سے Cloud Firestore تک منتقلی — منصوبہ

## مقصد
موجودہ ایپ کے `atif_namaz_demo_v1` localStorage ریکارڈ کو ضائع کیے بغیر، استاد کی تصدیق کے بعد اسی مسجد کے Cloud Firestore ریکارڈ میں منتقل کرنا۔

## موجودہ مقامی ساخت
- `mosque`, `mosquePhone`, `teacherName`: مسجد اور استاد کی بنیادی معلومات۔
- `students[]`: ہر بچے کا `id`, `name`, `short`, `father`, `phone`, `serial`, `created`۔
- `attendance`: `YYYY-MM-DD|نماز` کلید کے تحت بچے کی ID سے `حاضر` یا `غیر حاضر`۔
- `messages[]`: `studentId`, `type`, `text`, `date`, `createdAt`۔
- `feedback[]`: مقامی رائے/فیڈبیک۔
- `teacherPhoto`: تصویر کا local data URL؛ یہ فی الحال مقامی ہی رہے گی۔

## مجوزہ Firestore نقشہ
- `mosques/{mosqueId}`: مسجد کا نام، رابطہ، `ownerUid`, `activeTeacherUid`, `pendingTeacherPhone`۔
- `mosques/{mosqueId}/children/{childId}`: بچے کی معلومات، موجودہ مقامی ID کو برقرار رکھتے ہوئے۔
- `mosques/{mosqueId}/attendance/{date_prayer_childId}`: تاریخ، نماز، بچے کی ID اور حاضری۔
- `mosques/{mosqueId}/messages/{messageId}`: والدین کے پیغامات، تصدیق شدہ فون اور pending status۔
- `feedback`: پہلے مرحلے میں مقامی رہے گا؛ اسے مسجد کے ریکارڈ یا حساس بچے کے ڈیٹا کے ساتھ خودکار طور پر اپ لوڈ نہیں کیا جائے گا۔

## محفوظ منتقلی کے لازمی مراحل
1. پہلے صارف کے موبائل پر JSON بیک اپ بنائیں اور اسے محفوظ رکھنے کی ہدایت دیں۔
2. Firebase Phone OTP سے موجودہ استاد کی شناخت تصدیق کریں۔
3. نئی مسجد کے لیے ایک مستقل `mosqueId` بنائیں؛ مسجد کے ہر ریکارڈ میں یہی ID استعمال ہو۔
4. بچوں، حاضری اور پیغامات کو Firestore میں چھوٹے batch میں منتقل کریں؛ کامیابی کی گنتی اور غلطیوں کا خلاصہ دکھائیں۔
5. سرور پر ریکارڈ کی گنتی اور IDs کا موازنہ مکمل ہونے تک مقامی `atif_namaz_demo_v1` کو نہ مٹائیں اور نہ overwrite کریں۔
6. کامیاب منتقلی کے بعد بھی مقامی JSON بیک اپ صارف کے پاس رہے۔
7. صرف واضح تصدیق کے بعد ایپ آن لائن Firestore کو بنیادی ذریعہ بنائے؛ مقامی کیش/آف لائن رویہ الگ سے ٹیسٹ ہو۔

## ابھی کیا نہیں کرنا
- مقامی ڈیٹا خودکار طور پر حذف یا صاف نہیں کرنا۔
- پرانے root-level `children` collection کو نہ بدلنا؛ اس میں موجود test document برقرار رہے۔
- `firestore.rules` کو Firebase Console میں ابھی Publish نہ کرنا؛ پہلے ایپ انضمام اور Emulator tests مکمل ہوں۔
- `teacherPhoto` کو Firestore میں data URL کی صورت میں اپ لوڈ نہ کرنا۔
- demo QR `ATIF-DEMO:` کو حقیقی والدین کی رسائی نہ سمجھنا؛ حقیقی QR صرف بے ترتیب ID/محفوظ لنک استعمال کرے گا۔

## مکمل ہونے کی شرط
منتقلی تبھی مکمل مانی جائے گی جب اصل استاد OTP سے لاگ اِن ہو، صرف اپنی مسجد دیکھ سکے، مقامی اور سرور ریکارڈ کی گنتی ملے، اور قواعد کے ٹیسٹ کامیاب ہوں۔ اس سے پہلے ایپ کو حقیقی آن لائن حاضری ایپ ظاہر نہیں کرنا۔
