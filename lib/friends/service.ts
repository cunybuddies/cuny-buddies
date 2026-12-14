import type { User } from "@/lib/types";

export type ConnectionStatus = "none" | "sent" | "received" | "friends";

// userId is the other party; each operation is scoped to the signed-in user.
export interface FriendsService {
  getStatus(userId: string): Promise<ConnectionStatus>;
  send(userId: string): Promise<"sent" | "friends">;
  accept(userId: string): Promise<boolean>;
  decline(userId: string): Promise<boolean>;
  cancel(userId: string): Promise<boolean>;
  listIncoming(): Promise<User[]>;
  listFriends(): Promise<User[]>;
  unseenCount(): Promise<number>;
  markSeen(): Promise<number>;
}
