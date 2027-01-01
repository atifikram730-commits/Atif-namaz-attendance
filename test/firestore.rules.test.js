import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} from "@firebase/rules-unit-testing";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  serverTimestamp,
  writeBatch,
  runTransaction
} from "firebase/firestore";

const projectId = "atif-namaz-hajri-rules-test";
let env;

before(async () => {
  const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
  env = await initializeTestEnvironment({
    projectId,
    firestore: { rules }
  });
});

beforeEach(async () => {
  await env.clearFirestore();
});

after(async () => {
  await env.cleanup();
});

async function addChildWithCapacity(db, mosqueId, childId, data) {
  const capacityRef = doc(db, "mosques", mosqueId, "meta", "activeChildren");
  const capacity = await getDoc(capacityRef);
  const count = capacity.data().activeCount;
  const batch = writeBatch(db);
  batch.set(doc(db, "mosques", mosqueId, "children", childId), data);
  batch.update(capacityRef, {
    activeCount: count + 1,
    lastChildId: childId,
    lastOperation: "add",
    updatedAt: serverTimestamp()
  });
  return batch.commit();
}

async function seedMosqueAndChild() {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "mosques", "mosque-1"), {
      name: "Test Mosque",
      ownerUid: "teacher-old",
      activeTeacherUid: "teacher-old",
      pendingTeacherPhone: null,
      pendingTeacherName: null,
      teacherName: "Old Teacher"
    });
    await setDoc(doc(db, "mosques", "mosque-1", "meta", "activeChildren"), {
      activeCount: 2, lastChildId: "", lastOperation: "init", updatedAt: new Date()
    });
    await setDoc(doc(db, "teacherProfiles", "teacher-old"), {
      mosqueId: "mosque-1",
      phoneNumber: "+919876543212",
      createdAt: new Date()
    });
    await setDoc(doc(db, "mosques", "mosque-1", "children", "child-1"), {
      name: "Test Child",
      guardianPhones: ["+919876543210"]
    });
    await setDoc(doc(db, "mosques", "mosque-1", "attendance", "att-1"), {
      childId: "child-1",
      date: "2026-12-23",
      prayer: "فجر",
      status: "حاضر",
      updatedAt: new Date()
    });
    await setDoc(doc(db, "mosques", "mosque-1", "children", "child-unrelated"), {
      name: "Unrelated Child",
      guardianPhones: ["+919999999999"]
    });
    await setDoc(doc(db, "mosques", "mosque-1", "attendance", "att-unrelated"), {
      childId: "child-unrelated",
      date: "2026-12-23",
      prayer: "فجر",
      status: "حاضر",
      updatedAt: new Date()
    });
  });
}

test("unauthenticated users cannot read mosque data", async () => {
  await seedMosqueAndChild();
  const db = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, "mosques", "mosque-1")));
  await assertFails(getDoc(doc(db, "mosques", "mosque-1", "children", "child-1")));
  await assertFails(getDoc(doc(db, "mosques", "mosque-1", "attendance", "att-1")));
  await assertFails(setDoc(doc(db, "mosques", "mosque-1", "attendance", "anonymous-attendance"), {
    childId: "child-1", date: "2026-12-23", prayer: "فجر", status: "حاضر", updatedAt: serverTimestamp()
  }));
});

test("verified Google teacher can create a mosque and its child records", async () => {
  const db = env.authenticatedContext("teacher-first", {
    email: "first.teacher@example.com", email_verified: true,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, "mosques", "new-mosque"), {
    name: "My Mosque",
    phone: "",
    ownerUid: "teacher-first",
    activeTeacherUid: "teacher-first",
    pendingTeacherPhone: null,
    teacherName: "",
    createdAt: serverTimestamp()
  });
  batch.set(doc(db, "mosques", "new-mosque", "meta", "activeChildren"), {
    activeCount: 0, lastChildId: "", lastOperation: "init", updatedAt: serverTimestamp()
  });
  batch.set(doc(db, "teacherProfiles", "teacher-first"), {
    mosqueId: "new-mosque",
    authProvider: "google.com",
    createdAt: serverTimestamp()
  });
  await assertSucceeds(batch.commit());
  await assertSucceeds(getDoc(doc(db, "teacherProfiles", "teacher-first")));
  await assertSucceeds(addChildWithCapacity(db, "new-mosque", "child-1", {
    name: "Child One", guardianPhones: ["+919876543210"]
  }));
  await assertSucceeds(addChildWithCapacity(db, "new-mosque", "child-2", {
    name: "Child Two", guardianPhones: ["+919876543210", "+919876543211"]
  }));
  await assertFails(addChildWithCapacity(db, "new-mosque", "child-3", {
    name: "Child Three",
    guardianPhones: ["+919876543210", "+919876543211", "+919876543212"]
  }));
  await assertFails(addChildWithCapacity(db, "new-mosque", "child-4", {
    name: "Child Four", guardianPhones: ["not-a-phone"]
  }));
  await assertFails(addChildWithCapacity(db, "new-mosque", "child-5", {
    name: "Child Five", guardianPhones: ["+919876543210"], isAdmin: true
  }));
  await assertFails(addChildWithCapacity(db, "new-mosque", "child-6", {
    name: "Child Six", guardianPhones: ["+919876543210", "+919876543210"]
  }));
});



