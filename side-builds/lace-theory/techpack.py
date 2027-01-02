import json
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch, mm
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image, PageBreak, KeepTogether
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.fonts import addMapping
F='/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('DV', F+'DejaVuSans.ttf')); pdfmetrics.registerFont(TTFont('DVB', F+'DejaVuSans-Bold.ttf'))
addMapping('DV',0,0,'DV'); addMapping('DV',1,0,'DVB'); addMapping('DV',0,1,'DV'); addMapping('DV',1,1,'DVB')
D = json.load(open('designs.json'))
ss = getSampleStyleSheet()
H1 = ParagraphStyle('h1', parent=ss['Title'], fontName='DVB', fontSize=26, leading=30, spaceAfter=4)
H2 = ParagraphStyle('h2', parent=ss['Heading2'], fontName='DVB', fontSize=15, spaceBefore=6, spaceAfter=4)
B = ParagraphStyle('b', parent=ss['BodyText'], fontName='DV', fontSize=9.2, leading=12.2)
S = ParagraphStyle('s', parent=B, fontSize=8, leading=10.5, textColor=colors.HexColor('#444444'))
C = ParagraphStyle('c', parent=B, fontSize=8.6, leading=11)
CH = ParagraphStyle('ch', parent=C, fontName='DVB', textColor=colors.white)

def tbl(rows, widths, head=True):
    t = Table([[Paragraph(str(c), CH if (head and i == 0) else C) for c in r] for i, r in enumerate(rows)], colWidths=widths)
    st = [('GRID', (0,0), (-1,-1), 0.4, colors.HexColor('#BBBBBB')), ('VALIGN', (0,0), (-1,-1), 'TOP'),
          ('LEFTPADDING', (0,0), (-1,-1), 4), ('RIGHTPADDING', (0,0), (-1,-1), 4)]
    if head: st += [('BACKGROUND', (0,0), (-1,0), colors.HexColor('#111111')), ('TEXTCOLOR', (0,0), (-1,0), colors.white)]
    else: st += [('BACKGROUND', (0,0), (0,-1), colors.HexColor('#F1F1F1'))]
    t.setStyle(TableStyle(st)); return t

def footer(c, doc):
    c.saveState(); c.setFont('DV', 7); c.setFillColor(colors.HexColor('#777777'))
    c.drawString(0.6*inch, 0.45*inch, 'LACE THEORY — The Art of Shoelaces · Collection 01 Tech Pack · Draft for supplier quotation, not a purchase order')
    c.drawRightString(letter[0]-0.6*inch, 0.45*inch, f'p. {doc.page}'); c.restoreState()

story = []
story += [Paragraph('LACE THEORY', H1), Paragraph('Collection 01 · 12 designs · Manufacturer tech pack (v1, Jan 1, 2027)', H2), Spacer(1, 6)]
grid = [[Image(f"jpg/{d['file'][:-4]}.jpg", width=1.7*inch, height=0.93*inch) for d in D[i:i+4]] for i in range(0, 12, 4)]
names = [[Paragraph(f"<b>{d['code']}</b> {d['name']}", S) for d in D[i:i+4]] for i in range(0, 12, 4)]
rows = []
for g, n in zip(grid, names): rows += [g, n]
gt = Table(rows, colWidths=[1.8*inch]*4); gt.setStyle(TableStyle([('ALIGN', (0,0), (-1,-1), 'CENTER')])); story += [gt, Spacer(1, 10)]
story += [Paragraph('Renders are concept visuals for proofs. Final production needs vector artwork (AI/EPS/PDF) plus Pantone numbers per colour, which SwagMakers and Yusen both require before proofing. Pantone values below are placeholders (TBD, match to hex) until physical swatches are approved.', S)]
story.append(PageBreak())

story.append(Paragraph('What suppliers have quoted (Gmail, Dec 16–30, 2026)', H2))
story.append(tbl([
  ['Supplier', 'MOQ', 'Sample / setup', 'Sizes & finish', 'Status'],
  ['SwagMakers (Cranston, RI, USA) — Rachel Araz', '100 pairs per design', '$45 setup + $45 sample per design; poly bag per pair extra', 'Dye sublimation both sides, hot-cut, clear aglets. Widths 3/8, 1/2, 5/8, 3/4 in; lengths 27/36/40/45/54/60/64 in. Base price from $1.46/pair (3/8 in, 27 in) with 8–20% breaks at 250–1,000+. Ships 5–7 business days after proof.', 'Dec 29: asked for your phone number to discuss. Reseller application link sent Dec 21.'],
  ['Dongguan Yusen (China) — Yana Chen', 'Usually 1,000 pairs/design; lower accepted for first order', '$50 sample per design, 5–7 days, ~$50 shipping to US', 'Standard length about 120 cm (~47 in); free OPP bag per bundle; sea, air or courier to US. Will not create artwork; artwork stays your property.', 'Needs finished artwork before confirming feasibility.'],
  ['Tekiş Lastik (Istanbul, Türkiye) — Hümeyra Zinnure Tekin', '10 gross = 720 pairs per model and colour', 'Pending (waiting on printing and metal-aglet suppliers)', 'Braided cords, woven tapes, custom laces, metallic yarn; flat or round; plastic or metal aglets.', 'Dec 30: no DTC sales; will manufacture for your brand. $6/pair wholesale target not yet confirmable.'],
], [1.35*inch, 0.95*inch, 1.2*inch, 2.35*inch, 1.35*inch]))
story.append(Spacer(1, 8))
story.append(Paragraph('How the specs were aligned', H2))
for t in [
 '<b>Printed designs (LT-01, 03, 05, 06, 07, 08, 10)</b> are sublimation on polyester so any colour count costs the same. Pilot them at SwagMakers (100-pair MOQ) at 3/8 in (9.5 mm), their narrowest width, since 8 mm is not on their list; scale to 8 mm at Yusen.',
 '<b>Woven/braided designs (LT-02, 04, 09, 11, 12)</b> need no artwork file and suit Tekiş or Yusen, but carry 720–1,000 pair MOQs per colour. Royal Gold uses Tekiş metallic yarn.',
 '<b>Lengths:</b> 36, 45 and 54 in are SwagMakers\' most popular and are the core sizes. 63 in maps to their 64 in option; 72 in is not on their list and should be quoted by Yusen or Tekiş.',
 '<b>Aglets:</b> clear plastic is the standard pilot aglet. Metal aglets (gold, silver, brass, rose gold, black) are the production upgrade; Tekiş is still quoting them.',
 '<b>Pilot math (SwagMakers, one length each):</b> 7 printed designs x ($45 setup + $45 sample) = $630 in one-time fees before unit costs. Nothing has been ordered.',
]: story.append(Paragraph('• ' + t, B))
story.append(PageBreak())

