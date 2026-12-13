"""Turns a timetable dump from the railway's Train Information page into src/railway-data.js.

Usage: python tools/build_timetable.py dump.txt 2026-12-12

Dump lines: `S|station,station,...` then `number|name|days it runs|index@HHMM index@HHMM ...`,
ending with `END|checksum` over everything before it.
"""
import json
import sys
from pathlib import Path

DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]


def checksum(text):
    value = 0
    for char in text:
        value = (value * 31 + ord(char)) & 0xFFFFFFFF
    return value


def parse(dump):
    body, _, end = dump.strip().rpartition("\nEND|")
    if checksum(body) != int(end):
        raise ValueError("The dump is damaged: its checksum does not match.")
    header, *lines = body.split("\n")
    stations = header[2:].split(",")
    trains = []
    for line in lines:
        number, name, days, stops = line.split("|")
        runs = days.split(",")
        unknown = set(runs) - set(DAYS)
        if unknown:
            raise ValueError(f"{name} ({number}) has unknown days: {unknown}")
        pairs = [s.split("@") for s in stops.split(" ")]
        trains.append({
            "number": number, "name": name, "off": [d for d in DAYS if d not in runs],
            "stops": [[stations[int(i)], f"{t[:2]}:{t[2:]}"] for i, t in pairs],
        })
    return trains


def twins(trains):
    """Trains with identical stops and times. Two real trains should never match exactly."""
    seen = {}
    for train in trains:
        seen.setdefault(json.dumps(train["stops"]), []).append(f"{train['name']} ({train['number']})")
    return [names for names in seen.values() if len(names) > 1]


if __name__ == "__main__":
    trains = parse(Path(sys.argv[1]).read_text(encoding="utf8"))
    for names in twins(trains):
        print("WARNING, identical timetables:", ", ".join(names))
    rows = ",\n".join("    " + json.dumps(t, ensure_ascii=False, separators=(",", ":")) for t in trains)
    out = Path(__file__).resolve().parent.parent / "src" / "railway-data.js"
    out.write_text(
        "// Made by tools/build_timetable.py from eticket.railway.gov.bd/train-information. Do not edit by hand.\n"
        f"globalThis.RAILWAY_DATA = {{\n  collected: {json.dumps(sys.argv[2])},\n  trains: [\n{rows},\n  ],\n}};\n"
        "if (typeof module !== 'undefined') module.exports = globalThis.RAILWAY_DATA;\n", encoding="utf8", newline="\n")
    print(len(trains), "trains,", len({s for t in trains for s, _ in t["stops"]}), "stations")
