import "server-only";

import { Binary } from "mongodb";
import type { AvatarType } from "@/lib/avatar";
import { getDb } from "@/lib/db/client";
import { COLLECTIONS } from "@/lib/db/schema";

// One photo per user, keyed by user id. Kept out of the users collection so
// lists of students never load image bytes.
type AvatarDoc = { _id: string; contentType: AvatarType; data: Binary; updatedAt: Date };

function avatars() {
  return getDb().collection<AvatarDoc>(COLLECTIONS.avatars);
}

export async function saveAvatar(userId: string, contentType: AvatarType, bytes: Uint8Array): Promise<void> {
  await avatars().replaceOne(
    { _id: userId },
    { contentType, data: new Binary(bytes), updatedAt: new Date() },
    { upsert: true },
  );
}

// When the photo last changed, without reading the image, or null.
export async function avatarVersion(userId: string): Promise<Date | null> {
  const doc = await avatars().findOne({ _id: userId }, { projection: { updatedAt: 1 } });
  return doc?.updatedAt ?? null;
}

export async function getAvatar(
  userId: string,
): Promise<{ contentType: AvatarType; bytes: Uint8Array; updatedAt: Date } | null> {
  const doc = await avatars().findOne({ _id: userId });
  return doc && { contentType: doc.contentType, bytes: new Uint8Array(doc.data.buffer), updatedAt: doc.updatedAt };
}

export async function deleteAvatar(userId: string): Promise<void> {
  await avatars().deleteOne({ _id: userId });
}
