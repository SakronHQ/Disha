import * as admin from "firebase-admin";
import { cookies } from "next/headers";

export function getAdminApp() {
  if (admin.apps.length > 0) return admin.apps[0]!;
  return admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    }),
    databaseURL: process.env.FIREBASE_DATABASE_URL,
  });
}

export const SESSION_COOKIE = "disha_admin_session";

export async function requireAdminSession() {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE)?.value;
  if (!session) return null;
  try {
    const decoded = await getAdminApp().auth().verifySessionCookie(session, true);
    if (decoded.admin !== true) return null;
    return decoded;
  } catch {
    return null;
  }
}
