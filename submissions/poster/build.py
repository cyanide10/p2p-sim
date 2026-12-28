"""Build the A0 landscape project poster as an editable PowerPoint file.

Run from anywhere: python3 build.py   (needs python-pptx, lxml and Pillow)
The poster uses the Inter font. Install the files in fonts/ before opening it.
Figures come from ../assets/results.json, the same file the report uses.
"""
import json, os, re
from lxml import etree
from PIL import ImageFont
from pptx import Presentation
from pptx.chart.data import XyChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LABEL_POSITION, XL_MARKER_STYLE, XL_TICK_LABEL_POSITION
from pptx.enum.dml import MSO_LINE, MSO_THEME_COLOR as T
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Cm, Pt

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "..", "assets")
DATA = json.load(open(os.path.join(ASSETS, "results.json")))

# ---- required sizes ----
TITLE, HEAD, BODY, SMALL = 60, 48, 30, 24
W, H, MARGIN, GAP = 118.9, 84.1, 2.4, 1.5
COLS = 4
CARD = (W - 2 * MARGIN - (COLS - 1) * GAP) / COLS
PAD = 1.1
COL = CARD - 2 * PAD  # width of the content inside a card
HEADER = 14.4
STRIP = 4.6  # key-figure tiles
TOP, BOTTOM = HEADER + 1.3 + STRIP + GAP, H - 2.0

INK, WHITE, PANEL, MUTED = T.TEXT_1, T.BACKGROUND_1, T.BACKGROUND_2, T.TEXT_2
N1, N2, N3 = T.ACCENT_1, T.ACCENT_2, T.ACCENT_3
THEME = {"dk1": "13233A", "lt1": "FFFFFF", "dk2": "46566B", "lt2": "E9EFF6", "accent1": "D9541E",
	"accent2": "00856A", "accent3": "6D5BD0", "accent4": "F2B544", "accent5": "1F6FB5", "accent6": "8A96A3",
	"hlink": "2B6CB0", "folHlink": "6D5BD0"}

prs = Presentation()
prs.slide_width, prs.slide_height = Cm(W), Cm(H)

# Theme colours and fonts, so the poster can be restyled in one place.
for rel in prs.slide_masters[0].part.rels.values():
	if rel.reltype.endswith("/theme"):
		root = etree.fromstring(rel.target_part.blob)
		for name, value in THEME.items():
			el = root.find(".//" + qn("a:clrScheme") + "/" + qn("a:" + name))
			for child in list(el):
				el.remove(child)
			etree.SubElement(el, qn("a:srgbClr")).set("val", value)
		for f in root.iter(qn("a:latin")):
			f.set("typeface", "Inter")
		rel.target_part._blob = etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True)

layout = prs.slide_layouts[5]  # Title Only
lst = prs.slide_masters[0].slide_layouts
for other in [l for l in lst if l is not layout]:
	lst.remove(other)
for holder in (prs.slide_masters[0], layout):  # drop date, footer and number frames of the 4:3 template
	for ph in list(holder.placeholders):
		if ph.placeholder_format.type not in (1, 2, 3):
			ph._element.getparent().remove(ph._element)
slide = prs.slides.add_slide(layout)
S = slide.shapes
for holder in (prs.slide_masters[0], layout):
	for ph in holder.placeholders:
		ph.left, ph.width = Cm(MARGIN), Cm(W - 2 * MARGIN)
		ph.top, ph.height = (Cm(3), Cm(7)) if ph.placeholder_format.idx == 0 else (Cm(TOP), Cm(BOTTOM - TOP))


def fonts(bold):
	return os.path.join(HERE, "fonts", "Inter-%s.otf") % ("Bold" if bold else "Regular")


def runs_of(text):
	"""Split **bold** markup into (text, bold) runs."""
	return [(t, i % 2 == 1) for i, t in enumerate(text.split("**")) if t]


def lines(text, width, size, bold=False):
	"""Count wrapped lines, measured with the real font."""
	px = 10
	reg, bld = (ImageFont.truetype(fonts(b), size * px) for b in (bold, True))
	limit, x, n = width / 2.54 * 72 * px, 0, 1
	for t, b in runs_of(text):
		f = bld if b else reg
		for word in re.findall(r"\S+\s*", t):
			if x + f.getlength(word.rstrip()) > limit:
				n, x = n + 1, 0
			x += f.getlength(word)
	return n


