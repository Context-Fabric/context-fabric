import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { queryClient } from "./queryClient";
import { reportPage, withoutVersion } from "./page";
import { Root } from "./Root";
import { Failure } from "./Starting";
import "./styles.css";

// before anything reads the address: a query would mean Panes
const address = withoutVersion(window.location);
if (address !== null) window.history.replaceState(null, "", address);

/** Says that the interface runs, once it is on the page. */
function Started() {
  useEffect(() => reportPage("started"), []);
  return null;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Started />
      <Failure>
        <Root />
      </Failure>
    </QueryClientProvider>
  </StrictMode>,
);
