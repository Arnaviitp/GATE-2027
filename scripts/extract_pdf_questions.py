import json
import pathlib
import re
import fitz

SCRATCH_DATA = pathlib.Path(r"C:\Users\being\.gemini\antigravity\brain\87e4d36e-f78e-4d95-a457-5afc6460289c\scratch\gate2027\data")
MAIN_PDF = pathlib.Path(r"D:\Gate Very Imp\GATE_CSE_2027_High_Probability_Question_Bank.pdf")
OUT_DIR = pathlib.Path(r"D:\Gate Very Imp\scripts\extracted")

SUBJECT_ORDER = [
    ("engineering_mathematics", "Engineering Mathematics", "EM", "2.1", "#1d4ed8"),
    ("discrete_mathematics", "Discrete Mathematics", "DM", "2.2", "#7c3aed"),
    ("digital_logic", "Digital Logic", "DL", "2.3", "#0f766e"),
    ("coa", "Computer Organization and Architecture", "COA", "2.4", "#b45309"),
    ("pds", "Programming and Data Structures", "PDS", "2.5", "#be123c"),
    ("algorithms", "Algorithms", "ALG", "2.6", "#047857"),
    ("toc", "Theory of Computation", "TOC", "2.7", "#4338ca"),
    ("compiler_design", "Compiler Design", "CD", "2.8", "#9333ea"),
    ("operating_systems", "Operating Systems", "OS", "2.9", "#0369a1"),
    ("dbms", "Database Management Systems", "DBMS", "2.10", "#c2410c"),
    ("computer_networks", "Computer Networks", "CN", "2.11", "#0d9488"),
    ("general_aptitude", "General Aptitude", "GA", "2.12", "#475569"),
]

ALLOWED_HTML_TAGS = {
    "blockquote", "br", "circle", "code", "defs", "em", "li", "line",
    "marker", "ol", "p", "path", "polygon", "pre", "strong", "svg",
    "table", "thead", "tbody", "td", "text", "th", "tr", "ul", "span", "div", "sup", "sub"
}


def sanitize_non_html_angles(text: str) -> str:
    """Escape '<' that are NOT HTML tags and NOT inside $...$ / $$...$$ math blocks."""
    if not text or "<" not in text:
        return text

    # Split preserving $$...$$ and $...$ math regions
    math_pattern = re.compile(r"(\$\$[\s\S]*?\$\$|\$[^$\n]*?\$)")
    parts = math_pattern.split(text)
    out = []
    for idx, part in enumerate(parts):
        if idx % 2 == 1:
            # Inside math block: keep raw for KaTeX prerenderer
            out.append(part)
        else:
            # Outside math: replace '<' unless it starts a valid HTML tag or closing tag
            def repl(m):
                tag = m.group(1).lower()
                if tag in ALLOWED_HTML_TAGS:
                    return m.group(0)
                return "&lt;" + m.group(0)[1:]
            # First handle closing tags </tag> vs bare <
            cleaned = re.sub(r"<(?![/!]?[a-zA-Z])", "&lt;", part)
            cleaned = re.sub(r"</?([a-zA-Z][a-zA-Z0-9]*)\b", repl, cleaned)
            out.append(cleaned)
    return "".join(out)


def clean_obj_strings(obj):
    if isinstance(obj, str):
        return sanitize_non_html_angles(obj)
    if isinstance(obj, list):
        return [clean_obj_strings(x) for x in obj]
    if isinstance(obj, dict):
        return {k: clean_obj_strings(v) for k, v in obj.items()}
    return obj


def normalize_nat_range(nr, ans):
    if nr is None:
        return None
    if isinstance(nr, list) and len(nr) == 2:
        return {"min": float(nr[0]), "max": float(nr[1])}
    if isinstance(nr, dict) and "min" in nr and "max" in nr:
        return {"min": float(nr["min"]), "max": float(nr["max"])}
    if isinstance(nr, str):
        m = re.match(r"^\s*([-+]?\d*\.?\d+)\s*(?:to|-|,)\s*([-+]?\d*\.?\d+)\s*$", nr, re.I)
        if m:
            return {"min": float(m.group(1)), "max": float(m.group(2))}
    try:
        v = float(str(ans).strip())
        return {"min": v, "max": v}
    except Exception:
        return None


