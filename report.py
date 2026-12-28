"""Rebuild the orbital decay study from experiments/*.csv.

Run python report.py with ReportLab and the Windows Times New Roman family.
The text describes the published 46 cases. Review it if the study changes.
"""

import argparse
import csv
import math
import os
from pathlib import Path

from reportlab.lib.pagesizes import letter
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parent
DEFAULT_OUTPUT = (ROOT / "docs/orbitlab-report.pdf" if (ROOT / "docs").is_dir()
                  else ROOT / "Orbital Decay Report.pdf")
W, H = letter
MARGIN = 72
WIDTH = W - 2 * MARGIN
SIZE, LEADING = 12, 17
ROMAN, BOLD, ITALIC = "TimesNR", "TimesNR-Bold", "TimesNR-Italic"
TITLE = "Atmospheric drag and satellite orbital decay"


def read_csv(stem):
    with (ROOT / "experiments" / (stem + ".csv")).open(encoding="utf-8-sig", newline="") as f:
        return [{k: v if k == "changed_input" else float(v) for k, v in row.items()}
                for row in csv.DictReader(f)]


def width(s, font=ROMAN):
    return pdfmetrics.stringWidth(s, font, SIZE)


class Paper:
    """Use points from the top of the page for baselines and chart coordinates."""

    def __init__(self, output, fonts):
        for name, file in [(ROMAN, "times.ttf"), (BOLD, "timesbd.ttf"), (ITALIC, "timesi.ttf")]:
            pdfmetrics.registerFont(TTFont(name, str(fonts / file)))
        self.pdf = Canvas(str(output), pagesize=letter, invariant=True, initialFontName=ROMAN,
                          initialFontSize=SIZE, initialLeading=LEADING)
        self.pdf.setTitle(TITLE)
        self.pdf.setAuthor("")
        self.pdf.setSubject("Effects of initial altitude, projected area and air density on orbital lifetime")

    def page(self, name):
        page = str(self.pdf.getPageNumber())
        self.pdf.bookmarkPage(page)
        self.pdf.addOutlineEntry(name, page)
        self.pdf.setFillGray(0)
        self.pdf.setStrokeGray(0)
        self.pdf.setLineJoin(1)
        self.text(W / 2, H - 40, page, align="center")

    def text(self, x, y, s, font=ROMAN, align="left", link=None):
        w = width(s, font)
        x -= {"center": w / 2, "right": w, "left": 0}[align]
        if x < MARGIN - 0.1 or x + w > W - MARGIN + 0.1 or y > H - 35:
            raise ValueError(f"Outside margins at {x:.1f}, {y:.1f}: {s}")
        cmap = pdfmetrics.getFont(font).face.charToGlyph
        if any(ord(ch) not in cmap for ch in s):
            raise ValueError(f"Missing Times New Roman glyph in {s}")
        self.pdf.setFont(font, SIZE)
        self.pdf.drawString(x, H - y, s)
        if link:
            self.pdf.linkURL(link, (x, H - y - 3, x + w, H - y + 10), thickness=0)
        return x + w

    def paragraph(self, y, s, font=ROMAN):
        for line in simpleSplit(s, font, SIZE, WIDTH):
            self.text(MARGIN, y, line, font)
            y += LEADING
        return y - LEADING

    def line(self, x0, y0, x1, y1, weight=0.55):
        self.pdf.setLineWidth(weight)
        self.pdf.line(x0, H - y0, x1, H - y1)

    def definitions(self, y):
        # Match the italic symbols and lowered D in the displayed equation.
        for line in [
            "Here |h| is altitude, |t| is time, |ρ| is air density and |CD| is the drag coefficient. The satellite has",
            "projected area |A| and mass |m|. The orbital radius |a| equals Earth’s radius plus |h|, and |μ| is Earth’s",
            "gravitational parameter [4].",
        ]:
            x = MARGIN
            for i, part in enumerate(line.split("|")):
                if part == "CD":
                    x = self.text(x, y, "C", ITALIC)
                    x = self.text(x, y + 3, "D", ITALIC)
                elif part:
                    x = self.text(x, y, part, ITALIC if i % 2 else ROMAN)
            y += LEADING
        return y - LEADING

    def equation(self, y):
        runs = [("d", ROMAN, 0), ("h", ITALIC, 0), ("/d", ROMAN, 0), ("t", ITALIC, 0),
                (" = −", ROMAN, 0), ("ρ C", ITALIC, 0), ("D", ITALIC, 3),
                (" (", ROMAN, 0), ("A", ITALIC, 0), ("/", ROMAN, 0), ("m", ITALIC, 0),
                (") √(", ROMAN, 0), ("μa", ITALIC, 0), (")", ROMAN, 0)]
        x = (W - sum(width(s, f) for s, f, _ in runs)) / 2
        for s, font, drop in runs:
            x = self.text(x, y + drop, s, font)

    def table(self, y, caption, columns, rows, step=20):
        """Caption above the table. Right align numerical columns on tabular digits."""
        self.text(MARGIN, y, caption, ITALIC)
        y += 10
        self.line(MARGIN, y, W - MARGIN, y, 0.85)
        for i, row in enumerate(rows):
            y += step if i else 16
            right = MARGIN - 10
            for (x, align), s in zip(columns, row):
                left = x if align == "left" else x - width(s)
                if left < right + 9:
                    raise ValueError(f"Overlapping table columns: {row}")
                right = self.text(x, y, s, align=align)
            if not i:
                self.line(MARGIN, y + 6, W - MARGIN, y + 6)
                y += 2
        self.line(MARGIN, y + 7, W - MARGIN, y + 7, 0.85)
        return y + 7

    def plot(self, top, height, points, xticks, yticks, xlabel, ylabel, limits, log=False):
        x0, x1, y0, y1 = limits
        left, right, bottom = 139, 524, top + height
        scale = math.log10 if log else float

        def xy(x, y):
            return (left + (x - x0) / (x1 - x0) * (right - left),
                    bottom - (scale(y) - scale(y0)) / (scale(y1) - scale(y0)) * height)

        self.line(left, top, left, bottom, 0.8)
        self.line(left, bottom, right, bottom, 0.8)
        for value in xticks:
            x, _ = xy(value, y0)
            self.line(x, bottom, x, bottom + 4)
            self.text(x, bottom + 17, str(value), align="center")
        for value in yticks:
            _, y = xy(x0, value)
            self.line(left - 4, y, left, y)
            self.text(left - 8, y + 4, f"{value:,}", align="right")
        self.text((left + right) / 2, bottom + 35, xlabel, align="center")
        self.pdf.saveState()
        self.pdf.translate(83, H - (top + bottom) / 2)
        self.pdf.rotate(90)
        self.pdf.setFont(ROMAN, SIZE)
        self.pdf.drawCentredString(0, 0, ylabel)
        self.pdf.restoreState()

        curve = self.pdf.beginPath()
        for i, (a, b) in enumerate(points):
            x, y = xy(a, b)
            (curve.lineTo if i else curve.moveTo)(x, H - y)
            if log or b in (400, 350, 300, 120):
                self.pdf.circle(x, H - y, 1.85 if log else 2.35, fill=1, stroke=0)
            if not log and b in (350, 300):
                self.text(x - 6, y + 17, f"Day {a:.0f}", ITALIC, "right")
            if log and a == 400:
                self.text(x - 6, y - 8, f"{b:.1f} days", ITALIC, "right")
        self.pdf.setLineWidth(1.25)
        self.pdf.drawPath(curve, stroke=1, fill=0)
        return bottom + 35

    def finish_page(self, y):
        if y > H - MARGIN + 1:
            raise ValueError(f"Text reaches {y} pt on page {self.pdf.getPageNumber()}")
        print(f"Page {self.pdf.getPageNumber()} ends at {y} pt")
        self.pdf.showPage()