LINE = 1.2102 * 2.54 / 72  # single spacing for Inter, cm per point


def paint(shape, fill=None, line=None, weight=1.5):
	if fill is None:
		shape.fill.background()
	else:
		shape.fill.solid()
		shape.fill.fore_color.theme_color = fill
	if line is None:
		shape.line.fill.background()
	else:
		shape.line.color.theme_color = line
		shape.line.width = Pt(weight)
	shape.shadow.inherit = False
	for ref in shape._element.iter(qn("a:effectRef")):
		ref.set("idx", "0")


def write(tf, paras, size=BODY, color=INK, bold=False, align=PP_ALIGN.LEFT, bullet=False, after=0, anchor=MSO_ANCHOR.TOP):
	tf.word_wrap, tf.vertical_anchor = True, anchor
	tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
	for i, text in enumerate(paras):
		p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
		p.alignment, p.line_spacing = align, 1.0
		p.space_after = Pt(after if i < len(paras) - 1 else 0)
		p.space_before = Pt(0)
		pPr = p._p.get_or_add_pPr()
		if bullet:
			pPr.set("marL", str(Cm(BULLET))), pPr.set("indent", str(-Cm(BULLET)))
			clr = etree.SubElement(pPr, qn("a:buClr"))
			etree.SubElement(clr, qn("a:schemeClr")).set("val", "accent1")
			etree.SubElement(pPr, qn("a:buFont")).set("typeface", "Arial")
			etree.SubElement(pPr, qn("a:buChar")).set("char", "•")
		for t, b in runs_of(text):
			r = p.add_run()
			r.text, r.font.size, r.font.bold = t, Pt(size), bold or b
			r.font.color.theme_color = color


BULLET = 1.0


def textbox(x, y, w, h, paras, name, parent=None, **kw):
	tb = (parent or S).add_textbox(Cm(x), Cm(y), Cm(w), Cm(h))
	tb.name = name
	write(tb.text_frame, paras, **kw)
	return tb


# ---- blocks: each is (height, draw(x, y)) ----
BAR = 2.9


def card(x, y, h, title, color):
	"""White card with a filled heading bar, the house style of earlier posters."""
	body = S.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Cm(x), Cm(y), Cm(CARD), Cm(h))
	body.name, body.adjustments[0] = "Card: " + title, 0.6 / min(CARD, h)
	paint(body, WHITE)
	bar = S.add_shape(MSO_SHAPE.ROUND_2_SAME_RECTANGLE, Cm(x), Cm(y), Cm(CARD), Cm(BAR))
	bar.name, bar.adjustments[0] = "Heading bar", 0.6 / BAR
	paint(bar, color)
	ring = S.add_shape(MSO_SHAPE.OVAL, Cm(x + PAD), Cm(y + BAR / 2 - 0.55), Cm(1.1), Cm(1.1))
	ring.name = "Heading ring"
	paint(ring, color, WHITE, 8)
	assert lines(title, COL - 1.9, HEAD, True) == 1, title
	textbox(x + PAD + 1.9, y, COL - 1.9, BAR, [title], "Heading: " + title, size=HEAD, bold=True, color=WHITE, anchor=MSO_ANCHOR.MIDDLE)


def para(paras, bullet=True, size=BODY, after=9, color=INK, name="Text"):
	w = COL - (BULLET if bullet else 0)
	h = sum(lines(p, w, size) for p in paras) * size * LINE + (len(paras) - 1) * after * 2.54 / 72
	return h, lambda x, y: textbox(x, y, COL, h, paras, name, size=size, bullet=bullet, after=after, color=color)


def caption(text):
	return para([text], bullet=False, size=SMALL, color=MUTED, name="Caption")


