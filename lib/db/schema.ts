// Collection names, validators, and indexes. Applied by `npm run db:setup`.
// Kept free of `server-only` so the setup script and tests can import it.

import { isDeepStrictEqual } from "node:util";
import type { Db } from "mongodb";
import { AVATAR_TYPES } from "@/lib/avatar";
import { CAMPUS_IDS } from "@/lib/campuses";

export const DB_NAME = "cuny-buddies";

export const COLLECTIONS = {
  users: "users",
  schedules: "schedules",
  friendships: "friendships",
  messages: "messages",
  avatars: "avatars",
} as const;

const stringArray = { bsonType: "array", items: { bsonType: "string" } };

// One document starts with the WorkOS login identity. Profile fields are added
// to that same document when the user completes onboarding.
export const usersValidator = {
  $jsonSchema: {
    bsonType: "object",
    required: [
      "_id",
      "email",
      "firstName",
      "lastName",
      "onboardingCompleted",
      "createdAt",
      "updatedAt",
    ],
    properties: {
      _id: { bsonType: "string" }, // WorkOS user id; stable link for this account
      email: { bsonType: "string", minLength: 1 },
      onboardingCompleted: { bsonType: "bool" },
      firstName: { bsonType: "string" },
      lastName: { bsonType: "string" },
      showLastInitialOnly: { bsonType: "bool" },
      age: { bsonType: "number", minimum: 0 },
      gender: { enum: ["male", "female"] },
      showGender: { bsonType: "bool" },
      campusId: { enum: CAMPUS_IDS },
      majors: stringArray,
      year: { bsonType: "string" },
      hobbies: stringArray,
      clubs: stringArray,
      lookingFor: stringArray,
      socials: {
        bsonType: "array",
        items: {
          bsonType: "object",
          required: ["label", "url"],
          properties: {
            label: { bsonType: "string" },
            url: { bsonType: "string" },
          },
        },
      },
      createdAt: { bsonType: "date" },
      updatedAt: { bsonType: "date" },
    },
    oneOf: [
      {
        properties: { onboardingCompleted: { enum: [false] } },
      },
      {
        required: [
          "showLastInitialOnly",
          "age",
          "gender",
          "showGender",
          "campusId",
          "majors",
          "year",
          "hobbies",
          "clubs",
          "lookingFor",
          "socials",
        ],
        properties: {
          onboardingCompleted: { enum: [true] },
          firstName: { bsonType: "string", minLength: 1 },
          lastName: { bsonType: "string", minLength: 1 },
        },
      },
    ],
  },
};

// One schedule per user, keyed by user id. The API validates the full shape
// (lib/schedule/model.ts); the database checks the essentials.
export const schedulesValidator = {
  $jsonSchema: {
    bsonType: "object",
    required: ["_id", "source", "courses", "addedFree", "removedFree", "createdAt", "updatedAt"],
    properties: {
      _id: { bsonType: "string" },
      source: { enum: ["schedule-builder", "manual"] },
      courses: { bsonType: "array", maxItems: 30 },
      addedFree: { bsonType: "array", maxItems: 100 },
      removedFree: { bsonType: "array", maxItems: 100 },
      createdAt: { bsonType: "date" },
      updatedAt: { bsonType: "date" },
    },
  },
};

// One document per pair of students, keyed by both ids in sorted order, so a
// pair can't have two requests at once. `from` sent the request, `to` got it.
export const friendshipsValidator = {
  $jsonSchema: {
    bsonType: "object",
    required: ["_id", "from", "to", "status", "seen", "createdAt", "updatedAt"],
    properties: {
      _id: { bsonType: "string" },
      from: { bsonType: "string" },
      to: { bsonType: "string" },
      status: { enum: ["pending", "accepted"] },
      seen: { bsonType: "bool" }, // the recipient has seen the pending request
      createdAt: { bsonType: "date" },
      updatedAt: { bsonType: "date" },
    },
  },
};

export const messagesValidator = {
  $jsonSchema: {
    bsonType: "object",
    required: ["_id", "friendshipId", "senderId", "recipientId", "text", "createdAt", "readAt", "retryKey"],
    properties: {
      _id: { bsonType: "objectId" },
      friendshipId: { bsonType: "string" },
      senderId: { bsonType: "string" },
      recipientId: { bsonType: "string" },
      text: { bsonType: "string", minLength: 1, maxLength: 2_000 },
      createdAt: { bsonType: "date" },
      readAt: { bsonType: ["date", "null"] },
      retryKey: { bsonType: "string" },
    },
  },
};
// One profile photo per user, keyed by user id. The API checks the bytes.
export const avatarsValidator = {
  $jsonSchema: {
    bsonType: "object",
    required: ["_id", "contentType", "data", "updatedAt"],
    properties: {
      _id: { bsonType: "string" },
      contentType: { enum: AVATAR_TYPES },
      data: { bsonType: "binData" },
      updatedAt: { bsonType: "date" },
    },
  },
};

async function applyValidator(db: Db, name: string, validator: object) {
  const [existing] = await db.listCollections({ name }, { nameOnly: false }).toArray();
  if (!existing) {
    await db.createCollection(name, { validator });
  } else if (!isDeepStrictEqual(existing.options?.validator, validator)) {
    // collMod needs the dbAdmin role; readWrite users can only create.
    await db.command({ collMod: name, validator });
  }
}

// Idempotent: creates missing collections, updates validators, ensures indexes.
export async function ensureSchema(db: Db) {
  await applyValidator(db, COLLECTIONS.users, usersValidator);
  await applyValidator(db, COLLECTIONS.schedules, schedulesValidator);
  await applyValidator(db, COLLECTIONS.friendships, friendshipsValidator);
  await applyValidator(db, COLLECTIONS.messages, messagesValidator);
  await applyValidator(db, COLLECTIONS.avatars, avatarsValidator);

  // Campus is the primary filter for listing and matching.
  await db.collection(COLLECTIONS.users).createIndex({ campusId: 1 });
  // Incoming requests and friend lists, from either side.
  await db.collection(COLLECTIONS.friendships).createIndex({ to: 1, status: 1 });
  await db.collection(COLLECTIONS.friendships).createIndex({ from: 1, status: 1 });
  const messages = db.collection(COLLECTIONS.messages);
  await messages.createIndex({ friendshipId: 1, createdAt: -1, _id: -1 });
  await messages.createIndex({ recipientId: 1, readAt: 1, senderId: 1 });
  await messages.createIndex({ senderId: 1, retryKey: 1 }, { unique: true });
}
