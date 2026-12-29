/* Firebase web-app configuration. These identifiers are intended for client-side use.
   Never place service-account private keys or Admin SDK credentials in this file. */
(function(){
  const firebaseConfig = {
    apiKey: "AIzaSyAyFk297NUHxWCmt-1SaIug4snr36W6hF8",
    authDomain: "atif-namaz-hajri.firebaseapp.com",
    projectId: "atif-namaz-hajri",
    storageBucket: "atif-namaz-hajri.firebasestorage.app",
    messagingSenderId: "799690122270",
    appId: "1:799690122270:web:65d51b737fb49713dcfa0f",
    measurementId: "G-J2FTHXQSER"
  };
  try {
    if (!window.firebase) throw new Error('Firebase SDK لوڈ نہیں ہوا');
    const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(firebaseConfig);
    const auth = firebase.auth();
    const firestore = firebase.firestore();
    // Google provider foundation. Sign-in is not enabled in the UI until
    // teacher, guardian-link, transfer, and Firestore-rule migration is complete.
    const googleProvider = new firebase.auth.GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    window.atifFirebase = { app, auth, firestore, googleProvider };
    const el = document.getElementById('firebaseStatus');
    if (el) el.textContent = 'Firebase ایپ شروع ہو گئی ہے۔ Google لاگ اِن کی تیاری جاری ہے؛ حفاظتی قواعد کی حتمی جانچ اور منظوری کے بعد فعال ہوگا۔';
  } catch (err) {
    console.error('Firebase initialization:', err);
    const el = document.getElementById('firebaseStatus');
    if (el) el.textContent = 'Firebase شروع نہیں ہو سکا۔ انٹرنیٹ اور Firebase SDK لوڈ ہونے کی جانچ کریں۔';
  }
})();
