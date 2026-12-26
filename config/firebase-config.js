// config/firebase-config.js
// BoardQuest Firebase initialization (SDK 13.5.1)

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDXoRbhNz1ojBXux6dQRCk_CO5TUO3XPGs",
  authDomain: "boardquest.firebaseapp.com",
  projectId: "boardquest",
  storageBucket: "boardquest.firebasestorage.app",
  messagingSenderId: "253822894582",
  appId: "1:253822894582:web:cec65b602ea4dfd4f507d7"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
