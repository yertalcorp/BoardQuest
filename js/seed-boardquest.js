// js/seed-boardquest.js — Per-subject idempotent Firestore seeder (Exact Contract)
import { auth, db } from "../config/firebase-config.js";
import { doc, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const OPTION_KEYS = ["A", "B", "C", "D"];

export const SUBJECT_CATALOG = {
  "cbse-12-chem": {
    code: "CHEM", name: "Chemistry", syllabusId: "cbse-12-chem-2026-27",
    items: [
      { id: "chem-12-ch01", code: "CH01", title: "Solutions", kind: "chapter" },
      { id: "chem-12-ch02", code: "CH02", title: "Electrochemistry", kind: "chapter" },
      { id: "chem-12-ch03", code: "CH03", title: "Chemical Kinetics", kind: "chapter" },
      { id: "chem-12-ch04", code: "CH04", title: "d and f Block Elements", kind: "chapter" },
      { id: "chem-12-ch05", code: "CH05", title: "Coordination Compounds", kind: "chapter" },
      { id: "chem-12-ch06", code: "CH06", title: "Haloalkanes and Haloarenes", kind: "chapter" },
      { id: "chem-12-ch07", code: "CH07", title: "Alcohols, Phenols and Ethers", kind: "chapter" },
      { id: "chem-12-ch08", code: "CH08", title: "Aldehydes, Ketones and Carboxylic Acids", kind: "chapter" },
      { id: "chem-12-ch09", code: "CH09", title: "Amines", kind: "chapter" },
      { id: "chem-12-ch10", code: "CH10", title: "Biomolecules", kind: "chapter" }
    ]
  },
  "cbse-12-phy": {
    code: "PHY", name: "Physics", syllabusId: "cbse-12-phy-2026-27",
    items: [
      { id: "phy-12-ch01", code: "CH01", title: "Electric Charges and Fields", kind: "chapter" },
      { id: "phy-12-ch02", code: "CH02", title: "Electrostatic Potential and Capacitance", kind: "chapter" },
      { id: "phy-12-ch03", code: "CH03", title: "Current Electricity", kind: "chapter" },
      { id: "phy-12-ch04", code: "CH04", title: "Moving Charges and Magnetism", kind: "chapter" },
      { id: "phy-12-ch05", code: "CH05", title: "Magnetism and Matter", kind: "chapter" },
      { id: "phy-12-ch06", code: "CH06", title: "Electromagnetic Induction", kind: "chapter" },
      { id: "phy-12-ch07", code: "CH07", title: "Alternating Current", kind: "chapter" },
      { id: "phy-12-ch08", code: "CH08", title: "Electromagnetic Waves", kind: "chapter" },
      { id: "phy-12-ch09", code: "CH09", title: "Ray Optics and Optical Instruments", kind: "chapter" },
      { id: "phy-12-ch10", code: "CH10", title: "Wave Optics", kind: "chapter" },
      { id: "phy-12-ch11", code: "CH11", title: "Dual Nature of Radiation and Matter", kind: "chapter" },
      { id: "phy-12-ch12", code: "CH12", title: "Atoms", kind: "chapter" },
      { id: "phy-12-ch13", code: "CH13", title: "Nuclei", kind: "chapter" },
      { id: "phy-12-ch14", code: "CH14", title: "Semiconductor Electronics: Materials, Devices and Simple Circuits", kind: "chapter" }
    ]
  },
  "cbse-12-math": {
    code: "MATH", name: "Mathematics", syllabusId: "cbse-12-math-2026-27",
    items: [
      { id: "math-12-ch01", code: "CH01", title: "Relations and Functions", kind: "chapter" },
      { id: "math-12-ch02", code: "CH02", title: "Inverse Trigonometric Functions", kind: "chapter" },
      { id: "math-12-ch03", code: "CH03", title: "Matrices", kind: "chapter" },
      { id: "math-12-ch04", code: "CH04", title: "Determinants", kind: "chapter" },
      { id: "math-12-ch05", code: "CH05", title: "Continuity and Differentiability", kind: "chapter" },
      { id: "math-12-ch06", code: "CH06", title: "Application of Derivatives", kind: "chapter" },
      { id: "math-12-ch07", code: "CH07", title: "Integrals", kind: "chapter" },
      { id: "math-12-ch08", code: "CH08", title: "Application of Integrals", kind: "chapter" },
      { id: "math-12-ch09", code: "CH09", title: "Differential Equations", kind: "chapter" },
      { id: "math-12-ch10", code: "CH10", title: "Vector Algebra", kind: "chapter" },
      { id: "math-12-ch11", code: "CH11", title: "Three Dimensional Geometry", kind: "chapter" },
      { id: "math-12-ch12", code: "CH12", title: "Linear Programming", kind: "chapter" },
      { id: "math-12-ch13", code: "CH13", title: "Probability", kind: "chapter" }
    ]
  },
  "cbse-12-cs": {
    code: "CS", name: "Computer Science", syllabusId: "cbse-12-cs-2026-27",
    items: [
      { id: "cs-12-u01", code: "UNIT-1", title: "Computational Thinking and Programming – 2", kind: "unit" },
      { id: "cs-12-u02", code: "UNIT-2", title: "Computer Networks", kind: "unit" },
      { id: "cs-12-u03", code: "UNIT-3", title: "Database Management", kind: "unit" }
    ]
  },
  "cbse-12-pe": {
    code: "PE", name: "Physical Education", syllabusId: "cbse-12-pe-2026-27",
    items: [
      { id: "pe-12-u01", code: "UNIT-1", title: "Management of Sporting Events", kind: "unit" },
      { id: "pe-12-u02", code: "UNIT-2", title: "Children and Women in Sports", kind: "unit" },
      { id: "pe-12-u03", code: "UNIT-3", title: "Yoga as Preventive Measure for Lifestyle Disease", kind: "unit" },
      { id: "pe-12-u04", code: "UNIT-4", title: "Physical Education & Sports for (CWSN)", kind: "unit" },
      { id: "pe-12-u05", code: "UNIT-5", title: "Sports & Nutrition", kind: "unit" },
      { id: "pe-12-u06", code: "UNIT-6", title: "Test and Measurement in Sports", kind: "unit" },
      { id: "pe-12-u07", code: "UNIT-7", title: "Physiology & Injuries in Sport", kind: "unit" },
      { id: "pe-12-u08", code: "UNIT-8", title: "Biomechanics and Sports", kind: "unit" },
      { id: "pe-12-u09", code: "UNIT-9", title: "Psychology and Sports", kind: "unit" },
      { id: "pe-12-u10", code: "UNIT-10", title: "Training in Sports", kind: "unit" }
    ]
  },
  "cbse-12-eng": {
    code: "ENG", name: "English Core", syllabusId: "cbse-12-eng-2026-27",
    items: [
      { id: "eng-12-fl-01", code: "FL-01", title: "Flamingo — Prose & Poetry", kind: "book", book_code: "flamingo" },
      { id: "eng-12-vi-01", code: "VI-01", title: "Vistas — Supplementary Reader", kind: "book", book_code: "vistas" }
    ]
  }
};

function commitInChunks(ops) {
  const CHUNK = 400;
  const tasks = [];
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const fn of ops.slice(i, i + CHUNK)) fn(batch);
    tasks.push(batch.commit());
  }
  return Promise.all(tasks);
}