def trajectory(p, path):
    p.page(TITLE)
    p.text(W / 2, 81, TITLE, BOLD, "center")
    by_height = {r["altitude_km"]: r for r in path}
    first, last = path[0], path[-1]
    days = last["elapsed_days"]
    hours = 24 * (days - by_height[200]["elapsed_days"])
    y = p.paragraph(111,
        f"In the reference simulation, a 100 kg satellite took {days:.1f} days to descend from 400 to 120 km. "
        f"The first 50 km took {by_height[350]['elapsed_days']:.0f} days and the final 80 km took "
        f"{hours:.1f} hours. The study tested two predictions. A higher starting altitude should extend "
        "orbital lifetime, and doubling either the projected area or the air density should halve it.")
    p.text(MARGIN, y + 30, "Methods", BOLD)
    y = p.paragraph(y + 51,
        "The reference satellite had a projected area of 1 m², a drag coefficient of 2.2 and no propulsion. "
        "The model treats Earth as a sphere of radius 6,371 km and assumes a stationary atmosphere. "
        "It estimates density between the 10 km levels of the U.S. Standard Atmosphere, 1976, by "
        "linear interpolation of the logarithm of density [1, 2].")
    y = p.paragraph(y + 24,
        "Drag removes orbital energy. As the satellite descends, its orbital period shortens and its "
        "circular speed increases. The circular approximation [3] gives the following rate of change in altitude.")
    p.equation(y + 26)
    y = p.definitions(y + 48)
    y = p.paragraph(y + 24,
        "The model uses Simpson’s rule to integrate the reciprocal of the descent rate over altitude "
        "intervals of at most 500 m. Summing the times for these intervals gives the orbital lifetime.")
    y = p.plot(y + 27, 150, [(r["elapsed_days"], r["altitude_km"]) for r in path],
               [0, 30, 60, 90, 120, 150, 187], [120, 150, 200, 250, 300, 350, 400],
               "Elapsed time (days)", "Altitude (km)", (0, 190, 120, 400))
    y = p.paragraph(y + 24, "Figure 1. Altitude of the reference satellite from 400 km to 120 km.", ITALIC)
    rate = first["altitude_loss_m_day"]
    y = p.paragraph(y + 26,
        f"At the initial loss rate of {rate:.1f} m/day, a descent of 280 km would take {280000/rate:,.0f} "
        f"days. In denser air at 300 km, the rate had already risen to "
        f"{by_height[300]['altitude_loss_m_day']:,.0f} m/day.")
    p.finish_page(y)


