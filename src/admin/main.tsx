import "./zodSetup";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { queryClient } from "./queries";
import { router } from "./router";
import { keepFocus } from "./shell/focus";
import { Toasts } from "./shell/Toasts";
import "./styles.css";
import { ConfirmProvider } from "./ui";

keepFocus();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ConfirmProvider>
        <RouterProvider router={router} />
        <Toasts />
      </ConfirmProvider>
    </QueryClientProvider>
  </StrictMode>,
);
