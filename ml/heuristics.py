"""Heuristic AI slop detector — rule-based scoring system."""
import re
import sys

CAP = 3


def em_dash(text):
    """Count em dashes."""
    return text.count("\u2014")


def semicolon(text):
    """Count semicolons."""
    return text.count(";")


def arrow(text):
    """Count arrow symbols."""
    return text.count("\u2192")


def plus_conjunction(text):
    """Count + used as conjunction: 'word + word'."""
    return len(re.findall(r"\b\w+\s*\+\s*\w+\b", text))


def paren_plus(text):
    """Count (+) pattern."""
    return text.count("(+)")


def no_x_no_y(text):
    """Count 'no X, no Y' patterns (at least two)."""
    return len(re.findall(r"\bno \w+, no \w+", text, re.IGNORECASE))


INFORMAL = re.compile(
    r"\b(tbh|idk|lol|lmao|ngl|fr\b|imo|imho|rn|smh|tbh|wtf|omg|afaik|iirc|yolo|tho|pls|ur|u\b|r\b|n\b|cuz|cuz|gonna|wanna|gotta|dunno|kinda|sorta|ya|yea|nah|yep|nope|haha|hehe|xd|xd|brb|ttyl|afk)\b",
    re.IGNORECASE,
)
MULTI_PUNCT = re.compile(r"[!?]{2,}")
LOWERCASE_START = re.compile(r"(?:[.!?]\s+)[a-z]")


def punctuation_perfection(text):
    """Returns 1 if long text has zero informal signals."""
    if len(text) < 200:
        return 0
    has_informal = bool(INFORMAL.search(text))
    has_multi_punct = bool(MULTI_PUNCT.search(text))
    has_lowercase_start = bool(LOWERCASE_START.search(text))
    if not has_informal and not has_multi_punct and not has_lowercase_start:
        return 1
    return 0


def markdown_bold(text):
    """Count **bold** markers."""
    return len(re.findall(r"\*\*[^*]+\*\*", text))


def markdown_lists(text):
    """Count markdown list items."""
    return len(re.findall(r"(?:^|\n)\s*[-*]\s+", text))


def bold_list_items(text):
    """Count list items where each item starts with **bold**."""
    return len(re.findall(r"(?:^|\n)\s*[-*]\s+\*\*[^*]+\*\*", text))


def curly_quotes(text):
    """Count curly quotation marks and apostrophes."""
    count = 0
    for ch in text:
        if ch in "\u201c\u201d\u2018\u2019":
            count += 1
    return count


def genuinely(text):
    """Count 'genuinely' occurrences."""
    return len(re.findall(r"\bgenuinely\b", text, re.IGNORECASE))


def fair_enough(text):
    """Count 'fair enough', 'fairs', 'fair' as AI filler."""
    return len(re.findall(r"\bfair (?:enough|fairs)\b|\bfairs?\b", text, re.IGNORECASE))


def worth_ing(text):
    """Count 'worth *-ing' patterns."""
    return len(re.findall(r"\bworth \w+ing\b", text, re.IGNORECASE))


def push_back(text):
    """Count 'push back' / 'pushback'."""
    return len(re.findall(r"\bpush\s*back\b", text, re.IGNORECASE))


def as_ai_model(text):
    """Count 'As an AI model', 'As a language model', 'As an AI language model'."""
    return len(re.findall(r"\bas an? (?:AI )?(?:language )?model\b", text, re.IGNORECASE))


def chatgpt_phrases(text):
    """Count ChatGPT response openers."""
    count = 0
    count += len(re.findall(r"\bcertainly\b", text, re.IGNORECASE))
    count += len(re.findall(r"\bsure thing\b", text, re.IGNORECASE))
    count += len(re.findall(r"\byou'?re absolutely right\b", text, re.IGNORECASE))
    return count


