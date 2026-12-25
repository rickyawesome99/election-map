import { execFile } from "child_process";

// The race audit page's data: runs the lookup command (scripts/standard/lookup.py) and hands back its
// JSON. Local only: the command reads all of data/standard/, which a deployed function must not carry
// (the 250 MB limit), so a production server answers 404.
export const dynamic = "force-dynamic";

const LISTS = new Set(["counties", "districts", "precincts"]);

export async function GET(request: Request) {
  if (process.env.NODE_ENV === "production") return new Response("Not found", { status: 404 });
  const params = new URL(request.url).searchParams;
  const words = (params.get("q") ?? "").trim().split(/\s+/).filter((w) => /^[A-Za-z0-9][\w.'-]*$/.test(w)).slice(0, 8);
  if (!words.length) return Response.json({ error: "Type a race id or a few words (year, state, office, district, candidate)." }, { status: 400 });
  const lists = (params.get("list") ?? "").split(",").filter((l) => LISTS.has(l)).map((l) => `--${l}`);
  return new Promise<Response>((resolve) => {
    execFile("python3", ["scripts/standard/lookup.py", ...words, "--json", ...lists], { cwd: process.cwd(), maxBuffer: 256 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return resolve(Response.json({ error: (stderr || err.message).split("\n").filter(Boolean).slice(-1)[0] ?? "the lookup command failed" }, { status: 500 }));
      resolve(new Response(stdout, { headers: { "content-type": "application/json" } }));
    });
  });
}