def results(p, cases):
    p.page("Results")
    p.text(MARGIN, 81, "Results", BOLD)
    levels = {r["altitude_km"]: r["lifetime_days"] for r in cases
              if r["changed_input"] in ("reference", "altitudeKm")}
    areas = {r["area_m2"]: r["lifetime_days"] for r in cases if r["changed_input"] == "areaM2"}
    density = {r["density_scale"]: r["lifetime_days"] for r in cases
               if r["changed_input"] == "densityScale"}
    if len(cases) != 46 or len(levels) != 36 or len(areas) != 5 or areas.keys() != density.keys():
        raise ValueError("Expected the original 46 study cases")
    y = p.paragraph(104,
        "Each of the 45 additional simulations changed one input from the reference case. Mass and "
        "drag coefficient remained fixed. Across the 36 starting altitudes, the time to reach 120 km "
        f"ranged from {levels[250]:.1f} days at 250 km to {levels[600]:,.0f} days at 600 km.")
    y = p.plot(y + 26, 145, sorted(levels.items()), range(250, 601, 50), [10, 100, 1000, 10000],
               "Starting altitude (km)", "Lifetime (days)", (250, 600, 4, 10000), log=True)
    y = p.paragraph(y + 22,
        "Figure 2. Lifetime at 10 km intervals in starting altitude. The vertical scale is logarithmic.", ITALIC)
    y = p.paragraph(y + 26,
        f"Raising the starting altitude from 350 to 400 km added {levels[400]-levels[350]:.0f} days. "
        f"Raising it from 400 to 450 km added {levels[450]-levels[400]:.0f} days. The satellite spent "
        "more than twice as long crossing the upper 50 km because the air there was less dense.")
    y = p.paragraph(y + 24,
        "Ten further simulations started at 400 km. Five varied the projected area and five scaled "
        "the atmospheric density at every altitude. Table 1 includes the reference case at 1.00.")
    areas[1] = density[1] = levels[400]
    rows = [("Multiplier", "Area varied (days)", "Density varied (days)")]
    rows.extend((f"{m:.2f}", f"{areas[m]:.1f}", f"{density[m]:.1f}") for m in sorted(areas))
    y = p.table(y + 27, "Table 1. Time to reach 120 km when area or density changes independently.",
                [(82, "left"), (329, "right"), (527, "right")], rows, step=19)
    y = p.paragraph(y + 24,
        f"Doubling either area or density reduced the lifetime from {levels[400]:.1f} to {areas[2]:.1f} "
        "days. Both quantities multiply the descent rate at every altitude. A lifetime measurement "
        "alone therefore cannot distinguish a larger projected area from a denser atmosphere.")
    p.finish_page(y)


