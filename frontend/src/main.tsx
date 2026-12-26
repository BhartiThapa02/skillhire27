import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/figtree";
import { createRoot } from "react-dom/client";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <main className="mx-auto max-w-3xl p-10">
    <h1 className="text-5xl font-bold text-peacock">SkillHire27</h1>
    <p className="mt-4 text-xl text-mute">React is working.</p>
    <p className="mt-6 inline-block rounded-md bg-marigold px-4 py-2 font-semibold">Next: the real pages</p>
  </main>,
);