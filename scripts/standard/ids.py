"""Ids and code lists of the data standard (docs/data-standard.md, "Ids and codes")."""
import re

STATES = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split()

CHAMBER_OFFICE = {"house": "state_house", "senate": "state_senate"}

# One code for an office that states name differently. Anything not listed gets the slug of its
# own name. The state's own name is kept in codes.csv (kind office_name) for display.
OFFICE_SYNONYMS = {
    "State Treasurer": "treasurer", "Treasurer": "treasurer", "Treasurer of State": "treasurer", "General Treasurer": "treasurer",
    "Treasurer and Receiver-General": "treasurer",
    "State Auditor": "auditor", "Auditor": "auditor", "Auditor of State": "auditor", "Auditor of Accounts": "auditor",
    "Auditor of Public Accounts": "auditor", "Auditor General": "auditor", "State Auditor and Inspector": "auditor",
    "Auditor of State (State Comptroller)": "auditor", "State Auditor (Commissioner of Securities and Insurance)": "auditor",
    "Secretary of State": "secretary_of_state", "Secretary of the State": "secretary_of_state", "Secretary of the Commonwealth": "secretary_of_state",
    "Insurance Commissioner": "insurance_commissioner", "Commissioner of Insurance": "insurance_commissioner",
    "Commissioner of Agriculture": "agriculture_commissioner", "Agriculture Commissioner": "agriculture_commissioner",
    "Secretary of Agriculture": "agriculture_commissioner", "Commissioner of Agriculture and Industries": "agriculture_commissioner",
    "Commissioner of Agriculture and Commerce": "agriculture_commissioner", "Commissioner of Agriculture and Forestry": "agriculture_commissioner",
    "Comptroller": "comptroller", "State Comptroller": "comptroller", "State Controller": "comptroller",
    "Comptroller of Public Accounts": "comptroller", "Comptroller General": "comptroller",
    "Superintendent of Public Instruction": "superintendent", "State School Superintendent": "superintendent",
    "Superintendent of Education": "superintendent",
    "Commissioner of Public Lands": "land_commissioner", "Commissioner of State Lands": "land_commissioner",
    "Commissioner of the General Land Office": "land_commissioner", "Commissioner of School and Public Lands": "land_commissioner",
    "Commissioner of Labor": "labor_commissioner",
    "Public Service Commission": "public_service_commission", "Public Utilities Commission": "public_service_commission",
    "Corporation Commission": "public_service_commission", "Railroad Commission": "railroad_commission",
    "Regent of the University of Colorado (at-large seat)": "university_regent",
    "State Board of Education (at-large seat)": "board_of_education",
}


def office_code(name):
    """The standard office code for an office as a state names it."""
    if name in OFFICE_SYNONYMS:
        return OFFICE_SYNONYMS[name]
    return re.sub(r"^_|_$", "", re.sub(r"[^a-z0-9]+", "_", name.lower()))


def district_number(key):
    """A district's own number or name as it appears in an id: no leading zeros, no spaces."""
    k = str(key).strip()
    if re.fullmatch(r"0*\d+[A-Za-z]?", k):
        k = k.lstrip("0") or "0"
    return re.sub(r"\s+", "_", k)


def district_id(state, office, key):
    return f"{state}-{office}-{district_number(key)}"


def race_id(year, state, office, district=None, post=None, kind=None):
    """2022-AL-senate, 2024-OH-house-15, 2024-WA-state_house-1-post1, 2020-GA-senate-special."""
    parts = [str(year), state, office]
    if district not in (None, ""):
        parts.append(district_number(district))
    if post not in (None, ""):
        parts.append("post" + re.sub(r"[^A-Za-z0-9]+", "", str(post)))
    if kind and kind != "regular":
        parts.append(kind)
    return "-".join(parts)
