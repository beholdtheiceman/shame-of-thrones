"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AddThroneForm, AddThroneToggle } from "@/components/AddThroneFlow";
import { AgeGate } from "@/components/AgeGate";
import { FiefCard } from "@/components/FiefCard";
import { HouseBar } from "@/components/HouseBar";
import { Ledger } from "@/components/Ledger";
import { NearestWorthyButton } from "@/components/NearestWorthyButton";
import { NotificationInbox } from "@/components/NotificationInbox";
import { Onboarding } from "@/components/Onboarding";
import { OpeningDay } from "@/components/OpeningDay";
import { OfflineBanner } from "@/components/OfflineBanner";
import { PixelImg } from "@/components/PixelImg";
import { PlainSpeechToggle } from "@/components/PlainSpeechToggle";
import { ProfilePanel } from "@/components/ProfilePanel";
import { SignInGate } from "@/components/SignInGate";
import { Standings } from "@/components/Standings";
import { TabBar, type TabId } from "@/components/TabBar";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ThroneSheet } from "@/components/ThroneSheet";
import { HOUSE_BY_ID } from "@sot/core";
import { LocateButton } from "@/components/map/LocateButton";
import type { ThroneDTO } from "@/lib/api";
import { fiefCenter } from "@sot/core";
import { SHIELD_SPRITE } from "@/components/map/sprites";
import type { FlyTarget } from "@/components/RealmMap";
import { useCopy } from "@/lib/copy";
import { forgetInvite, rememberInvite, useInvite } from "@/lib/inviteLink";
import { useEscape } from "@/lib/useEscape";
import { useStore } from "@/lib/store";

const RealmMap = dynamic(() => import("@/components/RealmMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center font-mono text-xs text-ink-faint">
      Charting the Realm…
    </div>
  ),
});

/** A whole fief fits a phone at 14; 17 is close enough to walk to a throne. */
const FIEF_ZOOM = 14;
const THRONE_ZOOM = 17;
/** A few blocks around you, with every shop showing. */
const HERE_ZOOM = 16;

