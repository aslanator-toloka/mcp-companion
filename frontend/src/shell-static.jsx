import { CalculatorPage } from "./combat/calculator.jsx";
import { actions } from "./stores/index.js";
import {
  CharacterModal,
  BoxModal,
  MembershipModal,
  DataModal,
} from "./dialogs.jsx";
import { GameWorkspace } from "./game.jsx";
import { BattleWorkspace } from "./battle.jsx";
import { BattlePickerModal, BattleDialogModal } from "./battle-extra.jsx";
import { PeerModal } from "./peer.jsx";
import { PhotoImportModal } from "./photo-import/dialog.jsx";
import { GameCardModal, ConditionModal, RuleReferenceModal } from "./cards.jsx";
import { TournamentPanel } from "./tournament-panel.jsx";
import { ReleasesWorkspace } from "./releases.jsx";
import {
  RosterWorkspace,
  RosterPickerModal,
  RosterActionModal,
} from "./rosters.jsx";
import React, { memo } from "react";
import {
  Navigation,
  SidebarToggle,
  ThemeToggle,
  CatalogPanel,
  Sidebar,
  Toast,
  SourceDate,
  Screen,
} from "./shell.jsx";
import { ConnectedPurchases, ConnectedBoxDetail } from "./purchases.jsx";
import { AlbumWorkspace } from "./album.jsx";
// Persistent JSX shell; feature stores own state and route visibility.
export const StaticShell = memo(function StaticShell() {
  return (
    <>
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          const main = document.getElementById("main-content");
          main?.focus({ preventScroll: true });
          main?.scrollIntoView({ block: "start" });
        }}
      >
        Перейти к содержимому
      </a>
      <header className={"review"}>
        <SidebarToggle />
        <span>
          <strong>{"MCP COMPANION"}</strong>
          <small>{"Турниры · коллекция · ростеры"}</small>
        </span>
        <ThemeToggle />
      </header>
      <div className={"shell"}>
        <Sidebar>
          <a className={"brand"} href={"./"}>
            <span className={"brand-mark"}>{"MCP"}</span>
            <span>
              {"COMPANION"}
              <small>{"За столом и между играми"}</small>
            </span>
          </a>
          <Navigation />
          <div className={"sidebar-bottom"}>
            <small>{"Локальная версия · данные на этом устройстве"}</small>
            <button data-action="data" onClick={() => actions.showData()}>
              {"Данные и экспорт"}
            </button>
            <a
              href={"https://www.jarvis-protocol.com/characters"}
              target={"_blank"}
              rel={"noopener"}
            >
              {"Данные · Jarvis Protocol ↗"}
            </a>
            <SourceDate />
          </div>
        </Sidebar>
        <main id="main-content" tabIndex={-1}>
          <Screen name="catalog" id="catalog-screen">
            <CatalogPanel />
          </Screen>
          <Screen name="rosters" id="rosters-screen">
            <RosterWorkspace />
          </Screen>
          <Screen name="calculator" id="calculator-screen">
            <CalculatorPage />
          </Screen>
          <Screen name="battle" id="battle-screen">
            <BattleWorkspace />
          </Screen>
          <Screen name="game" id="game-screen">
            <GameWorkspace />
          </Screen>
          <Screen name="tournaments" id="tournaments-screen">
            <TournamentPanel />
          </Screen>
          <Screen name="purchases" id="purchases-screen">
            <ConnectedPurchases />
          </Screen>
          <Screen name="album" id="album-screen">
            <AlbumWorkspace />
          </Screen>
          <Screen name="releases" id="releases-screen">
            <ReleasesWorkspace />
          </Screen>
        </main>
      </div>
      <BoxModal />
      <CharacterModal />
      <MembershipModal />
      <DataModal />
      <RosterPickerModal />
      <RosterActionModal />
      <GameCardModal />
      <BattleDialogModal />
      <BattlePickerModal />
      <Toast />
      <ConditionModal />
      <RuleReferenceModal />
      <PeerModal />
      <PhotoImportModal />
    </>
  );
});
