import { lazy, Suspense } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import { LocaleProvider } from "./lib/locale.js";
import { LanguageSwitcher } from "./components/LanguageSwitcher.js";
import { SoundToggle } from "./components/SoundToggle.js";
import HomePage from "./pages/HomePage.js";
import LobbyPage from "./pages/LobbyPage.js";
import GamePage from "./pages/GamePage.js";
import NotFoundPage from "./pages/NotFoundPage.js";

const DevBoardPage = import.meta.env.DEV ? lazy(() => import("./pages/DevBoardPage.js")) : null;
const DevDwarvesPage = import.meta.env.DEV ? lazy(() => import("./pages/DevDwarvesPage.js")) : null;

export default function App() {
  // Lobby and game have their own chrome; the floating switcher would cover it.
  const { pathname } = useLocation();
  const inGame = pathname.startsWith("/game/") || pathname.startsWith("/lobby/");
  return (
    <LocaleProvider>
      {!inGame && (
        <div className="fixed right-3 top-3 z-50 flex items-center gap-2 font-game sm:right-4 sm:top-4">
          <SoundToggle />
          <LanguageSwitcher floating={false} />
        </div>
      )}
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/lobby/:code" element={<LobbyPage />} />
        <Route path="/game/:code" element={<GamePage />} />
        {DevBoardPage && (
          <Route
            path="/dev/board"
            element={
              <Suspense fallback={null}>
                <DevBoardPage />
              </Suspense>
            }
          />
        )}
        {DevDwarvesPage && (
          <Route
            path="/dev/dwarves"
            element={
              <Suspense fallback={null}>
                <DevDwarvesPage />
              </Suspense>
            }
          />
        )}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </LocaleProvider>
  );
}
