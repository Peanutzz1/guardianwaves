// Firebase Configuration for React Native
import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyAbVNA09E5yHKOpdwUTax_0yv1SfJxvEO4",
  authDomain: "guardianwaves-68df1.firebaseapp.com",
  projectId: "guardianwaves-68df1",
  storageBucket: "guardianwaves-68df1.appspot.com",
  messagingSenderId: "268881505490",
  appId: "1:268881505490:web:67983a7869fae4c2af110b",
  measurementId: "G-H2W1ZSWCK2"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);

console.log('🔥 Firebase initialized successfully');

export { app, db, storage };