REFERENCES = [
    ("U.S. Standard Atmosphere, 1976. NASA Technical Reports Server.",
     "https://ntrs.nasa.gov/citations/19770009539"),
    ("Public Domain Aeronautical Software. Atmospheric tables, Table 1 (SI units).",
     "https://www.pdas.com/bigtables.html"),
    ("Embry-Riddle Aeronautical University. Astrodynamics & Spaceflight, equation 154.",
     "https://eaglepubs.erau.edu/introductiontoaerospaceflightvehicles/chapter/astronautics/"),
    ("Jet Propulsion Laboratory. Astrodynamic Parameters. NASA.",
     "https://ssd.jpl.nasa.gov/astro_par.html"),
]


def verification(p, checks, path):
    p.page("Numerical verification and references")
    p.text(MARGIN, 81, "Numerical verification", BOLD)
    y = p.paragraph(104,
        "A second calculation tracked position and velocity directly under gravity and drag using "
        "the fourth-order Runge-Kutta method (RK4). Both calculations used the same satellite, "
        "density profile and 120 km stopping altitude. Table 2 reports the RK4 results for a time "
        "step of 1.25 s. The final column gives the RK4 time minus the circular model time.")
    rows = [("Start (km)", "Circular model (days)", "RK4 (days)", "Difference (min)")]
    for r in checks:
        rows.append((f"{r['start_km']:.0f}", f"{r['averaged_days']:.6f}",
                     f"{r['rk4_1p25s_days']:.6f}", f"{r['rk4_minus_average_min']:.3f}"))
    y = p.table(y + 28, "Table 2. Orbital lifetime from the circular model and direct integration.",
                [(80, "left"), (283, "right"), (394, "right"), (532, "right")], rows)
    r = next(r for r in checks if r["start_km"] == 400)
    y = p.paragraph(y + 25,
        f"From 400 km, the two estimates differed by {r['rk4_minus_average_min']:.1f} minutes over "
        f"{r['averaged_days']:.0f} days. Reducing the altitude interval from 500 to 250 m changed "
        "the circular estimate by less than 0.001 s. Reducing the RK4 time step from 2.5 to 1.25 s "
        f"changed the result by {r['abs_2p5_to_1p25_s']:.3f} s.")
    at_130 = next(r for r in path if r["altitude_km"] == 130)
    minutes = (path[-1]["elapsed_days"] - at_130["elapsed_days"]) * 1440
    y = p.paragraph(y + 24,
        "The two methods agreed less closely on the descent rate at 120 km. The circular model "
        f"gave {r['averaged_loss_at_stop_m_s']:.2f} m/s and direct integration gave "
        f"{abs(r['rk4_radial_speed_at_stop_m_s']):.2f} m/s. The circular model covered the last "
        f"10 km in {minutes:.1f} minutes, so this part of the descent contributed little to the total lifetime.")
    p.text(MARGIN, y + 29, "Limitations", BOLD)
    y = p.paragraph(y + 51,
        "Both calculations assume that density at a given altitude stays constant. In practice, "
        "solar activity changes the density, a satellite can turn and expose a different area, and "
        "thruster firings can alter its orbit. These uncertainties matter most over long periods. "
        "Neither calculation predicts a reentry date or where debris might land.")
    p.text(MARGIN, y + 29, "Reproducibility", BOLD)
    y += 50
    x = p.text(MARGIN, y, "The code and data are available at ")
    x = p.text(x, y, "github.com/lostden/orbitlab", link="https://github.com/lostden/orbitlab")
    p.text(x, y, ". With Node.js 18.3 or later, run")
    y += LEADING
    p.text(MARGIN, y, "these commands in the project directory.")
    for cmd in ["node experiment.js --study", "node verify.js --csv", "node --test tests/model.test.js"]:
        y += LEADING
        p.text(MARGIN + 22, y, cmd)
    p.text(MARGIN, y + 28, "References", BOLD)
    y += 30
    for i, (citation, url) in enumerate(REFERENCES, start=1):
        y += 18
        p.text(MARGIN, y, f"[{i}]")
        p.text(MARGIN + 22, y, citation, link=url)
    p.finish_page(y)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--fonts", type=Path, default=Path(os.getenv("WINDIR", "C:/Windows")) / "Fonts")
    args = parser.parse_args()
    p = Paper(args.output, args.fonts)
    path = read_csv("baseline")
    trajectory(p, path)
    results(p, read_csv("sensitivity"))
    verification(p, read_csv("verification"), path)
    p.pdf.save()


if __name__ == "__main__":
    main()
