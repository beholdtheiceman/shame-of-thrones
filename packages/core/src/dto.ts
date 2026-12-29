import type { Equipped } from "./cosmetics";
import type { FiefControl, RankInfo } from "./selectors";
import type { CouncilRow, HouseStandingRow, WindowKey } from "./standings";
import type { Amenities, HouseId, LedgerEntry, Rating, ThroneCategory } from "./types";

export interface NotifyPrefsDTO {
  contested: boolean;
  banner_fallen: boolean;
  season_start: boolean;
}

export interface NotificationDTO {
  id: string;
  category: "contested" | "banner_fallen" | "season_start";
  title: string;
  body: string;
  link: string | null;
  createdAt: number;
  readAt: number | null;
}

export interface NotificationsDTO {
  notifications: NotificationDTO[];
  unreadCount: number;
}

export interface ThroneDTO {
  id: string; name: string; lat: number; lng: number;
  category: ThroneCategory; status: "rumored" | "verified";
  amenities: Amenities; addedBy: string; addedAt: number; lastConfirmedAt: number;
  fiefId: string; score: number | null; ratingCount: number; photoCount: number;
  /** Imported from a public list, not added by a player. */
  listed?: boolean;
  /** Set when this throne came from an everyday place on the map. */
  placeId?: string | null;
  /** An everyday place nobody has rated: it isn't in the database yet. */
  place?: boolean;
  /** Rumored for a week and rated in person: treated as real without a second player. */
  settled?: boolean;
}

export interface RealmDTO {
  thrones: ThroneDTO[];
  ratings: Rating[];
  fiefs: FiefControl[];
  ledger: LedgerEntry[];
  /** Places known to have no restroom, or struck by a moderator. */
  closed?: { placeId: string | null; name: string; lat: number; lng: number }[];
}

export interface MeDTO {
  profile: {
    id: string; name: string; houseId: HouseId; joinedAt: number;
    badges: string[]; notifyPrefs: NotifyPrefsDTO; lastHouseSwitchAt: number | null;
  } | null;
  rank?: RankInfo;
  streak?: { weeks: number; thisWeekActive: boolean };
  ageGate?: { confirmed: boolean; locked: boolean };
  cosmetics?: { owned: string[]; equipped: Equipped };
  /** Sent before a profile exists: whether sign-up needs an invite code. */
  inviteRequired?: boolean;
  moderator?: boolean;
}

export interface StandingsDTO {
  council: { rows: CouncilRow[]; viewerRow: CouncilRow | null };
  houses: HouseStandingRow[];
  window: { key: WindowKey; start: number | null; end: number | null; seasonIndex?: number };
}
