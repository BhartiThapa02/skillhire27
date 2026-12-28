import "@fontsource-variable/schibsted-grotesk";
import "@fontsource-variable/figtree";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Link, RouterProvider } from "react-router";
import { ApiError } from "./api";
import "./index.css";
import { Layout } from "./layout";
import { Account } from "./pages/account";
import { ApplicationPage } from "./pages/application";
import { Login, Register } from "./pages/auth";
import { Applications, Matches, ProfilePage, Saved } from "./pages/candidate";
import { JobPage, Jobs } from "./pages/jobs";
import { Landing } from "./pages/landing";
import { Private } from "./session";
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
      { path: "/matches", element: <Private role="candidate"><Matches /></Private> },
      { path: "/saved", element: <Private role="candidate"><Saved /></Private> },
      { path: "/applications", element: <Private role="candidate"><Applications /></Private> },
      { path: "/applications/:id", element: <Private><ApplicationPage /></Private> },
      { path: "/profile", element: <Private role="candidate"><ProfilePage /></Private> },
      { path: "/account", element: <Private><Account /></Private> },
      { path: "*", element: <ComingNext /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode><QueryClientProvider client={client}><ToastProvider><RouterProvider router={router} /></ToastProvider></QueryClientProvider></StrictMode>,
);