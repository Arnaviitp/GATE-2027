import json
import pathlib
import re
import fitz

ROOT = pathlib.Path(r"D:\Gate Very Imp")
NEW_PDF = ROOT / "GATE_CSE_2027_High_Probability_Questions.pdf"
RAW_DIR = ROOT / "scripts" / "extracted"

NEW_PDF_NAME = "GATE_CSE_2027_High_Probability_Questions.pdf"

PREFIX_TO_CHAPTER = {
    "EM": ("engineering_mathematics", "Engineering Mathematics"),
    "DM": ("discrete_mathematics", "Discrete Mathematics"),
    "DL": ("digital_logic", "Digital Logic"),
    "COA": ("coa", "Computer Organization and Architecture"),
    "PDS": ("pds", "Programming and Data Structures"),
    "ALG": ("algorithms", "Algorithms"),
    "TOC": ("toc", "Theory of Computation"),
    "CD": ("compiler_design", "Compiler Design"),
    "OS": ("operating_systems", "Operating Systems"),
    "DBMS": ("dbms", "Database Management Systems"),
    "CN": ("computer_networks", "Computer Networks"),
    "GA": ("general_aptitude", "General Aptitude"),
}

# Common questions overlapping with existing bank/mocks, corrupted PDF items, and repetitive clones within the 350-question PDF
SKIP_IDS = {
    # Cross-PDF overlaps with existing 495 questions
    "OS014",   # Exact match to M1-Q30 (TLB=10ns, Mem=100ns, hit=0.9 -> 120ns)
    "CN010",   # Same as M3-Q34 (IPv4 /26 usable host addresses -> 62)
    "CN012",   # Same as M3-Q65 (IPv4 4000B datagram, 20B header, MTU 1500 -> 3 fragments)
    "TOC005",  # Same subset-construction max DFA states concept as M3-Q54 (and duplicates TOC028)
    "TOC028",  # Duplicate of TOC005 / M3-Q54
    # Corrupted / mismatched items in the PDF
    "COA013",  # Stem asks 200+100 (covered by COA026), solution describes 5-stage 100-inst pipeline (covered by COA014)
    "TOC026",  # Symbolic m*n product DFA question with erroneous NAT answer "32" (covered numerically by TOC029)
    # Repetitive numerical clones within the 350-question PDF (keep 1 representative per template/type)
    "EM002", "EM003", "EM004", "EM005",       # Clones of EM001
    "EM007", "EM008", "EM009", "EM010",       # Clones of EM006
    "EM013", "EM014", "EM015",                # Clones of EM011 (infinite) / EM012 (no solution)
    "EM017", "EM019",                         # Clones of EM016 (MCQ); EM018 (NAT) kept
    "EM022", "EM024", "EM025",                # Clones of EM021 (MCQ); EM023 (NAT) kept
    "EM027", "EM028", "EM029", "EM030",       # Clones of EM026
    "EM032", "EM033", "EM034", "EM035",       # Clones of EM031
    "EM037", "EM039",                         # Clones of EM036 (MCQ); EM038 (NAT) kept
    "EM042",                                  # Clone of EM041
    "COA003", "COA004", "COA005",             # Clones of COA001 (MCQ); COA002 (MSQ) kept
    "COA009", "COA010",                       # Clones of COA006 (MCQ); COA007 (MSQ) & COA008 (NAT) kept
    "COA015", "COA016", "COA017",             # Clones of COA014
}

ALLOWED_HTML_TAGS = {
    "blockquote", "br", "circle", "code", "defs", "em", "li", "line",
    "marker", "ol", "p", "path", "polygon", "pre", "strong", "svg",
    "table", "thead", "tbody", "td", "text", "th", "tr", "ul", "span", "div", "sup", "sub"
}

SUBJECT_INTRO_MARKERS = [
    "\nEngineering Mathematics\nIn GATE 2027,",
    "\nDiscrete Mathematics\nThe 2027 syllabus",
    "\nDigital Logic\nPrioritise Boolean",
    "\nComputer Organization and Architecture\nCache/memory hierarchy",
    "\nProgramming and Data Structures\nC programming appeared",
    "\nAlgorithms\nGraph traversal, MST",
    "\nTheory of Computation\nRegular expressions/automata",
    "\nCompiler Design\nLexical analysis, parsing",
    "\nOperating Systems\nVirtual memory and CPU/I-O",
    "\nDatabase Management Systems\nRelational algebra/tuple",
    "\nComputer Networks\nIPv4/CIDR/fragmentation",
]


