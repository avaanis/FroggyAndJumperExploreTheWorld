
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyDIpggzLkKPtGN7JZZfA5oIpC9avKs0eGg",
  authDomain: "froggyandjumper-3124.firebaseapp.com",
  databaseURL: "https://froggyandjumper-3124-default-rtdb.firebaseio.com",
  projectId: "froggyandjumper-3124",
  storageBucket: "froggyandjumper-3124.firebasestorage.app",
  messagingSenderId: "593497381650",
  appId: "1:593497381650:web:409e13238c2ebb5eeeb1cb",
  measurementId: "G-3PVW3F2JWE"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getDatabase(app);
export default app;
