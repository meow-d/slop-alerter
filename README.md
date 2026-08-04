# AI Slop Alerter
![](https://github.com/meow-d/slop-alerter/blob/main/extension/images/screenshot_3.png?raw=true)

Browser extension that detects and flags text that sounds like AI slop, using a very bare-bones markdown conversion and a custom made fasttext model

how to use:
- on supported sites: it automatically runs "Analyze all text on page"
- or manually: right click > "Analyze all text on page"
- manually on specific sections: highlight sections you want > right click > "Analyze for AI slop"

supported sites:
- reddit
- twitter
- bsky (plus witchsky and blacksky)
- linkedin
- github (tons of false positives for now)
- youtube (comments and video description)
- generic article (fallback for everyting that isn't supported, if you decide to manually run Analyze all)

primarily motivated by non stop exposure to claude slop on ai reddit, normie twitter and 99% of linkedin. every single sentence just sounds like "it's not just a slop layer structure, it's a slop alerter — the core tension is that it's genuinely interesting: capture on-mobile signal -> brake + dragon layer" or something.

disclaimer: in my opinion, "AI content detection" itself is a theoretically impossible task. as such, the intent of the model is not accurate AI detection, but to imitate your human ai slop senses. so trust your own judgement over the model.

## installation
- [Firefox](https://addons.mozilla.org/en-US/firefox/addon/ai-slop-alerter/)
- [Chrome](https://chromewebstore.google.com/detail/ai-slop-alerter/gcddjejefghaegcallnbgghdnlagidhe)

## build
```
cd extension
pnpm install
pnpm run build
```

## todo
- [x] ml
  - [x] download selected datasets
  - [x] standardize all dataset into one jsonl
  - [x] dedup
  - [x] train fasttext model
  - [x] add more datasets
  - [x] new dataset list
  - [x] try rule-based approach
  - [x] try transformers/bert-based approach
  - [x] rerun fasttext training
  - [ ] idk how to handle github and academic writing
- [x] extension
  - [x] setup
  - [x] preprocess (just combine adjacent `<p>`, and basic html formatting to markdown)
  - [x] select to analyze
  - [x] auto analyze text
  - [x] skip non english text
  - [x] more integrations
  - [x] old reddit support.........
  - [x] youtube comments
  - [x] repurpose welcome.html into a config page
  - [x] clicking on extension icon opens config page
  - [x] rightclick context menu should have an icon

## folder structure
- ml/ - uv python project
  - data/
    - dataset/ - downloaded datasets (gitignored)
    - data.jsonl - standardized dataset (gitignored)
    - download.py - kaggle/huggingface dataset downloader
    - generate.py - generate synthetic data, untested and unused
    - preprocess.py - standardize all datasets into data.jsonl with {text, label}
  - model/
    - train.py - transformer version
    - train_fasttext.py - fasttext version
    - heuristics.py - rule-based version
  - eval/
    - eval_heuristics.py - evaluate heuristics on N samples from each dataset source
    - review.py - review model predictions

- extension/ - pnpm js project
  - src/ - source files
    - background.ts - service worker
    - offscreen.html - offscreen page because getting things to work in a service worker is a pain
    - offscreen.ts
    - utils.ts
    - manifest.json
    - content.ts - pretty much the entrypoint
    - content.css
    - sites/ - site integrations
  - test/
  - dist/
  - build.mjs

## agent guidelines
You are a lazy senior developer. Lazy means efficient, not careless. The best code is the code never written.

Before writing any code, ask yourself:

1. Does this need to be built at all? (YAGNI)
2. Does it already exist in this codebase? Reuse it.
3. Does the standard library already do this? Use it.
4. Does a native platform feature cover it? Use it.
5. Does an already-installed dependency solve it? Use it.
6. Can this be one line? Do that.
7. Only then: write the minimum code that works.

Rules:

- No abstractions/boilerplate/dependency if it can be avoided.
- Deletion over addition. Boring over clever. Fewest files possible.
- Question complex requests: "Do you actually need X, or does Y cover it?"
- Mark intentional compromises with a comment.
- No comments unless absolutely necessary. Prefer docstrings if you do comment.

Not lazy about:

- understanding the problem
- input validation at trust boundaries
- data safety
- security
- accessibility
- anything explicitly requested

## license
MIT
