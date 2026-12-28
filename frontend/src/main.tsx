import "@fontsource-variable/schibsted-grotesk";
import "@fontsource-variable/figtree";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Link, RouterProvider } from "react-router";
import { ApiError } from "./api";
import "./index.css";
import { Layout } from "./layout";
import { Login, Register } from "./pages/auth";
import { JobPage, Jobs } from "./pages/jobs";
import { Landing } from "./pages/landing";
import { button, Page, ToastProvider } from "./ui";

const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: (n, error) => n < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500) } },
});

const ComingNext = () => <Page title="This page comes next" intro="We build it in the next part."><Link to="/jobs" className={button()}>Browse jobs</Link></Page>;

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/", element: <Landing /> },
      { path: "/jobs", element: <Jobs /> },
      { path: "/jobs/:id", element: <JobPage /> },
      { path: "/login", element: <Login /> },
      { path: "/register", element: <Register /> },
      { path: "*", element: <ComingNext /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode><QueryClientProvider client={client}><ToastProvider><RouterProvider router={router} /></ToastProvider></QueryClientProvider></StrictMode>,
);