function pushQuestion(ops, { qId, conceptId, diff, stem, exp, opts, stepText, formId, defId, examScope }) {
  const solId = `sol-${qId}-v1`;
  const qDoc = {
    primary_concept_id: conceptId,
    difficulty_level: diff,
    question_type: "mcq",
    stem_text: stem,
    explanation: exp,
    version_no: 1,
    is_active: true,
    review_status: "published"
  };
  if (examScope) qDoc.exam_scope = examScope;

  ops.push(b => b.set(doc(db, "questions", qId), qDoc, { merge: true }));
  ops.push(b => b.set(doc(db, "solution_sets", solId), { question_id: qId, is_canonical: true }, { merge: true }));
  ops.push(b => b.set(doc(db, "question_steps", `${solId}__s1`), {
    solution_set_id: solId, step_no: 1, step_text: stepText, formula_id: formId, definition_id: defId
  }, { merge: true }));
  OPTION_KEYS.forEach((key, i) => {
    ops.push(b => b.set(doc(db, "question_options", `${qId}__${key}`), {
      question_id: qId, option_key: key, option_text: opts[i], is_correct: key === "A"
    }, { merge: true }));
  });
  ops.push(b => b.set(doc(db, "answers", `ans-${qId}`), {
    question_id: qId, correct_option_key: "A"
  }, { merge: true }));
}

