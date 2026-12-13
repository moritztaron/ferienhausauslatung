import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import "./index.css";
import { FamilyShell } from "./pages/FamilyShell";
import { CalendarPage } from "./pages/CalendarPage";
import { ListPage } from "./pages/ListPage";
import { PollsPage } from "./pages/PollsPage";
import { PollDetailPage } from "./pages/PollDetailPage";
import { SettingsPage } from "./pages/SettingsPage";
import { GuestPollPage } from "./pages/GuestPollPage";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/u/:slug" element={<GuestPollPage />} />
        <Route element={<FamilyShell />}>
          <Route index element={<CalendarPage />} />
          <Route path="liste" element={<ListPage />} />
          <Route path="umfragen" element={<PollsPage />} />
          <Route path="umfragen/:slug" element={<PollDetailPage />} />
          <Route path="einstellungen" element={<SettingsPage />} />
          <Route path="*" element={<CalendarPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