def scan_pdf_page_map():
    doc = fitz.open(MAIN_PDF)
    q_pages = {}
    sol_pages = {}

    # Exact boundaries verified from PDF TOC (pp. 2-3):
    # Part 2-4 Questions: pp. 21..149
    # Part 5 Solutions: pp. 150..365
    # Part 6 Top 50: pp. 366..372
    # Part 7 Mocks: pp. 373..561
    # Part 8 Handbook: pp. 562..583
    bank_id_pat = re.compile(r"\b(EM|DM|DL|COA|PDS|ALG|TOC|CD|OS|DBMS|CN|GA)-(\d{2})\b")
    mock_id_pat = re.compile(r"\b(M[123]-Q\d{2})\b")

    for idx in range(len(doc)):
        pnum = idx + 1
        txt = doc[idx].get_text("text")
        if 21 <= pnum <= 149:
            for m in bank_id_pat.finditer(txt):
                q_pages.setdefault(f"{m.group(1)}-{m.group(2)}", pnum)
        elif 150 <= pnum <= 365:
            for m in bank_id_pat.finditer(txt):
                sol_pages.setdefault(f"{m.group(1)}-{m.group(2)}", pnum)
        elif 373 <= pnum <= 561:
            is_key = "Answer Key & Analytics" in txt[:450] or "Answer Key (All 65 Questions)" in txt[:600]
            is_sol = (
                "Solutions" in "\n".join(txt.splitlines()[:4])
                or "Concept Tested:" in txt
                or "Conceptual Explanation:" in txt
            )
            if is_key and not is_sol:
                continue
            for m in mock_id_pat.finditer(txt):
                qid = m.group(1)
                if is_sol:
                    sol_pages.setdefault(qid, pnum)
                else:
                    q_pages.setdefault(qid, pnum)

    doc.close()
    return q_pages, sol_pages


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    q_pages, sol_pages = scan_pdf_page_map()

    chapters = []
    questions = []
    review_flags = []
    missing_pages = []

    for slug, name, code, sec_num, color in SUBJECT_ORDER:
        raw = json.loads((SCRATCH_DATA / "bank" / f"{slug}.json").read_text(encoding="utf-8"))
        qs = raw["questions"]
        chapters.append({
            "id": slug,
            "name": name,
            "shortCode": code,
            "sectionNumber": sec_num,
            "kind": "chapter",
            "color": color,
            "questionCount": len(qs),
            "totalMarks": sum(q["marks"] for q in qs),
            "description": f"Part {sec_num} • {len(qs)} predicted questions from GATE CSE 2027 Question Bank"
        })
        for q in qs:
            qid = q["id"]
            qp = q_pages.get(qid)
            sp = sol_pages.get(qid)
            if qp is None or sp is None:
                missing_pages.append((qid, qp, sp))
            item = {
                "id": qid,
                "chapterId": slug,
                "chapterName": name,
                "subChapter": q.get("chapter", ""),
                "topic": q.get("topic", ""),
                "sourceGroup": "chapter",
                "type": q["type"],
                "marks": q["marks"],
                "difficulty": q["difficulty"],
                "predictionConfidence": q.get("prediction_confidence", "High"),
                "pyqReferences": q.get("pyq_references", []),
                "selectionReason": clean_obj_strings(q.get("selection_reason", "")),
                "patternSimilarity": clean_obj_strings(q.get("pattern_similarity", "")),
                "priorityRankScore": q.get("priority_rank_score"),
                "stemHtml": sanitize_non_html_angles(q["stem_html"]),
                "diagramSvg": q.get("diagram_svg"),
                "options": clean_obj_strings(q.get("options")),
                "correctAnswer": q["correct_answer"],
                "natRange": normalize_nat_range(q.get("nat_range"), q["correct_answer"]) if q["type"] == "NAT" else None,
                "solution": clean_obj_strings(q["solution"]),
                "questionPage": qp,
                "solutionPage": sp,
                "pdfSource": "GATE_CSE_2027_High_Probability_Question_Bank.pdf",
                "needsReview": False,
                "reviewNote": None,
            }
            questions.append(item)

    mock_colors = {1: "#1e3a8a", 2: "#312e81", 3: "#0f766e"}
    for mnum in (1, 2, 3):
        raw = json.loads((SCRATCH_DATA / "mocks" / f"mock_{mnum}.json").read_text(encoding="utf-8"))
        qs = raw["questions"]
        slug = f"mock_{mnum}"
        chapters.append({
            "id": slug,
            "name": f"Mock Test {mnum}",
            "shortCode": f"M{mnum}",
            "sectionNumber": f"7.{mnum}",
            "kind": "mock",
            "color": mock_colors[mnum],
            "questionCount": len(qs),
            "totalMarks": sum(q["marks"] for q in qs),
            "durationMinutes": raw.get("duration_minutes", 180),
            "description": raw.get("title", f"GATE CSE 2027 Mock Test {mnum}")
        })
        for q in qs:
            qid = q["id"]
            qp = q_pages.get(qid)
            sp = sol_pages.get(qid)
            if qp is None or sp is None:
                missing_pages.append((qid, qp, sp))

            qtype = q["type"]
            needs_review = False
            review_note = None
            if qtype == "NAT" and q.get("options") and str(q["correct_answer"]) in ("A", "B", "C", "D"):
                qtype = "MCQ"
                needs_review = True
                review_note = (
                    f"In the PDF (p.{qp}), this item was labeled NAT and omitted options, while the PDF Answer Key "
                    f"and Solution (p.{sp}) refer to Option {q['correct_answer']}. Options A–D are included as MCQ and flagged for review."
                )
                review_flags.append((qid, review_note))

            item = {
                "id": qid,
                "chapterId": slug,
                "chapterName": f"Mock Test {mnum}",
                "subChapter": f"{q.get('subject', '')} › {q.get('chapter', '')}".strip(" ›"),
                "subject": q.get("subject", ""),
                "section": q.get("section", "TECH"),
                "topic": q.get("topic", ""),
                "sourceGroup": "mock",
                "type": qtype,
                "marks": q["marks"],
                "difficulty": q["difficulty"],
                "predictionConfidence": q.get("prediction_confidence", "High"),
                "pyqReferences": q.get("pyq_references", []),
                "selectionReason": clean_obj_strings(q.get("selection_reason", "")),
                "patternSimilarity": clean_obj_strings(q.get("pattern_similarity", "")),
                "priorityRankScore": q.get("priority_rank_score"),
                "stemHtml": sanitize_non_html_angles(q["stem_html"]),
                "diagramSvg": q.get("diagram_svg"),
                "options": clean_obj_strings(q.get("options")),
                "correctAnswer": q["correct_answer"],
                "natRange": normalize_nat_range(q.get("nat_range"), q["correct_answer"]) if qtype == "NAT" else None,
                "solution": clean_obj_strings(q["solution"]),
                "questionPage": qp,
                "solutionPage": sp,
                "pdfSource": "GATE_CSE_2027_High_Probability_Question_Bank.pdf",
                "needsReview": needs_review,
                "reviewNote": review_note,
            }
            questions.append(item)

    (OUT_DIR / "chapters.raw.json").write_text(json.dumps(chapters, indent=2, ensure_ascii=False), encoding="utf-8")
    (OUT_DIR / "questions.raw.json").write_text(json.dumps(questions, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Extracted {len(chapters)} chapters/sets, {len(questions)} total questions.")
    print(f"Missing PDF pages ({len(missing_pages)}):", missing_pages[:15])
    print(f"Review flags ({len(review_flags)}):", review_flags)


if __name__ == "__main__":
    main()
