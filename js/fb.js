// 共用：Firebase 初始化、Google 登入、會員資料、頂列的使用者區塊
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAo_rH_K7KqQprYohKr0Tro6pnjSzZDWQE",
  authDomain: "gc-lab-b2ffc.firebaseapp.com",
  projectId: "gc-lab-b2ffc",
  storageBucket: "gc-lab-b2ffc.firebasestorage.app",
  messagingSenderId: "80010095637",
  appId: "1:80010095637:web:8c3ca4410d385ce0b8b21c"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

const HINT = "gc.signedIn";
export const wasSignedIn = () => { try { return localStorage.getItem(HINT) === "1"; } catch (e) { return false; } };
const setHint = on => { try { on ? localStorage.setItem(HINT, "1") : localStorage.removeItem(HINT); } catch (e) {} };

export async function login() {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: "select_account" });
  try { await signInWithPopup(auth, p); }
  catch (e) {
    if (e && (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment")) return signInWithRedirect(auth, p);
    if (e && e.code === "auth/popup-closed-by-user") return;
    throw e;
  }
}
export async function logout() { setHint(false); await signOut(auth); location.href = "index.html?tour=1"; }

// 好友代碼：6 碼，避開容易看錯的字
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), n => ALPHA[n % ALPHA.length]).join("");

async function ensureProfile(u) {
  const ref = doc(db, "users", u.uid);
  const snap = await getDoc(ref);
  const name = (u.displayName || "會員").slice(0, 40), photo = (u.photoURL || "").slice(0, 500);
  if (snap.exists()) {
    const p = snap.data();
    if (p.name !== name || p.photo !== photo) { await updateDoc(ref, { name, photo }); p.name = name; p.photo = photo; }
    return p;
  }
  for (let t = 0; t < 5; t++) {
    const code = newCode();
    try { await setDoc(doc(db, "codes", code), { uid: u.uid }); }
    catch (e) { continue; }            // 代碼被用過了，換一個
    const p = { name, photo, code, createdAt: serverTimestamp() };
    await setDoc(ref, p);
    return p;
  }
  throw new Error("建立好友代碼失敗，請重新整理再試一次。");
}

// cb(user, profile)；沒登入時 cb(null, null)
export function onUser(cb) {
  getRedirectResult(auth).catch(() => {});
  return onAuthStateChanged(auth, async u => {
    if (!u) { setHint(false); cb(null, null); return; }
    setHint(true);
    let p = null;
    try { p = await ensureProfile(u); } catch (e) { console.error(e); }
    cb(u, p);
  });
}

// 別人的名字和頭像（有快取）
const cache = new Map();
export function profile(uid) {
  if (!cache.has(uid)) cache.set(uid, getDoc(doc(db, "users", uid)).then(s => s.exists() ? s.data() : { name: "已離開的會員", photo: "" }).catch(() => ({ name: "會員", photo: "" })));
  return cache.get(uid);
}

export function avatar(p, size = 32) {
  const el = document.createElement("span");
  el.className = "av"; el.style.width = el.style.height = size + "px";
  if (p && typeof p.photo === "string" && p.photo.startsWith("https://")) {
    const img = document.createElement("img"); img.src = p.photo; img.alt = ""; img.referrerPolicy = "no-referrer";
    img.onerror = () => { img.remove(); el.textContent = ((p && p.name) || "?").slice(0, 1); };
    el.appendChild(img);
  } else el.textContent = ((p && p.name) || "?").slice(0, 1);
  return el;
}

// 頂列右邊：頭像、名字、登出
export function userChip(box, u, p) {
  box.replaceChildren();
  if (!u) return;
  const w = document.createElement("span"); w.className = "me";
  const n = document.createElement("span"); n.className = "me-name"; n.textContent = (p && p.name) || u.displayName || "會員";
  const b = document.createElement("button"); b.type = "button"; b.textContent = "登出"; b.onclick = logout;
  w.append(avatar(p || { name: u.displayName, photo: u.photoURL }, 28), n, b);
  box.appendChild(w);
}
