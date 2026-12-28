// js/boardquest.js — Extracted from index.html (ES Module)
import { auth, db } from "../config/firebase-config.js";
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  query,
  where,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const QUESTIONS = [
  {
    q: "Which concentration term is independent of temperature?",
    opts: ["Molarity", "Molality", "Normality", "Volume percentage"],
    ans: 1,
    exp: "Molality depends on mass of solvent (kg), which does not change with temperature."
  },
  {
    q: "According to Henry's Law, a higher K_H value at a given pressure means:",
    opts: ["Higher gas solubility", "Lower gas solubility", "No effect on solubility", "Higher boiling point"],
    ans: 1,
    exp: "Since p = K_H · x, at constant pressure a larger K_H gives a smaller mole fraction x."
  },
  {
    q: "Which of the following is NOT a colligative property?",
    opts: ["Relative lowering of vapour pressure", "Elevation of boiling point", "Refractive index", "Osmotic pressure"],
    ans: 2,
    exp: "Colligative properties depend only on the number of solute particles; refractive index does not."
  },
  {
    q: "For a solute that undergoes dimerization in a solvent, the van 't Hoff factor (i) is:",
    opts: ["Greater than 1", "Equal to 1", "Less than 1", "Zero"],
    ans: 2,
    exp: "Association reduces the total number of particles in solution, so i < 1."
  },
  {
    q: "An ideal solution strictly obeys which law at all temperatures and concentrations?",
    opts: ["Henry's Law", "Raoult's Law", "Boyle's Law", "Faraday's Law"],
    ans: 1,
    exp: "Ideal solutions obey Raoult's Law over the entire range of composition with ΔH_mix = 0."
  },
  {
    q: "Which pair forms a solution with positive deviation from Raoult's Law?",
    opts: ["Acetone + Chloroform", "Ethanol + Acetone", "Nitric acid + Water", "HCl + Water"],
    ans: 1,
    exp: "Acetone breaks hydrogen bonds in ethanol, weakening A–B interactions (positive deviation)."
  },
  {
    q: "The SI unit of molarity is:",
    opts: ["mol/kg", "mol/L", "g/L", "mol·L"],
    ans: 1,
    exp: "Molarity is moles of solute per litre of solution (mol/L)."
  },
  {
    q: "Which method is best for determining the molar mass of proteins and polymers?",
    opts: ["Boiling point elevation", "Osmotic pressure", "Freezing point depression", "Relative lowering of vapour pressure"],
    ans: 1,
    exp: "Osmotic pressure is measurable at room temperature even for very dilute macromolecular solutions."
  },
  {
    q: "When red blood cells are placed in a hypertonic solution, they:",
    opts: ["Swell", "Shrink", "Stay the same", "Dissolve"],
    ans: 1,
    exp: "Water flows out of the cell into the more concentrated external solution (plasmolysis/crenation)."
  },
  {
    q: "For complete dissociation of KCl in dilute aqueous solution, the ideal van 't Hoff factor (i) is:",
    opts: ["1", "1.5", "2", "3"],
    ans: 2,
    exp: "KCl dissociates into 2 ions (K+ and Cl−), so the theoretical value of i is 2."
  }
];

const BADGE_DEFS = [
  { id: "first_sprint", label: "First Sprint", desc: "Complete any Quick Sprint" },
  { id: "combo_3", label: "On Fire", desc: "Hit a 3× answer combo" },
  { id: "boss_pass", label: "Boss Slayer", desc: "Pass a Boss Trial ≥ 75%" },
  { id: "xp_100", label: "Century Club", desc: "Earn 100+ total XP" }
];

const DEFAULT_STATE = {
  naisha: { name: "Naisha", xp: 140, streak: 4, stage: 1, badges: ["first_sprint", "combo_3", "xp_100"] },
  nirek: { name: "Nirek", xp: 90, streak: 3, stage: 0, badges: ["first_sprint"] },
  logs: [
    { student: "Naisha", quest: "Solutions (Ch. 1)", mode: "Boss Trial", score: 80, xp: 110 },
    { student: "Nirek", quest: "Solutions (Ch. 1)", mode: "Quick Sprint", score: 60, xp: 45 }
  ]
};

