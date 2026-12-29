"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

/** Functional UI copy only — game identity (Houses, ranks, Ledger) stays
 * themed in both modes (spec §1). Themed strings must match the previous
 * hardcoded strings byte-for-byte. */
export const COPY = {
  signIn: { themed: "Sign in", plain: "Sign in" },
  tagline: { themed: "Rate restrooms. Win territory.", plain: "Rate restrooms. Win areas." },
  findMe: { themed: "Show where I am", plain: "Show where I am" },
  locateBlocked: { themed: "Location is off for this site. Turn it on in your browser's settings, then try again.", plain: "Location is off for this site. Turn it on in your browser's settings, then try again." },
  locateFailed: { themed: "Couldn't find where you are. Try again in a moment.", plain: "Couldn't find where you are. Try again in a moment." },
  nearestUnrated: { themed: "Nothing near you has a good rating yet. This is the closest place that may have a restroom.", plain: "Nothing near you has a good rating yet. This is the closest place that may have a restroom." },
  nearestNone: { themed: "No places near you yet. Tap Chart to add one.", plain: "No places near you yet. Tap Add to put one on the map." },
  mayHaveOne: { themed: "This place may have a public restroom. No traveler has checked yet.", plain: "This place may have a public restroom. No player has checked yet." },
  noneHere: { themed: "There's no restroom here", plain: "There's no restroom here" },
  noneSure: { themed: "Take this place off the map for everyone? Only do it if you checked.", plain: "Take this place off the map for everyone? Only do it if you checked." },
  noneYes: { themed: "Yes, no restroom", plain: "Yes, no restroom" },
  noneFar: { themed: "You have to be there to report that.", plain: "You have to be there to report that." },
  invitedTitle: { themed: "You have been summoned to the Realm.", plain: "You're invited to Shame of Thrones." },
  invitedBody: { themed: "Rate public restrooms near you and win territory for your House. Sign in and your invite code is filled in for you.", plain: "Rate public restrooms near you and win areas for your team. Sign in and your invite code is filled in for you." },
  openInBrowser: { themed: "Google won't sign you in from inside this app. Open this page in Chrome or Safari, then sign in.", plain: "Google won't sign you in from inside this app. Open this page in Chrome or Safari, then sign in." },
  signOut: { themed: "Sign out", plain: "Sign out" },
  signInPrompt: { themed: "Sign in to pledge to a House, rate thrones and win land.", plain: "Sign in to join a team, and to rate or add restrooms." },
  openingTitle: { themed: "These lands are uncharted, brave traveler.", plain: "Most restrooms here have no ratings yet." },
  openingBody: { themed: "Be the first to rate a throne in person and win your House", plain: "Be the first to rate one in person and earn your team" },
  bonusInfluence: { themed: "bonus Influence", plain: "bonus points" },
  firstSitting: { themed: "Be first to rate it in person and win your House", plain: "Be the first to rate it in person and earn your team" },
  bonusHere: { themed: "You're the first to rate it in person", plain: "You're the first to rate it in person" },
  bonusAfar: { themed: "The bonus for going first is only for travelers who are there.", plain: "The bonus for going first is only for people who are there." },
  checkAgain: { themed: "Check my location again", plain: "Check my location again" },
  unvisited: { themed: "On the old maps", plain: "From a public list" },
  unvisitedNote: { themed: "No traveler has been here yet. It may have moved or closed.", plain: "No player has been here yet. It may have moved or closed." },
  claimThisLand: { themed: "Rate a throne here to claim it for your House.", plain: "Rate a restroom here to claim this area for your team." },
  addPhoto: { themed: "Add a portrait", plain: "Add a photo" },
  report: { themed: "Report a problem", plain: "Report a problem" },
  sitHere: { themed: "Sit Here", plain: "Rate this restroom" },
  chartThrone: { themed: "Chart a Throne", plain: "Add a restroom" },
  chartShort: { themed: "Chart", plain: "Add" },
  placePin: { themed: "Tap the map to place your throne. Zoom in where it is crowded.", plain: "Tap the map where the restroom is. Zoom in where it is crowded." },
  nearestWorthy: { themed: "Nearest Worthy Throne", plain: "Find the nearest good restroom" },
  confirmThrone: { themed: "Confirm this throne is real (+3 Influence)", plain: "Confirm this restroom exists (+3 points)" },
  rumored: { themed: "Rumored", plain: "Unverified" },
  verifiedChip: { themed: "✓ Verified", plain: "✓ Verified" },
  forgotten: { themed: "Forgotten by the Realm", plain: "Not confirmed in 120+ days" },
  unrated: { themed: "Unrated", plain: "No ratings yet" },
  sittingSingular: { themed: "sitting", plain: "rating" },
  sittingPlural: { themed: "sittings", plain: "ratings" },
  recentTestimony: { themed: "Recent testimony", plain: "Recent reviews" },
  offerPortrait: { themed: "Offer a Portrait", plain: "Photos" },
  photoRules: { themed: "Entrances, signage, and sinks only. No people — any face means rejection.", plain: "Entrances, signage, and sinks only. No people — photos with faces are rejected." },
  photoPendingChip: { themed: "awaits the Maesters' review", plain: "pending review" },
  photoRefusedChip: { themed: "refused", plain: "rejected" },
  photoPendingMsg: { themed: "This portrait awaits the Maesters' review.", plain: "Your photo is pending moderator review." },
  photoRefusedMsg: { themed: "The Maesters have refused this portrait.", plain: "Your photo was rejected." },
  reportTitle: { themed: "▸ Report to the Maesters", plain: "▸ Report content" },
  reportPlaceholder: { themed: "Anything the Maesters should know? (optional)", plain: "Additional details (optional)" },
  reportDone: { themed: "The Maesters will review", plain: "A moderator will review" },
  connectionError: { themed: "the ravens were lost", plain: "connection error — please try again" },
  thisFief: { themed: "This Fief", plain: "This area" },
  holdsThisLand: { themed: "holds this land", plain: "leads this area" },
  noHouseHolds: { themed: "No House holds this land", plain: "No team leads this area" },
  contested: { themed: "Contested", plain: "Contested" },
  offlineBanner: { themed: "The ravens cannot fly — you see the Realm as it was", plain: "You're offline — showing saved data" },
  ratingQueued: { themed: "Your deed will be sung when the ravens return.", plain: "Saved — your rating will submit when you're back online." },
  queueDropped: { themed: "A queued deed was refused by the Maesters.", plain: "A saved rating couldn't be submitted." },
  smallCouncil: { themed: "Small Council", plain: "Top Contributors" },
  houseStandings: { themed: "House Standings", plain: "Team Standings" },
  allHouses: { themed: "All Houses", plain: "All Teams" },
  myHouse: { themed: "My House", plain: "My Team" },
  noStandingsDeeds: { themed: "No deeds recorded here yet — be the first.", plain: "No contributions here yet — be the first." },
  standingsSignIn: { themed: "Sign in to take your seat on the Small Council.", plain: "Sign in to appear on the contributor list." },
  streakAtRisk: { themed: "at risk — rate this week to keep it", plain: "at risk — rate this week to keep it" },
  blessed: { themed: "⭐ Blessed ×1.25", plain: "Boosted ×1.25" },
  underdogApplied: { themed: "Underdog Blessing applied (+25% Influence)", plain: "Underdog boost applied (+25%)" },
  notificationBell: { themed: "Raven dispatches", plain: "Notifications" },
  notificationEmpty: { themed: "No ravens have arrived.", plain: "No notifications yet." },
  notificationSettings: { themed: "Raven alerts", plain: "Notification settings" },
  notifyContested: { themed: "A fief becomes contested", plain: "An area becomes contested" },
  notifyBannerFallen: { themed: "My House loses a fief", plain: "My team loses an area" },
  notifySeasonStart: { themed: "A new Season begins", plain: "A new season begins" },
} as const;

