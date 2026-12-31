# Reading a scanned statement of votes

For a county whose only posted precinct results are a scanned image (no text in the PDF). The output is a
file of `precinct,contest,candidate,votes` in `data-entry/results_2026_scan_reads/{ST}/{County}.csv`, which the
state's precinct reader takes in (Michigan: `mi_precincts.py`).

A read figure is never trusted on its own. A candidate's line is kept only when its precincts add up to the
state's certified figure for that county (`data-entry/results-2026/counties.csv`), and a contest is written only
when every candidate with 1% or more of its votes has such a line. What does not pass is left out, and the
county stays at county level for that contest.

Steps (macOS only: the recognition is Apple's Vision framework):

    swiftc -O ocr.swift -o ocr                     # once; the binary sits beside the scripts and is not in git
    pdftoppm -r 200 -png -gray sovc-scan.pdf pg/q   # then rename to pg/p-001.png, p-002.png ...
    python3 -I recognise.py pg County.tsv           # turns each page upright (pg/u-NNN.png), reads the words
    python3 -I cells.py pg County.tsv County.cells.tsv   # reads the single figures Vision skips in ruled tables
    python3 read_tables.py County.tsv County.cells.tsv County data-entry/results_2026_scan_reads/MI/County.csv

Lapeer's statement is another layout (a block per precinct down 390 pages, a percentage beside every figure,
some pages scanned upside down) and has its own last two steps:

    python3 prepare_blocks.py County.tsv pg County.prep.tsv County.cells.tsv County.prepcells.tsv
    CELLS=County.prepcells.tsv python3 read_blocks.py County.prep.tsv County data-entry/results_2026_scan_reads/MI/County.csv

There a precinct's figure is its Total row, proved by the Election Day, AV and Early Voting rows above it, and a
candidate's precincts must add up to the certified county figure less the "Cumulative" block that closes each
contest (a few ballots the county assigns to no precinct; they stay out of the precinct rows). Where one cell of a
line is unproved and all the others are proved, it is taken as the printed total less the others, and printed in
the run's output.

Utah's scans (2026) are the "Summary Results Report", a typed page per precinct, already upright, and need two steps
only: the pages recognised once each (`ocr p-NNN.png`, its lines written with the page number as the first column),
then

    python3 read_summaries.py pg County.tsv FIPS data-entry/results_2026_scan_reads/UT/County.csv ./ocr

which reads every figure twice and settles it on the printed total or percentage. Figures read off the page by eye
are rows of `by_eye.csv`. A precinct printed blank had too few ballots to publish: its votes stay in the county
total, and the county's precincts may fall short of the certified figure by no more than those ballots (checked by
hand: Daggett 3, Juab 7, San Juan 27 votes of 30 ballots). The scans are `data-entry/precincts/raw/official/ut/2026/`.

Settings that were needed: Tuscola rendered at 300 dpi with `TEXTSCALE=1` (small print); Keweenaw `THINH=10`
for `cells.py` (thin rules). A precinct name the recognition garbles is a row of `name_fixes.csv`.

The page images and the .tsv files are working files and are not kept in the repository; the scan itself is
`raw/direct/{ST}/precincts/{County}/sovc-scan.pdf`.

Washington County, Oregon (2026) scanned the "Ballots Cast per Contest with Precincts" report, a table per contest with
a percentage beside every figure. The page is read whole and again cut into enlarged columns (the recogniser skips or
turns over whole columns of a page), and each figure is settled on the printed total and percentage:

    pdftoppm -r 300 -png -gray ballots-cast-per-contest-precincts.pdf pg/p
    (cd pg; for f in p-*.png; do ../ocr $f; done) > W.tsv
    python3 -I crop_columns.py pg crop 35                      # 35: the last page with a contest we hold
    (cd crop; ls | xargs -n 40 ../ocr) > C.tsv
    python3 -I read_per_contest.py W.tsv C.tsv OR 41067 data-entry/results-2026/counties.csv data-entry/results_2026_scan_reads/OR/Washington.csv 35

If `swiftc` stops on the newest SDK, name an older one (`-sdk /Library/Developer/CommandLineTools/SDKs/MacOSX15.2.sdk`).

Coos County, Oregon (2026): `python3 -I read_small.py PAGES.tsv OR 41011 data-entry/results-2026/counties.csv OUT.csv`,
where PAGES.tsv is the recogniser's output for the pages. Morrow, Wallowa, Sherman, Grant and Polk were small enough to
read off the page by eye; their reads are in `data-entry/results_2026_scan_reads/OR/` with the others.