let state = JSON.parse(localStorage.getItem("boardquest_state") || "null") || structuredClone(DEFAULT_STATE);
let isDemo = false;
let currentRole = null;
let currentProfile = null;
let currentQuiz = null;

function saveState() {
  localStorage.setItem("boardquest_state", JSON.stringify(state));
}

function showView(id) {
  ["auth", "student", "quiz", "summary", "parent"].forEach(v => {
    document.getElementById(`view-${v}`).classList.toggle("hidden", v !== id);
  });
  document.getElementById("nav-controls").classList.toggle("hidden", id === "auth");
}

function updateHeaderButtons() {
  document.getElementById("role-switcher").classList.toggle("hidden", !isDemo);
  if (!isDemo) return;
  ["naisha", "nirek", "parent"].forEach(r => {
    const el = document.getElementById(`btn-demo-${r}`);
    if (!el) return;
    el.className = r === currentRole
      ? "px-2.5 py-1 rounded-md bg-indigo-600 text-white font-semibold"
      : "px-2.5 py-1 rounded-md text-slate-300 hover:text-white";
  });
}

function renderStudent() {
  const s = isDemo ? (state[currentRole] || state.naisha) : currentProfile;
  document.getElementById("stat-name").textContent = s.name;
  document.getElementById("stat-rank").textContent = s.stage >= 1 ? "Contender (Stage 1)" : "Apprentice (Stage 0)";
  document.getElementById("stat-xp").textContent = `${s.xp} XP`;
  document.getElementById("stat-streak").textContent = `${s.streak} Days`;
  document.getElementById("stat-badges").textContent = `${s.badges.length} / ${BADGE_DEFS.length}`;
  document.getElementById("quest-stage-badge").textContent = s.stage >= 1 ? "Stage 1 Unlocked" : "Stage 0 · Apprentice";

  document.getElementById("badges-grid").innerHTML = BADGE_DEFS.map(b => {
    const unlocked = s.badges.includes(b.id);
    return `
      <div class="p-3 rounded-xl border ${unlocked ? "bg-indigo-500/10 border-indigo-500/40" : "bg-slate-950/40 border-slate-800 opacity-50"}">
        <p class="font-semibold ${unlocked ? "text-indigo-200" : "text-slate-400"}">${b.label}</p>
        <p class="text-[11px] text-slate-400 mt-0.5">${b.desc}</p>
      </div>`;
  }).join("");
}

function renderParentDemo() {
  document.getElementById("parent-cards").innerHTML = ["naisha", "nirek"].map(k => {
    const s = state[k];
    return `
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold">${s.name}</h3>
          <span class="text-xs px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
            ${s.stage >= 1 ? "Contender" : "Apprentice"}
          </span>
        </div>
        <div class="grid grid-cols-3 gap-2 mt-4 text-center text-xs">
          <div class="bg-slate-800/70 rounded-xl p-2.5"><p class="text-slate-400">XP</p><p class="text-base font-bold text-amber-400 mt-0.5">${s.xp}</p></div>
          <div class="bg-slate-800/70 rounded-xl p-2.5"><p class="text-slate-400">Streak</p><p class="text-base font-bold text-orange-400 mt-0.5">${s.streak}d</p></div>
          <div class="bg-slate-800/70 rounded-xl p-2.5"><p class="text-slate-400">Badges</p><p class="text-base font-bold text-emerald-400 mt-0.5">${s.badges.length}</p></div>
        </div>
      </div>`;
  }).join("");

  document.getElementById("parent-log-body").innerHTML = state.logs.slice(0, 12).map(l => `
    <tr>
      <td class="py-2.5 pr-4 font-medium">${l.student}</td>
      <td class="py-2.5 pr-4">${l.quest}</td>
      <td class="py-2.5 pr-4">${l.mode}</td>
      <td class="py-2.5 pr-4 ${l.score >= 75 ? "text-emerald-400" : "text-amber-400"} font-semibold">${l.score}%</td>
      <td class="py-2.5 text-amber-300">+${l.xp} XP</td>
    </tr>`).join("");
}

