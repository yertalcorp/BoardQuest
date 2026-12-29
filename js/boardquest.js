// js/boardquest.js — BoardQuest Client Engine (Exact Contract Match)
import { auth, db } from "../config/firebase-config.js";
import { seedSubjectChapters } from "./seed-boardquest.js";
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  query,
  where,
  arrayUnion,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const PILL_CLASS = {
  accepted: "bq-pill bq-pill--accepted",
  pending: "bq-pill bq-pill--pending",
  new: "bq-pill bq-pill--new"
};

let currentRole = null;
let currentProfile = null;
let activeSyllabusId = null;
let activeChapterId = null;
let activeSubjectId = "cbse-12-chem";
let activeConcepts = [];
let activeQuiz = null;
const sentInvitesCache = new Map(); // email_lower -> invite doc data

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function setStatusText(el, msg, isError = false) {
  if (!el) return;
  el.classList.remove("hidden");
  el.className = isError ? "bq-status-err" : "bq-status-ok";
  el.textContent = msg;
}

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
  document.getElementById("quiz-mode-label").textContent = concept ? `${concept.concept_code} · ${concept.title}` : item.concept_id;
  document.getElementById("quiz-progress").textContent = `Question ${activeQuiz.idx + 1} of ${activeQuiz.pool.length}`;
  document.getElementById("quiz-question").textContent = item.stem_text;
  document.getElementById("quiz-explanation").classList.add("hidden");
  document.getElementById("btn-next-q").classList.add("hidden");
  document.getElementById("quiz-options").innerHTML = item.opts.map(o => `
    <button onclick="answerQuestion('${escapeHtml(o.option_key)}')" id="opt-${escapeHtml(o.option_key)}" class="bq-option">
      <span class="bq-option-key">${escapeHtml(o.option_key)}.</span>${escapeHtml(o.option_text)}
    </button>`).join("");
}

window.answerQuestion = (chosenKey) => {
  if (activeQuiz.answered) return;
  activeQuiz.answered = true;
  const item = activeQuiz.pool[activeQuiz.idx];
  const exp = document.getElementById("quiz-explanation");
  const ok = chosenKey === item.correctKey;
  if (ok) activeQuiz.correct++;

  const chosenEl = document.getElementById(`opt-${chosenKey}`);
  if (chosenEl) {
    chosenEl.className = `bq-option ${ok ? "bq-option--correct" : "bq-option--wrong"}`;
  }
  if (!ok) {
    const correctEl = document.getElementById(`opt-${item.correctKey}`);
    if (correctEl) correctEl.className = "bq-option bq-option--correct-hint";
  }

  exp.className = "bq-explanation";
  exp.innerHTML = `<strong>${ok ? "Correct!" : "Review:"}</strong> ${escapeHtml(item.explanation)}<br/>${escapeHtml(item.steps.join(" "))}`;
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
      grade_id: currentProfile?.assigned_grade_id || "cbse-12",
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
  try {
    const res = await seedSubjectChapters(subjectId, { seedStarterBank });
    setStatusText(status, `Seeded ${res.count} entries for ${res.subjectId} (${res.writes} writes).`, false);
  } catch (e) {
    setStatusText(status, e.message, true);
  }
};

window.toggleStudentAssignFields = () => {
  const role = document.getElementById("invite-role")?.value || "student";
  document.getElementById("invite-student-fields")?.classList.toggle("hidden", role !== "student");
  document.getElementById("invite-supervisor-fields")?.classList.toggle("hidden", role !== "supervisor");
  if (role === "supervisor") window.loadAssignableStudents();
};

window.loadAssignableStudents = async () => {
  const container = document.getElementById("invite-supervisor-students");
  if (!container || !auth.currentUser) return;
  const snap = await getDocs(
    query(collection(db, "users"), where("supervisor_uids", "array-contains", auth.currentUser.uid))
  );
  if (snap.empty) {
    container.innerHTML = `<span class="text-amber-400">No joined students yet. Invite a student first (or use a group later).</span>`;
    return;
  }
  container.innerHTML = snap.docs.map(d => {
    const u = d.data();
    return `<label class="flex items-center gap-1.5 bg-slate-800/80 border border-slate-700 px-2.5 py-1 rounded-lg cursor-pointer">
      <input type="checkbox" name="invite-sup-student" value="${escapeHtml(d.id)}" class="accent-indigo-500" />
      ${escapeHtml(u.name || u.email || d.id)}
    </label>`;
  }).join("");
};

window.checkInviteInputState = () => {
  const emailLower = (document.getElementById("invite-email")?.value || "").trim().toLowerCase();
  const btn = document.getElementById("btn-invite-submit");
  if (!btn) return;
  const existing = sentInvitesCache.get(emailLower);
  const isRemind = Boolean(existing && existing.status !== "accepted");
  btn.textContent = isRemind ? "Remind" : "Invite";
  btn.className = `bq-btn ${isRemind ? "bq-btn-remind" : "bq-btn-primary"}`;
};

