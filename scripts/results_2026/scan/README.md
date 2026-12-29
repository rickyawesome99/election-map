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

Settings that were needed: Tuscola rendered at 300 dpi with `TEXTSCALE=1` (small print); Keweenaw `THINH=10`
for `cells.py` (thin rules). A precinct name the recognition garbles is a row of `name_fixes.csv`.

The page images and the .tsv files are working files and are not kept in the repository; the scan itself is
`raw/direct/{ST}/precincts/{County}/sovc-scan.pdf`.
