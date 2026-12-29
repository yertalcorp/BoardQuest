// js/boardquest.js — BoardQuest Client Engine (Exact Contract Match)
import { auth, db } from "../config/firebase-config.js";
import { seedSubjectChapters } from "./seed-boardquest.js";
import {
  signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, signOut
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  collection, doc, getDoc, getDocs, setDoc, addDoc, query, where, serverTimestamp, updateDoc, arrayUnion
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const OPTION_KEYS = ["A", "B", "C", "D"];
let currentRole = null;
let currentProfile = null;
let activeSyllabusId = null;
let activeChapterId = null;
let activeSubjectId = "cbse-12-chem";
let activeConcepts = [];
let activeQuiz = null;
let sentInvitesCache = new Map(); // email_lower -> invite doc data

function showView(id) {
  ["auth", "admin", "student", "quiz", "summary", "parent"].forEach(v => {
    document.getElementById(`view-${v}`)?.classList.toggle("hidden", v !== id);
  });
  document.getElementById("nav-controls")?.classList.toggle("hidden", id === "auth");
}

async function hydrateQuestion(qDoc) {
  const q = qDoc.data();
  const [optSnap, ansSnap, solSnap] = await Promise.all([
    getDocs(query(collection(db, "question_options"), where("question_id", "==", qDoc.id))),
    getDoc(doc(db, "answers", `ans-${qDoc.id}`)),
    getDocs(query(collection(db, "solution_sets"), where("question_id", "==", qDoc.id), where("is_canonical", "==", true)))
  ]);
  const opts = optSnap.docs.map(d => d.data()).sort((a, b) => a.option_key.localeCompare(b.option_key));
  const correctKey = ansSnap.exists() ? ansSnap.data().correct_option_key : "A";
  let steps = [];
  if (!solSnap.empty) {
    const stepSnap = await getDocs(query(collection(db, "question_steps"), where("solution_set_id", "==", solSnap.docs[0].id)));
    steps = stepSnap.docs.map(d => d.data()).sort((a, b) => a.step_no - b.step_no).map(s => s.step_text);
  }
  return {
    id: qDoc.id,
    concept_id: q.primary_concept_id,
    difficulty_level: q.difficulty_level,
    stem_text: q.stem_text,
    explanation: q.explanation || "",
    opts,
    correctKey,
    steps
  };
}

async function loadActiveChapterAndConcepts(subjectId) {
  activeSubjectId = subjectId;
  const sylSnap = await getDocs(query(
    collection(db, "syllabus_editions"),
    where("subject_id", "==", subjectId),
    where("is_current", "==", true)
  ));
  if (sylSnap.empty) return [];
  activeSyllabusId = sylSnap.docs[0].id;

  const scSnap = await getDocs(query(collection(db, "syllabus_chapters"), where("syllabus_id", "==", activeSyllabusId)));
  if (scSnap.empty) return [];
  const first = scSnap.docs.map(d => d.data()).sort((a, b) => a.chapter_number - b.chapter_number)[0];
  activeChapterId = first.chapter_id;

  const cSnap = await getDocs(query(collection(db, "concepts"), where("chapter_id", "==", activeChapterId)));
  activeConcepts = cSnap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.concept_code.localeCompare(b.concept_code));
  return activeConcepts;
}

window.loadAndStartQuiz = async (difficulty = "easy", isExam = false) => {
  await loadActiveChapterAndConcepts(activeSubjectId);
  if (!activeConcepts.length) {
    alert("No seeded concepts found for this chapter yet. Seed it from the Admin Console first.");
    return;
  }
  const conceptIds = activeConcepts.map(c => c.id);
  const qSnap = await getDocs(query(
    collection(db, "questions"),
    where("primary_concept_id", "in", conceptIds.slice(0, 10)),
    where("is_active", "==", true)
  ));
  const filtered = qSnap.docs.filter(d => {
    const data = d.data();
    return isExam ? data.exam_scope === "chapter_exam_20" : data.difficulty_level === difficulty && !data.exam_scope;
  });
  const pool = await Promise.all(filtered.map(hydrateQuestion));
  activeQuiz = { pool, idx: 0, correct: 0, difficulty, isExam, answered: false };
  showView("quiz");
  renderQuestion();
};

