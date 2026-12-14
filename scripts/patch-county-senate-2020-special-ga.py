#!/usr/bin/env python3
"""
Replaces Georgia's rows in data-entry/county_senate_special_results_2020.csv (the January 5,
2021 special runoff, Raphael Warnock [D] vs. Kelly Loeffler [R]) with the certified count.

Why: the file was scraped from Wikipedia's "By county" table
(scripts/scrape-county-senate-2020-special.py), and that table is wrong in 43 counties, all
from Richmond to the end of the alphabet. The scraped rows summed to 2,308,593 / 2,236,469,
19,480 and 40,628 votes above the certified 2,289,113 / 2,195,841.

Source: OpenElections' precinct file of the certified runoff,
https://github.com/openelections/openelections-data-ga/blob/master/2021/20210105__ga__runoff.csv
(election day + advance + absentee by mail + provisional, summed by county), read 2026-12-13.
That file has 155 of the 159 counties. Camden, Chattooga, Grady and Greene are not in it and
keep their Wikipedia rows. The check that they are right: the 155 counties here plus those four
sum exactly to the certified statewide count in senate_past_results.csv, and the same
OpenElections file matches the regular Ossoff-Perdue runoff rows in
county_senate_results_2020.csv in every county it has.

Run this after any re-run of scrape-county-senate-2020-special.py (which rewrites the Wikipedia
figures), then python3 scripts/generate-county-senate-data.py.

Run from project root: python3 scripts/patch-county-senate-2020-special-ga.py
"""
import csv, os, sys

ROOT = os.path.join(os.path.dirname(__file__), "..")
OUT_CSV = os.path.join(ROOT, "data-entry/county_senate_special_results_2020.csv")
CERTIFIED = (2289113, 2195841)  # Warnock, Loeffler: senate_past_results.csv GA 2020 Special

