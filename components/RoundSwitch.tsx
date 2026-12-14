"use client";

import { useEffect, useState, type ReactNode } from "react";

// The past-election page of a race decided in a runoff: a two-way switch under the breadcrumb
// between the runoff (the result the site counts everywhere) and the round before it. A ranked-choice
// race (`mode`) gets the same switch between its final round and its first choices. Both views
// are rendered on the server and passed in; this only picks one. "#first-round" in the address
// opens the first round, so the view can be linked.

const HASH = "#first-round";

export default function RoundSwitch({ runoffLabel, firstLabel, runoff, first, mode, tplReads }: { runoffLabel: string; firstLabel: string; runoff: ReactNode; first: ReactNode; mode?: "rcv" | "majority"; tplReads?: boolean }) {
  const [round, setRound] = useState<"runoff" | "first">("runoff");
  useEffect(() => {
    const read = () => setRound(window.location.hash === HASH ? "first" : "runoff");
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const pick = (r: "runoff" | "first") => {
    setRound(r);
    window.history.replaceState(null, "", r === "first" ? HASH : window.location.pathname + window.location.search);
  };
  // A ranked-choice race has one election day, so its buttons carry no dates.
  const options: ["runoff" | "first", string, string][] = [["runoff", mode === "rcv" ? "Final round" : mode === "majority" ? "Top two" : "Runoff", mode ? "" : runoffLabel], ["first", mode ? "First round · all candidates" : "First round", mode ? "" : firstLabel]];
  const note = mode === "rcv"
    ? (round === "runoff" ? "The ranked-choice final round decided the race; it is the result shown across the site." : `First choices, before any ranked-choice round.${tplReads ? " TPL reads this round's party vote." : ""}`)
    : mode === "majority"
      ? (round === "runoff" ? "Won on first choices: the leader against the runner-up, the result shown across the site." : `Every candidate on the ballot.${tplReads ? " TPL reads this view's party vote." : ""}`)
      : (round === "runoff" ? "The runoff decided the race; it is the result counted across the site." : "The round before the runoff. Shown here only.");
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="inline-flex gap-1" role="group" aria-label="Round">
          {options.map(([key, name, date]) => (
            <button key={key} type="button" onClick={() => pick(key)} aria-pressed={round === key}
              className="h-8 whitespace-nowrap rounded px-3 text-xs font-semibold"
              style={round === key
                ? { background: "var(--app-text-primary)", color: "var(--app-bg)", border: "1px solid var(--app-text-primary)" }
                : { background: "transparent", color: "var(--app-text-muted)", border: "1px solid var(--app-border)" }}>
              {name}{date && <span className="hidden font-normal sm:inline"> · {date}</span>}
            </button>
          ))}
        </div>
        <span className="text-[11.5px]" style={{ color: "var(--app-text-very-muted)" }}>
          {note}
        </span>
      </div>
      {round === "runoff" ? runoff : first}
    </>
  );
}