def sanitize_non_html_angles(text: str) -> str:
    if not text or "<" not in text:
        return text
    math_pattern = re.compile(r"(\$\$[\s\S]*?\$\$|\$[^$\n]*?\$)")
    parts = math_pattern.split(text)
    out = []
    for idx, part in enumerate(parts):
        if idx % 2 == 1:
            out.append(part)
        else:
            def repl(m):
                tag = m.group(1).lower()
                if tag in ALLOWED_HTML_TAGS:
                    return m.group(0)
                return "&lt;" + m.group(0)[1:]
            cleaned = re.sub(r"<(?![/!]?[a-zA-Z])", "&lt;", part)
            cleaned = re.sub(r"</?([a-zA-Z][a-zA-Z0-9]*)\b", repl, cleaned)
            out.append(cleaned)
    return "".join(out)


def escape_html_text(text: str) -> str:
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def parse_ideal_time_min(raw: str) -> float:
    s = raw.lower()
    if "second" in s:
        nums = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", s)]
        if nums:
            return round((sum(nums) / len(nums)) / 60.0, 2)
    nums = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", s)]
    if nums:
        return round(sum(nums) / len(nums), 2)
    return 1.5


def extract_new_pdf_questions():
    doc = fitz.open(NEW_PDF)
    pages_text = []
    for i in range(15, 185):  # pages 16..185
        lines = doc[i].get_text("text").splitlines()
        cleaned = []
        for l in lines:
            s = l.strip()
            if s in ("GATE CSE 2027  /  STUDY EDITION", "High-Probability Question Bank"):
                continue
            if re.match(r"^\d+$", s) and int(s) == i + 1:
                continue
            cleaned.append(l)
        pages_text.append((i + 1, "\n".join(cleaned)))
    doc.close()

    full = "\n".join(f"<<<PAGE:{p}>>>\n{t}" for p, t in pages_text)
    hdr_pat = re.compile(r"(?m)^((?:GA|EM|DM|DL|COA|PDS|ALG|TOC|CD|OS|DBMS|CN)\d{3})\s+—\s+(.+)$")
    matches = list(hdr_pat.finditer(full))

    result = []
    skipped = []

    for idx, m in enumerate(matches):
        qid = m.group(1)
        title = m.group(2).strip()
        if qid in SKIP_IDS:
            skipped.append(qid)
            continue

        start = m.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(full)
        block = full[start:end]
        prev_pages = re.findall(r"<<<PAGE:(\d+)>>>", full[:m.start()])
        qpage = int(prev_pages[-1]) if prev_pages else None

        block_clean = re.sub(r"<<<PAGE:\d+>>>\n?", "", block).strip()
        for marker in SUBJECT_INTRO_MARKERS:
            pos = block_clean.find(marker)
            if pos != -1:
                block_clean = block_clean[:pos].strip()

        meta_m = re.match(
            r"^Type\s+(MCQ|MSQ|NAT)\s+Marks\s+(\d+)\s+Difficulty\s+(\w+)\s+Confidence\s+(Very High|High|Moderate|Exploratory)\s+Ideal time\s+([\s\S]*?)\s+Chapter\s+([^\n]+)\n([\s\S]*)$",
            block_clean,
        )
        if not meta_m:
            raise ValueError(f"Metadata parse failed for {qid}")

        qtype = meta_m.group(1)
        marks = int(meta_m.group(2))
        difficulty = meta_m.group(3)
        confidence = meta_m.group(4)
        ideal_time = re.sub(r"\s+", " ", meta_m.group(5).strip())
        chapter_topic = meta_m.group(6).strip()
        rest = meta_m.group(7).strip()

        ans_m = re.search(r"(?m)^Answer:\s*(.+)$", rest)
        if not ans_m:
            raise ValueError(f"Answer parse failed for {qid}")

        stem_and_opts = rest[:ans_m.start()].strip()
        answer_text = ans_m.group(1).strip()
        after_ans = rest[ans_m.end():].strip()

        concept_m = re.search(r"(?m)^Concept being tested:\s*(.+)$", after_ans)
        if concept_m and concept_m.start() > 0:
            extra_ans = after_ans[:concept_m.start()].strip()
            if extra_ans:
                answer_text = (answer_text + " " + extra_ans).strip()
            after_ans = after_ans[concept_m.start():]

        options = None
        stem_text = stem_and_opts
        if qtype in ("MCQ", "MSQ"):
            opt_m = re.search(r"(?m)^A\.\s+([\s\S]*?)^B\.\s+([\s\S]*?)^C\.\s+([\s\S]*?)^D\.\s+([\s\S]*)$", stem_and_opts)
            if not opt_m:
                raise ValueError(f"Options parse failed for {qid}")
            stem_text = stem_and_opts[:opt_m.start()].strip()
            options = {
                "A": escape_html_text(re.sub(r"\s*\n\s*", " ", opt_m.group(1).strip())),
                "B": escape_html_text(re.sub(r"\s*\n\s*", " ", opt_m.group(2).strip())),
                "C": escape_html_text(re.sub(r"\s*\n\s*", " ", opt_m.group(3).strip())),
                "D": escape_html_text(re.sub(r"\s*\n\s*", " ", opt_m.group(4).strip())),
            }

        stem_text = re.sub(r"\s*\n\s*", " ", stem_text).strip()
        stem_html = f"<p>{escape_html_text(stem_text)}</p>"

        def extract_field(pattern, txt):
            m2 = re.search(pattern, txt, re.M)
            return m2.group(1).strip() if m2 else ""

        concept_tested = extract_field(r"^Concept being tested:\s*(.+)$", after_ans)
        prerequisite = extract_field(r"^Prerequisite knowledge:\s*(.+)$", after_ans)

        sbs_m = re.search(
            r"(?m)^Step-by-step solution\n([\s\S]*?)(?=^(?:Option check|MSQ option-by-option analysis|NAT:))",
            after_ans,
        )
        steps = []
        if sbs_m:
            sbs_raw = sbs_m.group(1).strip()
            step_parts = re.split(r"(?m)^\d+\.\s+", sbs_raw)
            steps = [escape_html_text(re.sub(r"\s*\n\s*", " ", sp.strip())) for sp in step_parts if sp.strip()]

        oa = {}
        oa_m = re.search(
            r"(?m)^(?:Option check|MSQ option-by-option analysis)\n([\s\S]*?)(?=^Historical recurrence / PYQ family:)",
            after_ans,
        )
        if oa_m:
            oa_raw = oa_m.group(1).strip()
            for opt_match in re.finditer(r"(?m)^([A-D])\.\s+([\s\S]*?)(?=^[A-D]\.\s+|\Z)", oa_raw):
                oa[opt_match.group(1)] = escape_html_text(re.sub(r"\s*\n\s*", " ", opt_match.group(2).strip()))

        hist_rec = ""
        hr_m = re.search(r"(?m)^Historical recurrence / PYQ family:\s*([\s\S]*?)(?=^Reason for selection:)", after_ans)
        if hr_m:
            hist_rec = re.sub(r"\s*\n\s*", " ", hr_m.group(1).strip())

        reason = ""
        rs_m = re.search(r"(?m)^Reason for selection:\s*([\s\S]*?)(?=^Similarity to prior pattern:)", after_ans)
        if rs_m:
            reason = re.sub(r"\s*\n\s*", " ", rs_m.group(1).strip())

        sim = ""
        sm_m = re.search(r"(?m)^Similarity to prior pattern:\s*([\s\S]*?)(?=^Common mistake / trap:)", after_ans)
        if sm_m:
            sim = re.sub(r"\s*\n\s*", " ", sm_m.group(1).strip())

        trap = ""
        tr_m = re.search(r"(?m)^Common mistake / trap:\s*([\s\S]*?)(?=^Exam-time technique:)", after_ans)
        if tr_m:
            trap = re.sub(r"\s*\n\s*", " ", tr_m.group(1).strip())

        tech = ""
        tc_m = re.search(r"(?m)^Exam-time technique:\s*([\s\S]*?)(?=^Exact or near-identical question probability:|\Z)", after_ans)
        if tc_m:
            tech = re.sub(r"\s*\n\s*", " ", tc_m.group(1).strip())

        correct_ans = answer_text
        nat_range = None
        if qtype == "MSQ":
            msq_m = re.search(r"Correct options?:\s*([A-D,\s]+)", answer_text, re.I)
            correct_ans = [x.strip().upper() for x in msq_m.group(1).split(",") if x.strip()]
        elif qtype == "MCQ":
            matched_keys = [k for k in ("A", "B", "C", "D") if oa.get(k) and "— Correct" in oa[k]]
            if len(matched_keys) == 1:
                correct_ans = matched_keys[0]
            else:
                raise ValueError(f"Could not determine MCQ correct key for {qid}")
        else:  # NAT
            val = float(str(answer_text).replace(",", "").strip())
            correct_ans = str(int(val)) if val.is_integer() else str(val)
            nat_range = {"min": val, "max": val}

        prefix = re.match(r"[A-Z]+", qid).group(0)
        chapter_id, chapter_name = PREFIX_TO_CHAPTER[prefix]

        if qtype == "MCQ":
            why_correct = f"Option {correct_ans} ({escape_html_text(answer_text)}) matches the derived result."
        elif qtype == "MSQ":
            why_correct = f"Options {', '.join(correct_ans)} satisfy all conditions established in the step-by-step solution."
        else:
            why_correct = f"The exact derived numerical answer is {escape_html_text(str(correct_ans))}."

        item = {
            "id": qid,
            "chapterId": chapter_id,
            "chapterName": chapter_name,
            "subChapter": chapter_topic,
            "topic": title if title == chapter_topic else f"{chapter_topic} — {title}",
            "sourceGroup": "chapter",
            "type": qtype,
            "marks": marks,
            "difficulty": difficulty,
            "predictionConfidence": confidence,
            "pyqReferences": [hist_rec] if hist_rec else [],
            "selectionReason": escape_html_text(reason),
            "patternSimilarity": escape_html_text(sim),
            "priorityRankScore": None,
            "stemHtml": stem_html,
            "diagramSvg": None,
            "options": options,
            "correctAnswer": correct_ans,
            "natRange": nat_range,
            "solution": {
                "concept_tested": escape_html_text(concept_tested),
                "prerequisite": escape_html_text(prerequisite),
                "conceptual_explanation": escape_html_text(
                    f"This question tests {concept_tested.lower() if concept_tested else chapter_topic.lower()}. "
                    + (f"Key prerequisite: {prerequisite}" if prerequisite else "")
                ),
                "step_by_step": steps,
                "formula_or_theorem": escape_html_text(tech),
                "calculation_process": " -> ".join(steps) if steps else "",
                "why_correct": why_correct,
                "options_analysis": oa,
                "common_mistakes": escape_html_text(trap),
                "exam_shortcut": escape_html_text(tech),
                "ideal_time_min": parse_ideal_time_min(ideal_time),
            },
            "questionPage": qpage,
            "solutionPage": qpage,
            "pdfSource": NEW_PDF_NAME,
            "needsReview": False,
            "reviewNote": None,
        }
        result.append(item)

    return result, skipped


