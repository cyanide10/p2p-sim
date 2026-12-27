"""Build the A0 portrait project poster as an editable PowerPoint file.

Run from anywhere: python3 build.py   (needs python-pptx and Pillow)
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
TITLE, HEAD, BODY, SMALL = 60, 54, 32, 26
W, H, MARGIN, GAP = 84.1, 118.9, 3.0, 2.0
COL = (W - 2 * MARGIN - 2 * GAP) / 3
TOP, BOTTOM = 17.5, H - 3.0

INK, WHITE, PANEL, MUTED = T.TEXT_1, T.BACKGROUND_1, T.BACKGROUND_2, T.TEXT_2
N1, N2, N3 = T.ACCENT_1, T.ACCENT_2, T.ACCENT_3
THEME = {"dk1": "17212B", "lt1": "FFFFFF", "dk2": "4A5763", "lt2": "EDF1F4", "accent1": "D9541E",
	"accent2": "00856A", "accent3": "6D5BD0", "accent4": "E9A825", "accent5": "2B6CB0", "accent6": "8A96A3",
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
			f.set("typeface", "Calibri")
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
	return "/usr/share/fonts/truetype/crosextra/Carlito-%s.ttf" % ("Bold" if bold else "Regular")


def runs_of(text):
	"""Split **bold** markup into (text, bold) runs."""
	return [(t, i % 2 == 1) for i, t in enumerate(text.split("**")) if t]


def lines(text, width, size, bold=False):
	"""Count wrapped lines, measured with Carlito (same widths as Calibri)."""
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


LINE = 1.2207 * 2.54 / 72  # single spacing for Calibri, cm per point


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
def heading(text, color):
	h = HEAD * LINE
	def draw(x, y):
		ring = S.add_shape(MSO_SHAPE.OVAL, Cm(x + 0.15), Cm(y + h / 2 - 0.62), Cm(1.3), Cm(1.3))
		ring.name = "Heading ring"
		paint(ring, WHITE, color, 9)
		textbox(x + 2.1, y, COL - 2.1, h, [text], "Heading: " + text, size=HEAD, bold=True)
	assert lines(text, COL - 2.1, HEAD, True) == 1, text
	return h, draw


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
	h = 905 * k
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
		rows.append((name.replace(" with backup path", ""), str(parts), f"{r['packets']:,}", f"{r['packets'] / r['windows']:,.1f}"))
	rh, widths = 1.45, (9.7, 3.4, 5.6, 6.0)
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


def chart(series, xaxis, yaxis, alt, labels=None, legend=False, h=15.4):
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
				s.format.line.color.theme_color, s.format.line.width = color, Pt(6)
			if kind == "line":
				s.marker.style = XL_MARKER_STYLE.NONE
			else:
				s.marker.style, s.marker.size = XL_MARKER_STYLE.CIRCLE, 24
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

LEFT = [
	[heading("Introduction", N1), para([
		"Engineers simulate a network before they build it, but one run of a random model is only **one sample**. Reliable results need many runs [1].",
		"A large network can also take too long on one computer.",
		"Teaching labs already own ordinary computers that sit **idle for much of the day**.",
		"We built a platform that shares simulation work among **equal computers**, with no permanent central server.",
	])],
	[heading("Objectives", N1), para([
		"Let **any node** accept a run, plan it and collect the results.",
		"Split one simulation across machines **without changing its results**.",
		"Teach how cyber attacks unfold **without sending real traffic**.",
		"Let students draw, run and compare networks **in a browser**.",
	])],
	[heading("System Architecture", N1), architecture(),
		caption("Every node runs the same program. Node 2 coordinates in this example, and any node can take that role.")],
	[heading("Methodology", N1), para([
		"**Replicate:** nodes run independent copies with different seeds. Results carry 95% confidence intervals.",
		"**Split:** one network is cut into parts that advance together in safe time windows [2]. The delay of the cut links sets the window length.",
		"**Repeat:** each flow and router has its own seeded random stream, so results do not depend on where a part runs.",
		"**Built with** Go, Python with SimPy [3], React, SQLite and Docker.",
	])],
]
MIDDLE = [
	[heading("One Network, Three Nodes", N2), split_map(),
		caption("The planner found the three sites and cut only the six long-distance links (dashed). 14,462 packets crossed between nodes.")],
	[heading("Split Run Results", N2), para([
		"All 11 split runs were **identical** to the same simulation on one node.",
		"Splitting pays off only when each window holds much more work than one network round trip.",
	]), table(), caption("Packets sent and packets per time window, for 300 s of simulated time. More per window suits splitting better.")],
	[heading("When a Node Fails", N2), para([
		"**Repeated copies survive.** One of three nodes was stopped during a batch of 120 copies. The other two finished it with unchanged statistics.",
		"**A split run stops** and names the lost node. The user can repeat it with the same seed.",
	])],
	[heading("Browser Interface", N2),
		picture(os.path.join(ASSETS, "network-editor-print.png"), "Screenshot of the network editor with the three-site sample network and the controls for a split run"),
		caption("The network editor, ready to split the three-site network between three nodes.")],
]
RIGHT = [
	[heading("Results", N3), sub("**The simulator agrees with queueing theory** within 4% at every load tested."),
		chart([("Theory", theory, INK, "line"), ("Simulation (mean of 100 copies)", [(r["rho"], r["w"]) for r in mm1], N1, "dots")],
			("Load", 0.2, 1.0, 0.2, "0.0"), ("Mean time in system", 0, 25, 5, "0"),
			"Mean time in system against load: simulated dots lie on the theory curve", legend=True, h=16.6)],
	[sub("**Traffic flood:** detecting a DDoS late triples the share of requests lost."),
		chart([("Requests lost (%)", [p[:2] for p in sweep["ddos"]], N2, "both")], detect, ("Requests lost (%)", 0, 30, 10, "0"),
			"Requests lost rise from 7.0% to 22.2% as detection moves from 30% to 70% of the campaign", {0: XL_LABEL_POSITION.ABOVE, 4: XL_LABEL_POSITION.ABOVE})],
	[sub("**Worm:** the same delay more than quadruples the number of infected hosts."),
		chart([("Peak infected hosts (%)", [p[:2] for p in sweep["worm"]], N3, "both")], detect, ("Peak infected hosts (%)", 0, 100, 25, "0"),
			"Peak infected hosts rise from 21.7% to 93.3% as detection moves from 30% to 70% of the campaign", {0: XL_LABEL_POSITION.ABOVE, 4: XL_LABEL_POSITION.LEFT}),
		caption("Simulated campaigns, mean of 20 seeds per point.")],
	[heading("Conclusion", N3), para([
		"A small group of ordinary computers can support **trustworthy simulation studies** and safe security education.",
		"**Next:** checkpoints for split runs, automatic node discovery and TCP behaviour.",
	])],
	[heading("References", N3), para([
		"[1] K. Pawlikowski et al., IEEE Commun. Mag., 40(1), 2002.",
		"[2] R. M. Fujimoto, Commun. ACM, 33(10), 1990.",
		"[3] Team SimPy, simpy.readthedocs.io, 2026.",
	], bullet=False, size=SMALL, after=4, name="References")],
]

# ---- header ----
band = S.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, Cm(W), Cm(14.5))
band.name = "Header background"
paint(band, INK)
tile = S.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Cm(MARGIN), Cm(2.9), Cm(7.6), Cm(8.7))
tile.name, tile.adjustments[0] = "Logo background", 0.05
paint(tile, WHITE)
logo = S.add_picture(os.path.join(ASSETS, "nsu-logo.jpg"), Cm(MARGIN + 0.7), Cm(3.58), Cm(6.2))
logo.name = "NSU logo"
logo._element.nvPicPr.cNvPr.set("descr", "North South University logo")
title = S.title
S._spTree.remove(title._element)
S._spTree.append(title._element)  # above the header background
hx = MARGIN + 9.6
hw = W - MARGIN - hx
title.left, title.top, title.width, title.height = Cm(hx), Cm(2.8), Cm(hw), Cm(TITLE * LINE)
write(title.text_frame, ["A Peer-to-Peer Platform for Distributed Discrete-Event Network Simulation"], size=TITLE, color=WHITE, bold=True)
textbox(hx, 6.6, hw, 5.2, [
	"[Student name 1, ID]   [Student name 2, ID]   [Student name 3, ID]   [Student name 4, ID]",
	"Faculty advisor: [Advisor name and rank]",
	"Department of Electrical and Computer Engineering, North South University",
], "Authors", size=32, color=WHITE, after=8)

# ---- flow the columns: fixed gaps inside a section, slack shared between sections ----
INNER = 0.7
for i, sections in enumerate((LEFT, MIDDLE, RIGHT)):
	used = sum(sum(b[0] for b in s) + INNER * (len(s) - 1) for s in sections)
	between = (BOTTOM - TOP - used) / (len(sections) - 1)
	print("column %d: used %.1f cm, %.2f cm between sections" % (i + 1, used, between))
	y = TOP
	for s in sections:
		for h, draw in s:
			draw(MARGIN + i * (COL + GAP), y)
			y += h + INNER
		y += between - INNER

prs.core_properties.title = "A Peer-to-Peer Platform for Distributed Discrete-Event Network Simulation"
prs.core_properties.author = ""
prs.save(os.path.join(HERE, "poster-a0.pptx"))
