"""Build the lifting plot catalog from the supplied estate workbooks.

Only the plot reference and parcel area are exported. Do not add owner names,
telephone numbers, or other workbook columns to the public app bundle.
"""

import json
import re
from pathlib import Path

from openpyxl import load_workbook


SOURCE = Path.home() / "Downloads"
OUTPUT = Path(__file__).resolve().parents[1] / "packages/ui/src/lib/lifting-estates.json"
FILES = (
    "ADULLAM  COURT.xlsx",
    "STAR RESIDENCE.xlsx",
    "CLIC ESTATE.xlsx",
    "NUAKH ESTATE.xlsx",
    "MAGICAL TOWER COUNTY HOMES.xlsx",
    "MAJESTIC ESTATE.xlsx",
    "CAPITOL HILLS VILLA & RESORT.xlsx",
)


def plot_number(value):
    if value is None:
        return None
    number = re.sub(r"\s+", " ", str(value).strip()).upper()
    if not number or number in {"PLOT NUMBER", "PLOT NUMBERS", "S/N", "TOTAL"}:
        return None
    if not re.fullmatch(r"[A-Z]{0,5}[-/ ]?\d+[A-Z]{0,3}(?:[-/ ]\d+[A-Z]{0,3})?", number):
        return None
    return number


def area_sqm(value):
    if value is None:
        return None
    match = re.search(r"\d[\d,]*(?:\.\d+)?", str(value))
    return float(match.group().replace(",", "")) if match else None


def main():
    estates = []
    for filename in FILES:
        workbook = load_workbook(SOURCE / filename, read_only=True, data_only=True)
        plots = {}
        for sheet in workbook.worksheets:
            for row in sheet.iter_rows(min_row=3, values_only=True):
                number = plot_number(row[0])
                if not number:
                    continue
                area = area_sqm(row[1])
                if area is None or area <= 0:
                    continue
                # Preserve the first matching source row for repeated plot references.
                plots.setdefault(number, {"number": number, "areaSqm": area, "layout": sheet.title.strip()})
        estates.append({"id": filename.removesuffix(".xlsx").strip().lower().replace(" ", "-"), "name": filename.removesuffix(".xlsx").strip().upper(), "plots": list(plots.values())})
    OUTPUT.write_text(json.dumps(estates, ensure_ascii=True, separators=(",", ":")) + "\n")
    for estate in estates:
        print(f"{estate['name']}: {len(estate['plots'])} plots")


if __name__ == "__main__":
    main()