def main():
    new_qs, skipped = extract_new_pdf_questions()
    chapters_raw = json.loads((RAW_DIR / "chapters.raw.json").read_text(encoding="utf-8"))
    questions_raw = json.loads((RAW_DIR / "questions.raw.json").read_text(encoding="utf-8"))

    # Make idempotent: strip any previously merged questions from NEW_PDF_NAME
    base_questions = [q for q in questions_raw if q.get("pdfSource") != NEW_PDF_NAME]

    # Insert new chapter questions right after each subject's existing questions so chapter order stays clean
    by_chapter = {}
    for q in base_questions:
        by_chapter.setdefault(q["chapterId"], []).append(q)
    for q in new_qs:
        by_chapter.setdefault(q["chapterId"], []).append(q)

    merged_questions = []
    for ch in chapters_raw:
        cid = ch["id"]
        ch_qs = by_chapter.get(cid, [])
        ch["questionCount"] = len(ch_qs)
        ch["totalMarks"] = sum(q["marks"] for q in ch_qs)
        if ch["kind"] == "chapter":
            base_cnt = sum(1 for q in ch_qs if q.get("pdfSource") != NEW_PDF_NAME)
            new_cnt = sum(1 for q in ch_qs if q.get("pdfSource") == NEW_PDF_NAME)
            ch["description"] = (
                f"Part {ch['sectionNumber']} • {len(ch_qs)} predicted questions "
                f"({base_cnt} original bank + {new_cnt} added unique questions)"
            )
        merged_questions.extend(ch_qs)

    (RAW_DIR / "chapters.raw.json").write_text(json.dumps(chapters_raw, indent=2, ensure_ascii=False), encoding="utf-8")
    (RAW_DIR / "questions.raw.json").write_text(json.dumps(merged_questions, indent=2, ensure_ascii=False), encoding="utf-8")

    print(f"Base questions: {len(base_questions)}")
    print(f"Added unique questions from {NEW_PDF_NAME}: {len(new_qs)} (removed {len(skipped)} common/duplicate/broken items)")
    print(f"Total merged questions: {len(merged_questions)}")
    print("Removed IDs:", sorted(skipped))


if __name__ == "__main__":
    main()
