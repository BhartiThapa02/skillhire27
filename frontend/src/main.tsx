import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/figtree";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import "./index.css";
import { Layout } from "./layout";
import { MatchStrip, Page, SkillList, ToastProvider } from "./ui";
import type { SkillMatch } from "./types";

const client = new QueryClient();
const skills: SkillMatch[] = [
  { name: "Python", state: "have", via: null },
  { name: "Django", state: "related", via: "Flask" },
  { name: "AWS", state: "missing", via: null },
];

const Preview = () => (
  <Page title="Shared pieces are working" intro="This is the match strip every page will use.">
    <div className="max-w-sm space-y-6">
      <MatchStrip match={{ score: 50, skills }} />
      <SkillList skills={skills} />
    </div>
  </Page>
);

const router = createBrowserRouter([{ element: <Layout />, children: [{ path: "*", element: <Preview /> }] }]);

createRoot(document.getElementById("root")!).render(
  <StrictMode><QueryClientProvider client={client}><ToastProvider><RouterProvider router={router} /></ToastProvider></QueryClientProvider></StrictMode>,
);