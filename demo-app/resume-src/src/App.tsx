import { Navigate, Route, Routes } from "react-router-dom";

import DashboardPage from "@/pages/DashboardPage";
import SessionPage from "@/pages/SessionPage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/session/:sessionId" element={<Navigate to="job" replace />} />
      <Route path="/session/:sessionId/:step" element={<SessionPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
