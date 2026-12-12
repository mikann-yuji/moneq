import {initializeApp} from "firebase-admin/app";
import {getFirestore} from "firebase-admin/firestore";
import {setGlobalOptions} from "firebase-functions/v2";
import {defineSecret} from "firebase-functions/params";
import {onCall, HttpsError} from "firebase-functions/v2/https";
import {onDocumentCreated} from "firebase-functions/v2/firestore";
import {handle} from "./sharing";

setGlobalOptions({minInstances: 0, maxInstances: 2, cpu: "gcf_gen1", memory: "256MiB"});
initializeApp();
const db = getFirestore();
const secret = defineSecret("SHARING_SECRET");

export const annualSharing = onCall({secrets: [secret]}, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "ログインしてください");
  return handle(db, secret.value(), request.auth.uid, request.data);
});

export const removeSharedYears = onDocumentCreated({
  document: "AnnualSharing/v1/cleanup/{group}", retry: true,
}, async (event) => {
  const root = db.doc("AnnualSharing/v1");
  await db.recursiveDelete(root.collection("groups").doc(event.params.group));
  await event.data?.ref.delete();
});