story.append(Paragraph('Common specification (all designs unless noted)', H2))
story.append(tbl([
  ['Lengths', '36 in (91 cm) · 45 in (114 cm) · 54 in (137 cm) · 63 in (160 cm) · 72 in (183 cm); tolerance ±1 cm; length measured tip to tip including aglets'],
  ['Width / diameter', 'Flat 8 mm ±0.5 mm (pilot 3/8 in = 9.5 mm at SwagMakers) or round 4 mm ±0.3 mm'],
  ['Materials', 'Sublimation: 100% polyester, white base. Woven: polyester, metallic or reflective yarns where noted. Waxed: cotton with paraffin wax.'],
  ['Print methods', 'Dye sublimation (both faces, full colour) · jacquard woven · yarn-dyed braid. Screen print reserved for 1–2 colour budget runs.'],
  ['Aglets', 'Pilot: clear plastic heat-sealed. Production: metal crimped, approx. 15–18 mm (supplier standard), colour per design.'],
  ['Artwork', 'Vector AI/EPS/PDF, CMYK + Pantone reference per colour, seamless repeat noted per design, min. line weight 0.5 mm.'],
  ['Packaging', 'Pilot: 1 pair per poly/OPP bag with header card (SwagMakers extra cost; Yusen OPP bundle free). Moon & Sun packed as one mixed pair.'],
  ['Quality', 'Colourfastness to rubbing and washing, aglet pull test, no fraying at cut ends; 1 pre-production sample per design approved in writing before bulk.'],
  ['Commercial', 'Quotation request only. No artwork, sampling or production to begin until costs are approved in writing by Mark Lamphear.'],
], [1.4*inch, 5.8*inch], head=False))
story.append(PageBreak())

for d in D:
    sw = Table([[ '', Paragraph(f"<b>{n}</b><br/>{h}<br/>Pantone: TBD", S)] for n, h in d['colors']], colWidths=[0.35*inch, 1.6*inch])
    sw.setStyle(TableStyle([('BACKGROUND', (0,i), (0,i), colors.HexColor(h)) for i, (n, h) in enumerate(d['colors'])] +
                           [('BOX', (0,i), (0,i), 0.4, colors.grey) for i in range(len(d['colors']))] + [('VALIGN', (0,0), (-1,-1), 'MIDDLE'), ('BOTTOMPADDING', (0,0), (-1,-1), 3)]))
    head = Table([[Image(f"jpg/{d['file'][:-4]}.jpg", width=4.9*inch, height=2.67*inch), sw]], colWidths=[5.05*inch, 2.1*inch])
    head.setStyle(TableStyle([('VALIGN', (0,0), (-1,-1), 'TOP')]))
    blk = [Paragraph(f"{d['code']} · {d['name']}" + (' <font size=9 color="#C9A227">PRIORITY FIVE</font>' if d['priority'] else ''), H1), Spacer(1, 4), head, Spacer(1, 8),
           Paragraph(f"<b>Concept.</b> {d['concept']}", B), Spacer(1, 3), Paragraph(f"<b>Pattern.</b> {d['pattern']}", B), Spacer(1, 8),
           tbl([['Construction', d['construction']], ['Material', d['material']], ['Print method', d['print']], ['Aglet', d['aglet']],
                ['Lengths', d['lengths']], ['MOQ-friendly notes', d['moq']], ['Best-fit supplier', d['supplier']],
                ['Artwork deliverable', 'Vector repeat tile + full-length layout per length, Pantone per colour' if 'ublimation' in d['print'] else 'Weave/braid draft with yarn colour cards (no print file)']],
               [1.5*inch, 5.7*inch], head=False)]
    story += blk + [PageBreak()]

doc = SimpleDocTemplate('LACE_THEORY_Collection01_TechPack.pdf', pagesize=letter, leftMargin=0.6*inch, rightMargin=0.6*inch, topMargin=0.55*inch, bottomMargin=0.7*inch,
                        title='LACE THEORY Collection 01 Tech Pack', author='Mark Lamphear')
doc.build(story[:-1], onFirstPage=footer, onLaterPages=footer)
print('ok')