async function renderParentLive() {
  const cardsEl = document.getElementById("parent-cards");
  const logBody = document.getElementById("parent-log-body");
  cardsEl.innerHTML = `<p class="text-xs text-slate-400">Loading students...</p>`;
  logBody.innerHTML = "";

  const students = [];
  const allLogs = [];

  const q = query(collection(db, "users"), where("supervisorUid", "==", auth.currentUser.uid));
  const snap = await getDocs(q);
  for (const docSnap of snap.docs) {
    const data = docSnap.data();
    students.push({ uid: docSnap.id, ...data });
    const attemptsSnap = await getDocs(collection(db, "users", docSnap.id, "attempts"));
    attemptsSnap.forEach(a => allLogs.push(a.data()));
  }

  if (students.length === 0) {
    cardsEl.innerHTML = `<div class="sm:col-span-2 bg-slate-900 border border-dashed border-slate-700 rounded-2xl p-6 text-center text-sm text-slate-400">No students have joined yet. Add their email above to invite them.</div>`;
    return;
  }

  cardsEl.innerHTML = students.map(s => `
    <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-lg font-bold">${s.name}</h3>
          <p class="text-[11px] text-slate-400">${s.email || ""}</p>
        </div>
        <span class="text-xs px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
          ${s.stage >= 1 ? "Contender" : "Apprentice"}
        </span>
      </div>
      <div class="grid grid-cols-3 gap-2 mt-4 text-center text-xs">
        <div class="bg-slate-800/70 rounded-xl p-2.5"><p class="text-slate-400">XP</p><p class="text-base font-bold text-amber-400 mt-0.5">${s.xp || 0}</p></div>
        <div class="bg-slate-800/70 rounded-xl p-2.5"><p class="text-slate-400">Streak</p><p class="text-base font-bold text-orange-400 mt-0.5">${s.streak || 0}d</p></div>
        <div class="bg-slate-800/70 rounded-xl p-2.5"><p class="text-slate-400">Badges</p><p class="text-base font-bold text-emerald-400 mt-0.5">${(s.badges || []).length}</p></div>
      </div>
    </div>`).join("");

  logBody.innerHTML = allLogs.slice(0, 20).map(l => `
    <tr>
      <td class="py-2.5 pr-4 font-medium">${l.student}</td>
      <td class="py-2.5 pr-4">${l.quest}</td>
      <td class="py-2.5 pr-4">${l.mode}</td>
      <td class="py-2.5 pr-4 ${l.score >= 75 ? "text-emerald-400" : "text-amber-400"} font-semibold">${l.score}%</td>
      <td class="py-2.5 text-amber-300">+${l.xp} XP</td>
    </tr>`).join("");
}

async function resolveLiveUser(user) {
  isDemo = false;
  const emailLower = (user.email || "").toLowerCase();
  const userRef = doc(db, "users", user.uid);
  const userSnap = await getDoc(userRef);

  // Check flat invite lookup table
  let inviteData = null;
  if (emailLower) {
    const invSnap = await getDoc(doc(db, "invites", emailLower));
    if (invSnap.exists()) inviteData = invSnap.data();
  }

  if (inviteData) {
    currentProfile = userSnap.exists()
      ? { ...userSnap.data(), role: "student", supervisorUid: inviteData.supervisorUid, name: userSnap.data().name || inviteData.studentName || emailLower.split("@")[0] }
      : { name: inviteData.studentName || emailLower.split("@")[0], email: emailLower, role: "student", supervisorUid: inviteData.supervisorUid, xp: 0, streak: 1, stage: 0, badges: [] };
    await setDoc(userRef, currentProfile, { merge: true });
    currentRole = "student";
    updateHeaderButtons();
    renderStudent();
    showView("student");
  } else {
    // Direct login (no invite) -> Supervisor / Parent
    currentProfile = userSnap.exists()
      ? { ...userSnap.data(), role: "supervisor" }
      : { name: user.displayName || emailLower.split("@")[0], email: emailLower, role: "supervisor" };
    await setDoc(userRef, currentProfile, { merge: true });
    currentRole = "parent";
    updateHeaderButtons();
    await renderParentLive();
    showView("parent");
  }
}