def picture(path, alt):
	from PIL import Image
	iw, ih = Image.open(path).size
	h = COL * ih / iw
	def draw(x, y):
		pic = S.add_picture(path, Cm(x), Cm(y), Cm(COL), Cm(h))
		pic.name = "Photograph"
		pic._element.nvPicPr.cNvPr.set("descr", alt)
		pic.line.color.theme_color, pic.line.width = T.ACCENT_6, Pt(1.5)
	return h, draw


def link(g, x1, y1, x2, y2, color=MUTED, weight=3, dash=None, arrows=""):
	c = g.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Cm(x1), Cm(y1), Cm(x2), Cm(y2))
	c.line.color.theme_color, c.line.width = color, Pt(weight)
	if dash:
		c.line.dash_style = dash
	ln = c.line._get_or_add_ln()
	for tag, on in (("a:headEnd", "s" in arrows), ("a:tailEnd", "e" in arrows)):
		if on:
			etree.SubElement(ln, qn(tag)).set("type", "triangle")


def node(g, x, y, w, h, paras, fill, line=None, color=INK, shape=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.12, weight=3):
	s = g.shapes.add_shape(shape, Cm(x), Cm(y), Cm(w), Cm(h))
	if shape == MSO_SHAPE.ROUNDED_RECTANGLE:
		s.adjustments[0] = radius
	paint(s, fill, line, weight)
	if paras:
		write(s.text_frame, paras, size=SMALL, color=color, align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
	return s


def architecture():
	h = 25.6
	def draw(x, y):
		g = S.add_group_shape()
		g.name = "Architecture diagram"
		mid, nw, ng = x + COL / 2, 7.2, 0.85
		node(g, x + 4.2, y, COL - 8.4, 3.0, ["**Browser interface**", "draw, run, watch, read reports"], PANEL)
		link(g, mid, y + 3.0, mid, y + 4.8, arrows="se")
		node(g, x + 4.2, y + 4.8, COL - 8.4, 3.0, ["**Gateway**", "checks, submits, stores runs"], PANEL)
		pool = node(g, x, y + 10.6, COL, h - 10.6, None, WHITE, T.ACCENT_6, radius=0.03)
		pool.line.dash_style = MSO_LINE.DASH
		link(g, mid, y + 7.8, mid, y + 12.9, arrows="e")
		textbox(mid + 0.5, y + 8.5, 11.5, 1.1, ["run request"], "Label", g.shapes, size=SMALL, color=MUTED)
		textbox(x + 0.6, y + 11.0, 11, 1.1, ["Pool of equal peers"], "Label", g.shapes, size=SMALL, color=MUTED)
		for i, c in enumerate((N1, N2, N3)):
			nx = x + (COL - 3 * nw - 2 * ng) / 2 + i * (nw + ng)
			node(g, nx, y + 12.9, nw, 4.2, ["**Node %d**" % (i + 1), "coordinator" if i == 1 else "worker"], c, color=WHITE)
			link(g, nx + nw / 2, y + 17.1, nx + nw / 2, y + 19.3, arrows="se")
			node(g, nx, y + 19.3, nw, 3.4, ["Python (SimPy)", "simulators"], PANEL)
			if i:
				link(g, nx - ng, y + 15.0, nx, y + 15.0, color=INK, weight=6)
		textbox(x + 0.6, y + 23.6, COL - 1.2, 1.2, ["Encrypted private network between machines"], "Label", g.shapes, size=SMALL, color=MUTED, align=PP_ALIGN.CENTER)
	return h, draw


def split_map():
	"""The three-site sample network, coloured by the node that simulated it."""
	k = COL / 1240
	h = 890 * k
	def draw(x, y):
		g = S.add_group_shape()
		g.name = "Split map"
		node(g, x, y, COL, h, None, INK, radius=0.02)
		P = {}
		for site, ox, oy in (("hq", 0, 0), ("north", 666, 0), ("south", 333, 422)):
			P[site + "-c1"], P[site + "-c2"] = (229 + ox, 85 + oy), (345 + ox, 125 + oy)
			for a, ax in enumerate((140, 287, 434)):
				P["%s-a%d" % (site, a + 1)] = (ax + ox, 245 + oy)
				P["%s-h%d" % (site, 2 * a + 1)] = (ax - 38 + ox, 355 + oy)
				P["%s-h%d" % (site, 2 * a + 2)] = (ax + 38 + ox, 355 + oy)
		at = lambda n: (x + P[n][0] * k, y + P[n][1] * k)
		for a, b in (("hq", "north"), ("north", "south"), ("south", "hq")):
			for c in ("-c1", "-c2"):
				link(g, *at(a + c), *at(b + c), color=WHITE, weight=3, dash=MSO_LINE.DASH)
		for site, c in (("hq", N1), ("north", N2), ("south", N3)):
			link(g, *at(site + "-c1"), *at(site + "-c2"), color=T.ACCENT_6)
			for a in (1, 2, 3):
				for up in ("-c1", "-c2"):
					link(g, *at("%s-a%d" % (site, a)), *at(site + up), color=T.ACCENT_6)
				for n in (2 * a - 1, 2 * a):
					link(g, *at("%s-a%d" % (site, a)), *at("%s-h%d" % (site, n)), color=T.ACCENT_6)
			for n in [n for n in P if n.startswith(site)]:
				cx, cy = at(n)
				if "-h" in n:
					node(g, cx - 0.55, cy - 0.45, 1.1, 0.9, None, c, WHITE, weight=2)
				else:
					node(g, cx - 0.72, cy - 0.72, 1.44, 1.44, None, c, WHITE, shape=MSO_SHAPE.OVAL)
		for i, (tx, ty) in enumerate(((30, 395), (776, 395), (403, 817))):
			textbox(x + tx * k, y + ty * k, 434 * k, 1.2, ["Site %d on node %d" % (i + 1, i + 1)], "Label", g.shapes, size=SMALL, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
	return h, draw


def table():
	pick = [("Dumbbell with backup path", 2), ("Ring", 3), ("Campus", 3), ("Regional ISP", 3), ("Three-site WAN", 3), ("Multi-region backbone", 3)]
	rows = [("Network", "Parts", "Packets", "Per window")]
	for name, parts in pick:
		r = next(r for r in DATA["split"] if r["name"] == name and r["parts"] == parts)
		rows.append((name.replace(" with backup path", "").replace("Multi-region backbone", "Backbone"), str(parts), f"{r['packets']:,}", f"{r['packets'] / r['windows']:,.1f}"))
	rh, widths = 1.4, (9.7, 3.2, 5.6, 6.4)
	h = rh * len(rows)
	def draw(x, y):
		fr = S.add_table(len(rows), 4, Cm(x), Cm(y), Cm(COL), Cm(h))
		fr.name = "Split run table"
		t = fr.table
		fr._element.graphic.graphicData.tbl.tblPr.find(qn("a:tableStyleId")).text = "{2D5ABB26-0587-4C30-8999-92F81FD0307C}"
		for c, w in enumerate(widths):
			t.columns[c].width = Cm(w * COL / sum(widths))
		for i, row in enumerate(rows):
			t.rows[i].height = Cm(rh)
			for j, v in enumerate(row):
				cell = t.cell(i, j)
				write(cell.text_frame, [v], size=SMALL, bold=i == 0, color=WHITE if i == 0 else INK, align=PP_ALIGN.RIGHT if j else PP_ALIGN.LEFT)
				cell.margin_left = cell.margin_right = Cm(0.4)
				cell.margin_top = cell.margin_bottom = Cm(0.1)
				cell.vertical_anchor = MSO_ANCHOR.MIDDLE
				cell.fill.solid()
				cell.fill.fore_color.theme_color = INK if i == 0 else PANEL if i % 2 == 0 else WHITE
	return h, draw


def chart(series, xaxis, yaxis, alt, labels=None, legend=False, h=12.4):
	"""series: (name, points, theme colour, 'line' | 'dots' | 'both')"""
	def draw(x, y):
		cd = XyChartData()
		for name, pts, _, _ in series:
			s = cd.add_series(name)
			for p in pts:
				s.add_data_point(*p)
		fr = S.add_chart(XL_CHART_TYPE.XY_SCATTER_LINES_NO_MARKERS, Cm(x), Cm(y), Cm(COL), Cm(h), cd)
		fr.name = "Graph"
		fr._element.nvGraphicFramePr.cNvPr.set("descr", alt)
		ch = fr.chart
		ch.has_title, ch.has_legend = False, legend
		ch.font.size, ch.font.color.theme_color = Pt(SMALL), INK
		if legend:
			from pptx.enum.chart import XL_LEGEND_POSITION
			ch.legend.position, ch.legend.include_in_layout = XL_LEGEND_POSITION.TOP, False
			ch.legend.font.size = Pt(SMALL)
		for ax, (title, lo, hi, step, fmt) in ((ch.category_axis, xaxis), (ch.value_axis, yaxis)):
			ax.minimum_scale, ax.maximum_scale, ax.major_unit = lo, hi, step
			ax.has_title = True
			write(ax.axis_title.text_frame, [title], size=SMALL, color=MUTED)
			ax.tick_labels.font.size, ax.tick_labels.number_format = Pt(SMALL), fmt
			ax.tick_labels.number_format_is_linked = False
			ax.tick_label_position = XL_TICK_LABEL_POSITION.LOW
			ax.format.line.color.theme_color = T.ACCENT_6
			ax.has_major_gridlines = ax is ch.value_axis
		grid = ch.value_axis.major_gridlines.format.line
		grid.color.rgb, grid.width = RGBColor(0xD5, 0xDB, 0xE1), Pt(1.5)
		for s, (_, pts, color, kind) in zip(ch.plots[0].series, series):
			s.smooth = False
			if kind == "dots":
				s.format.line.fill.background()
			else:
				s.format.line.color.theme_color, s.format.line.width = color, Pt(5)
			if kind == "line":
				s.marker.style = XL_MARKER_STYLE.NONE
			else:
				s.marker.style, s.marker.size = XL_MARKER_STYLE.CIRCLE, 20
				s.marker.format.fill.solid()
				s.marker.format.fill.fore_color.theme_color = color
				s.marker.format.line.color.theme_color, s.marker.format.line.width = WHITE, Pt(3)
			for i, pos in (labels or {}).items():
				dl = s.points[i].data_label
				write(dl.text_frame, ["%.1f%%" % pts[i][1]], size=SMALL, bold=True)
				dl.position = pos
	return h, draw


# ---- content ----
mm1, sweep = DATA["mm1"], DATA["sweep"]
theory = [(r / 100, 1 / (1 - r / 100)) for r in range(30, 96)]
detect = ("Detection time (% of campaign)", 20, 80, 10, "0")
sub = lambda text: para([text], bullet=False, name="Graph title")

WHY, HOW, FOUND = N1, N2, N3
COLUMNS = [
	[
		("Introduction", WHY, [para([
			"One run of a random network model is only **one sample**. Reliable results need many runs [1].",
			"A large network can take too long on one computer.",
			"Teaching labs own ordinary computers that sit **idle for much of the day**.",
			"Our platform shares simulation work among **equal computers**, with no permanent central server.",
		])]),
		("Objectives", WHY, [para([
			"Let **any node** accept, plan and collect a run.",
			"Split one simulation **without changing its results**.",
			"Teach how cyber attacks unfold **without sending real traffic**.",
			"Let students work **in a browser**.",
		])]),
		("Methodology", HOW, [para([
			"**Replicate:** nodes run copies with different seeds and report 95% confidence intervals.",
			"**Split:** one network is cut into parts that advance together in safe time windows [2].",
			"**Repeat:** each flow and router has its own seeded random stream.",
			"**Built with** Go, Python with SimPy [3], React, SQLite and Docker.",
		])]),
		("Acknowledgements", INK, [para([
			"We thank our advisor, Dr. Shahnewaz Siddique, and the ECE Department of North South University for their guidance and support.",
		], bullet=False)]),
	],
	[
		("System Architecture", HOW, [architecture(),
			caption("Every node runs the same program. Any node can take the coordinator role.")]),
		("One Network, Three Nodes", HOW, [split_map(),
			caption("The planner cut only the six long-distance links (dashed). 14,462 packets crossed.")]),
	],
	[
		("Browser Interface", HOW, [
			picture(os.path.join(ASSETS, "network-canvas-print.png"), "Screenshot of the network editor with the three-site sample network"),
			caption("Network editor with the three-site sample.")]),
		("Split Run Results", FOUND, [para([
			"Splitting pays off only when each time window holds much more work than one network round trip.",
		], bullet=False), table(), caption("Packets sent, and packets per time window.")]),
		("Conclusion", FOUND, [para([
			"Copies survive a lost node. A split run stops and can be repeated with the same seed.",
			"Ordinary computers can support **trustworthy simulation studies** and safe security education.",
			"**Next:** checkpoints for split runs, automatic node discovery and TCP behaviour.",
		])]),
	],
	[
		("Results", FOUND, [
			sub("**Simulation matches queueing theory**"),
			chart([("Theory", theory, INK, "line"), ("Simulation", [(r["rho"], r["w"]) for r in mm1], N1, "dots")],
				("Load", 0.2, 1.0, 0.2, "0.0"), ("Mean time in system", 0, 25, 5, "0"),
				"Mean time in system against load: simulated dots lie on the theory curve", legend=True),
			sub("**Late DDoS detection triples lost requests**"),
			chart([("Requests lost (%)", [p[:2] for p in sweep["ddos"]], N2, "both")], detect, ("Requests lost (%)", 0, 30, 10, "0"),
				"Requests lost rise from 7.0% to 22.2% as detection moves from 30% to 70% of the campaign", {0: XL_LABEL_POSITION.ABOVE, 4: XL_LABEL_POSITION.ABOVE}),
			sub("**The same delay lets a worm spread 4x wider**"),
			chart([("Peak infected hosts (%)", [p[:2] for p in sweep["worm"]], N3, "both")], detect, ("Infected hosts (%)", 0, 100, 25, "0"),
				"Peak infected hosts rise from 21.7% to 93.3% as detection moves from 30% to 70% of the campaign", {0: XL_LABEL_POSITION.ABOVE, 4: XL_LABEL_POSITION.LEFT}),
		]),
		("References", INK, [para([
			"[1] Pawlikowski et al., IEEE Commun. Mag., 2002.",
			"[2] Fujimoto, Commun. ACM, 1990.",
			"[3] SimPy, simpy.readthedocs.io.",
		], bullet=False, size=SMALL, after=3, name="References")]),
	],
]
KEY_FIGURES = [
	("11 of 11", "split runs identical to one node", N1),
	("Under 4%", "from queueing theory at every load", N2),
	("120 of 120", "copies done after losing a node", N3),
	("3 equal peers", "and no permanent central server", T.ACCENT_5),
]

# ---- page background and header ----
slide.background.fill.solid()
slide.background.fill.fore_color.theme_color = PANEL
band = S.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, Cm(W), Cm(HEADER + 1.3 + STRIP / 2))
band.name = "Header background"
paint(band, INK)


def network_pattern():
	"""Quiet network drawing at both ends of the header, away from the title."""
	import random
	rnd = random.Random(2026)
	g = S.add_group_shape()
	g.name = "Header network pattern"
	for x0, x1 in ((0.8, 21), (W - 21, W - 0.8)):
		pts = []
		while len(pts) < 17:
			p = (rnd.uniform(x0, x1), rnd.uniform(0.8, HEADER + 0.4))
			if all((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 > 7 for q in pts):
				pts.append(p)
		shapes = []
		for i, p in enumerate(pts):
			for q in sorted(pts[:i], key=lambda q: (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2)[:2]:
				c = g.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Cm(p[0]), Cm(p[1]), Cm(q[0]), Cm(q[1]))
				c.line.color.theme_color, c.line.width = T.TEXT_2, Pt(2.5)
		for p in pts:
			node(g, p[0] - 0.3, p[1] - 0.3, 0.6, 0.6, None, T.TEXT_2, shape=MSO_SHAPE.OVAL)


network_pattern()
logo_h = 10.6
logo_w = logo_h * 0.8495
plate = S.add_shape(MSO_SHAPE.OVAL, Cm(5.0), Cm(1.9), Cm(logo_w + 0.8), Cm(logo_h + 0.8))
plate.name = "Logo background"
paint(plate, WHITE)
logo = S.add_picture(os.path.join(ASSETS, "nsu-logo-print.png"), Cm(5.4), Cm(2.3), Cm(logo_w), Cm(logo_h))
logo.name = "NSU logo"
logo._element.nvPicPr.cNvPr.set("descr", "North South University logo")


def emblem(cx, cy, r):
	"""Three connected peers: the project's own mark, balancing the logo."""
	from math import cos, pi, sin
	g = S.add_group_shape()
	g.name = "Project emblem"
	node(g, cx - r - 2.2, cy - r - 2.2, 2 * r + 4.4, 2 * r + 4.4, None, WHITE, shape=MSO_SHAPE.OVAL)
	pts = [(cx + r * cos(a), cy + 0.5 + r * sin(a)) for a in (-pi / 2, pi / 6, 5 * pi / 6)]
	for i in range(3):
		link(g, *pts[i], *pts[(i + 1) % 3], color=INK, weight=12)
	for p, c in zip(pts, (N1, N2, N3)):
		node(g, p[0] - 1.35, p[1] - 1.35, 2.7, 2.7, None, c, WHITE, shape=MSO_SHAPE.OVAL, weight=6)


emblem(W - 5.0 - 5.2, 7.6, 3.0)
title = S.title
S._spTree.remove(title._element)
S._spTree.append(title._element)  # above the header background
hx, hw = 18.5, W - 37.0
title.left, title.top, title.width, title.height = Cm(hx), Cm(1.5), Cm(hw), Cm(2 * TITLE * LINE)
write(title.text_frame, ["A Peer-to-Peer Platform for Distributed", "Discrete-Event Network Simulation"], size=TITLE, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
textbox(hx, 7.3, hw, 5.4, [
	"**Md Shadman Shihab** (2231639642)   |   **Md Nafiul Alam Chowdhury** (2231774642)",
	"Advisor: **Dr. Shahnewaz Siddique**",
	"Department of Electrical and Computer Engineering, North South University",
], "Authors", size=32, color=WHITE, after=8, align=PP_ALIGN.CENTER)

# ---- key figures, straddling the edge of the header ----
for i, (big, small, color) in enumerate(KEY_FIGURES):
	x, y = MARGIN + i * (CARD + GAP), HEADER + 1.3
	tile = S.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Cm(x), Cm(y), Cm(CARD), Cm(STRIP))
	tile.name, tile.adjustments[0] = "Key figure tile", 0.6 / STRIP
	paint(tile, WHITE)
	assert lines(big, COL, TITLE, True) == 1 and lines(small, COL, SMALL) == 1, big
	textbox(x + PAD, y + 0.45, COL, TITLE * LINE, [big], "Key figure", size=TITLE, bold=True, color=color, align=PP_ALIGN.CENTER)
	textbox(x + PAD, y + 3.1, COL, SMALL * LINE, [small], "Key figure label", size=SMALL, color=INK, align=PP_ALIGN.CENTER)

# ---- cards: each column fills the page, spare height is shared inside the cards ----
INNER = 0.45
for i, cards in enumerate(COLUMNS):
	used = sum(BAR + 2 * INNER + sum(b[0] for b in blocks) + INNER * (len(blocks) - 1) for _, _, blocks in cards) + GAP * (len(cards) - 1)
	slots = sum(len(blocks) + 1 for _, _, blocks in cards)
	extra = (BOTTOM - TOP - used) / slots
	print("column %d: used %.1f of %.1f cm, %.2f cm around blocks" % (i + 1, used, BOTTOM - TOP, INNER + extra))
	if extra < 0:
		print("  TOO FULL")
	x, y, space = MARGIN + i * (CARD + GAP), TOP, INNER + extra
	for title_text, color, blocks in cards:
		h = BAR + sum(b[0] for b in blocks) + space * (len(blocks) + 1)
		card(x, y, h, title_text, color)
		by = y + BAR + space
		for bh, draw in blocks:
			draw(x + PAD, by)
			by += bh + space
		y += h + GAP

prs.core_properties.title = "A Peer-to-Peer Platform for Distributed Discrete-Event Network Simulation"
prs.core_properties.author = ""
prs.save(os.path.join(HERE, "poster-a0.pptx"))
