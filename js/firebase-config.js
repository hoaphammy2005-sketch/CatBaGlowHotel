import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyDW6BXs3p5JLb60K1tqdigZ85xg08IfiTE",
    authDomain: "catbaglowhotel-d83ad.firebaseapp.com",
    projectId: "catbaglowhotel-d83ad",
    storageBucket: "catbaglowhotel-d83ad.firebasestorage.app",
    messagingSenderId: "1097745888230",
    appId: "1:1097745888230:web:52263e505e4fb262401c27"
};

export const ADMIN_EMAILS = ["catba@adminglowhotel.com"];

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
