"""
Display names and alternative names for countries, keyed by ISO 3166-1 alpha-2 code.

cities.json gives some places only a 2-letter code (e.g. "VA") and others a formal
UN-style name (e.g. "Korea, Republic of"). make_manifest.py uses:

  DISPLAY_NAMES  -> the name shown in the game and in the autocomplete
  ALIASES        -> other names a player might type; any of them counts as correct

Matching in the game ignores case, accents and punctuation, so aliases only need
to cover genuinely different names (not "cote d ivoire" vs "Côte d'Ivoire").
"""

DISPLAY_NAMES = {
    # Places that only had a code in cities.json
    "AQ": "Antarctica",
    "AX": "Åland Islands",
    "BL": "Saint Barthélemy",
    "BQ": "Caribbean Netherlands",
    "CC": "Cocos (Keeling) Islands",
    "CW": "Curaçao",
    "CX": "Christmas Island",
    "FM": "Micronesia",
    "GS": "South Georgia and the South Sandwich Islands",
    "MF": "Saint Martin",
    "PN": "Pitcairn Islands",
    "SJ": "Svalbard and Jan Mayen",
    "SX": "Sint Maarten",
    "TF": "French Southern and Antarctic Lands",
    "VA": "Vatican City",
    "XK": "Kosovo",
    "YT": "Mayotte",
    # Formal names swapped for the everyday English name
    "BN": "Brunei",
    "CD": "Democratic Republic of the Congo",
    "CG": "Republic of the Congo",
    "CZ": "Czechia",
    "FK": "Falkland Islands",
    "FO": "Faroe Islands",
    "HK": "Hong Kong",
    "IR": "Iran",
    "KP": "North Korea",
    "KR": "South Korea",
    "LA": "Laos",
    "LY": "Libya",
    "MD": "Moldova",
    "MK": "North Macedonia",
    "MO": "Macau",
    "PS": "Palestine",
    "RU": "Russia",
    "SD": "Sudan",
    "SS": "South Sudan",
    "SY": "Syria",
    "SZ": "Eswatini",
    "TW": "Taiwan",
    "TZ": "Tanzania",
    "VE": "Venezuela",
    "VI": "US Virgin Islands",
    "VN": "Vietnam",
    "WF": "Wallis and Futuna",
}

ALIASES = {
    "AE": ["UAE", "Emirates"],
    "AG": ["Antigua"],
    "AQ": ["Antarctic"],
    "AX": ["Aland"],
    "BA": ["Bosnia", "Bosnia-Herzegovina"],
    "BL": ["St Barts", "St Barths", "Saint Barths", "St Barthelemy"],
    "BN": ["Brunei Darussalam"],
    "BQ": ["Bonaire", "Bonaire, Sint Eustatius and Saba", "BES Islands"],
    "BS": ["The Bahamas"],
    "CC": ["Cocos Islands", "Keeling Islands"],
    "CD": ["DR Congo", "DRC", "Congo-Kinshasa", "Congo, Democratic Republic of the", "Zaire"],
    "CF": ["CAR"],
    "CG": ["Congo", "Congo-Brazzaville", "Congo Republic"],
    "CI": ["Ivory Coast"],
    "CV": ["Cabo Verde"],
    "CZ": ["Czech Republic"],
    "DO": ["Dominican Rep"],
    "FK": ["Falklands", "Malvinas", "Falkland Islands (Malvinas)"],
    "FM": ["Federated States of Micronesia", "FSM"],
    "FO": ["Faroes", "Faeroe Islands"],
    "GB": ["UK", "Britain", "Great Britain", "England", "Scotland", "Wales", "Northern Ireland"],
    "GM": ["The Gambia"],
    "GS": ["South Georgia", "South Sandwich Islands"],
    "HK": ["Hong Kong, China"],
    "IR": ["Iran, Islamic Rep. of", "Persia"],
    "KN": ["St Kitts and Nevis", "St Kitts"],
    "KP": ["Korea, Dem. People's Rep. of", "DPRK"],
    "KR": ["Korea, Republic of", "Republic of Korea"],
    "LA": ["Lao People's Dem. Rep.", "Lao PDR", "Lao"],
    "LC": ["St Lucia"],
    "LY": ["Libyan Arab Jamahiriya"],
    "MD": ["Moldova, Republic of"],
    "MF": ["St Martin", "Saint-Martin"],
    "MK": ["Macedonia", "Macedonia, The former Yugoslav Rep. of", "FYROM"],
    "MM": ["Burma"],
    "MO": ["Macao", "Macau, China"],
    "NL": ["Holland", "The Netherlands"],
    "PM": ["St Pierre and Miquelon"],
    "PN": ["Pitcairn"],
    "PS": ["West Bank and Gaza Strip", "State of Palestine", "Palestinian Territories"],
    "RU": ["Russian Federation"],
    "SD": ["Sudan, The Republic of"],
    "SH": ["St Helena"],
    "SJ": ["Svalbard"],
    "SS": ["South Sudan, The Republic of"],
    "ST": ["São Tomé and Príncipe", "Sao Tome"],
    "SX": ["St Maarten"],
    "SY": ["Syrian Arab Republic"],
    "SZ": ["Swaziland"],
    "TC": ["Turks and Caicos"],
    "TF": ["French Southern Territories", "TAAF"],
    "TL": ["East Timor", "Timor Leste"],
    "TR": ["Türkiye", "Turkiye"],
    "TT": ["Trinidad"],
    "TW": ["Taiwan, China", "Republic of China"],
    "TZ": ["Tanzania, United Republic of"],
    "US": ["USA", "America", "United States of America", "US"],
    "VA": ["Vatican", "Holy See"],
    "VC": ["St Vincent and the Grenadines", "St Vincent", "Saint Vincent"],
    "VE": ["Venezuela, Bolivarian Rep. of"],
    "VI": ["Virgin Islands (US)", "United States Virgin Islands", "American Virgin Islands"],
    "VG": ["BVI"],
    "VN": ["Viet Nam"],
    "WF": ["Wallis and Futuna Islands"],
}

# Places that aren't independent countries: overseas territories, dependencies
# and disputed areas. Normal games never pick them; Hard mode adds them.
# (From Natural Earth's sovereignty data. Palestine, Kosovo and Taiwan are
# treated as countries.)
TERRITORIES = {
    "SJ",  # Svalbard and Jan Mayen (Norway)
    "AI", "AQ", "AS", "AW", "AX", "BL", "BM", "BQ", "CC", "CK", "CW", "CX",
    "EH", "FK", "FO", "GF", "GG", "GI", "GL", "GP", "GS", "GU", "HK", "IM",
    "JE", "KY", "MF", "MO", "MP", "MQ", "MS", "NC", "NF", "NU", "PF", "PM",
    "PN", "PR", "RE", "SH", "SX", "TC", "TF", "TK", "VG", "VI", "WF", "YT",
}