# county -> (Warnock [D], Loeffler [R])
GA_2021_SPECIAL_RUNOFF = {
    "Appling": (1596, 5690), "Atkinson": (722, 1926), "Bacon": (559, 3572),
    "Baker": (625, 815), "Baldwin": (8569, 7899), "Banks": (860, 6586),
    "Barrow": (9417, 22660), "Bartow": (10928, 32049), "Ben Hill": (2193, 3533),
    "Berrien": (1145, 5539), "Bibb": (39972, 23555), "Bleckley": (1214, 3898),
    "Brantley": (613, 5999), "Brooks": (2455, 3761), "Bryan": (6009, 12596),
    "Bulloch": (9848, 16287), "Burke": (4695, 4804), "Butts": (3026, 7183),
    "Calhoun": (1206, 826), "Candler": (1131, 2787), "Carroll": (14819, 32338),
    "Catoosa": (5985, 21792), "Charlton": (952, 2947), "Chatham": (72550, 48707),
    "Chattahoochee": (601, 720), "Cherokee": (38362, 89480), "Clarke": (33187, 13009),
    "Clay": (727, 583), "Clayton": (91189, 11765), "Clinch": (616, 1839),
    "Cobb": (203876, 154714), "Coffee": (4082, 9137), "Colquitt": (3727, 10330),
    "Columbia": (26545, 45588), "Cook": (1895, 4310), "Coweta": (21825, 45462),
    "Crawford": (1502, 3869), "Crisp": (2702, 4436), "Dade": (1111, 5227),
    "Dawson": (2274, 12113), "Decatur": (4121, 5926), "DeKalb": (293902, 55479),
    "Dodge": (2021, 5160), "Dooly": (1812, 1932), "Dougherty": (22793, 9320),
    "Douglas": (40630, 21743), "Early": (2172, 2377), "Echols": (128, 1058),
    "Effingham": (7137, 20682), "Elbert": (2482, 5531), "Emanuel": (2569, 5787),
    "Evans": (1201, 2539), "Fannin": (2436, 11004), "Fayette": (31297, 36094),
    "Floyd": (10834, 24959), "Forsyth": (37687, 77451), "Franklin": (1345, 7840),
    "Fulton": (354552, 134191), "Gilmer": (2697, 12132), "Glascock": (130, 1234),
    "Glynn": (13981, 23448), "Gordon": (3929, 16425), "Gwinnett": (224197, 145597),
    "Habersham": (3243, 14776), "Hall": (22296, 56718), "Hancock": (2780, 1058),
    "Haralson": (1626, 10533), "Harris": (5034, 13258), "Hart": (2847, 8354),
    "Heard": (801, 3877), "Henry": (68576, 40824), "Houston": (29749, 36644),
    "Irwin": (885, 2732), "Jackson": (6925, 25658), "Jasper": (1683, 5120),
    "Jeff Davis": (937, 4143), "Jefferson": (3767, 3159), "Jenkins": (1169, 1945),
    "Johnson": (1047, 2529), "Jones": (4534, 8803), "Lamar": (2428, 5558),
    "Lanier": (910, 2126), "Laurens": (7435, 12806), "Lee": (4240, 10657),
    "Liberty": (11875, 6457), "Lincoln": (1317, 2903), "Long": (1803, 2835),
    "Lowndes": (17382, 22455), "Lumpkin": (2868, 10831), "Macon": (2685, 1591),
    "Madison": (3102, 10101), "Marion": (1217, 1994), "McDuffie": (3752, 5480),
    "McIntosh": (2417, 3531), "Meriwether": (4036, 5808), "Miller": (651, 1803),
    "Mitchell": (3569, 4300), "Monroe": (4058, 10057), "Montgomery": (896, 2630),
    "Morgan": (3129, 7696), "Murray": (2028, 10966), "Muscogee": (45049, 26473),
    "Newton": (28324, 20493), "Oconee": (7496, 16041), "Oglethorpe": (2259, 4959),
    "Paulding": (27335, 46619), "Peach": (5350, 5701), "Pickens": (2612, 12532),
    "Pierce": (947, 6980), "Pike": (1391, 8241), "Polk": (3325, 11525),
    "Pulaski": (1138, 2543), "Putnam": (3195, 7638), "Quitman": (464, 548),
    "Rabun": (1835, 6566), "Randolph": (1678, 1289), "Richmond": (53741, 23523),
    "Rockdale": (29555, 11162), "Schley": (438, 1618), "Screven": (2427, 3496),
    "Seminole": (1144, 2356), "Spalding": (11054, 15872), "Stephens": (2059, 7975),
    "Stewart": (1117, 686), "Sumter": (5869, 5210), "Talbot": (1948, 1240),
    "Taliaferro": (514, 333), "Tattnall": (1873, 5342), "Taylor": (1356, 2117),
    "Telfair": (1353, 2492), "Terrell": (2260, 1863), "Thomas": (7634, 11599),
    "Tift": (4754, 9664), "Toombs": (2543, 6866), "Towns": (1414, 5820),
    "Treutlen": (851, 1862), "Troup": (10591, 15715), "Turner": (1310, 2102),
    "Twiggs": (1896, 2042), "Union": (2580, 11594), "Upson": (3868, 7316),
    "Walker": (4853, 19292), "Walton": (11719, 33767), "Ware": (3710, 8499),
    "Warren": (1395, 1072), "Washington": (4398, 4144), "Wayne": (2471, 8741),
    "Webster": (552, 704), "Wheeler": (634, 1374), "White": (2272, 11018),
    "Whitfield": (9216, 22512), "Wilcox": (767, 2084), "Wilkes": (1956, 2581),
    "Wilkinson": (1976, 2342), "Worth": (2234, 6048),
}

with open(OUT_CSV, newline="") as f:
    rows = list(csv.reader(f))
header, body = rows[0], rows[1:]
changed = dem = gop = 0
seen = set()
for r in body:
    if r[0] != "GA":
        continue
    if r[1] in GA_2021_SPECIAL_RUNOFF:
        d, g = GA_2021_SPECIAL_RUNOFF[r[1]]
        seen.add(r[1])
        new = [str(d), str(g), "0", str(d + g)]
        if r[3:7] != new:
            r[3:7] = new
            changed += 1
    dem += int(r[3]); gop += int(r[4])
missing = set(GA_2021_SPECIAL_RUNOFF) - seen
if missing:
    sys.exit(f"counties not found in the file: {sorted(missing)}")
if (dem, gop) != CERTIFIED:
    sys.exit(f"Georgia sums to {dem} / {gop}, not the certified {CERTIFIED[0]} / {CERTIFIED[1]}; file not written")
with open(OUT_CSV, "w", newline="") as f:
    w = csv.writer(f)  # CRLF, as the scraper writes it
    w.writerow(header); w.writerows(body)
print(f"GA 2020 special runoff: {changed} county rows changed; state sums to {dem} / {gop} (certified)")