export async function seedSubjectChapters(subjectId = "cbse-12-chem", { seedStarterBank = false } = {}) {
  if (!auth.currentUser) throw new Error("Sign in as Admin before seeding.");
  const subj = SUBJECT_CATALOG[subjectId];
  if (!subj) throw new Error(`Unknown subjectId: ${subjectId}`);

  const ops = [];
  ops.push(b => b.set(doc(db, "boards", "cbse"), {
    board_code: "CBSE", board_name: "Central Board of Secondary Education", country: "India", is_active: true
  }, { merge: true }));
  ops.push(b => b.set(doc(db, "grades", "cbse-12"), {
    board_id: "cbse", grade_number: 12, label: "Class 12", is_active: true
  }, { merge: true }));
  ops.push(b => b.set(doc(db, "subjects", subjectId), {
    grade_id: "cbse-12", subject_code: subj.code, subject_name: subj.name, is_active: true
  }, { merge: true }));
  ops.push(b => b.set(doc(db, "syllabus_editions", subj.syllabusId), {
    subject_id: subjectId, year_from: 2026, year_to: 2027, is_current: true
  }, { merge: true }));

  subj.items.forEach((item, idx) => {
    const chDoc = {
      subject_id: subjectId,
      chapter_code: item.code,
      chapter_name: item.title,
      entry_kind: item.kind,
      updated_at: serverTimestamp()
    };
    if (item.kind === "unit") chDoc.unit_code = item.code;
    if (item.book_code) chDoc.book_code = item.book_code;
    ops.push(b => b.set(doc(db, "chapters", item.id), chDoc, { merge: true }));
    ops.push(b => b.set(doc(db, "syllabus_chapters", `${subj.syllabusId}__${item.id}`), {
      syllabus_id: subj.syllabusId, chapter_id: item.id, chapter_number: idx + 1, priority: idx + 1, is_included: true
    }, { merge: true }));
  });

  if (seedStarterBank && subj.items[0]) {
    const first = subj.items[0];
    for (let lNo = 1; lNo <= 10; lNo++) {
      const conceptId = `${first.id}-c${String(lNo).padStart(2, "0")}`;
      const defId = `def-${conceptId}`;
      const formId = `form-${conceptId}`;
      ops.push(b => b.set(doc(db, "concepts", conceptId), {
        chapter_id: first.id, concept_code: `C${String(lNo).padStart(2, "0")}`,
        title: `${first.title} — Concept ${lNo}`,
        description: `Canonical NCERT concept ${lNo} for ${subj.name} (${first.code}).`,
        stage_gate: lNo <= 4 ? 0 : lNo <= 8 ? 1 : 2, review_status: "published"
      }, { merge: true }));
      ops.push(b => b.set(doc(db, "definitions", defId), {
        concept_id: conceptId, term: `${first.title} — Concept ${lNo}`,
        description: `Canonical definition for ${subj.name} ${first.code}, Concept ${lNo}.`, review_status: "published"
      }, { merge: true }));
      ops.push(b => b.set(doc(db, "formulas", formId), {
        concept_id: conceptId, expression: `Rule_${subj.code}_${lNo}`,
        purpose: `${first.title} — Concept ${lNo}`, review_status: "published"
      }, { merge: true }));

      for (const diff of ["easy", "moderate", "expert"]) {
        pushQuestion(ops, {
          qId: `q-${conceptId}-${diff}`, conceptId, diff,
          stem: `[${subj.name} · ${first.code} · L${lNo} · ${diff.toUpperCase()}] Select the canonical statement.`,
          exp: `Verified against ${subj.name} ${first.code}, Concept ${lNo}.`,
          opts: [`Canonical statement for L${lNo}`, `Distractor 1 (${diff})`, `Distractor 2 (${diff})`, `Distractor 3 (${diff})`],
          stepText: `Recall ${first.code} Concept ${lNo} definition and formula.`,
          formId, defId
        });
      }
    }

    for (let eIdx = 1; eIdx <= 20; eIdx++) {
      const lNo = ((eIdx - 1) % 10) + 1;
      const conceptId = `${first.id}-c${String(lNo).padStart(2, "0")}`;
      pushQuestion(ops, {
        qId: `q-${first.id}-exam-${String(eIdx).padStart(2, "0")}`,
        conceptId,
        diff: eIdx <= 7 ? "easy" : eIdx <= 14 ? "moderate" : "expert",
        stem: `Chapter Exam Q${eIdx} (${subj.name} · ${first.code} · L${lNo}): Identify the canonical rule.`,
        exp: `Linked to Concept ${lNo} of ${first.title}.`,
        opts: [`Canonical rule for L${lNo}`, "Incorrect exam distractor 1", "Incorrect exam distractor 2", "Incorrect exam distractor 3"],
        stepText: `Apply ${first.code} Concept ${lNo} directly.`,
        formId: `form-${conceptId}`, defId: `def-${conceptId}`,
        examScope: "chapter_exam_20"
      });
    }
  }

  await commitInChunks(ops);
  return { subjectId, count: subj.items.length, writes: ops.length };
}
