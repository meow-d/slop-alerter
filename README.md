# AI Slop Alerter
Browser extension that detects and flags AI slop, using a very bare-bones markdown conversion and a custom made fasttext model

how to use:
- on supported sites: it automatically runs "Analyze all text on page"
- or manually: right click > "Analyze all text on page"
- manually on specific sections: highlight sections you want > right click > "Analyze for AI slop"

supported sites:
- reddit
- twitter
- bsky
- linkedin (broken?)
- github (tons of false positives for now)
- generic article (fallback for everyting that isn't supported, if you decide to manually run Analyze all)

primarily motivated by non stop exposure to claude slop on ai reddit, normie twitter and 99% of linkedin. every single sentence just sounds like "it's not just a slop layer structure, it's a slop alerter — the core tension is that it's genuinely interesting: capture on-mobile signal -> brake + dragon layer" or something.

disclaimer: in my opinion, "AI content detection" itself is a theoretically impossible task. as such, the intent of the model is not accurate AI detection, but to imitate your human ai slop senses. so trust your own judgement over the model.

## installation
### firefox
ughhhh i'll publish it later

### chrome (manual)
i didn't know i have to pay $5 to publish an extension. i *might* do that when i have the money but i don't feel like doing that right now.

- download the extension
- unzip somewhere
- go to `chrome://extensions/`
- enable developer mode
- press load unpacked
- open the folder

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
  - [ ] idk how to handle github
- [x] extension
  - [x] setup
  - [x] preprocess (just combine adjacent `<p>`, and basic html formatting to markdown)
  - [x] select to analyze
  - [x] auto analyze text
  - [x] skip non english text
  - [x] more integrations
  - [ ] old reddit support.........
  - [ ] youtube comments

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

## detection options
- rule-based
  - turned out to be very effective on agentic traces, but terrible on the moltbook
- fasttext
  - current method
  - if you're not careful you can get a gigantic model that's like 700mb quantized, that turns into 2gb+ in memory, which is wasm's limit, so you can't even load it. adding minCount=20 fixes this though
- scikit-learn, onnx conversion
  - more flexible than fasttext
  - not implementing this tho
- transformer/bert based
  - the code is there, unused
  - too slow

## dataset options
- trust
  - A - guarenteed to be fully ai/human due to nature of data (uploader claims it's synthetic or data older than chatgpt boom)
  - B - academic research
  - C - not by academic research, like random sources on kaggle

- criteria
  - year: >2023
  - genre: social or general
  - trust: A or B

### pre-classified
- iitolstykh/LLMTrace_classification
  - year: 2025
  - rows: 589086
  - genre: general
  - trust: B
  - note: need to filter out english only
  - status: not selected

- yaful/MAGE
  - year: 2024
  - rows: 436606
  - trust: B
  - genre: general
  - note: the huggingface user has a model with the same name. the real url is datasets/yaful/MAGE
  - status: not selected

- https://www.kaggle.com/datasets/tsqmsds2023fastnulhr/llm-fake
  - year: 2023
  - genre: general (labelled as social, academic, news, etc)
  - trust: B
  - status: not selected

- redasers/Unmasking-the-Imposters
  - year: 2025
  - rows: 79740
  - genre: social (unspecified)
  - trust: B
  - status: selected

- tarryzhang/AIGTBench
  - year: 2024
  - rows: 845497
  - genre: social (reddit, medium, quora)
  - trust: B
  - status: selected

- liamdugan/raid
  - year: 2024
  - rows: 4981100
  - genre: general (News, Books, Abstracts, Reviews, Reddit, Recipes, Wikipedia, Poetry)
  - link: https://github.com/liamdugan/raid
  - note: claims to be comprehensive than any other dataset. also a leaderboard, though it's extemely benchmaxxed
  - status: partial selected (filter reddit only)

- https://www.kaggle.com/datasets/alitaqishah/ai-vs-human-text-classification-dataset-2026
  - year: 2026
  - rows: 966
  - genre: general
  - trust: C
  - status: not selected

- artem9k/ai-text-detection-pile
  - year: 2024
  - genre: general
  - rows: 1392522
  - trust: C
  - note: aggregated from multiple sources. ai stuff is mostly gpt-3/gpt-j/chatgpt
  - status: not selected

- symanto/autextification2023
  - year: 2023
  - rows: ~163000
  - genre: general (labelled as tweets, reviews, how-to articles, news, legal docs)
  - trust: B (academic, IberLEF 2023 shared task)
  - note: terribly outdated model selection BLOOM-1B1, BLOOM-3B, BLOOM-7B1, Babbage, Curie, and text-davinci-003
  - status: not selected

### fully synthetic
- SimulaMet/moltbook-observatory-archive
  - year: 2026
  - rows: 4796696 (3.1M posts + 1.7M comments)
  - trust: A
  - note: holy shit it's perfect i'm stupid for not using this earlier
  - status: selected

- armand0e/claude-fable-5-claude-code
  - year: 2026
  - rows: ??
  - genre: chatbot
  - trust: A
  - note: need to preprocess to remove all tool calls and reasoning, only leaving user facing ai output
  - status: selected

- angrygiraffe/claude-opus-4.6-4.7-reasoning-8.7k
  - year: 2026
  - rows: ??
  - genre: chatbot
  - trust: A
  - note: preprocessing needed
  - status: not selected

- ar852/scraped-chatgpt-conversations
  - year: 2023
  - rows: 100000+ conversations
  - genre: chatbot
  - trust: A
  - note: preprocessing needed
  - status: not selected

- ytz20/LMSYS-Chat-GPT-5-Chat-Response
  - year: 2025
  - rows: 192493
  - trust: A
  - note: preprocessing needed
  - status: selected

- routellm/gpt4_dataset
  - year: 2024
  - rows: 119101
  - trust: A
  - note: preprocessing needed. has gpt4_response and mixtral response.
  - status: not selected

- https://www.kaggle.com/datasets/kishanvavdara/synthetic-subreddit-comments
  - year: 2025
  - genre: social
  - trust: A
  - status: not selected

- https://www.kaggle.com/datasets/ziya07/hate-speech-detection-dataset-for-social-media
  - year: 2025
  - genre: social
  - trust: A
  - status: not selected

- https://www.kaggle.com/datasets/rjschwarz/synthetic-tweets-dataset
  - year: 2024
  - trust: A
  - note: despite the year, severely outdated model selections
  - status: not selected

- ShayanShamsi/prompt_to_linkedin_post
  - year: 2024
  - rows: 447
  - genre: social (linkedin)
  - trust: A
  - status: selected

### human
- https://www.kaggle.com/datasets/kazanova/sentiment140
  - year: 2017
  - rows: 1600000
  - genre: social (twitter)
  - trust: A
  - status: selected

- https://www.kaggle.com/datasets/maksymshkliarevskyi/reddit-data-science-posts
  - year: 2022
  - rows: 545427
  - genre: social (reddit)
  - trust: A
  - status: selected

- https://www.kaggle.com/datasets/smagnan/1-million-reddit-comments-from-40-subreddits
  - year: 2019
  - rows: 1000000
  - genre: social (reddit)
  - note: subset of pushshift data. doesn't have posts tho.
  - trust: A
  - status: selected

- https://academictorrents.com/details/9c263fc85366c1ef8f5bb9da0203f4c8c8db75f4
  - year: all years avaliable
  - genre: social (reddit)
  - trust: A
  - note: pushshift archive, literally the whole reddit. filtering from this would have better than the other reddit datasets, but it's like 1tb
  - status: not selected

- https://www.kaggle.com/datasets/shreyasajal/linkedin-influencers-data
  - year: 2021
  - rows: 34000
  - genre: social (linkedin)
  - trust: A
  - status: selected

- https://huggingface.co/datasets/enryu43/twitter100m_tweets
  - year: 2023
  - rows: 88084332
  - genre: social (twitter)
  - trust: A/D
  - status: not selected

- wikimedia/wikipedia
  - genre: academic
  - trust: A
  - note: initially included a small subset so that ai doesn't confuse encyclopedic tone with ai, but removed for now
  - status: not selected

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