export type CopyKey = keyof typeof COPY;

export function copyFor(key: CopyKey, plain: boolean): string {
  const entry = COPY[key];
  if (!entry) return String(key); // never throw, never blank
  return plain ? entry.plain : entry.themed;
}

const PlainSpeechContext = createContext<{ plain: boolean; toggle: () => void }>({
  plain: false,
  toggle: () => {},
});

export function PlainSpeechProvider({ children }: { children: ReactNode }) {
  const [plain, setPlain] = useState(false); // themed on first paint (SSR-safe)
  useEffect(() => {
    try {
      setPlain(window.localStorage.getItem("sot-plain-speech") === "1");
    } catch {
      // storage unavailable — session-only state
    }
  }, []);
  const toggle = useCallback(() => {
    setPlain((p) => {
      const next = !p;
      try {
        window.localStorage.setItem("sot-plain-speech", next ? "1" : "0");
      } catch {}
      return next;
    });
  }, []);
  return (
    <PlainSpeechContext.Provider value={{ plain, toggle }}>
      {children}
    </PlainSpeechContext.Provider>
  );
}

export function usePlainSpeech() {
  return useContext(PlainSpeechContext);
}

export function useCopy() {
  const { plain } = useContext(PlainSpeechContext);
  return useCallback((key: CopyKey) => copyFor(key, plain), [plain]);
}