window.sendInvite = async () => {
  const name = document.getElementById("invite-name").value.trim();
  const email = document.getElementById("invite-email").value.trim().toLowerCase();
  const status = document.getElementById("invite-status");
  status.classList.remove("hidden");

  if (!email) {
    status.className = "text-xs mt-2 text-rose-400";
    status.textContent = "Please enter a student email address.";
    return;
  }

  if (isDemo) {
    status.className = "text-xs mt-2 text-amber-300";
    status.textContent = "Demo Mode: Sign in with your real Parent account to save invites to Firestore.";
    return;
  }

  try {
    await setDoc(doc(db, "invites", email), {
      supervisorUid: auth.currentUser.uid,
      studentName: name || email.split("@")[0],
      createdAt: serverTimestamp()
    });
    status.className = "text-xs mt-2 text-emerald-400";
    status.textContent = `Invite saved for ${email}. They will join automatically when they sign in.`;
    document.getElementById("invite-name").value = "";
    document.getElementById("invite-email").value = "";
  } catch (e) {
    status.className = "text-xs mt-2 text-rose-400";
    status.textContent = e.message;
  }
};

function popupXP(text) {
  const layer = document.getElementById("xp-float-layer");
  const el = document.createElement("div");
  el.className = "xp-popup text-amber-300 font-bold text-sm";
  el.textContent = text;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

window.enterDemo = (role) => {
  isDemo = true;
  currentRole = role;
  updateHeaderButtons();
  if (role === "parent") { renderParentDemo(); showView("parent"); }
  else { renderStudent(); showView("student"); }
};

window.switchDemoProfile = (role) => window.enterDemo(role);

window.handleEmailLogin = async () => {
  const email = document.getElementById("auth-email").value.trim();
  const pass = document.getElementById("auth-password").value;
  const err = document.getElementById("auth-error");
  err.classList.add("hidden");
  try {
    const cred = await signInWithEmailAndPassword(auth, email, pass);
    await resolveLiveUser(cred.user);
  } catch (e) {
    err.textContent = e.message;
    err.classList.remove("hidden");
  }
};

window.handleGoogleLogin = async () => {
  const err = document.getElementById("auth-error");
  err.classList.add("hidden");
  try {
    const cred = await signInWithPopup(auth, new GoogleAuthProvider());
    await resolveLiveUser(cred.user);
  } catch (e) {
    err.textContent = e.message;
    err.classList.remove("hidden");
  }
};

window.signOutApp = async () => {
  try { await signOut(auth); } catch (_) {}
  isDemo = false;
  currentRole = null;
  currentProfile = null;
  showView("auth");
};

window.startQuiz = (mode) => {
  const count = mode === "boss" ? 10 : 5;
  const pool = [...QUESTIONS].sort(() => Math.random() - 0.5).slice(0, count);
  currentQuiz = { mode, pool, idx: 0, correct: 0, combo: 0, maxCombo: 0, xp: 0, answered: false };
  document.getElementById("quiz-mode-label").textContent = mode === "boss" ? "Boss Trial (≥ 75% Gate)" : "Quick Sprint";
  showView("quiz");
  renderQuestion();
};

function renderQuestion() {
  const item = currentQuiz.pool[currentQuiz.idx];
  currentQuiz.answered = false;
  document.getElementById("quiz-progress").textContent = `Question ${currentQuiz.idx + 1} of ${currentQuiz.pool.length}`;
  document.getElementById("quiz-progress-bar").style.width = `${((currentQuiz.idx + 1) / currentQuiz.pool.length) * 100}%`;
  document.getElementById("combo-pill").textContent = `Combo: ${currentQuiz.combo}`;
  document.getElementById("quiz-question").textContent = item.q;
  document.getElementById("quiz-explanation").classList.add("hidden");
  document.getElementById("btn-next-q").classList.add("hidden");

  document.getElementById("quiz-options").innerHTML = item.opts.map((opt, i) => `
    <button onclick="answerQuestion(${i})" id="opt-${i}" class="w-full text-left px-4 py-3 rounded-xl border border-slate-700 bg-slate-800/70 hover:border-indigo-500 text-sm transition">
      ${opt}
    </button>`).join("");
}

window.answerQuestion = (i) => {
  if (currentQuiz.answered) return;
  currentQuiz.answered = true;
  const item = currentQuiz.pool[currentQuiz.idx];
  const exp = document.getElementById("quiz-explanation");

  if (i === item.ans) {
    currentQuiz.correct++;
    currentQuiz.combo++;
    currentQuiz.maxCombo = Math.max(currentQuiz.maxCombo, currentQuiz.combo);
    const gain = currentQuiz.combo >= 3 ? 15 : 10;
    currentQuiz.xp += gain;
    popupXP(`+${gain} XP${currentQuiz.combo >= 3 ? " Combo!" : ""}`);
    document.getElementById(`opt-${i}`).className = "w-full text-left px-4 py-3 rounded-xl border border-emerald-500 bg-emerald-500/20 text-sm";
    exp.className = "mb-5 p-3.5 rounded-xl text-sm border border-emerald-500/30 bg-emerald-500/10 text-emerald-200";
    exp.textContent = `Correct! ${item.exp}`;
  } else {
    currentQuiz.combo = 0;
    document.getElementById(`opt-${i}`).className = "w-full text-left px-4 py-3 rounded-xl border border-rose-500 bg-rose-500/20 text-sm";
    document.getElementById(`opt-${item.ans}`).className = "w-full text-left px-4 py-3 rounded-xl border border-emerald-500 bg-emerald-500/15 text-sm";
    exp.className = "mb-5 p-3.5 rounded-xl text-sm border border-rose-500/30 bg-rose-500/10 text-rose-200";
    exp.textContent = `Not quite. ${item.exp}`;
  }

  document.getElementById("combo-pill").textContent = `Combo: ${currentQuiz.combo}`;
  document.getElementById("btn-next-q").classList.remove("hidden");
};

window.nextQuestion = async () => {
  if (currentQuiz.idx + 1 < currentQuiz.pool.length) {
    currentQuiz.idx++;
    renderQuestion();
  } else {
    const pct = Math.round((currentQuiz.correct / currentQuiz.pool.length) * 100);
    const s = isDemo ? (state[currentRole] || state.naisha) : currentProfile;
    s.xp = (s.xp || 0) + currentQuiz.xp;
    s.badges = s.badges || [];
    if (currentQuiz.mode === "sprint" && !s.badges.includes("first_sprint")) s.badges.push("first_sprint");
    if (currentQuiz.maxCombo >= 3 && !s.badges.includes("combo_3")) s.badges.push("combo_3");
    if (s.xp >= 100 && !s.badges.includes("xp_100")) s.badges.push("xp_100");
    const passedBoss = currentQuiz.mode === "boss" && pct >= 75;
    if (passedBoss) {
      s.stage = Math.max(s.stage || 0, 1);
      if (!s.badges.includes("boss_pass")) s.badges.push("boss_pass");
    }

    const logEntry = {
      student: s.name,
      quest: "Solutions (Ch. 1)",
      mode: currentQuiz.mode === "boss" ? "Boss Trial" : "Quick Sprint",
      score: pct,
      xp: currentQuiz.xp
    };

    if (isDemo) {
      state.logs.unshift(logEntry);
      saveState();
    } else if (auth.currentUser) {
      await setDoc(doc(db, "users", auth.currentUser.uid), { xp: s.xp, stage: s.stage || 0, badges: s.badges }, { merge: true });
      await addDoc(collection(db, "users", auth.currentUser.uid, "attempts"), {
        ...logEntry,
        boardId: "CBSE",
        gradeId: "12",
        createdAt: serverTimestamp()
      });
    }

    document.getElementById("summary-title").textContent = passedBoss ? "Boss Trial Cleared!" : "Session Complete";
    document.getElementById("summary-subtitle").textContent = passedBoss
      ? "Stage 1 (Contender) is now unlocked!"
      : "Keep practicing to push past the 75% mastery gate.";
    document.getElementById("summary-score").textContent = `${pct}%`;
    document.getElementById("summary-xp").textContent = `+${currentQuiz.xp}`;
    document.getElementById("summary-gate").textContent = currentQuiz.mode === "boss" ? (passedBoss ? "Passed" : "Retry") : "Logged";
    renderStudent();
    showView("summary");
  }
};

window.exitQuiz = () => showView("student");
window.showView = showView;