function renderQuestion() {
  const item = activeQuiz.pool[activeQuiz.idx];
  const concept = activeConcepts.find(c => c.id === item.concept_id);
  activeQuiz.answered = false;
  document.getElementById("quiz-mode-label").textContent = `${concept ? concept.concept_code + " · " + concept.title : item.concept_id}`;
  document.getElementById("quiz-progress").textContent = `Question ${activeQuiz.idx + 1} of ${activeQuiz.pool.length}`;
  document.getElementById("quiz-question").textContent = item.stem_text;
  document.getElementById("quiz-explanation").classList.add("hidden");
  document.getElementById("btn-next-q").classList.add("hidden");
  document.getElementById("quiz-options").innerHTML = item.opts.map(o => `
    <button onclick="answerQuestion('${o.option_key}')" id="opt-${o.option_key}" class="w-full text-left px-4 py-3 rounded-xl border border-slate-700 bg-slate-800/70 hover:border-indigo-500 text-sm">
      <span class="font-semibold text-indigo-300 mr-2">${o.option_key}.</span>${o.option_text}
    </button>`).join("");
}

window.answerQuestion = (chosenKey) => {
  if (activeQuiz.answered) return;
  activeQuiz.answered = true;
  const item = activeQuiz.pool[activeQuiz.idx];
  const exp = document.getElementById("quiz-explanation");
  const ok = chosenKey === item.correctKey;
  if (ok) activeQuiz.correct++;
  document.getElementById(`opt-${chosenKey}`).className = ok
    ? "w-full text-left px-4 py-3 rounded-xl border border-emerald-500 bg-emerald-500/20 text-sm"
    : "w-full text-left px-4 py-3 rounded-xl border border-rose-500 bg-rose-500/20 text-sm";
  if (!ok) document.getElementById(`opt-${item.correctKey}`).className = "w-full text-left px-4 py-3 rounded-xl border border-emerald-500 bg-emerald-500/15 text-sm";
  exp.className = "mb-5 p-3.5 rounded-xl text-xs border border-slate-700 bg-slate-950/60 text-slate-300";
  exp.innerHTML = `<strong>${ok ? "Correct!" : "Review:"}</strong> ${item.explanation}<br/>${item.steps.join(" ")}`;
  document.getElementById("btn-next-q").classList.remove("hidden");
};

window.nextQuestion = async () => {
  if (activeQuiz.idx + 1 < activeQuiz.pool.length) {
    activeQuiz.idx++;
    renderQuestion();
    return;
  }
  const pct = Math.round((activeQuiz.correct / activeQuiz.pool.length) * 100);
  if (auth.currentUser) {
    await addDoc(collection(db, "users", auth.currentUser.uid, "attempts"), {
      student: currentProfile?.name || "Student",
      quest: activeChapterId,
      mode: activeQuiz.isExam ? "chapter_exam_20" : activeQuiz.difficulty,
      board_id: "cbse",
      grade_id: "cbse-12",
      subject_id: activeSubjectId,
      syllabus_id: activeSyllabusId,
      chapter_id: activeChapterId,
      score: pct,
      xp: pct >= 75 ? 50 : 20,
      createdAt: serverTimestamp()
    });
  }
  document.getElementById("summary-score").textContent = `${pct}%`;
  showView("summary");
};

window.seedSelectedSubject = async () => {
  const status = document.getElementById("admin-status");
  const subjectId = document.getElementById("admin-subject-select").value;
  const seedStarterBank = document.getElementById("admin-seed-bank").checked;
  status.classList.remove("hidden");
  try {
    const res = await seedSubjectChapters(subjectId, { seedStarterBank });
    status.className = "text-xs mt-3 text-emerald-400";
    status.textContent = `Seeded ${res.count} entries for ${res.subjectId} (${res.writes} writes).`;
  } catch (e) {
    status.className = "text-xs mt-3 text-rose-400";
    status.textContent = e.message;
  }
};