test("phone-only teacher identity cannot create a new mosque or teacher profile", async () => {
  const db = env.authenticatedContext("phone-only-teacher", {
    phone_number: "+919876543210"
  }).firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, "mosques", "phone-only-mosque"), {
    name: "Phone Only Mosque", phone: "", ownerUid: "phone-only-teacher",
    activeTeacherUid: "phone-only-teacher", pendingTeacherPhone: null,
    teacherName: "", createdAt: serverTimestamp()
  });
  batch.set(doc(db, "mosques", "phone-only-mosque", "meta", "activeChildren"), {
    activeCount: 0, lastChildId: "", lastOperation: "init", updatedAt: serverTimestamp()
  });
  batch.set(doc(db, "teacherProfiles", "phone-only-teacher"), {
    mosqueId: "phone-only-mosque", phoneNumber: "+919876543210",
    createdAt: serverTimestamp()
  });
  await assertFails(batch.commit());
});

test("Firestore enforces the 50 active-child limit and rejects counter-only changes", async () => {
  await seedMosqueAndChild();
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "mosques", "mosque-1", "meta", "activeChildren"), {
      activeCount: 50, lastChildId: "", lastOperation: "init", updatedAt: new Date()
    });
  });
  const db = env.authenticatedContext("teacher-old", { phone_number: "+919876543212" }).firestore();
  await assertFails(addChildWithCapacity(db, "mosque-1", "child-over-limit", {
    name: "Over Limit", guardianPhones: []
  }));
  const capacityRef = doc(db, "mosques", "mosque-1", "meta", "activeChildren");
  await assertFails(updateDoc(capacityRef, {
    activeCount: 49, lastChildId: "child-1", lastOperation: "archive", updatedAt: serverTimestamp()
  }));
});

test("a teacher can check only their own empty lookup profile", async () => {
  const ownDb = env.authenticatedContext("teacher-empty", {
    phone_number: "+919876543210"
  }).firestore();
  const otherDb = env.authenticatedContext("another-teacher", {
    phone_number: "+919876543211"
  }).firestore();

  const ownProfile = await assertSucceeds(getDoc(doc(ownDb, "teacherProfiles", "teacher-empty")));
  assert.equal(ownProfile.exists(), false);
  await assertFails(getDoc(doc(otherDb, "teacherProfiles", "teacher-empty")));
});

test("mosque and teacher profile must be created atomically and cannot be claimed separately", async () => {
  const db = env.authenticatedContext("teacher-solo", {
    phone_number: "+919876543210"
  }).firestore();

  await assertFails(setDoc(doc(db, "mosques", "orphan-mosque"), {
    name: "Orphan Mosque",
    ownerUid: "teacher-solo",
    activeTeacherUid: "teacher-solo",
    pendingTeacherPhone: null
  }));

  await assertFails(setDoc(doc(db, "teacherProfiles", "teacher-solo"), {
    mosqueId: "orphan-mosque",
    phoneNumber: "+919876543210",
    createdAt: serverTimestamp()
  }));
});