export default function Home() {
  const { state } = useStore();
  const t = useCopy();
  const [activeTab, setActiveTab] = useState<TabId>("realm");
  const [picked, setPicked] = useState<ThroneDTO | null>(null);
  const [selectedFiefId, setSelectedFiefId] = useState<string | null>(null);
  const [addMode, setAddMode] = useState(false);
  const [pendingCoords, setPendingCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const onFlown = useCallback(() => setFlyTarget(null), []);
  const selectThrone = useCallback((throne: ThroneDTO) => {
    setPicked(throne);
    setSelectedFiefId(null);
  }, []);
  const [showSignIn, setShowSignIn] = useState(false);
  const invite = useInvite();
  const [inviteWaved, setInviteWaved] = useState(false);
  useEffect(() => {
    if (!invite) return;
    if (state.authStatus === "ready") forgetInvite();
    else rememberInvite(invite);
  }, [invite, state.authStatus]);
  const greetInvite = !!invite && !inviteWaved && state.authStatus === "anonymous" && !state.offline;

  const selectedThrone = useMemo(
    () =>
      picked &&
      // Rating an everyday place turns it into a throne with an id of its own.
      ((state.realm?.thrones ?? []).find(
        (x) => x.id === picked.id || (picked.placeId && x.placeId === picked.placeId)
      ) ?? (picked.place ? picked : null)),
    [state.realm?.thrones, picked]
  );
  const selectedFief = useMemo(
    () => (state.realm?.fiefs ?? []).find((f) => f.fiefId === selectedFiefId) ?? null,
    [state.realm?.fiefs, selectedFiefId]
  );

  const signedIn = state.authStatus === "needs_profile" || state.authStatus === "ready";
  if (signedIn && state.ageGate !== null && (!state.ageGate.confirmed || state.ageGate.locked)) {
    return <AgeGate />;
  }
  if (state.authStatus === "needs_profile") return <Onboarding />;

  const house = state.profile ? HOUSE_BY_ID[state.profile.houseId] : null;

  return (
    <div className="stone-wall flex h-dvh flex-col overflow-hidden">
      <header className="flex min-h-[60px] shrink-0 items-center justify-between border-b-4 border-vellum-line bg-vellum-raised pl-3.5 pr-3">
        <div className="min-w-0">
          <h1 className="font-display text-[8px] leading-[1.3] text-brass min-[350px]:whitespace-nowrap min-[380px]:text-[9px] min-[420px]:text-[11px]">Shame of Thrones</h1>
          <p className="mt-1.5 truncate font-mono text-[17px] leading-none text-ink-soft">{house ? house.name : t("tagline")}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <PlainSpeechToggle />
          <ThemeToggle />
          <NotificationInbox onOpenFief={(fiefId) => {
            setActiveTab("realm");
            setPicked(null);
            setSelectedFiefId(fiefId);
            setFlyTarget({ center: fiefCenter(fiefId), zoom: FIEF_ZOOM });
          }} />
          {state.authStatus === "anonymous" && (
            <button
              type="button"
              onClick={() => setShowSignIn(true)}
              aria-haspopup="dialog"
              className="pixel-chip h-11 whitespace-nowrap bg-brass px-3 font-mono text-[18px] leading-none text-on-brass"
            >
              {t("signIn")}
            </button>
          )}
          {house && (
            <button
              type="button"
              onClick={() => { setActiveTab("ranks"); setSelectedFiefId(null); }}
              aria-label={`${house.name}: your profile`}
              title={house.name}
              className="pixel-chip flex h-11 w-11 items-center justify-center bg-vellum"
            >
              <PixelImg {...SHIELD_SPRITE[house.id]} />
            </button>
          )}
        </div>
      </header>

      {activeTab === "realm" && (
        <HouseBar
          fiefs={state.realm?.fiefs ?? []}
          onOpen={() => { setActiveTab("standings"); setSelectedFiefId(null); }}
        />
      )}

      <main className="relative min-h-0 flex-1">
        <OfflineBanner />
        {activeTab === "realm" && (
          <div className="relative h-full w-full">
            {/* isolate: Leaflet stacks its panes up to z-index 1000, which would
                otherwise draw territory over the buttons that float on the map. */}
            <div className="isolate h-full w-full">
            <RealmMap
              realm={state.realm}
              selected={selectedThrone}
              onSelectThrone={selectThrone}
              onSelectFief={(id) => {
                setSelectedFiefId(id);
                setPicked(null);
              }}
              onBackgroundClick={() => setSelectedFiefId(null)}
              addMode={addMode}
              onMapClick={(lat, lng) => {
                setPendingCoords({ lat, lng });
                setAddMode(false);
              }}
              flyTarget={flyTarget}
              onFlown={onFlown}
            />
            </div>

            {addMode && (
              <p
                role="status"
                className="pixel-chip pointer-events-none absolute inset-x-3 top-9 mx-auto max-w-md bg-vellum-raised px-3 py-2 text-center font-mono text-[18px] leading-tight text-ink"
              >
                {t("placePin")}
              </p>
            )}

            {!selectedFiefId && (
              <div className="pointer-events-none absolute inset-x-3 bottom-4 mx-auto max-w-md">
              <LocateButton
                onLocated={({ lat, lng }) => setFlyTarget({ center: [lat, lng], zoom: HERE_ZOOM })}
              />
              {!addMode && <OpeningDay />}
              <div className="flex items-stretch gap-2.5">
                <NearestWorthyButton
                  onFound={(throne) => {
                    setPicked(throne);
                    setFlyTarget({ center: [throne.lat, throne.lng], zoom: THRONE_ZOOM });
                  }}
                />
                <AddThroneToggle
                  addMode={addMode}
                  onToggle={() => {
                    if (state.authStatus === "anonymous") {
                      setShowSignIn(true);
                      return;
                    }
                    setAddMode((v) => !v);
                  }}
                />
              </div>
              </div>
            )}

            {selectedFiefId && (
              <FiefCard control={selectedFief} onClose={() => setSelectedFiefId(null)} />
            )}
          </div>
        )}

        {activeTab === "ledger" && (
          <div className="h-full overflow-y-auto">
            <Ledger />
          </div>
        )}

        {activeTab === "ranks" && (
          <div className="h-full overflow-y-auto">
            {state.authStatus === "anonymous" ? (
              <div className="mx-auto max-w-md px-4 py-5">
                <div className="pixel-panel">
                  <Onboarding />
                </div>
              </div>
            ) : (
              <ProfilePanel />
            )}
          </div>
        )}

        {activeTab === "standings" && (
          <div className="h-full overflow-y-auto">
            <Standings />
          </div>
        )}
      </main>

      <TabBar active={activeTab} onChange={(tab) => { setActiveTab(tab); setSelectedFiefId(null); }} />

      {selectedThrone && (
        <ThroneSheet throne={selectedThrone} onClose={() => setPicked(null)} />
      )}

      {pendingCoords && (
        <AddThroneForm coords={pendingCoords} onClose={() => setPendingCoords(null)} />
      )}

      {(showSignIn || greetInvite) && (
        <SignInOverlay onClose={() => { setShowSignIn(false); setInviteWaved(true); }} />
      )}
    </div>
  );
}

function SignInOverlay({ onClose }: { onClose: () => void }) {
  useEscape(onClose);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panelRef.current?.focus();
  }, []);
  return (
    <div className="fixed inset-0 z-[1002] flex items-end justify-center bg-black/60 sm:items-center sm:p-6">
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Sign in"
        className="pixel-panel w-full max-w-md p-3 pb-5"
      >
        <SignInGate />
        <button
          type="button"
          onClick={onClose}
          className="mx-auto mt-1 block min-h-11 px-6 font-mono text-[17px] text-ink-soft"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