def uncomfortable_truth(text):
    """Count 'uncomfortable truth' (and misspelling)."""
    return len(re.findall(r"\buncomf(?:o|t)able truth\b", text, re.IGNORECASE))


def how_it_works(text):
    """Count 'how it works'."""
    return len(re.findall(r"\bhow it works\b", text, re.IGNORECASE))


def utm_chatgpt(text):
    """Count utm_source=chatgpt.com URLs."""
    return len(re.findall(r"utm_source=chatgpt\.com", text, re.IGNORECASE))


def the_x_is_real(text):
    """Count 'the X is real' pattern."""
    return len(re.findall(r"\bthe \w+ is real\b", text, re.IGNORECASE))


def its_not_x_its_y(text):
    """Count 'it's not X, it's Y' and 'that's not X, that's Y'."""
    count = 0
    count += len(re.findall(r"\bit'?s not .{2,40}?, it'?s\b", text, re.IGNORECASE))
    count += len(re.findall(r"\bthat'?s not .{2,40}?, that'?s\b", text, re.IGNORECASE))
    return count


def not_x_but_y(text):
    """Count 'not just X, but Y' / 'not X, but Y'."""
    return len(re.findall(r"\bnot (?:just )?.{2,40}?, but\b", text, re.IGNORECASE))


def comma_not(text):
    """Count ', not' pattern (reversed 'it's X, not Y'). Low weight, high FP."""
    return len(re.findall(r",\s*not\b", text, re.IGNORECASE))


SIGNIFICANCE_PHRASES = [
    "stands as", "serves as", "is a testament", "is a reminder",
    "vital role", "significant role", "crucial role", "pivotal role",
    "key role", "key moment",
    "underscores", "highlights its importance", "highlights its significance",
    "reflects broader", "symbolizing",
    "ongoing", "enduring", "lasting",
    "contributing to the", "setting the stage",
    "marking a shift", "shaping the",
    "represents a shift", "marks a shift",
    "key turning point", "evolving landscape",
    "focal point", "indelible mark", "deeply rooted",
]


def significance_words(text):
    """Count phrases emphasizing significance, legacy, and broader trends."""
    text_lower = text.lower()
    return sum(1 for phrase in SIGNIFICANCE_PHRASES if phrase in text_lower)


SUPERFICIAL_PHRASES = [
    "highlighting", "underscoring", "emphasizing", "ensuring",
    "reflecting", "symbolizing", "contributing to",
    "cultivating", "fostering", "encompassing", "enhancing",
    "valuable insights", "align with", "resonate with",
]


def superficial_words(text):
    """Count superficial analysis phrases."""
    text_lower = text.lower()
    return sum(1 for phrase in SUPERFICIAL_PHRASES if phrase in text_lower)


COPULATIVE_PHRASES = [
    "serves as", "stands as", "boasts", "features",
    "maintains", "offers", "refers to",
]


def copulative_avoidance(text):
    """Count avoidance of basic copulatives ('is'/'are' replaced by fancier verbs)."""
    text_lower = text.lower()
    return sum(1 for phrase in COPULATIVE_PHRASES if phrase in text_lower)


EMOJI = re.compile(
    "[\U0001F600-\U0001F64F"
    "\U0001F300-\U0001F5FF"
    "\U0001F680-\U0001F6FF"
    "\U0001F1E0-\U0001F1FF"
    "\U00002700-\U000027BF"
    "\U0001F900-\U0001F9FF"
    "\U0001FA70-\U0001FAFF"
    "]+", re.UNICODE
)


def emoji_formatting(text):
    """Count emoji used as bullet points (emoji at start of line followed by text)."""
    count = 0
    for line in text.split("\n"):
        stripped = line.strip()
        if stripped and EMOJI.match(stripped):
            rest = EMOJI.sub("", stripped, count=1).strip()
            if rest:
                count += 1
    return count