test("linked parent can read their child and attendance but cannot edit attendance", async () => {
  await seedMosqueAndChild();
  const parentDb = env.authenticatedContext("parent-1", {
    phone_number: "+919876543210"
  }).firestore();

  await assertSucceeds(getDoc(doc(parentDb, "mosques", "mosque-1", "children", "child-1")));
  await assertFails(getDoc(doc(parentDb, "mosques", "mosque-1")));
  await assertSucceeds(getDoc(doc(parentDb, "mosques", "mosque-1", "attendance", "att-1")));
  await assertSucceeds(getDocs(query(
    collection(parentDb, "mosques", "mosque-1", "attendance"),
    where("childId", "==", "child-1")
  )));
  const attendanceRef = doc(parentDb, "mosques", "mosque-1", "attendance", "att-1");
  await assertFails(setDoc(doc(parentDb, "mosques", "mosque-1", "attendance", "parent-created"), {
    childId: "child-1", date: "2026-12-23", prayer: "ظہر", status: "حاضر", updatedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(attendanceRef, { status: "غیر حاضر", updatedAt: serverTimestamp() }));
  await assertFails(deleteDoc(attendanceRef));
  await assertFails(getDoc(doc(parentDb, "mosques", "mosque-1", "attendance", "att-unrelated")));

  const otherParentDb = env.authenticatedContext("parent-2", {
    phone_number: "+919999999999"
  }).firestore();
  await assertFails(getDoc(doc(otherParentDb, "mosques", "mosque-1", "children", "child-1")));
});

test("linked parent can submit a pending message for their child", async () => {
  await seedMosqueAndChild();
  const parentDb = env.authenticatedContext("parent-1", {
    phone_number: "+919876543210"
  }).firestore();

  await assertSucceeds(addDoc(collection(parentDb, "mosques", "mosque-1", "messages"), {
    childId: "child-1",
    type: "گھر میں نماز ادا کی",
    text: "Prayed at home",
    date: "23/12/2026",
    attendanceDate: "2026-12-23",
    prayer: "فجر",
    phoneNumber: "+919876543210",
    status: "pending",
    createdAt: serverTimestamp()
  }));
  await assertFails(addDoc(collection(parentDb, "mosques", "mosque-1", "messages"), {
    childId: "child-1", type: "گھر میں نماز ادا کی", text: "Invalid extra field",
    date: "23/12/2026", attendanceDate: "2026-12-23", prayer: "فجر",
    phoneNumber: "+919876543210", status: "pending",
    createdAt: serverTimestamp(), isAdmin: true
  }));
  await assertFails(addDoc(collection(parentDb, "mosques", "mosque-1", "messages"), {
    childId: "child-1", type: "گھر میں نماز ادا کی", text: "Bad prayer",
    date: "23/12/2026", attendanceDate: "2026-12-23", prayer: "نامعلوم",
    phoneNumber: "+919876543210", status: "pending", createdAt: serverTimestamp()
  }));
  await assertFails(addDoc(collection(parentDb, "mosques", "mosque-1", "messages"), {
    childId: "child-1", type: "گھر میں نماز ادا کی", text: "x".repeat(501),
    date: "23/12/2026", attendanceDate: "2026-12-23", prayer: "فجر",
    phoneNumber: "+919876543210", status: "pending", createdAt: serverTimestamp()
  }));
  await assertFails(addDoc(collection(parentDb, "mosques", "mosque-1", "messages"), {
    childId: "child-1", type: "گھر میں نماز ادا کی", text: "Wrong phone",
    date: "23/12/2026", attendanceDate: "2026-12-23", prayer: "فجر",
    phoneNumber: "+919999999999", status: "pending", createdAt: serverTimestamp()
  }));
  await assertFails(addDoc(collection(parentDb, "mosques", "mosque-1", "messages"), {
    childId: "child-1", type: "گھر میں نماز ادا کی", text: "Wrong status",
    date: "23/12/2026", attendanceDate: "2026-12-23", prayer: "فجر",
    phoneNumber: "+919876543210", status: "confirmed", createdAt: serverTimestamp()
  }));  await assertFails(addDoc(collection(parentDb, "mosques", "mosque-1", "messages"), {
    childId: "child-1", type: "گھر میں نماز ادا کی", text: "Bad date",
    date: "23/12/2026", attendanceDate: "2026-12", prayer: "فجر",
    phoneNumber: "+919876543210", status: "pending", createdAt: serverTimestamp()
  }));
  await assertFails(addDoc(collection(parentDb, "mosques", "mosque-1", "messages"), {
    childId: "child-1", type: "گھر میں نماز ادا کی", text: "",
    date: "23/12/2026", attendanceDate: "2026-12-23", prayer: "فجر",
    phoneNumber: "+919876543210", status: "pending", createdAt: serverTimestamp()
  }));
});

test("parents cannot review their own notice; active teacher can confirm or reject it", async () => {
  await seedMosqueAndChild();
  const parentDb = env.authenticatedContext("parent-1", { phone_number: "+919876543210" }).firestore();
  const messageRef = doc(collection(parentDb, "mosques", "mosque-1", "messages"), "parent-notice");
  await assertSucceeds(setDoc(messageRef, {
    childId: "child-1", phoneNumber: "+919876543210", text: "Prayed at home",
    type: "گھر میں نماز ادا کی", date: "23/12/2026",
    attendanceDate: "2026-12-23", prayer: "فجر",
    status: "pending", createdAt: serverTimestamp()
  }));
  await assertFails(updateDoc(messageRef, { status: "confirmed" }));
  await assertFails(updateDoc(messageRef, { status: "rejected" }));
  await assertFails(updateDoc(messageRef, {
    status: "confirmed", reviewedAt: serverTimestamp(), text: "Tampered notice"
  }));
  await assertFails(deleteDoc(messageRef));
  await assertFails(getDoc(messageRef));

  const unrelatedParentDb = env.authenticatedContext("unrelated-parent", {
    phone_number: "+919999999999"
  }).firestore();
  await assertFails(addDoc(collection(unrelatedParentDb, "mosques", "mosque-1", "messages"), {
    childId: "child-1",
    phoneNumber: "+919999999999",
    text: "Unlinked parent message",
    status: "pending",
    createdAt: serverTimestamp()
  }));

  const teacherDb = env.authenticatedContext("teacher-old", { phone_number: "+919876543212" }).firestore();
  const teacherMessageRef = doc(teacherDb, "mosques", "mosque-1", "messages", "parent-notice");
  await assertSucceeds(updateDoc(teacherMessageRef, {
    status: "rejected", reviewedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(teacherMessageRef, {
    status: "confirmed", reviewedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(teacherMessageRef, {
    status: "pending", reviewedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(teacherMessageRef, {
    status: "rejected", reviewedAt: serverTimestamp(), text: "Changed after review"
  }));

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "mosques", "mosque-1", "messages", "confirm-notice"), {
      childId: "child-1", phoneNumber: "+919876543210", text: "Prayed at home",
      type: "گھر میں نماز ادا کی", date: "23/12/2026",
      attendanceDate: "2026-12-23", prayer: "فجر",
      status: "pending", createdAt: new Date()
    });
  });
  const confirmRef = doc(teacherDb, "mosques", "mosque-1", "messages", "confirm-notice");
  await assertSucceeds(updateDoc(confirmRef, {
    status: "confirmed", reviewedAt: serverTimestamp()
  }));
  await assertFails(updateDoc(confirmRef, {
    status: "rejected", reviewedAt: serverTimestamp()
  }));
});
// Transfer tests cover exact Google-email matching, atomic profile creation, and old-teacher revocation.
test("teacher nomination rejects an email-only update without the complete validated nomination", async () => {
  await seedMosqueAndChild();
  const teacherDb = env.authenticatedContext("teacher-old", {
    phone_number: "+919876543212"
  }).firestore();
  const mosqueRef = doc(teacherDb, "mosques", "mosque-1");

  await assertFails(updateDoc(mosqueRef, {
    pendingTeacherEmail: "not-an-email"
  }));
  await assertFails(updateDoc(mosqueRef, {
    pendingTeacherEmail: "new.teacher@example.com"
  }));
  await assertSucceeds(updateDoc(mosqueRef, {
    pendingTeacherPhone: null,
    pendingTeacherEmail: "new.teacher@example.com",
    pendingTeacherName: "New Teacher",
    transferRequestedAt: serverTimestamp()
  }));
});

test("teacher transfer is accepted only by the nominated verified Google account and revokes the old teacher", async () => {
  await seedMosqueAndChild();
  const oldTeacherDb = env.authenticatedContext("teacher-old", { phone_number: "+919876543212" }).firestore();
  const mosqueRef = doc(oldTeacherDb, "mosques", "mosque-1");

  await assertSucceeds(updateDoc(mosqueRef, {
    pendingTeacherPhone: null,
    pendingTeacherEmail: "new.teacher@example.com",
    pendingTeacherName: "New Teacher",
    transferRequestedAt: serverTimestamp()
  }));
  const beforeAcceptance = await getDoc(mosqueRef);
  assert.equal(beforeAcceptance.data().teacherName, "Old Teacher");

  const wrongGoogleDb = env.authenticatedContext("teacher-wrong", {
    email: "someone.else@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();
  const wrongBatch = writeBatch(wrongGoogleDb);
  wrongBatch.update(doc(wrongGoogleDb, "mosques", "mosque-1"), {
    activeTeacherUid: "teacher-wrong", pendingTeacherPhone: null,
    pendingTeacherEmail: null, pendingTeacherName: null,
    teacherName: "New Teacher", updatedAt: serverTimestamp()
  });
  wrongBatch.set(doc(wrongGoogleDb, "teacherProfiles", "teacher-wrong"), {
    mosqueId: "mosque-1", authProvider: "google.com", createdAt: serverTimestamp()
  });
  await assertFails(wrongBatch.commit());

  // A phone-authenticated account cannot accept a Google-only transfer.
  const phoneDb = env.authenticatedContext("teacher-phone", {
    phone_number: "+919876543211"
  }).firestore();
  const phoneBatch = writeBatch(phoneDb);
  phoneBatch.update(doc(phoneDb, "mosques", "mosque-1"), {
    activeTeacherUid: "teacher-phone", pendingTeacherPhone: null,
    pendingTeacherEmail: null, pendingTeacherName: null,
    teacherName: "New Teacher", updatedAt: serverTimestamp()
  });
  phoneBatch.set(doc(phoneDb, "teacherProfiles", "teacher-phone"), {
    mosqueId: "mosque-1", phoneNumber: "+919876543211", createdAt: serverTimestamp()
  });
  await assertFails(phoneBatch.commit());

  const newTeacherDb = env.authenticatedContext("teacher-new", {
    email: "new.teacher@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();
  const newTeacherMosqueRef = doc(newTeacherDb, "mosques", "mosque-1");
  const transferBatch = writeBatch(newTeacherDb);
  transferBatch.update(newTeacherMosqueRef, {
    activeTeacherUid: "teacher-new",
    pendingTeacherPhone: null,
    pendingTeacherEmail: null,
    pendingTeacherName: null,
    teacherName: "New Teacher",
    updatedAt: serverTimestamp()
  });
  transferBatch.set(doc(newTeacherDb, "teacherProfiles", "teacher-new"), {
    mosqueId: "mosque-1",
    authProvider: "google.com",
    createdAt: serverTimestamp()
  });
  await assertSucceeds(transferBatch.commit());
  await assertSucceeds(getDoc(doc(newTeacherDb, "teacherProfiles", "teacher-new")));
  await assertSucceeds(getDoc(doc(oldTeacherDb, "teacherProfiles", "teacher-old")));
  await assertFails(getDoc(mosqueRef));
  await assertFails(getDoc(doc(oldTeacherDb, "mosques", "mosque-1", "children", "child-1")));
  const attendanceRef = doc(oldTeacherDb, "mosques", "mosque-1", "attendance", "att-1");
  await assertFails(getDoc(attendanceRef));
  await assertFails(updateDoc(attendanceRef, { status: "غیر حاضر", updatedAt: serverTimestamp() }));
  const newAttendanceRef = doc(newTeacherDb, "mosques", "mosque-1", "attendance", "att-1");
  await assertSucceeds(getDoc(newAttendanceRef));
  await assertSucceeds(updateDoc(newAttendanceRef, { status: "غیر حاضر", updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(mosqueRef, { name: "Changed by old teacher" }));
  await assertSucceeds(updateDoc(newTeacherMosqueRef, { name: "Updated by new teacher" }));
  const child = await getDoc(doc(newTeacherDb, "mosques", "mosque-1", "children", "child-1"));
  assert.equal(child.exists(), true);
  assert.equal(child.data().name, "Test Child");
});


test("teacher can archive and restore a child without deleting attendance history", async () => {
  await seedMosqueAndChild();
  const teacherDb = env.authenticatedContext("teacher-old", {
    phone_number: "+919876543212"
  }).firestore();
  const childRef = doc(teacherDb, "mosques", "mosque-1", "children", "child-1");
  const attendanceRef = doc(teacherDb, "mosques", "mosque-1", "attendance", "att-1");

  await assertFails(deleteDoc(childRef));
  await assertSucceeds(getDoc(childRef));
  const capacityRef = doc(teacherDb, "mosques", "mosque-1", "meta", "activeChildren");
  await assertSucceeds(runTransaction(teacherDb, async (tx) => {
    const capacity = await tx.get(capacityRef);
    tx.update(childRef, { archived: true });
    tx.update(capacityRef, {
      activeCount: capacity.data().activeCount - 1,
      lastChildId: "child-1",
      lastOperation: "archive",
      updatedAt: serverTimestamp()
    });
  }));
  const archivedChild = await getDoc(childRef);
  assert.equal(archivedChild.data().archived, true);
  await assertSucceeds(getDoc(attendanceRef));

  const parentDb = env.authenticatedContext("parent-1", {
    phone_number: "+919876543210"
  }).firestore();
  const parentChild = await assertSucceeds(getDoc(doc(parentDb, "mosques", "mosque-1", "children", "child-1")));
  assert.equal(parentChild.data().archived, true);
  await assertSucceeds(getDoc(doc(parentDb, "mosques", "mosque-1", "attendance", "att-1")));

  await assertSucceeds(runTransaction(teacherDb, async (tx) => {
    const capacity = await tx.get(capacityRef);
    tx.update(childRef, { archived: false });
    tx.update(capacityRef, {
      activeCount: capacity.data().activeCount + 1,
      lastChildId: "child-1",
      lastOperation: "restore",
      updatedAt: serverTimestamp()
    });
  }));
  const restoredChild = await getDoc(childRef);
  assert.equal(restoredChild.data().archived, false);
  await assertSucceeds(getDoc(attendanceRef));
});

test("teacher can correct a child's name while preserving attendance and parent linkage", async () => {
  await seedMosqueAndChild();
  const teacherDb = env.authenticatedContext("teacher-old", {
    phone_number: "+919876543212"
  }).firestore();
  const childRef = doc(teacherDb, "mosques", "mosque-1", "children", "child-1");
  const attendanceRef = doc(teacherDb, "mosques", "mosque-1", "attendance", "att-1");

  await assertSucceeds(updateDoc(childRef, { name: "Corrected Child" }));
  const child = await getDoc(childRef);
  assert.equal(child.data().name, "Corrected Child");
  assert.deepEqual(child.data().guardianPhones, ["+919876543210"]);
  await assertSucceeds(getDoc(attendanceRef));
  await assertFails(updateDoc(childRef, { name: "" }));
  await assertFails(updateDoc(childRef, { name: "x".repeat(81) }));

  const parentDb = env.authenticatedContext("parent-1", {
    phone_number: "+919876543210"
  }).firestore();
  const parentChild = await assertSucceeds(getDoc(doc(parentDb, "mosques", "mosque-1", "children", "child-1")));
  assert.equal(parentChild.data().name, "Corrected Child");
  await assertSucceeds(getDoc(doc(parentDb, "mosques", "mosque-1", "attendance", "att-1")));
});

test("active Google teacher can create and read mosque child and attendance records", async () => {
  const db = env.authenticatedContext("teacher-cloud", {
    email: "cloud.teacher@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, "mosques", "cloud-mosque"), {
    name: "Cloud Mosque", phone: "", ownerUid: "teacher-cloud", activeTeacherUid: "teacher-cloud",
    pendingTeacherPhone: null, teacherName: "", createdAt: serverTimestamp()
  });
  batch.set(doc(db, "mosques", "cloud-mosque", "meta", "activeChildren"), {
    activeCount: 0, lastChildId: "", lastOperation: "init", updatedAt: serverTimestamp()
  });
  batch.set(doc(db, "teacherProfiles", "teacher-cloud"), {
    mosqueId: "cloud-mosque", authProvider: "google.com", createdAt: serverTimestamp()
  });
  await assertSucceeds(batch.commit());
  const childRef = doc(db, "mosques", "cloud-mosque", "children", "child-cloud");
  await assertSucceeds(addChildWithCapacity(db, "cloud-mosque", "child-cloud", { name: "Cloud Child", father: "Parent", contactPhone: "+919876543211", serial: "0001", created: "2026-12-23", guardianPhones: [] }));
  const attendanceRef = doc(db, "mosques", "cloud-mosque", "attendance", "record-cloud");
  await assertSucceeds(setDoc(attendanceRef, { childId: "child-cloud", date: "2026-12-23", prayer: "فجر", status: "حاضر", updatedAt: serverTimestamp() }));
  const readBack = await getDoc(attendanceRef);
  assert.equal(readBack.data().status, "حاضر");
  await assertFails(setDoc(doc(db, "mosques", "cloud-mosque", "attendance", "bad-prayer"), {
    childId: "child-cloud", date: "2026-12-23", prayer: "Unknown", status: "حاضر", updatedAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(db, "mosques", "cloud-mosque", "attendance", "bad-status"), {
    childId: "child-cloud", date: "2026-12-23", prayer: "فجر", status: "unknown", updatedAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(db, "mosques", "cloud-mosque", "attendance", "empty-child"), {
    childId: "", date: "2026-12-23", prayer: "فجر", status: "حاضر", updatedAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(db, "mosques", "cloud-mosque", "attendance", "extra-field"), {
    childId: "child-cloud", date: "2026-12-23", prayer: "فجر", status: "حاضر", present: true, updatedAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(db, "mosques", "cloud-mosque", "attendance", "bad-date"), {
    childId: "child-cloud", date: "2026-2-30", prayer: "فجر", status: "حاضر", updatedAt: serverTimestamp()
  }));
});

test("teacher cannot save invalid guardian phone lists", async () => {
  await seedMosqueAndChild();
  const teacherDb = env.authenticatedContext("teacher-old", { phone_number: "+919876543212" }).firestore();
  const children = collection(teacherDb, "mosques", "mosque-1", "children");

  await assertFails(setDoc(doc(children, "too-many-guardians"), {
    name: "Too Many Guardians",
    guardianPhones: ["+919876543210", "+919876543211", "+919876543213"]
  }));

  await assertFails(setDoc(doc(children, "duplicate-guardians"), {
    name: "Duplicate Guardians",
    guardianPhones: ["+919876543210", "+919876543210"]
  }));
  await assertFails(setDoc(doc(children, "invalid-guardian"), {
    name: "Invalid Guardian",
    guardianPhones: ["12345"]
  }));

  await assertSucceeds(addChildWithCapacity(teacherDb, "mosque-1", "two-valid-guardians", {
    name: "Two Valid Guardians",
    guardianPhones: ["+919876543210", "+919876543211"]
  }));
});


test("parent messages must belong to a linked child and verified phone", async () => {
  await seedMosqueAndChild();
  const parentDb = env.authenticatedContext("parent-verified", {
    phone_number: "+919876543210"
  }).firestore();
  const messages = collection(parentDb, "mosques", "mosque-1", "messages");

  await assertFails(addDoc(messages, {
    childId: "child-unknown",
    phoneNumber: "+919876543210",
    text: "Unlinked child",
    status: "pending",
    createdAt: serverTimestamp()
  }));

  await assertFails(addDoc(messages, {
    childId: "child-1",
    phoneNumber: "+919999999999",
    text: "Spoofed phone",
    status: "pending",
    createdAt: serverTimestamp()
  }));

  await assertFails(addDoc(messages, {
    childId: "child-1",
    phoneNumber: "+919876543210",
    text: "Self-approved notice",
    status: "confirmed",
    createdAt: serverTimestamp()
  }));
});


test("one verified guardian can read multiple linked siblings but not an unrelated child", async () => {
  await seedMosqueAndChild();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "mosques", "mosque-1", "children", "child-2"), {
      name: "Sibling Child",
      guardianPhones: ["+919876543210", "+919876543211"]
    });
    await setDoc(doc(db, "mosques", "mosque-1", "children", "child-3"), {
      name: "Unrelated Child",
      guardianPhones: ["+919999999999"]
    });
    await setDoc(doc(db, "mosques", "mosque-1", "attendance", "att-child-2"), {
      childId: "child-2",
      date: "2026-12-23",
      prayer: "ظہر",
      status: "حاضر",
      updatedAt: new Date()
    });
    await setDoc(doc(db, "mosques", "mosque-1", "attendance", "att-child-3"), {
      childId: "child-3",
      date: "2026-12-23",
      prayer: "عصر",
      status: "حاضر",
      updatedAt: new Date()
    });
  });

  const parentDb = env.authenticatedContext("parent-siblings", {
    phone_number: "+919876543210"
  }).firestore();
  const attendance = collection(parentDb, "mosques", "mosque-1", "attendance");

  await assertSucceeds(getDoc(doc(parentDb, "mosques", "mosque-1", "children", "child-1")));
  await assertSucceeds(getDoc(doc(parentDb, "mosques", "mosque-1", "children", "child-2")));
  await assertFails(getDoc(doc(parentDb, "mosques", "mosque-1", "children", "child-3")));

  // The same verified guardian can read attendance for each linked sibling.
  const siblingAttendance = await assertSucceeds(getDocs(query(
    attendance,
    where("childId", "==", "child-2")
  )));
  assert.equal(siblingAttendance.size, 1);
  assert.equal(siblingAttendance.docs[0].id, "att-child-2");

  // A query for an unrelated child, or an unconstrained query, must not expose records.
  await assertFails(getDocs(query(attendance, where("childId", "==", "child-3"))));
  await assertFails(getDocs(attendance));
});


test("teacher lookup profiles cannot be modified or deleted by the profile owner", async () => {
  const teacherDb = env.authenticatedContext("teacher-profile-owner", {
    phone_number: "+919876543210"
  }).firestore();

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "teacherProfiles", "teacher-profile-owner"), {
      mosqueId: "mosque-1",
      phoneNumber: "+919876543210",
      createdAt: new Date()
    });
  });

  const profileRef = doc(teacherDb, "teacherProfiles", "teacher-profile-owner");
  await assertSucceeds(getDoc(profileRef));
  await assertFails(updateDoc(profileRef, { mosqueId: "another-mosque" }));
  await assertFails(updateDoc(profileRef, { phoneNumber: "+919999999999" }));
  const { deleteDoc } = await import("firebase/firestore");
  await assertFails(deleteDoc(profileRef));
});


test("mosque records cannot be deleted and unauthenticated users cannot create teacher profiles", async () => {
  await seedMosqueAndChild();

  const anonymousDb = env.unauthenticatedContext().firestore();
  await assertFails(setDoc(doc(anonymousDb, "teacherProfiles", "forged-teacher"), {
    mosqueId: "mosque-1",
    phoneNumber: "+919876543210",
    createdAt: serverTimestamp()
  }));

  const teacherDb = env.authenticatedContext("teacher-old", {
    phone_number: "+919876543212"
  }).firestore();
  await assertFails(deleteDoc(doc(teacherDb, "mosques", "mosque-1")));
});

test("a parent cannot read child or attendance records from another mosque", async () => {
  await seedMosqueAndChild();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "mosques", "mosque-2"), {
      name: "Other Mosque",
      ownerUid: "teacher-other",
      activeTeacherUid: "teacher-other",
      pendingTeacherPhone: null,
      pendingTeacherName: null,
      teacherName: "Other Teacher"
    });
    await setDoc(doc(db, "mosques", "mosque-2", "meta", "activeChildren"), {
      activeCount: 1, lastChildId: "", lastOperation: "init", updatedAt: new Date()
    });
    await setDoc(doc(db, "mosques", "mosque-2", "children", "child-other"), {
      name: "Other Mosque Child",
      guardianPhones: ["+919999999999"]
    });
    await setDoc(doc(db, "mosques", "mosque-2", "attendance", "att-other"), {
      childId: "child-other",
      date: "2026-12-23",
      prayer: "فجر",
      status: "حاضر",
      updatedAt: new Date()
    });
  });

  const parentDb = env.authenticatedContext("parent-mosque-one", {
    phone_number: "+919876543210"
  }).firestore();

  await assertFails(getDoc(doc(parentDb, "mosques", "mosque-2", "children", "child-other")));
  await assertFails(getDoc(doc(parentDb, "mosques", "mosque-2", "attendance", "att-other")));
  await assertFails(getDocs(query(
    collection(parentDb, "mosques", "mosque-2", "attendance"),
    where("childId", "==", "child-other")
  )));
});


test("attendance and parent notice dates must use a valid YYYY-MM-DD shape", async () => {
  await seedMosqueAndChild();
  const teacherDb = env.authenticatedContext("teacher-old", {
    phone_number: "+919876543212"
  }).firestore();
  const attendance = collection(teacherDb, "mosques", "mosque-1", "attendance");

  await assertSucceeds(setDoc(doc(attendance, "valid-date-shape"), {
    childId: "child-1", date: "2026-12-24", prayer: "فجر",
    status: "حاضر", updatedAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(attendance, "unknown-child"), {
    childId: "missing-child", date: "2026-12-24", prayer: "فجر",
    status: "حاضر", updatedAt: serverTimestamp()
  }));
  for (const date of ["2026-2-03", "2026/12/03", "2026-12-3", "not-a-date"]) {
    await assertFails(setDoc(doc(attendance, "bad-" + date.replace(/[^0-9]/g, "")), {
      childId: "child-1", date, prayer: "فجر",
      status: "حاضر", updatedAt: serverTimestamp()
    }));
  }

  const parentDb = env.authenticatedContext("parent-1", {
    phone_number: "+919876543210"
  }).firestore();
  for (const attendanceDate of ["2026-2-24", "2026/12/24", "2026-12-4"]) {
    await assertFails(addDoc(collection(parentDb, "mosques", "mosque-1", "messages"), {
      childId: "child-1", type: "گھر میں نماز ادا کی", text: "Date validation test",
      date: "24/12/2026", attendanceDate, prayer: "فجر",
      phoneNumber: "+919876543210", status: "pending", createdAt: serverTimestamp()
    }));
  }
});


test("verified Google teacher UID can access only its assigned mosque", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "mosques", "google-mosque"), {
      name: "Google Test Mosque", ownerUid: "google-teacher-uid",
      activeTeacherUid: "google-teacher-uid", pendingTeacherPhone: null,
      pendingTeacherName: null, teacherName: "Google Teacher"
    });
    await setDoc(doc(db, "mosques", "google-mosque", "meta", "activeChildren"), {
      activeCount: 0, lastChildId: "", lastOperation: "init", updatedAt: new Date()
    });
    await setDoc(doc(db, "teacherProfiles", "google-teacher-uid"), {
      mosqueId: "google-mosque", authProvider: "google.com", createdAt: new Date()
    });
  });
  const googleTeacherDb = env.authenticatedContext("google-teacher-uid", {
    email: "teacher@example.com", email_verified: true,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();
  const unverifiedGoogleDb = env.authenticatedContext("unverified-google-uid", {
    email: "other@example.com", email_verified: false,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();
  const unrelatedGoogleDb = env.authenticatedContext("unrelated-google-uid", {
    email: "other@example.com", email_verified: true,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();
  await assertSucceeds(getDoc(doc(googleTeacherDb, "mosques", "google-mosque")));
  await assertSucceeds(getDoc(doc(googleTeacherDb, "mosques", "google-mosque", "meta", "activeChildren")));
  await assertFails(getDoc(doc(googleTeacherDb, "mosques", "mosque-1")));
  await assertFails(getDoc(doc(unverifiedGoogleDb, "mosques", "google-mosque")));
  await assertFails(getDoc(doc(unrelatedGoogleDb, "mosques", "google-mosque")));
  await assertFails(getDoc(doc(unrelatedGoogleDb, "teacherProfiles", "google-teacher-uid")));
});

test("verified Google identity can create a new mosque and UID-bound teacher profile atomically", async () => {
  const db = env.authenticatedContext("google-new-teacher", {
    email: "newteacher@example.com", email_verified: true,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, "mosques", "google-new-mosque"), {
    name: "New Google Mosque", phone: "", ownerUid: "google-new-teacher",
    activeTeacherUid: "google-new-teacher", pendingTeacherPhone: null, teacherName: "",
    createdAt: serverTimestamp()
  });
  batch.set(doc(db, "mosques", "google-new-mosque", "meta", "activeChildren"), {
    activeCount: 0, lastChildId: "", lastOperation: "init", updatedAt: serverTimestamp()
  });
  batch.set(doc(db, "teacherProfiles", "google-new-teacher"), {
    mosqueId: "google-new-mosque", authProvider: "google.com",
    createdAt: serverTimestamp()
  });
  await assertSucceeds(batch.commit());
});

test("first-time Google mosque onboarding rejects unverified identities and privileged extra fields", async () => {
  const unverifiedDb = env.authenticatedContext("google-unverified-new", {
    email: "unverified@example.com", email_verified: false,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();
  const unverifiedBatch = writeBatch(unverifiedDb);
  unverifiedBatch.set(doc(unverifiedDb, "mosques", "unverified-mosque"), {
    name: "Unverified Mosque", phone: "", ownerUid: "google-unverified-new",
    activeTeacherUid: "google-unverified-new", pendingTeacherPhone: null,
    teacherName: "", createdAt: serverTimestamp()
  });
  unverifiedBatch.set(doc(unverifiedDb, "teacherProfiles", "google-unverified-new"), {
    mosqueId: "unverified-mosque", authProvider: "google.com",
    createdAt: serverTimestamp()
  });
  unverifiedBatch.set(doc(unverifiedDb, "mosques", "unverified-mosque", "meta", "activeChildren"), {
    activeCount: 0, lastChildId: "", lastOperation: "init", updatedAt: serverTimestamp()
  });
  await assertFails(unverifiedBatch.commit());

  const verifiedDb = env.authenticatedContext("google-extra-field", {
    email: "verified@example.com", email_verified: true,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();
  const maliciousBatch = writeBatch(verifiedDb);
  maliciousBatch.set(doc(verifiedDb, "mosques", "mosque-with-extra-field"), {
    name: "Unexpected Admin Fields", phone: "", ownerUid: "google-extra-field",
    activeTeacherUid: "google-extra-field", pendingTeacherPhone: null,
    teacherName: "", createdAt: serverTimestamp(), isAdmin: true
  });
  maliciousBatch.set(doc(verifiedDb, "teacherProfiles", "google-extra-field"), {
    mosqueId: "mosque-with-extra-field", authProvider: "google.com",
    createdAt: serverTimestamp()
  });
  maliciousBatch.set(doc(verifiedDb, "mosques", "mosque-with-extra-field", "meta", "activeChildren"), {
    activeCount: 0, lastChildId: "", lastOperation: "init", updatedAt: serverTimestamp()
  });
  await assertFails(maliciousBatch.commit());
});

test("legacy phone teacher keeps the same UID and mosque access after Google provider linking", async () => {
  await seedMosqueAndChild();
  // A linked Firebase account retains the original phone teacher UID and phone claim.
  // Google is now the active sign-in provider, but the original UID/profile still owns the mosque.
  const linkedTeacherDb = env.authenticatedContext("teacher-old", {
    phone_number: "+919876543212",
    email: "old-teacher@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();
  await assertSucceeds(getDoc(doc(linkedTeacherDb, "teacherProfiles", "teacher-old")));
  await assertSucceeds(getDoc(doc(linkedTeacherDb, "mosques", "mosque-1")));
  await assertSucceeds(getDoc(doc(linkedTeacherDb, "mosques", "mosque-1", "children", "child-1")));

  const differentGoogleUid = env.authenticatedContext("different-google-uid", {
    email: "old-teacher@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();
  await assertFails(getDoc(doc(differentGoogleUid, "mosques", "mosque-1")));
  await assertFails(getDoc(doc(differentGoogleUid, "teacherProfiles", "teacher-old")));
});