window.handleEmailLogin = async () => {
  const cred = await signInWithEmailAndPassword(auth, document.getElementById("auth-email").value.trim(), document.getElementById("auth-password").value);
  await resolveLiveUser(cred.user);
};
window.handleGoogleLogin = async () => resolveLiveUser((await signInWithPopup(auth, new GoogleAuthProvider())).user);
window.signOutApp = async () => { await signOut(auth); showView("auth"); };
window.showView = showView;

import {
  collection, doc, getDoc, getDocs, setDoc, updateDoc, addDoc, query, where, arrayUnion, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

let sentInvitesCache = new Map(); // email_lower -> invite doc data

window.toggleStudentAssignFields = () => {
  const role = document.getElementById("invite-role")?.value || "student";
  document.getElementById("invite-student-fields")?.classList.toggle("hidden", role !== "student");
};

// Swaps the top button between "Invite" and "Remind" live as you type
window.checkInviteInputState = () => {
  const emailLower = (document.getElementById("invite-email")?.value || "").trim().toLowerCase();
  const btn = document.getElementById("btn-invite-submit");
  if (!btn) return;
  const existing = sentInvitesCache.get(emailLower);
  if (existing && existing.status !== "accepted") {
    btn.textContent = "Remind";
    btn.className = "bg-amber-600 hover:bg-amber-500 text-sm font-semibold px-5 py-2 rounded-xl transition";
  } else {
    btn.textContent = "Invite";
    btn.className = "bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold px-5 py-2 rounded-xl transition";
  }
};

function setInviteStatus(msg, isError = false) {
  const el = document.getElementById("invite-status");
  if (!el) return;
  el.classList.remove("hidden");
  el.className = `text-xs ${isError ? "text-rose-400" : "text-emerald-400"}`;
  el.textContent = msg;
}

window.loadSentInvites = async () => {
  if (!auth.currentUser) return;
  const q = query(collection(db, "invites"), where("invited_by_uid", "==", auth.currentUser.uid));
  const snap = await getDocs(q);
  sentInvitesCache.clear();

  const listEl = document.getElementById("invited-list");
  const countEl = document.getElementById("invite-count");
  const rows = snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.created_at?.seconds || 0) - (a.created_at?.seconds || 0));

  rows.forEach(r => sentInvitesCache.set(r.email_lower || r.id, r));
  if (countEl) countEl.textContent = `${rows.length} total`;
  if (!listEl) return;

  if (!rows.length) {
    listEl.innerHTML = `<p class="p-3 text-xs text-slate-500">No invites sent yet.</p>`;
    return;
  }

  listEl.innerHTML = rows.map(r => {
    const email = r.email_lower || r.id;
    const roleLabel = r.invite_type === "supervisor" ? "Supervisor" : "Student";
    const status = r.status || "new"; // "new" | "pending" | "accepted"
    const badgeClass = status === "accepted"
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
      : status === "pending"
      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
      : "bg-indigo-500/15 text-indigo-300 border-indigo-500/30";

    const remindBtn = status !== "accepted"
      ? `<button onclick="remindInvite('${email}')" class="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-amber-500/40 text-amber-300 hover:bg-amber-500/20 transition">Remind</button>`
      : `<span class="text-[11px] text-slate-500">Joined</span>`;

    return `
      <div class="flex items-center justify-between gap-3 px-3 py-2.5 text-xs">
        <div class="min-w-0">
          <p class="font-medium text-slate-200 truncate">${r.name || email}</p>
          <p class="text-[11px] text-slate-400 truncate">${email} · ${roleLabel}</p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="capitalize text-[11px] px-2 py-0.5 rounded-full border ${badgeClass}">${status}</span>
          ${remindBtn}
        </div>
      </div>`;
  }).join("");

  window.checkInviteInputState();
};