def chatgpt_sections(text):
    """Count --- separators + markdown headings (needs 2+ of each)."""
    separators = len(re.findall(r"(?:^|\n)---\s*(?:\n|$)", text))
    headings = len(re.findall(r"(?:^|\n)#{1,6}\s+", text))
    if separators >= 2 and headings >= 2:
        return separators + headings
    return 0


def chatgpt_length(text):
    """Returns 1 if text is very long with many line breaks."""
    if len(text) > 2000 and text.count("\n") > 20:
        return 1
    return 0


# Uncontracted forms that AI tends to use instead of contractions
UNCONTRACTED = re.compile(
    r"\b(do not|cannot|can not|it is|i am|you are|they are|we are|that is|"
    r"is not|are not|was not|were not|have not|has not|had not|"
    r"would not|could not|should not|did not|does not|"
    r"let us|here is|there is|what is|who is|how is|"
    r"we will|they will|you will|he is|she is)\b",
    re.IGNORECASE,
)


def contraction_avoidance(text):
    """Count uncontracted forms ('do not' instead of 'don't'). Graded: more = higher score."""
    return len(UNCONTRACTED.findall(text))


RULES = [
    # Punctuation
    ("em_dash",              2, em_dash),
    ("semicolon",            1, semicolon),
    ("arrow",                3, arrow),
    ("plus_conjunction",     2, plus_conjunction),
    ("paren_plus",           3, paren_plus),
    ("no_x_no_y",            3, no_x_no_y),
    ("punctuation_perfection", 1, punctuation_perfection),
    ("curly_quotes",         1, curly_quotes),

    # Markdown formatting
    ("markdown_bold",        2, markdown_bold),
    ("markdown_lists",       1, markdown_lists),
    ("bold_list_items",      3, bold_list_items),
    ("emoji_formatting",     2, emoji_formatting),

    # Specific phrases
    ("genuinely",            3, genuinely),
    ("fair_enough",          2, fair_enough),
    ("worth_ing",            2, worth_ing),
    ("push_back",            2, push_back),
    ("as_ai_model",          10, as_ai_model),
    ("chatgpt_phrases",      5, chatgpt_phrases),
    ("uncomfortable_truth",  3, uncomfortable_truth),
    ("how_it_works",         2, how_it_works),
    ("utm_chatgpt",          10, utm_chatgpt),

    # Speech patterns
    ("the_x_is_real",        3, the_x_is_real),
    ("its_not_x_its_y",      3, its_not_x_its_y),
    ("not_x_but_y",          2, not_x_but_y),
    ("comma_not",            1, comma_not),

    # Words to watch
    ("significance_words",   2, significance_words),
    ("superficial_words",    2, superficial_words),
    ("copulative_avoidance", 2, copulative_avoidance),

    # ChatGPT style long messages
    ("chatgpt_sections",     3, chatgpt_sections),
    ("chatgpt_length",       2, chatgpt_length),

    # Contraction avoidance
    ("contraction_avoidance", 2, contraction_avoidance),
]


def score(text):
    """Return (total_score, breakdown) for a text."""
    total = 0
    breakdown = []
    for name, weight, fn in RULES:
        count = fn(text)
        if count > 0:
            contribution = min(weight * count, weight * CAP)
            total += contribution
            breakdown.append((name, weight, count, contribution))
    return total, breakdown


if __name__ == "__main__":
    if len(sys.argv) > 1:
        text = " ".join(sys.argv[1:])
    else:
        text = sys.stdin.read().strip()

    total, breakdown = score(text)
    print(f"Score: {total}")
    print(f"Verdict: {'AI SLOP' if total >= 10 else 'HUMAN'}")
    print()
    if breakdown:
        print(f"{'Rule':<25} {'Wt':>3} {'Count':>5} {'Score':>5}")
        print("-" * 42)
        for name, weight, count, contribution in sorted(breakdown, key=lambda x: -x[3]):
            print(f"{name:<25} {weight:>3} {count:>5} {contribution:>5}")
    else:
        print("No rules triggered.")
