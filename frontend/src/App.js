import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import Shell from "@/components/Shell";
import Dashboard from "@/pages/Dashboard";
import Fleet from "@/pages/Fleet";
import Voyages from "@/pages/Voyages";
import EmissionCalculator from "@/pages/EmissionCalculator";
import Compliance from "@/pages/Compliance";
import Alerts from "@/pages/Alerts";
import Predictions from "@/pages/Predictions";
import RouteOptimizer from "@/pages/RouteOptimizer";
import Ports from "@/pages/Ports";
import Telemetry from "@/pages/Telemetry";
import Security from "@/pages/Security";

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <Shell>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/fleet" element={<Fleet />} />
            <Route path="/voyages" element={<Voyages />} />
            <Route path="/calculator" element={<EmissionCalculator />} />
            <Route path="/compliance" element={<Compliance />} />
            <Route path="/alerts" element={<Alerts />} />
            <Route path="/predictions" element={<Predictions />} />
            <Route path="/routes" element={<RouteOptimizer />} />
            <Route path="/ports" element={<Ports />} />
            <Route path="/telemetry" element={<Telemetry />} />
            <Route path="/security" element={<Security />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Shell>
      </BrowserRouter>
      <Toaster
        theme="dark"
        position="bottom-right"
        toastOptions={{
          style: {
            background: "#151515",
            border: "1px solid #27272A",
            borderRadius: 0,
            color: "#F5F5F5",
            fontFamily: "JetBrains Mono, monospace",
          },
        }}
      />
    </div>
  );
}

export default App;