window.handleInviteOrRemind = async () => {
  if (!auth.currentUser) return setInviteStatus("Sign in first to manage invites.", true);
  const emailLower = (document.getElementById("invite-email")?.value || "").trim().toLowerCase();
  if (!emailLower || !emailLower.includes("@")) return setInviteStatus("Enter a valid email address.", true);

  const existing = sentInvitesCache.get(emailLower);
  if (existing && existing.status !== "accepted") {
    return window.remindInvite(emailLower);
  }
  if (existing && existing.status === "accepted") {
    return setInviteStatus(`${emailLower} has already accepted and joined.`, true);
  }

  const name = (document.getElementById("invite-name")?.value || "").trim();
  const inviteType = document.getElementById("invite-role")?.value || "student";
  const inviteRef = doc(db, "invites", emailLower);
  const snap = await getDoc(inviteRef);
  if (snap.exists()) {
    const data = snap.data();
    sentInvitesCache.set(emailLower, data);
    window.checkInviteInputState();
    return setInviteStatus(`Already invited (${data.status}). Use Remind instead.`, true);
  }

  const payload = {
    email_lower: emailLower,
    name: name || emailLower.split("@")[0],
    invite_type: inviteType,
    invited_by_uid: auth.currentUser.uid,
    supervisor_uids: [auth.currentUser.uid],
    status: "pending",
    remind_count: 0,
    created_at: serverTimestamp()
  };

  if (inviteType === "student") {
    const gradeId = document.getElementById("invite-grade")?.value || "cbse-12";
    const subjectIds = [...document.querySelectorAll('input[name="invite-subj"]:checked')].map(el => el.value);
    const allowEdit = document.getElementById("invite-allow-student-edit")?.checked ?? true;
    payload.assigned_grade_id = gradeId;
    payload.assigned_subject_ids = subjectIds.length ? subjectIds : ["cbse-12-chem"];
    payload.subject_selection_mode = allowEdit ? "student_editable" : "parent_locked";
  }

  await setDoc(inviteRef, payload);
  document.getElementById("invite-email").value = "";
  document.getElementById("invite-name").value = "";
  setInviteStatus(`Invited ${emailLower} as ${inviteType}.`);
  await window.loadSentInvites();
};

window.remindInvite = async (emailLower) => {
  if (!auth.currentUser) return;
  const invite = sentInvitesCache.get(emailLower);
  if (!invite || invite.status === "accepted") return;

  await updateDoc(doc(db, "invites", emailLower), {
    last_reminded_at: serverTimestamp(),
    remind_count: (invite.remind_count || 0) + 1
  });
  setInviteStatus(`Reminder logged for ${emailLower}.`);
  await window.loadSentInvites();
};

// Replaces existing resolveLiveUser to consume invites/{email_lower} on first login
async function resolveLiveUser(user) {
  const userRef = doc(db, "users", user.uid);
  const emailLower = (user.email || "").trim().toLowerCase();
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    currentProfile = snap.data();
  } else {
    const inviteRef = doc(db, "invites", emailLower);
    const inviteSnap = emailLower ? await getDoc(inviteRef) : null;

    if (inviteSnap && inviteSnap.exists()) {
      const inv = inviteSnap.data();
      const role = inv.invite_type === "supervisor" ? "supervisor" : "student";
      currentProfile = {
        uid: user.uid,
        name: user.displayName || inv.name || emailLower,
        email: emailLower,
        role,
        supervisor_uids: inv.supervisor_uids || [inv.invited_by_uid],
        assigned_grade_id: inv.assigned_grade_id || "cbse-12",
        assigned_subject_ids: inv.assigned_subject_ids || [],
        subject_selection_mode: inv.subject_selection_mode || "student_editable",
        plan: "family_unlimited",
        lives_remaining: 10,
        created_at: serverTimestamp()
      };
      await setDoc(userRef, currentProfile, { merge: true });
      await updateDoc(inviteRef, { status: "accepted", accepted_uid: user.uid, accepted_at: serverTimestamp() });
    } else {
      currentProfile = {
        uid: user.uid,
        name: user.displayName || user.email,
        email: emailLower,
        role: "supervisor",
        created_at: serverTimestamp()
      };
      await setDoc(userRef, currentProfile, { merge: true });
    }
  }

  currentRole = currentProfile.role === "admin" ? "admin" : currentProfile.role === "student" ? "student" : "parent";
  showView(currentRole === "admin" ? "admin" : currentRole === "student" ? "student" : "parent");
  if (currentRole === "parent") await window.loadSentInvites();
}