window.loadSentInvites = async () => {
  if (!auth.currentUser) return;
  const snap = await getDocs(query(collection(db, "invites"), where("invited_by_uid", "==", auth.currentUser.uid)));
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
    listEl.innerHTML = `<p class="bq-invite-empty">No invites sent yet.</p>`;
    return;
  }

  listEl.innerHTML = rows.map(r => {
    const email = r.email_lower || r.id;
    const roleLabel = r.invite_type === "supervisor" ? "Supervisor" : "Student";
    const status = r.status || "new";
    const pillClass = PILL_CLASS[status] || PILL_CLASS.new;
    const actionHtml = status !== "accepted"
      ? `<button onclick="remindInvite('${escapeHtml(email)}')" class="bq-btn bq-btn-remind-sm">Remind</button>`
      : `<span class="bq-invite-joined">Joined</span>`;

    return `
      <div class="bq-invite-row">
        <div class="bq-invite-meta">
          <p class="bq-invite-name">${escapeHtml(r.name || email)}</p>
          <p class="bq-invite-sub">${escapeHtml(email)} · ${roleLabel}</p>
        </div>
        <div class="bq-invite-actions">
          <span class="${pillClass}">${escapeHtml(status)}</span>
          ${actionHtml}
        </div>
      </div>`;
  }).join("");

  window.checkInviteInputState();
};

window.handleInviteOrRemind = async () => {
  const statusEl = document.getElementById("invite-status");
  if (!auth.currentUser) return setStatusText(statusEl, "Sign in first to manage invites.", true);

  const emailLower = (document.getElementById("invite-email")?.value || "").trim().toLowerCase();
  if (!emailLower || !emailLower.includes("@")) return setStatusText(statusEl, "Enter a valid email address.", true);

  const existing = sentInvitesCache.get(emailLower);
  if (existing && existing.status !== "accepted") {
    return window.remindInvite(emailLower);
  }
  if (existing && existing.status === "accepted") {
    return setStatusText(statusEl, `${emailLower} has already accepted and joined.`, true);
  }

  const inviteRef = doc(db, "invites", emailLower);
  const snap = await getDoc(inviteRef);
  if (snap.exists()) {
    const data = snap.data();
    sentInvitesCache.set(emailLower, data);
    window.checkInviteInputState();
    return setStatusText(statusEl, `Already invited (${data.status}). Use Remind instead.`, true);
  }

  const name = (document.getElementById("invite-name")?.value || "").trim();
  const inviteType = document.getElementById("invite-role")?.value || "student";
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
  if (inviteType === "supervisor") {
    const studentUids = [...document.querySelectorAll('input[name="invite-sup-student"]:checked')].map(el => el.value);
    if (!studentUids.length) {
      return setStatusText(statusEl, "Assign at least one student when inviting a supervisor.", true);
    }
    payload.assigned_student_uids = studentUids;
    payload.assigned_group_ids = [];
  }
console.log({ uid: auth.currentUser?.uid, email: auth.currentUser?.email, emailLower, payload });

  await setDoc(inviteRef, payload);
  document.getElementById("invite-email").value = "";
  document.getElementById("invite-name").value = "";
  setStatusText(statusEl, `Invited ${emailLower} as ${inviteType}.`, false);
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
  setStatusText(document.getElementById("invite-status"), `Reminder logged for ${emailLower}.`, false);
  await window.loadSentInvites();
};

window.handleEmailLogin = async () => {
  const cred = await signInWithEmailAndPassword(
    auth,
    document.getElementById("auth-email").value.trim(),
    document.getElementById("auth-password").value
  );
  await resolveLiveUser(cred.user);
};
window.handleGoogleLogin = async () => resolveLiveUser((await signInWithPopup(auth, new GoogleAuthProvider())).user);
window.signOutApp = async () => {
  await signOut(auth);
  showView("auth");
};
window.showView = showView;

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
      const supervisorUids = Array.from(
        new Set([...(inv.supervisor_uids || []), inv.invited_by_uid].filter(Boolean))
      );

      currentProfile = {
        uid: user.uid,
        name: user.displayName || inv.name || emailLower,
        email: emailLower,
        role,
        supervisor_uids: supervisorUids,
        assigned_grade_id: inv.assigned_grade_id || "cbse-12",
        assigned_subject_ids: inv.assigned_subject_ids || [],
        subject_selection_mode: inv.subject_selection_mode || "student_editable",
        plan: "family_unlimited",
        lives_remaining: 10,
        created_at: serverTimestamp()
      };

      await setDoc(userRef, currentProfile, { merge: true });

      // 1. Link co-parent / supervisor onto each assigned student
      if (inv.invite_type === "supervisor" && Array.isArray(inv.assigned_student_uids)) {
        await Promise.all(
          inv.assigned_student_uids.map(studentUid =>
            updateDoc(doc(db, "users", studentUid), {
              supervisor_uids: arrayUnion(user.uid),
              updated_at: serverTimestamp()
            })
          )
        );
      }

      // 2. If invited to any groups/classrooms, add this UID to the matching roster
      if (Array.isArray(inv.assigned_group_ids) && inv.assigned_group_ids.length) {
        const rosterField = inv.invite_type === "supervisor" ? "supervisor_uids" : "student_uids";
        await Promise.all(
          inv.assigned_group_ids.map(groupId =>
            updateDoc(doc(db, "groups", groupId), {
              [rosterField]: arrayUnion(user.uid),
              updated_at: serverTimestamp()
            })
          )
        );
      }

      await updateDoc(inviteRef, {
        status: "accepted",
        accepted_uid: user.uid,
        accepted_at: serverTimestamp()
      });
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
  onAuthStateChanged(auth, (user) => {
    if (user) resolveLiveUser(user);
    else showView("auth");
  });
