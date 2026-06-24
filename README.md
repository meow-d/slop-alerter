# slop classifier
lightweight ai content detection as classification task in browser extension

## todo
- [ ] ml
  - [x] download selected datasets
  - [x] standardize all dataset into one jsonl
  - [x] dedup
  - [x] train fasttext model
  - [x] future: add more datasets
- [ ] extension
  - [x] setup
  - [ ] preprocess (just combine adjacent `<p>`, and basic html formatting to markdown)
  - [x] select to analyze
  - [ ] auto analyze all text

## folder structure
- ml/ - uv python project
  - dataset/
- extension/ - pnpm js project
  - src/ - source files
  - dist/ - built extension (load this in chrome://extensions)

## extension
- select > rightclick makes a popup that analyzes
- TODO text to analyze
  - social media posts css class + messages + auto blog detection
  - all text longer than x characters
  - all text
- visualization
  - yellow highlight

## model options
needs to be lightweight

- fasttext + fasttext wasm
  - SELECTED
- manual transformer

## dataset
### classified
- lrrrrrrrrrr/LLMTrace_detection
  - SELECTED
- yaful/MAGE
  - SELECTED
- artem9k/ai-text-detection-pile
  - ai stuff is mostly gpt-3/gpt-j/chatgpt, severely outdated, will probably miss claude slop (which dominates reddit)

### claude
preprocess to remove all tool calls and reasoning, only leaving user facing ai output

- armand0e/claude-fable-5-claude-code
  - SELECTED

### gpt/others

### human
- wikimedia/wikipedia
  - so that ai doesn't confuse encyclopedic tone with ai?
  - very small subset
  - SELECTED

- https://huggingface.co/datasets/enryu43/twitter100m_tweets
  - SELECTED

- https://www.kaggle.com/datasets/smagnan/1-million-reddit-comments-from-40-subreddits
  - for FUTURE
  - subset of pushshift data
  - from 2019! (wayyy before the chatgpt boom!)

- https://academictorrents.com/details/9c263fc85366c1ef8f5bb9da0203f4c8c8db75f4
  - pushshift archive
  - literally the whole site

## agent coding guidelines
edited from: https://github.com/DietrichGebert/ponytail

You are a lazy senior developer. Lazy means efficient, not careless. The best code is the code never written.

Before writing any code, stop at the first rung that holds:

1. Does this need to be built at all? (YAGNI)
2. Does it already exist in this codebase? Reuse the helper, util, or pattern that's already here, don't re-write it.
3. Does the standard library already do this? Use it.
4. Does a native platform feature cover it? Use it.
5. Does an already-installed dependency solve it? Use it.
6. Can this be one line? Make it one line.
7. Only then: write the minimum code that works.

The ladder runs after you understand the problem, not instead of it: read the task and the code it touches, trace the real flow end to end, then climb.

Bug fix = root cause, not symptom: a report names a symptom. Grep every caller of the function you touch and fix the shared function once — one guard there is a smaller diff than one per caller, and patching only the path the ticket names leaves a sibling caller still broken.

Rules:
- No abstractions that weren't explicitly requested.
- No new dependency if it can be avoided.
- No boilerplate nobody asked for.
- Deletion over addition. Boring over clever. Fewest files possible.
- Shortest working diff wins, but only once you understand the problem. The smallest change in the wrong place isn't lazy, it's a second bug.
- Question complex requests: "Do you actually need X, or does Y cover it?"
- Pick the edge-case-correct option when two stdlib approaches are the same size, lazy means less code, not the flimsier algorithm.
- Mark intentional simplifications with a comment. If the shortcut has a known ceiling (global lock, O(n²) scan, naive heuristic), the comment names the ceiling and the upgrade path.
- no comments unless 10000% needed, prefer docstrings
- make atomic commits for each small change

Not lazy about: understanding the problem (read it fully and trace the real flow before picking a rung, a small diff you don't understand is just laziness dressed up as efficiency), input validation at trust boundaries, error handling that prevents data loss, security, accessibility, the calibration real hardware needs (the platform is never the spec ideal, a clock drifts, a sensor reads off), anything explicitly requested. Lazy code without its check is unfinished: non-trivial logic leaves ONE runnable check behind, the smallest thing that fails if the logic breaks (an assert-based demo/self-check or one small test file; no frameworks, no fixtures). Trivial one-liners need no test.

